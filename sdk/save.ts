// Save, and pay the savers who want to leave (contracts/save-desk). A wallet or savings app calls three things:
// `openOffers` reads the public list, `planSave` picks the cheapest offers that fit an amount, and `saveWith` sends one
// transaction that takes them and puts the rest into the pool as an ordinary deposit. With no offers it is just a deposit.
import { Address, Operation, xdr } from "@stellar/stellar-sdk";
import { addr, read } from "./positions";
import { REQUEST, blendRequests } from "./credit";
import { SEAT_ERRORS, decodeOffer, depositsIn, encodeOffer, invocation, offerToScVal, readQuote, scValI128, type SignedOffer } from "./seat";
import { executeCall, executeOp, prepareOp, type Receipt, type Signer, type Status } from "./tx";

export interface SaveDeploy { seatSwap: { contract: string }; saveDesk: { contract: string } }
export interface OpenOffer { signed: SignedOffer; price: bigint }
export interface SavePlan {
  amount: bigint; // what the buyer will have saved
  paid: bigint; // the most it costs. The price only falls from here
  gain: bigint;
  fromOffers: bigint; // the part that comes from savers who are leaving
  rest: bigint; // the part that goes into the pool as usual
  take: OpenOffer[];
}

export const SAVE_ERRORS: Record<number, string> = {
  ...SEAT_ERRORS, 21: "the amount must be above zero", 22: "an offer is for other savings", 23: "the offers add up to more than the amount",
  24: "this offer cannot be posted: it has ended, or it runs for too long",
};
/** An offer has to stay open for a moment, so that the deposit lands before it ends. */
const LANDING_LEDGERS = 12;
const MAX_PAGES = 5;

/** Shows a signed offer to everyone until it ends. Costs a small network fee. */
export const postOffer = (d: SaveDeploy, s: SignedOffer, sender: string, sign: Signer): Promise<Receipt> =>
  executeCall(d.saveDesk.contract, "post", [addr(s.offer.door.place), xdr.ScVal.scvBytes(new TextEncoder().encode(encodeOffer(s)) as Buffer), xdr.ScVal.scvU32(s.offer.end)],
    sender, sign, undefined, undefined, undefined, SAVE_ERRORS);

/** The posts that are offers for these savings and open now. Anyone can post anything, so everything else is dropped. */
export function readPosts(seat: string, posts: string[], place: string, asset: string, ledger: number): SignedOffer[] {
  const found = new Map<string, SignedOffer>();
  for (const text of posts) {
    try {
      const s = decodeOffer(seat, text), o = s.offer;
      if (o.door.kind !== "Blend" || o.door.place !== place || o.asset !== asset || o.amount <= 0n) continue;
      if (ledger < o.start || ledger + LANDING_LEDGERS > o.end) continue;
      found.set(JSON.stringify([o.seller, o.id.toString(), o.amount.toString(), o.start]), s);
    } catch { /* not an offer */ }
  }
  return [...found.values()];
}

/** Every offer on the public list that can be taken now, with its price from the contract. */
export async function openOffers(d: SaveDeploy, place: string, asset: string): Promise<OpenOffer[]> {
  const texts: string[] = [];
  let before = 0xffffffff, ledger = 0;
  for (let i = 0; i < MAX_PAGES && before > 0; i++) {
    const { value: [page, next], ledger: at } = await read<[Uint8Array[], number]>(d.saveDesk.contract, "posts", addr(place), xdr.ScVal.scvU32(before));
    texts.push(...page.map((b) => new TextDecoder().decode(b)));
    before = next; ledger = at;
  }
  const seat = d.seatSwap.contract;
  const checked = await Promise.all(readPosts(seat, texts, place, asset, ledger).map(async (signed) => {
    const o = signed.offer, collateral = o.door.kind === "Blend" && o.door.collateral;
    // Fails when the offer was taken or cancelled. A seller may also have spent the savings since.
    const [q, held] = await Promise.all([readQuote(seat, o).catch(() => null), depositsIn(place, o.seller).catch(() => [])]);
    const enough = held.some((h) => h.asset === asset && h.collateral === collateral && h.amount >= o.amount);
    return q && enough ? { signed, price: q.price } : null;
  }));
  return checked.filter((x) => x !== null);
}

/** Picks the biggest discounts first, whole offers only, and never more than the amount. */
export function planSave(open: OpenOffer[], amount: bigint, me?: string, most = 5): SavePlan {
  const value = (x: OpenOffer) => x.signed.offer.amount;
  const cheapest = open
    .filter((x) => x.price > 0n && x.price <= value(x) && x.signed.offer.seller !== me)
    .sort((a, b) => { const [l, r] = [a.price * value(b), b.price * value(a)]; return l < r ? -1 : l > r ? 1 : value(b) > value(a) ? 1 : -1; });
  const take: OpenOffer[] = [];
  let rest = amount, paid = 0n;
  for (const x of cheapest) {
    if (take.length === most || value(x) > rest) continue;
    take.push(x); rest -= value(x); paid += x.price;
  }
  return { amount, paid: paid + rest, gain: amount - paid - rest, fromOffers: amount - rest, rest, take };
}

/** The one call: take the offers, deposit the rest. The buyer's approval names every step and does not depend on the price. */
export function saveCall(d: SaveDeploy, buyer: string, place: string, asset: string, plan: SavePlan): { func: xdr.HostFunction; auth: xdr.SorobanAuthorizationEntry[] } {
  const [seat, desk, me] = [d.seatSwap.contract, d.saveDesk.contract, addr(buyer)];
  const deposit = (amount: bigint) => invocation(place, "submit", [me, me, me, blendRequests([{ type: REQUEST.Supply, asset, amount }])],
    [invocation(asset, "transfer", [me, addr(place), scValI128(amount)])]);
  const offers = plan.take.map((x) => x.signed.offer);
  const args = [me, xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Pool"), addr(place)]), addr(asset), scValI128(plan.amount), xdr.ScVal.scvVec(offers.map(offerToScVal))];
  const mine = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
    rootInvocation: invocation(desk, "save", args, [
      ...offers.map((o) => invocation(seat, "take", [offerToScVal(o), me, scValI128(o.amount)], [deposit(o.amount)])),
      ...(plan.rest > 0n ? [deposit(plan.rest)] : []),
    ]),
  });
  const func = xdr.HostFunction.hostFunctionTypeInvokeContract(new xdr.InvokeContractArgs({ contractAddress: new Address(desk).toScAddress(), functionName: "save", args }));
  return { func, auth: [...plan.take.map((x) => x.signed.auth), mine] };
}

/** Tries the plan without sending it. Offers that do not work, such as one with a false signature, are left out. */
export async function checkPlan(d: SaveDeploy, buyer: string, place: string, asset: string, plan: SavePlan): Promise<SavePlan> {
  const attempt = (p: SavePlan) => prepareOp(Operation.invokeHostFunction(saveCall(d, buyer, place, asset, p)), buyer, d.saveDesk.contract, SAVE_ERRORS);
  try { await attempt(plan); return plan; } catch (e) { if (!plan.take.length) throw e; }
  const good = await Promise.all(plan.take.map((x) => attempt(planSave([x], x.signed.offer.amount)).then(() => true, () => false)));
  const next = planSave(plan.take.filter((_, i) => good[i]), plan.amount);
  await attempt(next); // says why when even this cannot work, for example when the wallet is short of money
  return next;
}

export const saveWith = (d: SaveDeploy, buyer: string, place: string, asset: string, plan: SavePlan, sign: Signer, onStatus?: (s: Status) => void): Promise<Receipt> =>
  executeOp(Operation.invokeHostFunction(saveCall(d, buyer, place, asset, plan)), buyer, sign, onStatus, undefined, undefined, SAVE_ERRORS, d.saveDesk.contract);
