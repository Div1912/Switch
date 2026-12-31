// Open offers for WayOut: what the saver signs, and how much a borrower has to bring for the exits.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair, StrKey, inspectAuthEntry, scValToNative } from "@stellar/stellar-sdk";
import type { Reserve } from "../sdk/positions";
import type { Market } from "../sdk/credit";
import { decodeOpenOffers, encodeOpenOffers, healthAfter, howToScVal, leastRepay, openOfferInvocation, openOfferToScVal, openPriceAt, signOpenOffer, waysToTake, type How, type OpenOffer, type OutDoor } from "../sdk/way-out";

const c = () => StrKey.encodeContract(Keypair.random().rawPublicKey());
const at = { contract: c(), till: c() }, kp = Keypair.random(), U = 10_000_000n;
const offer = (door: OutDoor): OpenOffer => ({ seller: kp.publicKey(), door, asset: c(), amount: 200n * U, start: 1000, end: 1100, rise: 40, maxDiscountBps: 200, id: 7n });

test("a saver signs the offer and only the calls that take their own savings out", async () => {
  for (const [door, calls] of [[{ kind: "Blend", place: c(), collateral: true }, 1], [{ kind: "FeeVault", place: c() }, 2]] as [OutDoor, number][]) {
    const o = offer(door), { auth } = await signOpenOffer(at, o, kp);
    const info = inspectAuthEntry(auth);
    assert.deepEqual([info.signed, info.address, info.signatureExpirationLedger], [true, kp.publicKey(), 1101]);
    assert.ok(auth.rootInvocation.equals(openOfferInvocation(at, o)));
    assert.equal(auth.rootInvocation.subInvocations.length, calls);
    assert.ok(!auth.rootInvocation.equals(openOfferInvocation(at, { ...o, maxDiscountBps: 9_000 })));
    assert.ok(!auth.rootInvocation.equals(openOfferInvocation(at, { ...o, rise: 1 })));
  }
});

test("a link carries several offers, and a changed one is refused", async () => {
  const [a, b] = [offer({ kind: "Blend", place: c(), collateral: false }), offer({ kind: "FeeVault", place: c() })];
  const signed = await Promise.all([a, b].map((o) => signOpenOffer(at, o, kp))), text = encodeOpenOffers(signed);
  assert.deepEqual(decodeOpenOffers(at, text).map((s) => s.offer), [a, b]);
  assert.equal(decodeOpenOffers(at, `${text}.${text.split(".")[0]}`).length, 2, "the same offer twice counts once");
  assert.throws(() => decodeOpenOffers(at, encodeOpenOffers([{ ...signed[0], offer: { ...a, maxDiscountBps: 5_000 } }])), /broken or was changed/);
  assert.throws(() => decodeOpenOffers({ ...at, till: c() }, text), /broken or was changed/);
});

test("a taker sees only the ways that can work", () => {
  const [asset, xlm, from, to] = [c(), c(), c(), c()];
  const reserve = { data: { b_rate: 10n ** 12n, b_supply: 1_000n * U, d_rate: 10n ** 12n, d_supply: 900n * U } } as unknown as Reserve;
  const ways = (debt: bigint, balance: bigint, frozen = false) =>
    waysToTake({ exits: 300n * U, asset, from, to, reserve, frozen, balance: balance * U, loan: { debt: debt * U, collateral: [{ asset: xlm, amount: 5_000n * U }] } });
  const mover = ways(500n, 0n);
  assert.ok(mover.move && mover.move.repay > 500n * U && mover.move.deposit === 5_000n * U);
  assert.deepEqual([mover.repay, mover.save], [undefined, undefined]);
  assert.deepEqual([ways(500n, 300n).repay, ways(500n, 300n).save, ways(500n, 300n, true).save], [300n * U, 300n * U, undefined]);
  assert.match(ways(0n, 400n).why.move!, /no loan/);
  assert.match(ways(200n, 400n).why.repay!, /smaller/);
});

test("offers and moves have the shape the contract reads, with keys in order", () => {
  const o = scValToNative(openOfferToScVal(offer({ kind: "Blend", place: c(), collateral: false })));
  assert.deepEqual(Object.keys(o), ["amount", "asset", "door", "end", "id", "max_discount_bps", "rise", "seller", "start"]);
  const move = { from: c(), to: c(), repay: 501n * U, collateral: c(), withdraw: 6n * U, deposit: 6n * U };
  const [kind, m] = scValToNative(howToScVal({ kind: "Move", move }));
  assert.equal(kind, "Move");
  assert.deepEqual(Object.keys(m), ["collateral", "deposit", "from", "repay", "to", "withdraw"]);
  assert.deepEqual(scValToNative(howToScVal({ kind: "Save" })), ["Save"]);
});

test("the discount rises in a line from the mark, and without a mark there is none", () => {
  const o = offer({ kind: "FeeVault", place: c() }), at = (ledger: number, dry: number | null) => (200n * U - openPriceAt(o, ledger, dry)) / (U / 10n);
  assert.deepEqual([1050, 1051, 1070, 1090, 1100].map((l) => at(l, 1050)), [0n, 1n, 20n, 40n, 40n]);
  assert.deepEqual([at(1090, null), at(1040, 1050)], [0n, 0n]);
});

test("rounding is never against the saver", () => {
  const o = { ...offer({ kind: "FeeVault", place: c() }), amount: 101n, maxDiscountBps: 199, rise: 7 };
  for (let k = 0; k <= 7; k++) assert.ok((101n - openPriceAt(o, 1050 + k, 1050)) * 70_000n <= 101n * 199n * BigInt(k));
});

test("a borrower sees the health of the loan before and after", () => {
  const [usdc, xlm, from, to] = [c(), c(), c(), c()], one = 10_000_000n;
  const xlmLine = { asset: xlm, decimals: 7, collateral: 5_000n * U, debt: 0n, cFactor: 7_500_000, lFactor: 7_500_000, price: one / 5n };
  const lines = [xlmLine, { ...xlmLine, asset: usdc, collateral: 0n, debt: 600n * U, price: one }]; // 750 against 800
  const hf = (how: How, there?: Parameters<typeof healthAfter>[0]["there"]) => {
    const h = healthAfter({ lines, asset: usdc, how, there });
    return [h.before.hf, h.after.hf, h.there?.hf];
  };
  assert.deepEqual(hf({ kind: "Repay", pool: from, amount: 300n * U }), [9_375_000n, 18_750_000n, undefined]);
  assert.deepEqual(hf({ kind: "Repay", pool: from, amount: 601n * U }), [9_375_000n, null, undefined], "no loan is left");
  assert.deepEqual(hf({ kind: "Save" }), [9_375_000n, 9_375_000n, undefined]);
  const move = { from, to, repay: 600n * U, collateral: xlm, withdraw: 5_000n * U, deposit: 5_000n * U };
  const market = { collAsset: xlm, debtAsset: usdc, collDecimals: 7, debtDecimals: 7, collPrice: one / 5n, debtPrice: one, cFactor: 9_000_000, lFactor: 7_500_000 } as Market;
  assert.deepEqual(hf({ kind: "Move", move }, { lines: [], market }), [9_375_000n, null, 11_250_000n]);
  assert.deepEqual(hf({ kind: "Move", move }, { lines: [{ ...lines[1], debt: 150n * U }], market }), [9_375_000n, null, 9_000_000n], "a loan they already have there counts");
  assert.deepEqual(hf({ kind: "Move", move: { ...move, repay: 300n * U, withdraw: 2_500n * U } }), [9_375_000n, 9_375_000n, undefined], "half of it");
});

test("a pool lent out to the last cent needs a little more than the exits", () => {
  const reserve = (saved: bigint, owed: bigint) => ({ data: { b_rate: 10n ** 12n, b_supply: saved, d_rate: 10n ** 12n, d_supply: owed } }) as Reserve;
  assert.equal(leastRepay(reserve(1_000n * U, 900n * U), 50n * U), 50n * U);
  const owed = 1_000n * U + 5_000n;
  assert.equal(leastRepay(reserve(1_000n * U, owed), 50n * U), 50n * U + 5_000n + owed / 100_000n + 10n);
});
