// What the way out screens say and which savers a repayment takes along, and what the passkey fee payer sends for them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Address, Keypair, SorobanDataBuilder, StrKey, xdr } from "@stellar/stellar-sdk";
import { covers, gainOf, isLive, leastPrice, money, outState, pickOffers, saversWord, span, waiting, type OutFacts } from "../apps/web/lib/way-out-state";
import { judge, signatureUsed } from "../apps/web/lib/passkey-relay";
import { openOfferToScVal, type OpenOffer } from "../sdk/way-out";

const U = 10_000_000n;
const facts = (f: Partial<OutFacts> = {}): OutFacts => ({
  offer: { amount: 500n * U, maxDiscountBps: 200, end: 100_000 }, pool: "Pool A", token: "USDC", ledger: 1000, cash: 900n * U, held: 501n * U, drySince: null, price: 500n * U, used: null, ...f,
});

test("a signed way out says what it means today", () => {
  const ready = outState(facts());
  assert.equal(ready.kind, "ready");
  assert.match(ready.text, /^Pool A can pay you today, so you give up nothing\. Open for about 6 days more\.$/);
  // Cash came back while the mark is still there: the contract gives no discount, so the words must not either.
  assert.equal(outState(facts({ drySince: 900 })).kind, "ready");
  const unmarked = outState(facts({ cash: 12n * U }));
  assert.equal(unmarked.kind, "unmarked");
  assert.match(unmarked.text, /can pay only 12 of your 500 USDC now/);
  const dry = outState(facts({ cash: 0n, ledger: 3160, drySince: 1000, price: 4_955_000_000n }));
  assert.equal(dry.kind, "dry");
  assert.match(dry.text, /dry for about 3 hours\. You would get 495\.50 USDC now, never less than 490\. You are paid when a borrower or a new saver takes it\./);
  assert.match(outState(facts({ cash: 0n, drySince: 900, price: null })).text, /You get never less than 490/);
  assert.equal(outState(facts({ held: 499n * U })).kind, "short");
  assert.equal(outState(facts({ ledger: 100_000 })).kind, "ready", "the last ledger still counts");
  assert.equal(outState(facts({ ledger: 100_001 })).kind, "ended");
});

test("a used offer says so first, whatever the pool does now", () => {
  assert.equal(outState(facts({ used: "taken", paid: 497n * U, held: 0n, price: null })).text, "You were paid 497 USDC. This way out is used up.");
  assert.equal(outState(facts({ used: "taken", held: 0n })).text, "You were paid. This way out is used up.");
  assert.equal(outState(facts({ used: "cancelled", ledger: 200_000 })).kind, "cancelled");
  assert.equal(outState(facts({ used: "closed" })).kind, "closed");
  assert.deepEqual((["ready", "dry", "unmarked", "short", "taken", "closed", "ended", "unknown"] as const).filter(isLive), ["ready", "dry", "unmarked"]);
});

test("no screen text has a long dash or an exclamation mark", () => {
  for (const f of [{}, { cash: 0n }, { cash: 0n, drySince: 1, price: 1n }, { held: 0n }, { ledger: 200_000 }, { used: "taken" }, { used: "cancelled" }, { used: "closed" }] as Partial<OutFacts>[]) assert.doesNotMatch(outState(facts(f)).text, /[–—!]/);
});

test("amounts are cut, never rounded up, and the least price rounds for the saver", () => {
  assert.deepEqual([money(0n), money(1n), money(12_345_678_999_999n), money(50n * U), money(15_000_000n)], ["0", "less than 0.01", "1,234,567.89", "50", "1.50"]);
  assert.equal(leastPrice({ amount: 99n, maxDiscountBps: 200 }), 98n); // 1.98 is taken as 1
  assert.deepEqual([span(1), span(12), span(720), span(17_280), span(170 * 17_280)], ["about 1 minute", "about 1 minute", "about 1 hour", "about 24 hours", "about 170 days"]);
});

test("a signed amount covers the savings while only interest was added", () => {
  assert.ok(covers(500n * U, 500n * U) && covers(500n * U, 520n * U));
  assert.ok(!covers(500n * U, 600n * U) && !covers(0n, 1n) && !covers(5n, 0n));
});

const saver = (amount: bigint, bps: bigint) => ({ amount: amount * U, price: amount * U - (amount * U * bps) / 10_000n });
test("a repayment takes the best discounts that fit", () => {
  const [a, b, c, d] = [saver(100n, 50n), saver(200n, 200n), saver(150n, 100n), saver(80n, 0n)];
  assert.deepEqual(waiting([a, b, c, d]), [a, b, c], "no discount, nobody to help");
  assert.deepEqual(pickOffers([a, b, c, d], 1000n * U), [b, c, a]);
  assert.deepEqual(pickOffers([a, b, c, d], 300n * U), [b, a], "150 does not fit beside 200, 100 does");
  assert.deepEqual(pickOffers([a, b, c, d], 99n * U), []);
  assert.deepEqual(pickOffers([a, b], 300n * U, (x) => x + 1n), [b], "the pool needs a little more than the exits");
  assert.equal(gainOf([a, b]), 4_5000000n);
  const same = [saver(10n, 100n), saver(30n, 100n)];
  assert.deepEqual(pickOffers(same, 30n * U), [same[1]], "equal discounts: the larger one first");
});
test("at most ten savers go along, and the list given is left as it was", () => {
  const many = Array.from({ length: 14 }, (_, i) => saver(10n, BigInt(i + 1) * 10n)), before = [...many];
  const got = pickOffers(many, 1000n * U);
  assert.equal(got.length, 10);
  assert.deepEqual(got[0], many[13]);
  assert.deepEqual(many, before);
  assert.deepEqual([saversWord(1), saversWord(3, true)], ["1 saver", "3 savers are"]);
});

const c = () => StrKey.encodeContract(Keypair.random().rawPublicKey());
test("the fee payer sends a post and a mark for a passkey wallet, and only to the app's own contracts", () => {
  const [board, out, pool, asset, wallet] = [c(), c(), c(), c(), c()], deps = { apps: [board, out], vaultWasm: "00", relayer: Keypair.random().publicKey(), takes: [out] };
  const offer: OpenOffer = { seller: wallet, door: { kind: "Blend", place: pool, collateral: false }, asset, amount: 10n, start: 1, end: 9, rise: 4, maxDiscountBps: 100, id: 1n };
  const ask = (contract: string, functionName: string, args: xdr.ScVal[], entries = 1) => {
    const call = new xdr.InvokeContractArgs({ contractAddress: new Address(contract).toScAddress(), functionName, args });
    const mine = new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(new xdr.SorobanAddressCredentials({ address: new Address(wallet).toScAddress(), nonce: 1n, signatureExpirationLedger: 10, signature: xdr.ScVal.scvVoid() })),
      rootInvocation: new xdr.SorobanAuthorizedInvocation({ function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call), subInvocations: [] }),
    });
    return judge(xdr.HostFunction.hostFunctionTypeInvokeContract(call), Array(entries).fill(mine), deps);
  };
  const post = [openOfferToScVal(offer), xdr.ScVal.scvBytes(Buffer.alloc(8, 1))], mark = [xdr.ScVal.scvVec([openOfferToScVal(offer)])];
  assert.deepEqual(ask(board, "post", post), { wallet, vault: undefined });
  assert.deepEqual(ask(out, "mark", mark), { wallet, vault: undefined });
  assert.ok("why" in ask(out, "mark", mark, 0));
  const other = c();
  assert.deepEqual(ask(other, "post", post), { wallet, vault: other }, "another contract still has to be a known vault");
});

test("a signature that the network never checks signs nobody in", () => {
  const wallet = c(), nonce = (who: string) => xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(who).toScAddress(), key: xdr.ScVal.scvLedgerKeyNonce(new xdr.ScNonceKey({ nonce: 1n })), durability: xdr.ContractDataDurability.temporary,
  }));
  const data = (...keys: xdr.LedgerKey[]) => new SorobanDataBuilder().setFootprint([], keys).build();
  assert.ok(signatureUsed(data(nonce(c()), nonce(wallet)), wallet));
  assert.ok(!signatureUsed(data(nonce(c())), wallet));
  assert.ok(!signatureUsed(data(), wallet), "marking a dry pool leaves no trace of the wallet");
});
