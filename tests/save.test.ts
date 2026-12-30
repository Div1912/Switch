// Saving through other people's offers: which ones are read, which are picked, and what the buyer approves.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { encodeOffer, signOffer, type Offer } from "../sdk/seat";
import { planSave, readPosts, saveCall, type OpenOffer } from "../sdk/save";

const U = 10_000_000n;
const c = () => StrKey.encodeContract(Keypair.random().rawPublicKey());
const seat = c(), desk = c(), pool = c(), usdc = c(), kp = Keypair.random(), buyer = Keypair.random().publicKey();
const offer = (o: Partial<Offer> = {}): Offer => ({ seller: kp.publicKey(), door: { kind: "Blend", place: pool, collateral: true }, asset: usdc, amount: 100n * U, start: 1000, end: 1100, maxDiscountBps: 200, minReceive: 98n * U, id: 1n, ...o });
const signed = (o: Partial<Offer> = {}) => signOffer(seat, offer(o), kp);
const open = async (amount: bigint, price: bigint, id: bigint): Promise<OpenOffer> => ({ signed: await signed({ amount: amount * U, id }), price });

test("only real, open offers for these savings are read from the public list", async () => {
  const good = encodeOffer(await signed());
  const s = await signed({ id: 9n });
  const posts = [
    good, good, "xxxx", "",
    encodeOffer({ ...s, offer: { ...s.offer, maxDiscountBps: 9_000 } }), // changed after signing
    encodeOffer(await signOffer(c(), offer(), kp)), // signed for another swap contract
    encodeOffer(await signed({ id: 2n, end: 1055 })), // ends before a deposit could land
    encodeOffer(await signed({ id: 3n, start: 1051 })), // not open yet
    encodeOffer(await signed({ id: 4n, asset: c() })),
    encodeOffer(await signed({ id: 5n, door: { kind: "Blend", place: c(), collateral: true } })),
    encodeOffer(await signed({ id: 6n, door: { kind: "Shares", place: pool } })),
  ];
  assert.deepEqual(readPosts(seat, posts, pool, usdc, 1050).map((x) => x.offer.id), [1n]);
});

test("the biggest discounts go first, whole offers only, and the rest is a normal deposit", async () => {
  const list = [await open(100n, 999n * U / 10n, 1n), await open(100n, 98n * U, 2n), await open(300n, 270n * U, 3n), await open(50n, 495n * U / 10n, 4n)];
  const p = planSave(list, 220n * U);
  assert.deepEqual(p.take.map((x) => x.signed.offer.id), [2n, 4n]); // 300 does not fit, then 100 no longer does
  assert.deepEqual([p.fromOffers, p.rest, p.paid, p.gain], [150n * U, 70n * U, 2175n * U / 10n, 25n * U / 10n]);
  assert.equal(planSave(list, 1_000n * U, undefined, 1).take[0].signed.offer.id, 3n); // at most this many
});

test("a buyer never pays more than the savings are worth, and never buys their own", async () => {
  const over = { ...(await open(100n, 101n * U, 1n)) }, free = await open(100n, 0n, 2n), fair = await open(100n, 99n * U, 3n);
  assert.deepEqual(planSave([over, free], 200n * U), { amount: 200n * U, paid: 200n * U, gain: 0n, fromOffers: 0n, rest: 200n * U, take: [] });
  assert.equal(planSave([fair], 200n * U, kp.publicKey()).take.length, 0);
  assert.equal(planSave([fair], 200n * U, buyer).take.length, 1);
});

test("the buyer approves one call that names every step", async () => {
  const plan = planSave([await open(100n, 99n * U, 1n), await open(50n, 49n * U, 2n)], 160n * U);
  const d = { seatSwap: { contract: seat }, saveDesk: { contract: desk } };
  const steps = (p: typeof plan) => {
    const { auth } = saveCall(d, buyer, pool, usdc, p);
    assert.equal(auth.length, p.take.length + 1); // each seller, and the buyer
    return auth[auth.length - 1].rootInvocation.subInvocations.map((s) => (s.function.type === "sorobanAuthorizedFunctionTypeContractFn" ? s.function.contractFn.functionName.toString() : ""));
  };
  assert.deepEqual(steps(plan), ["take", "take", "submit"]);
  assert.deepEqual(steps(planSave(plan.take, 150n * U)), ["take", "take"]); // nothing left to deposit
  assert.deepEqual(steps(planSave([], 150n * U)), ["submit"]); // a plain deposit
});
