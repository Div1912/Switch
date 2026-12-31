// The public list of open offers: what is sent to the contract, and which rows a reader leaves out.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair, StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";
import { fromRow, outOfDate, postArgs, readBoard, type Board, type BoardRow } from "../sdk/offer-board";
import { signOpenOffer, type OpenOffer, type OutDoor } from "../sdk/way-out";

const c = () => StrKey.encodeContract(Keypair.random().rawPublicKey());
const at: Board = { board: c(), contract: c(), till: c() }, U = 10_000_000n, asset = c(), pool = c();
const signed = (door: OutDoor, id = 1n, kp = Keypair.random()) => {
  const offer: OpenOffer = { seller: kp.publicKey(), door, asset, amount: 200n * U, start: 1000, end: 1100, rise: 100, maxDiscountBps: 200, id };
  return signOpenOffer(at, offer, kp);
};
/** What the contract gives back for a post: the same values, through XDR. */
const row = (args: xdr.ScVal[]): BoardRow => {
  const [offer, signature] = args.map((a) => scValToNative(xdr.ScVal.fromXdr(a.toXdr())));
  return { offer, signature };
};

test("a posted offer comes back as the offer that was signed", async () => {
  for (const door of [{ kind: "Blend", place: pool, collateral: false }, { kind: "Blend", place: pool, collateral: true }, { kind: "FeeVault", place: c() }] as OutDoor[]) {
    const s = await signed(door), args = postArgs(at, s), back = fromRow(at, row(args))!;
    assert.deepEqual(back.offer, s.offer);
    assert.equal(back.auth.toXdr("base64"), s.auth.toXdr("base64"));
    assert.ok(row(args).signature.length < 4096);
  }
});

test("a row whose signature is for something else is dropped", async () => {
  const door: OutDoor = { kind: "Blend", place: pool, collateral: true };
  const [s, other] = await Promise.all([signed(door), signed(door)]), good = row(postArgs(at, s));
  const changed = (o: Partial<BoardRow["offer"]>) => fromRow(at, { ...good, offer: { ...good.offer, ...o } });
  assert.ok(changed({}));
  for (const o of [{ amount: 201n * U }, { max_discount_bps: 9_000 }, { rise: 1 }, { id: 2n }, { seller: other.offer.seller }, { door: ["Blend", pool, false] }, { door: ["Other", pool] }] as Partial<BoardRow["offer"]>[]) assert.equal(changed(o), null);
  assert.equal(fromRow(at, { ...good, signature: row(postArgs(at, other)).signature }), null);
  assert.equal(fromRow(at, { ...good, signature: new Uint8Array([1, 2, 3]) }), null);
  assert.equal(fromRow({ ...at, till: c() }, good), null, "signed for another till");
  assert.throws(() => postArgs(at, { ...s, offer: other.offer }), /not for this offer/);
});

test("the whole list is read page by page, without false rows", async () => {
  const door: OutDoor = { kind: "Blend", place: pool, collateral: true }, kp = Keypair.random();
  const [a, b, again] = await Promise.all([signed(door, 1n, kp), signed(door), signed(door, 2n, kp)]);
  const [ra, rb, rAgain] = [a, b, again].map((s) => row(postArgs(at, s)));
  const pages: Record<number, unknown> = { 0: { rows: [ra, { ...rb, offer: { ...rb.offer, seller: Keypair.random().publicKey() } }], next: 9 }, 9: { rows: [], next: 20 }, 20: { rows: [rb, rAgain], next: null } };
  const asked: unknown[][] = [];
  const list = await readBoard(at, pool, asset, async <T>(id: string, fn: string, ...args: xdr.ScVal[]) => {
    const [p, t, from, limit] = args.map((v) => scValToNative(v));
    asked.push([id, fn, p, t, from, limit]);
    return { value: pages[from] as T, ledger: 1 };
  });
  assert.deepEqual(asked, [0, 9, 20].map((from) => [at.board, "list", pool, asset, from, 8]));
  assert.deepEqual(new Set(list.map((s) => s.offer)), new Set([again.offer, b.offer]), "who posted again counts once, with the new offer");
});

test("the keeper marks what a pool cannot pay and clears what it can pay again, and leaves the rest alone", async () => {
  const { offer } = await signed({ kind: "Blend", place: pool, collateral: false });
  assert.deepEqual(outOfDate([{ offer, drySince: null }], offer.amount - 1n), [offer]);
  assert.deepEqual(outOfDate([{ offer, drySince: 1005 }], offer.amount - 1n), []);
  assert.deepEqual(outOfDate([{ offer, drySince: 1005 }], offer.amount), [offer]);
  assert.deepEqual(outOfDate([{ offer, drySince: null }], offer.amount), []);
});
