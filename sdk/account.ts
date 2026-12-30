// One view of all the credit a wallet runs: its own loans in each pool, and the vaults behind its credit lines, private
// cards and salaries. Every part has its own XLM and its own Blend loan. Nothing here moves collateral between parts.
import { effectiveBorrowable, type PoolRoom } from "./blend";
import { DEFAULT_STRESS, quotePay, type Market, type Risk } from "./credit";

export type PartKind = "loan" | "backed" | "lines" | "cards" | "salaries";
export interface Part {
  kind: PartKind; pool: string; holder: string; // the wallet or the vault that owes
  locked: bigint; owed: bigint; // XLM and USDC, 7 decimals
  safe: bigint; // USDC it can still borrow and stay healthy after a 20% price drop, within what the pool can lend
  hf: bigint | null; stressed: bigint | null;
}

export function partOf(kind: PartKind, pool: string, holder: string, risk: Risk, m: Market): Part {
  const q = quotePay(0n, 0n, risk.lines, m, DEFAULT_STRESS, false);
  return {
    kind, pool, holder,
    locked: risk.lines.find((l) => l.asset === m.collAsset)?.collateral ?? 0n,
    owed: risk.lines.find((l) => l.asset === m.debtAsset)?.debt ?? 0n,
    safe: m.usable ? q.eligible : 0n, hf: risk.health.hf, stressed: q.stressedAfter,
  };
}

export interface Totals { locked: bigint; owed: bigint; safe: bigint; weakest: Part | null }
/** Sums over the parts. Parts in one pool share that pool's room, so their safe amounts together never go above it. */
export function totalsOf(parts: Part[], rooms: Record<string, PoolRoom>): Totals {
  const sum = (list: Part[], f: (p: Part) => bigint) => list.reduce((s, p) => s + f(p), 0n);
  const pools = [...new Set(parts.map((p) => p.pool))];
  return {
    locked: sum(parts, (p) => p.locked), owed: sum(parts, (p) => p.owed),
    safe: pools.reduce((s, id) => s + effectiveBorrowable(sum(parts.filter((p) => p.pool === id), (p) => p.safe), rooms[id]).amount, 0n),
    weakest: parts.reduce<Part | null>((w, p) => (p.hf !== null && (w === null || p.hf < w.hf!) ? p : w), null),
  };
}
