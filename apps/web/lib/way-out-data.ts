"use client";
// Reads and signs for the way out screens (contracts/way-out and contracts/offer-board, Stellar Testnet). The rules and
// the words are in way-out-state.ts.
import { hash, scValToNative } from "@stellar/stellar-sdk";
import deploy from "../../cli/testnet.json";
import { addr, getReserve, read, server, type Reserve } from "../../../sdk/positions";
import { tokenBalance } from "../../../sdk/credit";
import { depositsIn, type Deposit } from "../../../sdk/seat";
import { postOffer, readBoard, type Board } from "../../../sdk/offer-board";
import { WAY_OUT_ERRORS, encodeOpenOffers, openOfferToScVal, openPriceAt, readDrySince, readOpenPrice, signOpenOffer, unsignedOpenOffer, type OpenOffer, type SignedOpenOffer } from "../../../sdk/way-out";
import type { Status } from "../../../sdk/tx";
import { POOL_A, POOL_B, USDC, poolLabel, tokenName } from "./app-context";
import { keepOut, keptOuts } from "./offers";
import { loadSession, signAuthWithPasskey } from "./passkey";
import { covers, isLive, outState, type OutState, type Priced } from "./way-out-state";
import { varialAuthSigner, varialSigner } from "./wallet";

export const OUT = { contract: deploy.wayOut.contract, till: deploy.wayOut.till };
const boardId = (deploy.wayOut as { board?: string }).board;
/** The public list. Null until its address is in testnet.json: the screens then work without it and say so. */
export const BOARD: Board | null = boardId ? { ...OUT, board: boardId } : null;
export const TX = "https://stellar.expert/explorer/testnet/tx/";
export const say = (e: unknown) => ((e as Error)?.message ?? String(e)).replace("simulation failed: ", "").split("\n")[0].slice(0, 200);
export const outLink = (signed: SignedOpenOffer[]) => `/together#${encodeOpenOffers(signed)}`;

/** The dollars a wallet has in both pools, as plain savings or as collateral. */
export const savingsOf = async (wallet: string): Promise<Deposit[]> =>
  (await Promise.all([POOL_A, POOL_B].map((p) => depositsIn(p, wallet)))).flat().filter((d) => d.asset === USDC && d.amount >= 100_000n); // less than a cent is only rounding

export interface OutTerms { bps: number; rise: number; open: number }
/** The saver signs a way out for a whole deposit. Nothing is sent. It is kept before anything else can go wrong. */
export async function signOut(wallet: string, d: Pick<Deposit, "pool" | "asset" | "collateral" | "amount">, t: OutTerms): Promise<SignedOpenOffer> {
  const { sequence } = await server().getLatestLedger(), passkey = loadSession();
  const offer: OpenOffer = {
    seller: wallet, door: { kind: "Blend", place: d.pool, collateral: d.collateral }, asset: d.asset, amount: d.amount,
    start: sequence, end: sequence + t.open, rise: t.rise, maxDiscountBps: t.bps, id: BigInt(Date.now()),
  };
  const signed = passkey?.contractId === wallet
    ? { offer, auth: await signAuthWithPasskey(passkey, unsignedOpenOffer(OUT, offer), offer.end + 1) }
    : await signOpenOffer(OUT, offer, varialAuthSigner(wallet));
  keepOut(wallet, encodeOpenOffers([signed]));
  return signed;
}
/** Shows a signed way out to every borrower. Throws when it did not get on the list. */
export async function putOnList(s: SignedOpenOffer, onStatus?: (s: Status) => void): Promise<string> {
  if (!BOARD) throw new Error("The public list is not set up yet.");
  const r = await postOffer(BOARD, s, varialSigner, onStatus);
  if (r.status !== "confirmed") throw new Error(r.error ?? "It did not go through.");
  return r.explorer;
}

/** Asks the app's keeper to bring the dry marks up to date, for savers who are away. True when it changed something. */
export const tellPools = (): Promise<boolean> =>
  fetch("/api/keeper/ways-out", { method: "POST" }).then(async (r) => r.ok && !!((await r.json()) as { sent: string[] }).sent.length).catch(() => false);

export interface ListedOut extends Priced { signed: SignedOpenOffer; drySince: number | null }
export interface PoolOuts { list: ListedOut[]; cash: bigint; ledger: number; reserve: Reserve }
/** The ways out on the public list of a pool, with what each saver would get now. Null when there is no list. */
export async function poolOuts(pool: string, asset = USDC): Promise<PoolOuts | null> {
  if (!BOARD) return null;
  const [rows, cash, reserve, { sequence: ledger }] = await Promise.all([readBoard(BOARD, pool, asset), tokenBalance(asset, pool), getReserve(pool, asset), server().getLatestLedger()]);
  // Offers through a vault are left out: no screen here takes them.
  const list = await Promise.all(rows.filter((s) => s.offer.door.kind === "Blend").map(async (signed): Promise<ListedOut> => {
    const { offer: o } = signed;
    if (cash >= o.amount) return { signed, amount: o.amount, price: o.amount, drySince: null }; // the pool can pay, so there is no discount
    const drySince = await readDrySince(OUT.contract, o);
    return { signed, amount: o.amount, price: openPriceAt(o, ledger, drySince), drySince };
  }));
  return { list, cash, ledger, reserve };
}

/** Whether the savings behind an offer are still there. The list does not check that again, and one empty offer would
 *  make the whole transaction fail. */
export async function stillThere(o: OpenOffer, r: Reserve): Promise<boolean> {
  if (o.door.kind !== "Blend") return true;
  const { value } = await read<{ collateral: Record<string, bigint>; supply: Record<string, bigint> }>(o.door.place, "get_positions", addr(o.seller));
  const shares = BigInt((o.door.collateral ? value.collateral : value.supply)[r.config.index] ?? 0n);
  return (shares * BigInt(r.data.b_rate)) / 10n ** 12n >= o.amount;
}

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const outHash = (o: OpenOffer) => hex(hash(openOfferToScVal(o).toXDR()));
interface Paid { hash: string; amount: bigint; price: bigint }
/** What the network still remembers, about a week, of the ways out of one saver. */
async function outHistory(wallet: string): Promise<{ paid: Paid[]; cancelled: Set<string> }> {
  const s = server(), { sequence: latest } = await s.getLatestLedger(), WINDOW = 9_000, who = addr(wallet).toXDR("base64");
  const filters = [{ type: "contract" as const, contractIds: [OUT.contract], topics: [["*", who, "*"], ["*", who]] }];
  const starts: number[] = [];
  for (let at = Math.max(1, latest - 120_000); at <= latest; at += WINDOW) starts.push(at);
  const pages = await Promise.all(starts.map((at) => s.getEvents({ startLedger: at, endLedger: Math.min(at + WINDOW, latest + 1), filters, limit: 1000 }).catch(() => null)));
  const paid: Paid[] = [], cancelled = new Set<string>();
  for (const e of pages.flatMap((p) => p?.events ?? [])) {
    const name = String(scValToNative(e.topic[0])), d = scValToNative(e.value) as { amount?: bigint; price?: bigint; offer?: Uint8Array };
    if (name === "let_out") paid.push({ hash: e.txHash, amount: BigInt(d.amount ?? 0), price: BigInt(d.price ?? 0) });
    else if (name === "cancelled" && d.offer) cancelled.add(hex(d.offer));
  }
  return { paid: paid.reverse(), cancelled };
}

export interface MyOut { signed: SignedOpenOffer; text: string; state: OutState; listed: boolean | null; tx?: string }
export interface MyOuts { outs: MyOut[]; savings: Deposit[]; cash: Record<string, bigint>; everywhere: boolean }
/** Every way out this wallet signed that can still be found, here or on the public list, and where each one stands.
 *  With `ask` off the wallet is never asked to sign in to the database. */
export async function readMyOuts(wallet: string, ask = true): Promise<MyOuts> {
  const pools = [POOL_A, POOL_B];
  const [kept, savings, cashes, rows, { sequence: ledger }] = await Promise.all([
    keptOuts(wallet, ask), savingsOf(wallet), Promise.all(pools.map((p) => tokenBalance(USDC, p))),
    BOARD ? Promise.all(pools.map((p) => readBoard(BOARD, p, USDC))).then((l) => l.flat()).catch(() => null) : null, server().getLatestLedger(),
  ]);
  const cash = Object.fromEntries(pools.map((p, i) => [p, cashes[i]]));
  const listed = rows?.filter((r) => r.offer.seller === wallet).map((r) => ({ ...r, text: encodeOpenOffers([r]) })) ?? null;
  const same = (a: OpenOffer, b: OpenOffer) => outHash(a) === outHash(b);
  const all = [...kept.list, ...(listed ?? []).filter((r) => !kept.list.some((k) => same(k.offer, r.offer)))];
  let past: ReturnType<typeof outHistory> | null = null; // read once, and only when an offer is used up
  const claimed = new Set<Paid>();
  const outs = await Promise.all(all.map(async (s): Promise<MyOut> => {
    const { offer: o } = s, on = listed ? listed.some((r) => same(r.offer, o)) : null;
    const where = { signed: { offer: o, auth: s.auth }, text: s.text, listed: on };
    try {
      const held = o.asset === USDC ? savings.find((d) => d.pool === o.door.place && o.door.kind === "Blend" && d.collateral === o.door.collateral)?.amount ?? 0n
        : (await depositsIn(o.door.place, wallet)).find((d) => d.asset === o.asset && o.door.kind === "Blend" && d.collateral === o.door.collateral)?.amount ?? 0n;
      const money = o.asset === USDC ? cash[o.door.place] ?? 0n : await tokenBalance(o.asset, o.door.place);
      const facts = { offer: o, pool: poolLabel(o.door.place), token: tokenName(o.asset), ledger, cash: money, held, drySince: null as number | null, price: null as bigint | null, used: null as "taken" | "cancelled" | "closed" | null };
      if (ledger <= o.end) {
        try { [facts.price, facts.drySince] = await Promise.all([readOpenPrice(OUT.contract, o), money < o.amount ? readDrySince(OUT.contract, o) : null]); }
        catch (e) { if ((e as Error).message !== WAY_OUT_ERRORS[3]) throw e; facts.used = "closed"; }
      }
      if (facts.used) {
        const h = await (past ??= outHistory(wallet).catch(() => ({ paid: [], cancelled: new Set<string>() })));
        if (h.cancelled.has(outHash(o))) return { ...where, state: outState({ ...facts, used: "cancelled" }) };
        const p = h.paid.find((x) => x.amount === o.amount && !claimed.has(x));
        if (p) { claimed.add(p); return { ...where, state: outState({ ...facts, used: "taken", paid: p.price }), tx: p.hash }; }
      }
      return { ...where, state: outState(facts) };
    } catch (e) { return { ...where, state: { kind: "unknown", badge: "Could not read", good: false, text: say(e) } }; }
  }));
  return { outs, savings, cash, everywhere: kept.everywhere };
}
/** The live way out that covers a deposit, if there is one. */
export const outFor = (m: MyOuts, d: Deposit): MyOut | undefined =>
  m.outs.find((x) => isLive(x.state.kind) && x.signed.offer.asset === d.asset && x.signed.offer.door.place === d.pool && x.signed.offer.door.kind === "Blend" && x.signed.offer.door.collateral === d.collateral && covers(x.signed.offer.amount, d.amount));
