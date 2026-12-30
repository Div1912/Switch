// Backed pay in the SDK: the same numbers as the contract, and arguments in the order and types the contract reads.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair, StrKey, scValToNative } from "@stellar/stellar-sdk";
import { BACKED_ERRORS, backedAddress, backedConfigScVal, earned, openNow, openPayCall, type Pay } from "../sdk/backed";

const c = () => StrKey.encodeContract(Keypair.random().rawPublicKey()), g = () => Keypair.random().publicKey();
const pay = (held: bigint, drawn = 0n): Pay => ({ payee: g(), watcher: null, total: 300n, start: 1000n, end: 1300n, period: 100n, firm: false, held, drawn });

test("pay opens by the second and never past the cash that is held", () => {
  assert.equal(earned(pay(300n), 999n), 0n);
  assert.equal(earned(pay(300n), 1050n), 50n);
  assert.equal(earned(pay(300n), 9999n), 300n);
  assert.equal(openNow(pay(100n), 1050n), 50n);
  assert.equal(openNow(pay(100n), 1250n), 100n);
  assert.equal(openNow(pay(100n, 60n), 1050n), 0n);
  assert.equal(openNow(pay(300n, 60n), 1250n), 190n);
});

test("a new pay is sent in the order the contract reads it", () => {
  const payee = g(), watcher = g();
  const read = (x: ReturnType<typeof openPayCall>) => x.args.map((a) => scValToNative(a));
  assert.deepEqual(read(openPayCall(c(), { payee, watcher, total: 5n, start: 1, end: 9, period: 4, firm: true })), [payee, watcher, 5n, 1n, 9n, 4n, true]);
  assert.equal(read(openPayCall(c(), { payee, total: 5n, start: 1, end: 9, period: 4 }))[1], null);
});

test("the config is a sorted struct, and every owner has an account address of their own", () => {
  const config = { sponsor: g(), pool: c(), backstop: c(), debt_asset: c(), coll_asset: c(), ref_oracle: c(), max_price_age: 1800n };
  const native = scValToNative(backedConfigScVal(config)) as Record<string, unknown>;
  assert.deepEqual(native, config);
  assert.deepEqual(Object.keys(native), Object.keys(config).sort());
  const fee = g(), a = c(), b = c();
  assert.notEqual(backedAddress(a, fee), backedAddress(b, fee));
  assert.equal(backedAddress(config.sponsor), backedAddress(config.sponsor));
});

test("every error of the contract has words", () => {
  assert.deepEqual(Object.keys(BACKED_ERRORS).map(Number), Array.from({ length: 14 }, (_, i) => i + 1));
});
