// The rules behind the way out screens, with no network and no React: what a signed offer means today, in words, and
// which waiting savers fit a repayment. Tested in tests/way-out-state.test.ts.
import type { OpenOffer } from "../../../sdk/way-out";

/** Ledgers close about every 5 seconds. */
export const DAY = 17_280;
/** What a saver can choose. The network can remember a used offer for about 180 days, so an offer ends before that. */
export const GIVE_UP: [string, number][] = [["1%", 100], ["2%", 200]];
/** How long the discount takes to reach that. Real dry spells lasted from seconds to hours: docs/evidence-dry-pools.md. */
export const GROWS: [string, number][] = [["1 hour", DAY / 24], ["6 hours", DAY / 4], ["1 day", DAY], ["1 week", 7 * DAY]];
export const OPEN_FOR: [string, number][] = [["30 days", 30 * DAY], ["90 days", 90 * DAY], ["170 days", 170 * DAY]];
/** The most offers one repayment takes along. */
export const MOST_OFFERS = 10;

type Terms = Pick<OpenOffer, "amount" | "maxDiscountBps">;
/** The least the saver can get. The discount is rounded down, as the contract does. */
export const leastPrice = (o: Terms): bigint => o.amount - (o.amount * BigInt(o.maxDiscountBps)) / 10_000n;

/** 7 decimals to text with cents, never rounded up. */
export function money(v: bigint): string {
  if (v > 0n && v < 100_000n) return "less than 0.01";
  const cents = v / 100_000n, part = (cents % 100n).toString().padStart(2, "0");
  return (cents / 100n).toLocaleString("en-US") + (part === "00" ? "" : `.${part}`);
}
export function span(ledgers: number): string {
  const m = Math.max(1, Math.round((ledgers * 5) / 60)), say = (n: number, unit: string) => `about ${n} ${unit}${n === 1 ? "" : "s"}`;
  return m < 60 ? say(m, "minute") : m < 2880 ? say(Math.round(m / 60), "hour") : say(Math.round(m / 1440), "day");
}

/** `unmarked`: the pool cannot pay, and nobody has told the contract. `short`: less is saved there than was signed. */
export type OutKind = "ready" | "dry" | "unmarked" | "short" | "taken" | "cancelled" | "closed" | "ended" | "unknown";
export interface OutFacts {
  offer: Terms & Pick<OpenOffer, "end">;
  pool: string; // its name
  token: string;
  ledger: number;
  cash: bigint; // what the pool can pay out now
  held: bigint; // what the saver has in that place now
  drySince: number | null; // the ledger the contract remembers, if it was told
  price: bigint | null; // what the contract pays the saver now, null when it gives no price
  used: "taken" | "cancelled" | "closed" | null; // `closed`: one of the two, and the network no longer says which
  paid?: bigint;
}
export interface OutState { kind: OutKind; badge: string; good: boolean; text: string }

export function outState(f: OutFacts): OutState {
  const { offer: o, pool, token } = f, usd = (v: bigint) => `${money(v)} ${token}`;
  const never = `never less than ${money(leastPrice(o))}`;
  if (f.used === "taken") return { kind: "taken", badge: "Taken", good: true, text: `You were paid${f.paid === undefined ? "" : ` ${usd(f.paid)}`}. This way out is used up.` };
  if (f.used === "cancelled") return { kind: "cancelled", badge: "Cancelled", good: false, text: "You cancelled it. Nobody can take it." };
  if (f.used === "closed") return { kind: "closed", badge: "Taken or cancelled", good: false, text: "Nobody can take it any more. Your wallet's history shows whether you were paid." };
  if (f.ledger > o.end) return { kind: "ended", badge: "Ended", good: false, text: "Its time ran out, so nobody can take it any more. If you still have savings there, sign a new one." };
  if (f.held < o.amount) return { kind: "short", badge: "Savings moved", good: false, text: `You now have ${usd(f.held)} there, less than you signed for, so nobody can take it. It would work again if you save there again, so cancel it if you do not want that.` };
  const left = `Open for ${span(o.end - f.ledger)} more.`;
  if (f.cash >= o.amount) return { kind: "ready", badge: "Ready", good: true, text: `${pool} can pay you today, so you give up nothing. ${left}` };
  if (f.drySince === null) return { kind: "unmarked", badge: "Pool is dry", good: false, text: `${pool} can pay only ${money(f.cash)} of your ${usd(o.amount)} now. The contract has not been told, so the discount has not started and nobody gains by taking this yet.` };
  const now = f.price === null ? "" : `You would get ${usd(f.price)} now, ${never}. `;
  return { kind: "dry", badge: "Waiting for a borrower", good: true, text: `${pool} has been dry for ${span(f.ledger - f.drySince)}. ${now || `You get ${never}. `}You are paid when a borrower or a new saver takes it. ${left}` };
}

/** Whether a signed amount still covers the savings. Interest keeps arriving after signing, so a little under is fine:
 *  what is over the signed amount stays in the pool. */
export const covers = (signed: bigint, saved: bigint): boolean => saved > 0n && signed * 100n >= saved * 95n;
/** Offers that can be used today or as soon as the pool is dry. */
export const isLive = (k: OutKind): boolean => k === "ready" || k === "dry" || k === "unmarked";

export interface Priced { amount: bigint; price: bigint }
const gain = (p: Priced) => p.amount - p.price;
/** Savers who wait: their price is below the amount, which happens only after the contract was told that the pool is dry. */
export const waiting = <T extends Priced>(list: T[]): T[] => list.filter((p) => gain(p) > 0n);
export const gainOf = (list: Priced[]): bigint => list.reduce((s, p) => s + gain(p), 0n);

/** The savers a payment lets out: best discount first, and the larger one when two are equal, skipping those that do not
 *  fit. `least` says what a borrower has to bring for exits of that size. */
export function pickOffers<T extends Priced>(list: T[], pay: bigint, least: (exits: bigint) => bigint = (x) => x, most = MOST_OFFERS): T[] {
  const best = waiting(list).sort((a, b) => {
    const d = gain(b) * a.amount - gain(a) * b.amount;
    return d > 0n ? 1 : d < 0n ? -1 : a.amount < b.amount ? 1 : a.amount > b.amount ? -1 : 0;
  });
  const out: T[] = [];
  let exits = 0n;
  for (const p of best) {
    if (out.length === most) break;
    if (least(exits + p.amount) > pay) continue;
    out.push(p); exits += p.amount;
  }
  return out;
}
export const saversWord = (n: number, is = false): string => (n === 1 ? `1 saver${is ? " is" : ""}` : `${n} savers${is ? " are" : ""}`);
