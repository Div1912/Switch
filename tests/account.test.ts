// The credit account view: sums over a wallet's own loans and its vaults, without pretending they are one loan.
import assert from "node:assert/strict";
import { test } from "node:test";
import { totalsOf, type Part } from "../sdk/account";

const U = 10_000_000n;
const part = (kind: Part["kind"], pool: string, locked: bigint, owed: bigint, safe: bigint, hf: bigint | null): Part => ({ kind, pool, holder: kind, locked: locked * U, owed: owed * U, safe: safe * U, hf, stressed: hf });
const room = (left: bigint) => ({ supplied: 1000n * U, borrowed: 0n, available: left * U, maxUtil: U });

test("totals add every part, and the weakest part is named", () => {
  const t = totalsOf([part("loan", "A", 100n, 10n, 5n, 2n * U), part("lines", "B", 50n, 20n, 7n, 15_000_000n), part("cards", "B", 30n, 0n, 9n, null)], { A: room(500n), B: room(500n) });
  assert.equal(t.locked, 180n * U);
  assert.equal(t.owed, 30n * U);
  assert.equal(t.safe, 21n * U);
  assert.equal(t.weakest?.kind, "lines");
});

test("parts in one pool cannot together promise more than that pool can lend", () => {
  const parts = [part("lines", "B", 1n, 0n, 80n, null), part("salaries", "B", 1n, 0n, 80n, null), part("loan", "A", 1n, 0n, 40n, null)];
  assert.equal(totalsOf(parts, { A: room(500n), B: room(100n) }).safe, 140n * U);
  assert.equal(totalsOf([], {}).weakest, null);
});
