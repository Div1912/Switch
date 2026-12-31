// OfferBoard (contracts/offer-board): the public list of open WayOut offers of a pool. A saver posts the offer they signed,
// and a borrower finds it without a link. The board cannot check a signature, so every row is checked here.
import { xdr } from "@stellar/stellar-sdk";
import { addr, read } from "./positions";
import { tokenBalance } from "./credit";
import { WAY_OUT_ERRORS, checkOpenOffer, markOffers, openOfferToScVal, readDrySince, type OpenOffer, type SignedOpenOffer } from "./way-out";
import { executeCall, type Pending, type Receipt, type Signer, type Status } from "./tx";

/** The board, and the WayOut with its till that the offers are signed for. */
export interface Board { board: string; contract: string; till: string }

export const OFFER_BOARD_ERRORS: Record<number, string> = {
  21: "the signature of this offer is missing or too long", 22: "this offer is not open now, or was taken or cancelled",
  23: "you have less saved here than the offer says", 24: "the board does not know this vault",
  25: "the board is full, and every offer on it is as large as this one or larger", 26: "this offer is not on the board",
  27: "this offer can still be taken, so only its seller can take it down",
};
/** WayOut's own refusal comes first in the log, and then the board's number is shown without its text. */
const explain = (e: Error): never => {
  throw new Error(e.message.replace(/contract error #(\d+)/, (all, n) => OFFER_BOARD_ERRORS[Number(n)] ?? all));
};
const call = (c: Board, fn: string, args: xdr.ScVal[], seller: string, sign: Signer, onStatus?: (s: Status) => void, onSubmitted?: (p: Pending) => void): Promise<Receipt> =>
  executeCall(c.board, fn, args, seller, sign, onStatus, onSubmitted, undefined, { ...WAY_OUT_ERRORS, ...OFFER_BOARD_ERRORS }).catch(explain);

/** What `post` is called with. Throws when the signature is not for this offer, since nobody would see such a row. */
export function postArgs(c: Board, s: SignedOpenOffer): xdr.ScVal[] {
  const { offer, auth } = checkOpenOffer(c, s.offer, s.auth);
  return [openOfferToScVal(offer), xdr.ScVal.scvBytes(auth.toXdr())];
}

/** The saver shows a signed offer to everyone. It replaces the one they had for the same pool and asset. */
export const postOffer = async (c: Board, s: SignedOpenOffer, sign: Signer, onStatus?: (s: Status) => void, onSubmitted?: (p: Pending) => void): Promise<Receipt> =>
  call(c, "post", postArgs(c, s), s.offer.seller, sign, onStatus, onSubmitted);

/** The saver takes the row down. The offer stays valid for who has it: `cancelOpenOffer` stops it. */
export const removeOffer = (c: Board, o: OpenOffer, sign: Signer, onStatus?: (s: Status) => void, onSubmitted?: (p: Pending) => void): Promise<Receipt> =>
  call(c, "remove", [openOfferToScVal(o)], o.seller, sign, onStatus, onSubmitted);

/** A row as the contract returns it. */
export interface BoardRow {
  offer: { seller: string; door: [string, string, boolean?]; asset: string; amount: bigint; start: number; end: number; rise: number; max_discount_bps: number; id: bigint };
  signature: Uint8Array;
}
/** The signed offer of a row, or null when its signature is broken or for something else than the row shows. */
export function fromRow(c: Board, { offer: r, signature }: BoardRow): SignedOpenOffer | null {
  try {
    const [kind, place, collateral] = r.door;
    const door = kind === "Blend" ? { kind, place, collateral: collateral! } as const : { kind: "FeeVault", place } as const;
    const offer = { seller: r.seller, door, asset: r.asset, amount: r.amount, start: r.start, end: r.end, rise: r.rise, maxDiscountBps: r.max_discount_bps, id: r.id };
    return checkOpenOffer(c, offer, xdr.SorobanAuthorizationEntry.fromXdr(signature));
  } catch { return null; }
}

/** The contract gives up to 16 rows a page. With vaults among them that can need more memory than one call may use. */
const PAGE = 8;
type Page = { rows: BoardRow[]; next?: number | null };

/** Every offer of a pool that can be taken now and whose signature part fits it, oldest first. Whether a signature is
 *  genuine, and whether the savings are still there, shows when the transaction is simulated. */
export async function readBoard(c: Board, pool: string, asset: string, ask: typeof read = read): Promise<SignedOpenOffer[]> {
  const rows = new Map<string, BoardRow>(); // a saver who posts again between two pages comes twice: the later one counts
  for (let from: number | null | undefined = 0; from != null;) {
    const page: Page = (await ask<Page>(c.board, "list", addr(pool), addr(asset), xdr.ScVal.scvU32(from), xdr.ScVal.scvU32(PAGE))).value;
    for (const row of page.rows) rows.set(row.offer.seller, row);
    from = page.next;
  }
  return [...rows.values()].map((row) => fromRow(c, row)).filter((s) => s !== null);
}

/** Offers whose dry mark is behind the facts: the pool cannot pay and nobody has said so, or it can pay again. */
export const outOfDate = (list: { offer: OpenOffer; drySince: number | null }[], cash: bigint): OpenOffer[] =>
  list.filter(({ offer, drySince }) => (cash < offer.amount) === (drySince === null)).map((x) => x.offer);

/** Upkeep for savers who are away: tells WayOut which listed offers the pools cannot pay now, and which they can pay
 *  again. Anyone may do it. Sends nothing when the marks are right. Only offers in the pool itself, not through vaults. */
export async function tellWayOut(c: Board, pools: string[], asset: string, payer: string, sign: Signer): Promise<Receipt[]> {
  const done: Receipt[] = [];
  for (const pool of pools) {
    const [rows, cash] = await Promise.all([readBoard(c, pool, asset), tokenBalance(asset, pool)]);
    const here = rows.map((s) => s.offer).filter((o) => o.door.kind === "Blend" && o.door.place === pool);
    const old = outOfDate(await Promise.all(here.map(async (offer) => ({ offer, drySince: await readDrySince(c.contract, offer) }))), cash);
    for (let i = 0; i < old.length; i += 15) done.push(await markOffers(c.contract, old.slice(i, i + 15), payer, sign));
  }
  return done;
}
