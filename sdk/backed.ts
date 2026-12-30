// Backed pay: one lock of XLM behind salaries, bills and limits, with each next payday held in USDC before it is earned.
// Reads and calls for contracts/backed-account. All times are unix seconds, all amounts have 7 decimals.
import { Address, Operation, StrKey, hash, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";
import { vaultIsPinned } from "./delegate";
import { NET, addr, read, server } from "./positions";

/** What an account fixes at deploy (get_config). There is no admin and no upgrade. */
export interface BackedConfig { sponsor: string; pool: string; backstop: string; debt_asset: string; coll_asset: string; ref_oracle: string; max_price_age: bigint }
export interface Pay {
  payee: string; watcher: string | null; total: bigint; start: bigint; end: bigint; period: bigint; firm: boolean;
  /** USDC set aside so far, the drawn part included. Pay never opens past it. */
  held: bigint; drawn: bigint;
}
export interface PayView { id: number; pay: Pay; available: bigint; cash: bigint; paidUntil: bigint }
export interface BackedLimit { payee: string; amount: bigint; spent: bigint; expires: bigint; active: boolean }
export const ALARMS = ["calm", "price", "pool busy", "backstop leaving", "blocked"] as const;
export type AlarmName = (typeof ALARMS)[number];
export interface BackedAccount {
  collateral: bigint; debt: bigint; payOpen: bigint; limitOpen: bigint; cash: bigint; nextId: number;
  /** Locked XLM over loan and promises, 7 decimals. 0 when a price is missing. */
  cover: bigint; room: bigint; lendable: bigint; alarm: AlarmName;
}

/** Error numbers, as in contracts/backed-account/src/types.rs. */
export const BACKED_ERRORS: Record<number, string> = {
  1: "BadConfig: this account was set up wrongly",
  2: "BadAmount: that amount is not allowed",
  3: "BadDates: the dates are not allowed",
  4: "BadRecipient: this address cannot be paid here",
  5: "NotFound: there is no such pay or limit",
  6: "TooMuch: that is more than is open right now",
  7: "NotCovered: the locked XLM would no longer cover every promise 1.30 times. A rise in the price of XLM counts only after a day",
  8: "BadPrice: a price is missing or too old",
  9: "PoolCannotLend: the pool cannot lend that much right now",
  10: "NothingToHold: everything that can be set aside already is",
  11: "NotTheirs: only the person who is paid, or their watcher, can do this",
  12: "Firm: this promise cannot be stopped",
  13: "LimitEnded: this limit was ended or has expired",
  14: "PayComesFirst: spending this would put promised pay at risk",
};

const big = (v: unknown) => BigInt(v as bigint | number | string);
const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });
const u64 = (v: bigint | number) => nativeToScVal(BigInt(v), { type: "u64" });
const u32 = (v: number) => nativeToScVal(v, { type: "u32" });
type Raw = Record<string, unknown>;

const toPay = (p: Raw): Pay => ({
  payee: String(p.payee), watcher: p.watcher ? String(p.watcher) : null, total: big(p.total), start: big(p.start), end: big(p.end),
  period: big(p.period), firm: Boolean(p.firm), held: big(p.held), drawn: big(p.drawn),
});
/** What the contract opens: pay by the second, but never past the USDC already held. */
export function earned(p: Pay, now: bigint): bigint {
  if (now <= p.start) return 0n;
  return now >= p.end ? p.total : p.total * (now - p.start) / (p.end - p.start);
}
export function openNow(p: Pay, now: bigint): bigint {
  const e = earned(p, now), open = (e < p.held ? e : p.held) - p.drawn;
  return open > 0n ? open : 0n;
}

export async function readBackedConfig(account: string): Promise<BackedConfig> {
  const c = (await read<Raw>(account, "get_config")).value;
  return {
    sponsor: String(c.sponsor), pool: String(c.pool), backstop: String(c.backstop), debt_asset: String(c.debt_asset),
    coll_asset: String(c.coll_asset), ref_oracle: String(c.ref_oracle), max_price_age: big(c.max_price_age),
  };
}
export async function readBacked(account: string): Promise<BackedAccount> {
  const a = (await read<Raw>(account, "account")).value, t = a.totals as Raw;
  return {
    collateral: big(a.collateral), debt: big(a.debt), payOpen: big(t.pay_open), limitOpen: big(t.limit_open), cash: big(t.cash), nextId: Number(t.next_id),
    cover: big(a.cover), room: big(a.room), lendable: big(a.lendable), alarm: ALARMS[Number(a.alarm)] ?? "blocked",
  };
}
export async function readPay(account: string, id: number): Promise<PayView> {
  const v = (await read<Raw>(account, "pay", u32(id))).value;
  return { id, pay: toPay(v.pay as Raw), available: big(v.available), cash: big(v.cash), paidUntil: big(v.paid_until) };
}
export async function readBackedLimit(account: string, id: number): Promise<BackedLimit> {
  const l = (await read<Raw>(account, "limit", u32(id))).value;
  return { payee: String(l.payee), amount: big(l.amount), spent: big(l.spent), expires: big(l.expires), active: Boolean(l.active) };
}
const MOST_READ = 200;
/** Pay and limits share one row of ids, so each id is one or the other. */
export async function readPromises(account: string, nextId: number): Promise<{ pays: PayView[]; limits: (BackedLimit & { id: number })[] }> {
  const from = Math.max(0, nextId - MOST_READ); // the newest ones, so an account with a very long list cannot stall a screen
  const all = await Promise.all(Array.from({ length: nextId - from }, async (_, i) => {
    const id = from + i;
    try { return { pay: await readPay(account, id) }; } catch (e) {
      if (!/Error\(Contract, #5\)/.test((e as Error).message)) throw e;
      return { limit: { id, ...(await readBackedLimit(account, id)) } };
    }
  }));
  return { pays: all.flatMap((x) => (x.pay ? [x.pay] : [])), limits: all.flatMap((x) => (x.limit ? [x.limit] : [])) };
}

export type BackedTemplate = Omit<BackedConfig, "sponsor">;
/** The pool, the tokens and the price sources that the app's accounts use (`backed` in apps/cli/testnet.json). */
export const backedTemplateOf = (d: { pools: { B: string }; assets: { XLM: string; USDC: string }; backed: { backstop: string; refOracle: string; maxPriceAge: number } }): BackedTemplate => ({
  pool: d.pools.B, backstop: d.backed.backstop, debt_asset: d.assets.USDC, coll_asset: d.assets.XLM, ref_oracle: d.backed.refOracle, max_price_age: BigInt(d.backed.maxPriceAge),
});
/** The config of an account that runs the pinned code on the app's own pool, tokens and prices, else null. Anyone may
 *  deploy the same code with a worthless token, and that must never be shown as pay. */
export async function trustedConfig(account: string, wasmHash: string, t: BackedTemplate): Promise<BackedConfig | null> {
  if (!(await vaultIsPinned(account, wasmHash))) return null;
  const c = await readBackedConfig(account).catch(() => null);
  return c && (Object.keys(t) as (keyof BackedTemplate)[]).every((k) => c[k] === t[k]) ? c : null;
}

// ---------- typed calls ----------
export interface BackedCall { contract: string; fn: string; args: xdr.ScVal[] }
const call = (contract: string, fn: string, ...args: xdr.ScVal[]): BackedCall => ({ contract, fn, args });
export const lockCall = (c: string, xlm: bigint) => call(c, "deposit_collateral", i128(xlm));
export const unlockCall = (c: string, xlm: bigint) => call(c, "withdraw_collateral", i128(xlm));
export const borrowCall = (c: string, to: string, usdc: bigint) => call(c, "borrow", addr(to), i128(usdc));
export const backedRepayCall = (c: string, payer: string, usdc: bigint) => call(c, "repay", addr(payer), i128(usdc));
export interface NewPay { payee: string; watcher?: string; total: bigint; start: number; end: number; period: number; firm?: boolean }
export const openPayCall = (c: string, p: NewPay) =>
  call(c, "open_pay", addr(p.payee), p.watcher ? addr(p.watcher) : xdr.ScVal.scvVoid(), i128(p.total), u64(p.start), u64(p.end), u64(p.period), nativeToScVal(p.firm ?? false));
export const stopPayCall = (c: string, id: number) => call(c, "stop_pay", u32(id));
export const grantLimitCall = (c: string, payee: string, usdc: bigint, expires: number) => call(c, "grant_limit", addr(payee), i128(usdc), u64(expires));
export const revokeLimitCall = (c: string, id: number) => call(c, "revoke_limit", u32(id));
export const drawPayCall = (c: string, id: number, to: string, usdc: bigint) => call(c, "draw", u32(id), addr(to), i128(usdc));
export const spendLimitCall = (c: string, id: number, to: string, usdc: bigint) => call(c, "spend", u32(id), addr(to), i128(usdc));
/** Sets the next period aside in USDC. Anyone may send it. */
export const topUpCall = (c: string, id: number) => call(c, "top_up", u32(id));
/** The same, sent by the payee or their watcher, who may also act on the two pool alarms. */
export const securePayCall = (c: string, caller: string, id: number) => call(c, "secure", addr(caller), u32(id));
export const releaseCall = (c: string, id: number) => call(c, "release", u32(id));
export const notePriceCall = (c: string) => call(c, "note_price");
export const closeLimitCall = (c: string, id: number) => call(c, "close_limit", u32(id));

// ---------- one account per sponsor ----------
/** The constructor argument: a Soroban struct = ScMap with symbol keys in sorted order. */
export function backedConfigScVal(c: BackedConfig): xdr.ScVal {
  const fields: [string, xdr.ScVal][] = [
    ["backstop", addr(c.backstop)], ["coll_asset", addr(c.coll_asset)], ["debt_asset", addr(c.debt_asset)], ["max_price_age", u64(c.max_price_age)],
    ["pool", addr(c.pool)], ["ref_oracle", addr(c.ref_oracle)], ["sponsor", addr(c.sponsor)],
  ];
  return xdr.ScVal.scvMap(fields.map(([k, val]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val })));
}
/** Fixed salt, so a wallet's account is found again on any device. A smart wallet cannot sign a deploy, so the app's fee
 *  account (`deployer`) creates its account under a salt of its own. */
export const backedSalt = (owner: string, deployer?: string) => hash(Buffer.from(deployer ? `SWITCH backed account v1:${owner}` : "SWITCH backed account v1"));
export function backedAddress(sponsor: string, deployer?: string): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
    networkId: hash(Buffer.from(NET.passphrase)),
    contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(new xdr.ContractIdPreimageFromAddress({ address: new Address(deployer ?? sponsor).toScAddress(), salt: backedSalt(sponsor, deployer) })),
  }));
  return StrKey.encodeContract(hash(preimage.toXDR()));
}
export const deployBackedOp = (sponsor: string, wasmHash: string, template: Omit<BackedConfig, "sponsor">, deployer?: string): xdr.Operation =>
  Operation.createCustomContract({ address: new Address(deployer ?? sponsor), salt: backedSalt(sponsor, deployer), wasmHash: Buffer.from(wasmHash, "hex"), constructorArgs: [backedConfigScVal({ ...template, sponsor })] });

/** Promises made to this person in the RPC's recent window (about 7 days), newest first. Only accounts that run the
 *  pinned code on the app's own pool and tokens are returned, so a look alike cannot show a promise that nothing holds up. */
export async function findPromisesTo(payee: string, wasmHash: string, t: BackedTemplate, lookbackLedgers = 120_000): Promise<{ account: string; id: number; kind: "pay" | "limit" }[]> {
  const s = server(), latest = (await s.getLatestLedger()).sequence, window = 9_000, me = addr(payee).toXDR("base64");
  const filters = [{ type: "contract" as const, topics: ["pay_opened", "limit_granted"].map((n) => [xdr.ScVal.scvSymbol(n).toXDR("base64"), me]) }];
  const starts: number[] = [];
  for (let start = Math.max(1, latest - lookbackLedgers); start <= latest; start += window) starts.push(start);
  const pages = await Promise.all(starts.map((start) => s.getEvents({ startLedger: start, endLedger: Math.min(start + window, latest + 1), filters, limit: 100 }).catch(() => null)));
  const seen = pages.flatMap((p) => p?.events ?? []).sort((a, b) => b.ledger - a.ledger).map((e) => ({
    account: String(e.contractId), id: Number((scValToNative(e.value) as { id: number }).id), kind: scValToNative(e.topic[0]!) === "pay_opened" ? "pay" as const : "limit" as const,
  }));
  const accounts = [...new Set(seen.map((x) => x.account))];
  const ok = new Set((await Promise.all(accounts.map(async (a) => ((await trustedConfig(a, wasmHash, t)) ? a : "")))).filter(Boolean));
  return seen.filter((x) => ok.has(x.account));
}

/** Every account that promised, held or paid something in the RPC's recent window, for a keeper to look after. */
export async function findBackedAccounts(wasmHash: string, t: BackedTemplate, lookbackLedgers = 120_000): Promise<string[]> {
  const s = server(), latest = (await s.getLatestLedger()).sequence, window = 9_000, seen = new Set<string>();
  const filters = [{ type: "contract" as const, topics: ["pay_opened", "pay_held", "pay_drawn", "limit_granted", "limit_spent"].map((n) => [xdr.ScVal.scvSymbol(n).toXDR("base64"), "*"]) }];
  for (let start = Math.max(1, latest - lookbackLedgers); start <= latest; start += window) {
    const page = await s.getEvents({ startLedger: start, endLedger: Math.min(start + window, latest + 1), filters, limit: 1000 }).catch(() => null);
    for (const e of page?.events ?? []) seen.add(String(e.contractId));
  }
  const all = [...seen], ok = await Promise.all(all.map((a) => trustedConfig(a, wasmHash, t)));
  return all.filter((_, i) => ok[i]);
}
/** Whether it is time to set more aside: a tenth of the period has passed since the last time, or two days. An account
 *  whose loan moves at least every two days also stays in the RPC's 7 day window, where a keeper finds it. */
export function isDue({ pay, paidUntil }: PayView, now: bigint, alarm: AlarmName): boolean {
  if (pay.held >= pay.total) return false;
  const wait = pay.period / 10n < 172_800n ? pay.period / 10n : 172_800n;
  return alarm === "price" || (pay.start === pay.end ? now + pay.period >= pay.start : paidUntil < now + pay.period - wait);
}
/** What a keeper should send for one account now. Every call is open to anyone and can only move USDC towards a payee. */
export function chores(a: BackedAccount, pays: PayView[], limits: (BackedLimit & { id: number })[], account: string, now: bigint): { why: string; call: BackedCall }[] {
  const list: { why: string; call: BackedCall }[] = [{ why: "note today's price", call: notePriceCall(account) }];
  if (a.alarm === "blocked") return list.concat(expired(limits, account, now));
  // Whoever runs out of held pay first goes first, because the pool may not have enough for everybody.
  const due = pays.filter((p) => isDue(p, now, a.alarm))
    .sort((x, y) => (x.paidUntil < y.paidUntil ? -1 : x.paidUntil > y.paidUntil ? 1 : 0));
  return [...list, ...due.map((p) => ({ why: a.alarm === "price" ? `move all of pay ${p.id} into USDC` : `set the next payday of pay ${p.id} aside`, call: topUpCall(account, p.id) })), ...expired(limits, account, now)];
}
const expired = (limits: (BackedLimit & { id: number })[], account: string, now: bigint) =>
  limits.filter((l) => l.active && l.expires < now).map((l) => ({ why: `free the room of expired limit ${l.id}`, call: closeLimitCall(account, l.id) }));
