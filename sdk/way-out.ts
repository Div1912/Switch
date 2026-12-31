// WayOut (contracts/way-out): savers and borrowers of a pool with no cash let each other out, in one transaction.
// A saver signs one open offer that names nobody. A borrower who takes their loan to another pool takes offers along: the
// new pool's money pays the old loan back and leaves as the savers' withdrawals. The same offer can be taken by a
// borrower who pays back, or by a new saver. There is no discount until someone marks the offer in a dry pool; from then
// on it grows, and it is gone when the pool has the cash again.
import { Account, Address, BASE_FEE, Operation, StrKey, TransactionBuilder, authorizeEntry, nativeToScVal, rpc, xdr, type Keypair, type SigningCallback } from "@stellar/stellar-sdk";
import { NET, addr, read, server, type Reserve } from "./positions";
import { REQUEST, blendRequests, healthOf, projectLines, type Health, type Market, type PricedLine } from "./credit";
import { authSigner, b64url, invocation, scValI128, unb64url } from "./seat";
import { executeCall, executeOp, explainError, prepareOp, submitWithWallet, type Pending, type Receipt, type Signer, type Status } from "./tx";

/** Where the saver's money is: in a pool, as collateral or not, or in a Blend fee vault over a pool. */
export type OutDoor = { kind: "Blend"; place: string; collateral: boolean } | { kind: "FeeVault"; place: string };
export interface OpenOffer {
  seller: string;
  door: OutDoor;
  asset: string;
  amount: bigint;
  start: number; // first and last ledger the offer can be taken in
  end: number;
  rise: number; // ledgers from the mark until the full discount, at least 1
  maxDiscountBps: number;
  id: bigint;
}
export interface SignedOpenOffer { offer: OpenOffer; auth: xdr.SorobanAuthorizationEntry }
export interface LoanMove { from: string; to: string; repay: bigint; collateral: string; withdraw: bigint; deposit: bigint }
/** Where the taker's money comes from: another pool, their own wallet to pay a loan back, or their own wallet to save. */
export type How = { kind: "Move"; move: LoanMove } | { kind: "Repay"; pool: string; amount: bigint } | { kind: "Save" };

export const WAY_OUT_ERRORS: Record<number, string> = {
  1: "an offer makes no sense: check its amount, place, dates and discount", 2: "an offer is not open now",
  3: "an offer was already taken or cancelled", 4: "the discounts add up to less than you asked for",
  5: "the pools or amounts of this move make no sense",
};

const sym = (s: string) => xdr.ScVal.scvSymbol(s), u32 = (n: number) => xdr.ScVal.scvU32(n);
/** A struct as Soroban wants it: a map with its keys in order. */
const struct = (o: Record<string, xdr.ScVal>) => xdr.ScVal.scvMap(Object.keys(o).sort().map((k) => new xdr.ScMapEntry({ key: sym(k), val: o[k] })));

export const openOfferToScVal = (o: OpenOffer): xdr.ScVal => struct({
  seller: addr(o.seller), asset: addr(o.asset), amount: scValI128(o.amount), start: u32(o.start), end: u32(o.end), rise: u32(o.rise),
  max_discount_bps: u32(o.maxDiscountBps), id: nativeToScVal(o.id, { type: "u64" }),
  door: xdr.ScVal.scvVec([sym(o.door.kind), addr(o.door.place), ...(o.door.kind === "Blend" ? [xdr.ScVal.scvBool(o.door.collateral)] : [])]),
});

export function howToScVal(h: How): xdr.ScVal {
  if (h.kind === "Save") return xdr.ScVal.scvVec([sym("Save")]);
  if (h.kind === "Repay") return xdr.ScVal.scvVec([sym("Repay"), addr(h.pool), scValI128(h.amount)]);
  const m = h.move;
  return xdr.ScVal.scvVec([sym("Move"), struct({
    from: addr(m.from), to: addr(m.to), repay: scValI128(m.repay), collateral: addr(m.collateral), withdraw: scValI128(m.withdraw), deposit: scValI128(m.deposit),
  })]);
}

/** What the saver gets at a ledger while the pool cannot pay them, by the contract's own integer math. `drySince` is the
 *  offer's mark, null when it has none. While the pool has the cash the price is the whole amount, mark or not. */
export function openPriceAt(o: OpenOffer, ledger: number, drySince: number | null): bigint {
  const risen = drySince === null ? 0 : Math.min(Math.max(ledger - drySince, 0), o.rise);
  return o.amount - (o.amount * BigInt(o.maxDiscountBps) * BigInt(risen)) / BigInt(o.rise) / 10_000n;
}

/** What the saver would get now, from the contract. Throws with the reason when the offer cannot be taken. */
export async function readOpenPrice(wayOut: string, o: OpenOffer): Promise<bigint> {
  try { return BigInt((await read<bigint>(wayOut, "price", openOfferToScVal(o))).value); }
  catch (e) { throw new Error(explainError((e as Error).message, WAY_OUT_ERRORS)); }
}

/** The ledger in which someone showed that the pool cannot pay this offer, or null. */
export const readDrySince = async (wayOut: string, o: OpenOffer): Promise<number | null> =>
  (await read<number | null | undefined>(wayOut, "dry_since", openOfferToScVal(o))).value ?? null;

/** Everything the saver's signature allows: this offer, and only these calls on their savings. */
export function openOfferInvocation(c: { contract: string; till: string }, o: OpenOffer): xdr.SorobanAuthorizedInvocation {
  const [seller, till, place] = [addr(o.seller), addr(c.till), o.door.place];
  const calls = o.door.kind === "Blend"
    ? [invocation(place, "submit", [seller, seller, till, blendRequests([{ type: o.door.collateral ? REQUEST.WithdrawCollateral : REQUEST.Withdraw, asset: o.asset, amount: o.amount }])])]
    : [invocation(place, "withdraw", [seller, scValI128(o.amount)]), invocation(o.asset, "transfer", [seller, till, scValI128(o.amount)])];
  return invocation(c.contract, "take", [openOfferToScVal(o)], calls);
}

/** The authorization a saver has to sign. A passkey wallet signs it in the app. */
export function unsignedOpenOffer(c: { contract: string; till: string }, offer: OpenOffer): xdr.SorobanAuthorizationEntry {
  return new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(new xdr.SorobanAddressCredentials({
      address: new Address(offer.seller).toScAddress(), nonce: new DataView(crypto.getRandomValues(new Uint8Array(8)).buffer).getBigInt64(0),
      signatureExpirationLedger: 0, signature: xdr.ScVal.scvVoid(),
    })),
    rootInvocation: openOfferInvocation(c, offer),
  });
}

/** The saver signs. Nothing is sent and nothing is paid; the signature stops working after the offer's last ledger. */
export async function signOpenOffer(c: { contract: string; till: string }, offer: OpenOffer, signer: Keypair | SigningCallback): Promise<SignedOpenOffer> {
  return { offer, auth: await authorizeEntry(unsignedOpenOffer(c, offer), signer, offer.end + 1, NET.passphrase) };
}

/** Signed offers as text for a link. Several offers in one link are taken together. */
export const encodeOpenOffers = (list: SignedOpenOffer[]): string =>
  list.map((s) => b64url(JSON.stringify([s.offer, s.auth.toXdr("base64")], (_k, v) => (typeof v === "bigint" ? v.toString() : v)))).join(".");
/** An offer with the saver's authorization next to it. Throws unless that part names this seller and covers exactly this offer. */
export function checkOpenOffer(c: { contract: string; till: string }, offer: OpenOffer, auth: xdr.SorobanAuthorizationEntry): SignedOpenOffer {
  if (authSigner(auth) !== offer.seller || !auth.rootInvocation.equals(openOfferInvocation(c, offer))) throw new Error("the signature is not for this offer");
  return { offer, auth };
}
/** Reads shared offers. Throws unless each signature part is for exactly the offer shown. */
export function decodeOpenOffers(c: { contract: string; till: string }, text: string): SignedOpenOffer[] {
  try {
    return [...new Set(text.split("."))].map((one) => {
      const [o, auth] = JSON.parse(unb64url(one)) as [Record<"amount" | "id", string> & Omit<OpenOffer, "amount" | "id">, string];
      return checkOpenOffer(c, { ...o, amount: BigInt(o.amount), id: BigInt(o.id) }, xdr.SorobanAuthorizationEntry.fromXdr(auth, "base64"));
    });
  } catch { throw new Error("This offer link is broken or was changed."); }
}

/** The least a borrower has to bring for these exits. In a pool lent out to the last cent borrowers owe a little more than
 *  savers are owed, and Blend lets nobody out until that gap is paid. The margin covers interest until the transaction lands. */
export function leastRepay(r: Reserve, exits: bigint): bigint {
  const saved = BigInt(r.data.b_supply) * BigInt(r.data.b_rate) / 10n ** 12n, owed = BigInt(r.data.d_supply) * BigInt(r.data.d_rate) / 10n ** 12n;
  const margin = owed / 100_000n + 10n, gap = owed + margin - saved;
  return exits + (gap > 0n ? gap : 0n);
}

export interface Loan { debt: bigint; collateral: { asset: string; amount: bigint }[] }
export interface Ways { move?: LoanMove; repay?: bigint; save?: bigint; why: { move?: string; repay?: string; save?: string } }
/** Which ways a taker has to let `exits` out of `from`, and for the others the reason they are closed. */
export function waysToTake(i: { exits: bigint; asset: string; from: string; to: string; reserve: Reserve; loan: Loan; balance: bigint; frozen: boolean }): Ways {
  const least = leastRepay(i.reserve, i.exits), whole = i.loan.debt + i.loan.debt / 100_000n + 10n; // a little over the debt; what is too much comes back
  const w: Ways = { why: {} };
  const small = i.loan.debt === 0n ? "You have no loan in this pool." : least > whole ? "Your loan here is smaller than these savings." : "";
  if (small) w.why.move = w.why.repay = small;
  else {
    const [backing] = i.loan.collateral;
    if (i.loan.collateral.length !== 1 || backing.asset === i.asset) w.why.move = "Only a loan with one other token behind it can move here.";
    else w.move = { from: i.from, to: i.to, repay: whole, collateral: backing.asset, withdraw: backing.amount, deposit: backing.amount };
    if (i.balance < least) w.why.repay = "You do not have enough in your wallet."; else w.repay = least;
  }
  if (i.frozen) w.why.save = "The pool takes no new savings now.";
  else if (i.balance < i.exits) w.why.save = "You do not have enough in your wallet."; else w.save = i.exits;
  return w;
}

/** A borrower's loan now and after they let savers out: on the old pool, and after a move on the new one too, where
 *  `there` is what the borrower already has in it and its market for the moved pair. `hf` is null without a loan.
 *  An estimate: every line needs a price. */
export function healthAfter(i: { lines: PricedLine[]; asset: string; how: How; there?: { lines: PricedLine[]; market: Market } }): { before: Health; after: Health; there?: Health } {
  const move = i.how.kind === "Move" ? i.how.move : null, paid = move?.repay ?? (i.how.kind === "Repay" ? i.how.amount : 0n);
  const less = (have: bigint, take: bigint) => (have > take ? have - take : 0n); // Blend hands back what is over the debt
  const left = i.lines.map((l) => ({
    ...l, debt: l.asset === i.asset ? less(l.debt, paid) : l.debt, collateral: l.asset === move?.collateral ? less(l.collateral, move.withdraw) : l.collateral,
  }));
  const there = move && i.there ? { there: healthOf(projectLines(i.there.lines, i.there.market, move.deposit, move.repay)) } : {};
  return { before: healthOf(i.lines), after: healthOf(left), ...there };
}

/** What the account that sends the transaction allows. */
const bySource = (rootInvocation: xdr.SorobanAuthorizedInvocation) =>
  new xdr.SorobanAuthorizationEntry({ credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(), rootInvocation });

/** Shows the contract which offers their pools cannot pay now, so that their discounts start, and which they can pay again,
 *  so that these are gone. Anyone can send it. It passes over offers that are not open. About 15 fit in one transaction. */
export async function markOffers(
  contract: string, offers: OpenOffer[], source: string, sign: Signer,
  onStatus: (s: Status) => void = () => {}, onSubmitted: (p: Pending) => void = () => {},
): Promise<Receipt> {
  const args = [xdr.ScVal.scvVec(offers.map(openOfferToScVal))], func = callFunc(contract, "mark", args);
  // An offer can name any vault or token, and `mark` calls it. With an approval that covers `mark` alone, a false one
  // cannot add a payment for the sender to sign.
  const op = Operation.invokeHostFunction({ func, auth: [bySource(invocation(contract, "mark", args))] });
  return executeOp(op, source, sign, onStatus, onSubmitted, undefined, WAY_OUT_ERRORS, contract);
}

const takeArgs = (offers: OpenOffer[], taker: string, how: How, minGain: bigint) =>
  [xdr.ScVal.scvVec(offers.map(openOfferToScVal)), addr(taker), howToScVal(how), scValI128(minGain)];
const callFunc = (contract: string, functionName: string, args: xdr.ScVal[]) =>
  xdr.HostFunction.hostFunctionTypeInvokeContract(new xdr.InvokeContractArgs({ contractAddress: new Address(contract).toScAddress(), functionName, args }));
const takeFunc = (contract: string, args: xdr.ScVal[]) => callFunc(contract, "take", args);

/** Take offers together, all or none. The taker gains at least `minGain`, the sum of the discounts. */
export async function takeOpenOffers(
  contract: string, signed: SignedOpenOffer[], taker: string, how: How, minGain: bigint, sign: Signer,
  onStatus: (s: Status) => void = () => {}, onSubmitted: (p: Pending) => void = () => {},
): Promise<Receipt> {
  const func = takeFunc(contract, takeArgs(signed.map((s) => s.offer), taker, how, minGain)), savers = signed.map((s) => s.auth);
  // First ask the network which calls the taker has to approve, then put the savers' signatures next to them.
  onStatus("simulating");
  const { entries, ledger } = await prepareOp(Operation.invokeHostFunction({ func, auth: [] }), taker, contract, WAY_OUT_ERRORS);
  if (StrKey.isValidContract(taker)) { // a passkey wallet: it signs its own entry, and the fee payer sends them all
    onStatus("signing");
    return submitWithWallet(func, [...savers, ...entries.filter((e) => authSigner(e) === taker)], ledger, onStatus, onSubmitted, WAY_OUT_ERRORS, contract);
  }
  const mine = entries.filter((e) => e.credentials.type === "sorobanCredentialsSourceAccount");
  return executeOp(Operation.invokeHostFunction({ func, auth: [...savers, ...mine] }), taker, sign, onStatus, onSubmitted, undefined, WAY_OUT_ERRORS, contract);
}

/** The offers that this taker could take one by one, so that one bad offer does not stop the others. Sends nothing. For a
 *  passkey wallet the savers' signatures are not tried here, because its own is still missing then. */
export async function takeable(contract: string, signed: SignedOpenOffer[], taker: string, how: How): Promise<SignedOpenOffer[]> {
  const ok = await Promise.all(signed.map(async (s) => {
    const args = takeArgs([s.offer], taker, how, 0n), func = takeFunc(contract, args);
    if (StrKey.isValidContract(taker)) return prepareOp(Operation.invokeHostFunction({ func, auth: [] }), taker, contract).then(() => true, () => false);
    const { entries } = await prepareOp(Operation.invokeHostFunction({ func, auth: [] }), taker, contract).catch(() => ({ entries: [] }));
    const mine = entries.filter((e) => e.credentials.type === "sorobanCredentialsSourceAccount");
    return !!mine.length && prepareOp(Operation.invokeHostFunction({ func, auth: [s.auth, ...mine] }), taker, contract).then(() => true, () => false);
  }));
  return signed.filter((_, i) => ok[i]);
}

/** What the network says when someone uses a taken offer again. Only asks, sends nothing. Null when it could work. */
export async function takenAgainRefused(contract: string, o: OpenOffer, taker: string): Promise<string | null> {
  const func = takeFunc(contract, takeArgs([o], taker, { kind: "Save" }, 0n));
  return prepareOp(Operation.invokeHostFunction({ func, auth: [] }), taker, contract, WAY_OUT_ERRORS).then(() => null, (e) => (e as Error).message.replace("simulation failed: ", ""));
}

/** What the network says when a taker changes an offer and keeps the saver's signature. Only asks, sends nothing. True when
 *  the signature was refused; null when the network gave some other answer. */
export async function changedOpenOfferRefused(contract: string, s: SignedOpenOffer, changed: OpenOffer, taker: string): Promise<true | null> {
  const args = takeArgs([changed], taker, { kind: "Save" }, 0n);
  const mine = bySource(invocation(contract, "take", args));
  const tx = new TransactionBuilder(new Account(taker, "0"), { fee: BASE_FEE, networkPassphrase: NET.passphrase })
    .addOperation(Operation.invokeHostFunction({ func: takeFunc(contract, args), auth: [s.auth, mine] })).setTimeout(30).build();
  const sim = await server().simulateTransaction(tx);
  return rpc.Api.isSimulationError(sim) && /Error\(Auth, /.test(sim.error) ? true : null;
}

/** The saver takes back an offer they shared. It can then never be taken. */
export const cancelOpenOffer = (contract: string, o: OpenOffer, sign: Signer): Promise<Receipt> =>
  executeCall(contract, "cancel", [openOfferToScVal(o)], o.seller, sign, undefined, undefined, undefined, WAY_OUT_ERRORS);
