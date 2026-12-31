// Passkey fee relay: which calls a wallet makes to itself the relayer pays for (node:test, no network).
import assert from "node:assert/strict";
import { test } from "node:test";
import { Address, Contract, Keypair, Operation, SorobanDataBuilder, StrKey, xdr } from "@stellar/stellar-sdk";
import { judge, signatureUsed } from "../apps/web/lib/passkey-relay";
import { authSigner, offerToScVal, unsignedOffer, type Offer } from "../sdk/seat";
import { howToScVal, openOfferToScVal, unsignedOpenOffer, type OpenOffer } from "../sdk/way-out";
import { streamConfigScVal, streamVaultSalt, type StreamConfig } from "../sdk/streaming";
import { moveContracts, policyKey, policySigner } from "../sdk/keeper";

const c = () => StrKey.encodeContract(Keypair.random().rawPublicKey());
const route = { guard: c(), router: c(), poolA: c(), poolB: c(), debt: c(), collateral: c() };
const wallet = c();
const addGuard = policySigner(route.guard, moveContracts(route)).toXDR("base64");
const guardKey = policyKey(route.guard).toXDR("base64");
const selfCalls = (fn: string, args: string[]) => args.length === 1 && ((fn === "add_signer" && args[0] === addGuard) || (fn === "remove_signer" && args[0] === guardKey));

function signedCall(contract: string, fn: string, args: xdr.ScVal[]) {
  const call = new xdr.InvokeContractArgs({ contractAddress: new Address(contract).toScAddress(), functionName: fn, args });
  const entry = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(new xdr.SorobanAddressCredentials({ address: new Address(wallet).toScAddress(), nonce: 1n, signatureExpirationLedger: 10, signature: xdr.ScVal.scvVoid() })),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({ function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call), subInvocations: [] }),
  });
  return { func: xdr.HostFunction.hostFunctionTypeInvokeContract(call), auth: [entry] };
}
const deps = { apps: [route.guard], vaultWasm: "00", relayer: Keypair.random().publicKey(), selfCalls };

test("the relayer pays for adding or removing the app's MoveGuard signer, and nothing else on the wallet", () => {
  const add = signedCall(wallet, "add_signer", [policySigner(route.guard, moveContracts(route))]);
  assert.deepEqual(judge(add.func, add.auth, deps), { wallet });
  const remove = signedCall(wallet, "remove_signer", [policyKey(route.guard)]);
  assert.deepEqual(judge(remove.func, remove.auth, deps), { wallet });
  const wider = signedCall(wallet, "add_signer", [policySigner(route.guard, [...moveContracts(route), c()])]);
  assert.ok("why" in judge(wider.func, wider.auth, deps));
  const other = signedCall(wallet, "add_signer", [policySigner(c(), moveContracts(route))]);
  assert.ok("why" in judge(other.func, other.auth, deps));
  const upgrade = signedCall(wallet, "upgrade", [xdr.ScVal.scvBytes(Buffer.alloc(32))]);
  assert.ok("why" in judge(upgrade.func, upgrade.auth, deps));
});

test("a rule set on MoveGuard is an app call the relayer pays for", () => {
  const set = signedCall(route.guard, "set_rule", [new Address(wallet).toScVal()]);
  assert.deepEqual(judge(set.func, set.auth, deps), { wallet, vault: undefined });
});

test("taking an offer is paid for with the seller's own signature beside the wallet's, and nothing else", () => {
  const seat = c(), seller = Keypair.random().publicKey();
  const offer: Offer = { seller, door: { kind: "Blend", place: c(), collateral: false }, asset: c(), amount: 10n, start: 1, end: 9, maxDiscountBps: 100, minReceive: 9n, id: 1n };
  const max = xdr.ScVal.scvU32(10), withSeat = { ...deps, apps: [route.guard, seat], takes: [seat] };
  const take = signedCall(seat, "take", [offerToScVal(offer), new Address(wallet).toScVal(), max]);
  const theirs = unsignedOffer(seat, offer); // whether the signature is right is for the network to check
  assert.equal(authSigner(theirs), seller);
  assert.deepEqual(judge(take.func, [theirs, ...take.auth], withSeat), { wallet, vault: undefined });
  assert.ok("why" in judge(take.func, take.auth, withSeat)); // no seller
  assert.ok("why" in judge(take.func, [theirs], withSeat)); // no buyer
  assert.ok("why" in judge(take.func, [unsignedOffer(c(), offer), ...take.auth], withSeat)); // the seller signed for another contract
  assert.ok("why" in judge(take.func, [unsignedOffer(seat, { ...offer, seller: deps.relayer }), ...take.auth], withSeat)); // never the relayer's own money
  // WayOut takes a list, with one signature for each saver.
  const open = (who: string): OpenOffer => ({ seller: who, door: { kind: "Blend", place: c(), collateral: false }, asset: c(), amount: 10n, start: 1, end: 9, rise: 5, maxDiscountBps: 100, id: 1n });
  const list = [open(seller), open(Keypair.random().publicKey())], at = { contract: seat, till: c() }, signed = list.map((o) => unsignedOpenOffer(at, o));
  const both = signedCall(seat, "take", [xdr.ScVal.scvVec(list.map(openOfferToScVal)), new Address(wallet).toScVal(), howToScVal({ kind: "Save" }), max]);
  assert.deepEqual(judge(both.func, [...signed, ...both.auth], withSeat), { wallet, vault: undefined });
  assert.ok("why" in judge(both.func, [signed[0], ...both.auth], withSeat)); // one saver has not signed
  assert.ok("why" in judge(both.func, [...signed, signed[0], ...both.auth], withSeat));
  const cancel = signedCall(seat, "cancel", [offerToScVal({ ...offer, seller: wallet })]);
  assert.deepEqual(judge(cancel.func, cancel.auth, withSeat), { wallet, vault: undefined });
  assert.ok("why" in judge(cancel.func, [theirs, ...cancel.auth], withSeat));
});

test("a call signs a wallet in only when the network used that wallet's signature", () => {
  const nonce = (who: string) => xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(who).toScAddress(), key: xdr.ScVal.scvLedgerKeyNonce(new xdr.ScNonceKey({ nonce: 1n })), durability: xdr.ContractDataDurability.temporary,
  }));
  const ran = (...keys: xdr.LedgerKey[]) => new SorobanDataBuilder().setReadWrite(keys).build();
  assert.ok(signatureUsed(ran(nonce(wallet)), wallet));
  assert.ok(!signatureUsed(ran(nonce(c())), wallet)); // somebody else's signature
  assert.ok(!signatureUsed(ran(new Contract(wallet).getFootprint()), wallet)); // the call never asked the wallet
});

test("the relayer creates a passkey wallet's own salary vault, at its own address, and no other", () => {
  const wasm = "ab".repeat(32), withSalary = { ...deps, created: [{ wasm, count: 1, salt: streamVaultSalt }] };
  const config: StreamConfig = { sponsor: wallet, pool: c(), debt_asset: c(), coll_asset: c(), ref_oracle: c(), max_oracle_age: 1n, max_deviation_bps: 1n, vault_min_stress_hf: 2n, shock_bps: 1n };
  const made = (sponsor: string, code = wasm, salt = streamVaultSalt(sponsor, deps.relayer)) => {
    const op = Operation.createCustomContract({ address: new Address(deps.relayer), salt, wasmHash: Buffer.from(code, "hex"), constructorArgs: [streamConfigScVal({ ...config, sponsor })] });
    return (Operation.fromXDRObject(op) as unknown as { func: xdr.HostFunction }).func;
  };
  assert.deepEqual(judge(made(wallet), [], withSalary), { wallet, made: { wasm, args: streamConfigScVal(config).toXDR("base64") } });
  assert.ok("why" in judge(made(Keypair.random().publicKey()), [], withSalary)); // a classic wallet creates its own
  assert.ok("why" in judge(made(wallet, wasm, streamVaultSalt(c(), deps.relayer)), [], withSalary)); // another owner's address
  assert.ok("why" in judge(made(wallet, "cd".repeat(32)), [], withSalary)); // unknown code
});
