// Shared offers for SeatSwap: the link carries exactly what the seller signed, and a changed link is refused.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Address, Keypair, StrKey, inspectAuthEntry, xdr } from "@stellar/stellar-sdk";
import { steady } from "../sdk/positions";
import { authSigner, decodeOffer, encodeOffer, priceAt, sellerInvocation, signOffer, unsignedOffer, type Door, type Offer } from "../sdk/seat";

const c = () => StrKey.encodeContract(Keypair.random().rawPublicKey());
const seat = c(), kp = Keypair.random();
const offer = (door: Door): Offer => ({ seller: kp.publicKey(), door, asset: c(), amount: 200n * 10_000_000n, start: 1000, end: 1100, maxDiscountBps: 200, minReceive: 0n, id: 7n });

test("a shared offer comes back as signed, for every kind of savings", async () => {
  const kinds: Door[] = [{ kind: "Blend", place: c(), collateral: true }, { kind: "FeeVault", place: c() }, { kind: "Shares", place: c() }, { kind: "DeFindex", place: c() }];
  for (const door of kinds) {
    const o = offer(door);
    const back = decodeOffer(seat, encodeOffer(await signOffer(seat, o, kp)));
    assert.deepEqual(back.offer, o);
    const info = inspectAuthEntry(back.auth);
    assert.equal(info.signed, true);
    assert.equal(info.address, kp.publicKey());
    assert.equal(info.signatureExpirationLedger, 1101);
    assert.equal(sellerInvocation(seat, o).subInvocations.length, door.kind === "FeeVault" ? 2 : 1);
  }
});

test("an offer signed by a passkey wallet, in the address bound form, opens from its link too", () => {
  const wallet = c(), o = { ...offer({ kind: "Blend", place: c(), collateral: false }), seller: wallet };
  const plain = unsignedOffer(seat, o);
  const auth = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(new xdr.SorobanAddressCredentials({ address: new Address(wallet).toScAddress(), nonce: 5n, signatureExpirationLedger: 1101, signature: xdr.ScVal.scvMap([]) })),
    rootInvocation: plain.rootInvocation,
  });
  const back = decodeOffer(seat, encodeOffer({ offer: o, auth }));
  assert.deepEqual(back.offer, o);
  assert.equal(authSigner(back.auth), wallet);
  assert.throws(() => decodeOffer(seat, encodeOffer({ offer: { ...o, seller: c() }, auth })), /broken or was changed/);
});

test("an offer changed after signing is refused", async () => {
  const signed = await signOffer(seat, offer({ kind: "Blend", place: c(), collateral: true }), kp);
  const worse = encodeOffer({ ...signed, offer: { ...signed.offer, maxDiscountBps: 9_000 } });
  assert.throws(() => decodeOffer(seat, worse), /broken or was changed/);
  assert.throws(() => decodeOffer(c(), encodeOffer(signed)), /broken or was changed/); // another contract
  assert.throws(() => decodeOffer(seat, "nonsense"), /broken or was changed/);
});

test("the discount rises in a line from the first to the last ledger", () => {
  const o = { start: 1000, end: 1100, maxDiscountBps: 200 }, value = 200n * 10_000_000n;
  assert.deepEqual([900, 1000, 1050, 1100, 1200].map((l) => priceAt(o, value, l)), [200n, 200n, 198n, 196n, 196n].map((v) => v * 10_000_000n));
});

test("a busy RPC is asked again, and a real error is not", async () => {
  let n = 0;
  assert.equal(await steady(async () => { if (++n < 3) throw { code: -32603, message: "preflight queue full; retry later" }; return "ok"; }, 1), "ok");
  assert.equal(n, 3);
  n = 0;
  await assert.rejects(steady(async () => { n++; throw new Error("HostError: Error(Contract, #3)"); }, 1), /#3/);
  assert.equal(n, 1);
});
