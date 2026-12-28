// npm run demo:vault: the same way out, for the kind of vault that holds the most stuck savings on Mainnet.
// It reads the code of the earnUSDC vault from Stellar Mainnet, puts that exact code on Testnet as a test vault, and:
// 1. a saver puts 200 USDC in and gets shares
// 2. the vault's operator lends out 96% of it, about what the Mainnet vault had lent out on Dec 26, 2026
// 3. the saver asks for the money back and the vault refuses
// 4. the saver signs one offer for the shares, a buyer takes it, and the vault pays nothing
// Mainnet is only read. Three fresh accounts, no keys, test money only.
import { createHash, randomBytes } from "node:crypto";
import { Address, Asset, Keypair, Operation, StrKey, TransactionBuilder, hash, nativeToScVal, rpc, xdr } from "@stellar/stellar-sdk";
import deploy from "../apps/cli/testnet.json" with { type: "json" };
import { REQUEST, USDC_CLASSIC, submitArgs, tokenBalance } from "../sdk/credit";
import { MAINNET, NET, addr, fmt, read } from "../sdk/positions";
import { decodeOffer, encodeOffer, readQuote, signOffer, takeOffer, type Offer } from "../sdk/seat";
import { executeCall, executeClassic, executeOp, prepareCall, trustlineOp, untilIncluded, type Receipt, type Signer } from "../sdk/tx";

const EARN_USDC = "CCL3WITWFFXIHV2I52ECV5DPIEOFSTU3PBPR53ILPLF2IP5KHECXRUTY"; // on Mainnet
const VAULT_ERRORS = { 407: "the vault does not have that much cash to pay out" };
const UNIT = 10_000_000n, SAVED = 200n * UNIT, LENT = 192n * UNIT;
const { USDC, XLM } = deploy.assets, SEAT = deploy.seatSwap.contract, POOL = deploy.pools.B;

const [seller, buyer, operator] = [Keypair.random(), Keypair.random(), Keypair.random()];
const signer = (kp: Keypair): Signer => async (x, { networkPassphrase }) => { const tx = TransactionBuilder.fromXDR(x, networkPassphrase); tx.sign(kp); return tx.toXDR(); };
const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });
const usd = (v: bigint) => `${fmt(v, 7).slice(0, -5)} USDC`;
const usdc = new Asset(USDC_CLASSIC.code, USDC_CLASSIC.issuer);
const done = (step: string, r: Receipt) => {
  console.log(`  ${step}, ${r.status}: ${r.explorer}`);
  if (r.status !== "confirmed") throw new Error(`stopped at "${step}": ${r.error ?? r.status}`);
  return r;
};
const call = async (step: string, kp: Keypair, contract: string, fn: string, args: xdr.ScVal[]) =>
  done(step, await untilIncluded(() => executeCall(contract, fn, args, kp.publicKey(), signer(kp), undefined, undefined, undefined, VAULT_ERRORS)));

console.log("SWITCH on Stellar Testnet: leaving a vault that has no cash\n\n0. The vault's code, read from Mainnet");
await Promise.all([seller, buyer, operator].map(async (kp) => {
  const fb = await fetch(`${process.env.SWITCH_FRIENDBOT ?? "https://friendbot.stellar.org"}/?addr=${kp.publicKey()}`);
  if (!fb.ok) throw new Error(`Friendbot answered ${fb.status}. Try again in a minute.`);
  const r = await untilIncluded(() => executeClassic(trustlineOp(usdc), kp.publicKey(), signer(kp)));
  if (r.status !== "confirmed") throw new Error(`trustline: ${r.error ?? r.status}`);
}));
const wasm = await new rpc.Server(MAINNET.rpcUrl).getContractWasmByContractId(EARN_USDC);
const wasmHash = createHash("sha256").update(wasm).digest();
console.log(`  earnUSDC vault ${EARN_USDC} runs code ${wasmHash.toString("hex")}`);
done("upload that code to Testnet", await untilIncluded(() => executeOp(Operation.uploadContractWasm({ wasm }), operator.publicKey(), signer(operator))));
const salt = randomBytes(32), op = addr(operator.publicKey());
const vault = StrKey.encodeContract(hash(xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
  networkId: hash(Buffer.from(NET.passphrase)),
  contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(new xdr.ContractIdPreimageFromAddress({ address: new Address(operator.publicKey()).toScAddress(), salt })),
})).toXDR()));
done("open a test vault with it", await untilIncluded(() => executeOp(Operation.createCustomContract({
  address: new Address(operator.publicKey()), wasmHash, salt,
  constructorArgs: [xdr.ScVal.scvString("SWITCH test vault"), xdr.ScVal.scvString("TESTVAULT"), addr(USDC), xdr.ScVal.scvU32(6), op], // 6 extra decimals for the shares, as on Mainnet (the code asks for 3 or more)
}), operator.publicKey(), signer(operator))));
console.log(`  test vault ${vault}`);

console.log("\n1. A saver puts 200 USDC in the vault");
// Testnet has no shop for this USDC, so the saver and the buyer borrow theirs from Pool B against test XLM.
for (const [who, kp] of [["saver", seller], ["buyer", buyer]] as const) {
  await call(`${who} gets test USDC`, kp, POOL, "submit", submitArgs(kp.publicKey(), [
    { type: REQUEST.SupplyCollateral, asset: XLM, amount: 9_000n * UNIT }, { type: REQUEST.Borrow, asset: USDC, amount: 205n * UNIT },
  ]));
}
const me = addr(seller.publicKey());
await call("save 200 USDC", seller, vault, "deposit", [i128(SAVED), me, me, me]);
const shares = await tokenBalance(vault, seller.publicKey());

console.log("\n2. The vault's operator lends out 96% of it");
await call("register the operator's wallet", operator, vault, "add_subaccount", [op, op, xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Wallet")])]);
await call("set the operator", operator, vault, "set_operator", [op, op]);
await call("lend it out", operator, vault, "deposit_to_subaccount", [op, op, i128(LENT)]);
const cashBefore = await tokenBalance(USDC, vault);
console.log(`  savings in the vault: ${usd(BigInt((await read<bigint>(vault, "total_assets")).value))}, cash: ${usd(cashBefore)}`);

console.log("\n3. The saver asks for 200 USDC back");
let refused = "";
try { await prepareCall(vault, "withdraw", [i128(SAVED), me, me, me], seller.publicKey(), VAULT_ERRORS); } catch (e) { refused = (e as Error).message.replace("simulation failed: ", ""); }
if (!refused) throw new Error("the vault could pay, so there is nothing to show");
console.log(`  refused. ${refused}`);

console.log("\n4. The saver signs one offer and a buyer takes it");
const { ledger } = await read<bigint>(USDC, "balance", addr(vault));
const offer: Offer = {
  seller: seller.publicKey(), door: { kind: "Shares", place: vault }, asset: USDC, amount: shares,
  start: ledger, end: ledger + 200, maxDiscountBps: 200, minReceive: SAVED * 98n / 100n, id: 1n,
};
const link = encodeOffer(await signOffer(SEAT, offer, seller));
const quote = await readQuote(SEAT, offer), before = await tokenBalance(USDC, seller.publicKey());
const swap = done("buyer takes the offer", await untilIncluded(() => takeOffer(SEAT, decodeOffer(SEAT, link), buyer.publicKey(), quote.value, signer(buyer))));
const received = (await tokenBalance(USDC, seller.publicKey())) - before, cashAfter = await tokenBalance(USDC, vault);
if ((await tokenBalance(vault, buyer.publicKey())) !== shares) throw new Error("the buyer did not get the shares");
console.log(`  the saver received ${usd(received)}, and the buyer holds the shares`);
console.log(`  cash in the vault: ${usd(cashAfter)}, ${cashAfter === cashBefore ? "the same as before" : "changed"}`);

console.log("\n5. The test USDC goes back to Pool B");
done("operator returns what was lent", await untilIncluded(() => executeClassic(Operation.payment({ destination: buyer.publicKey(), asset: usdc, amount: fmt(LENT, 7) }), operator.publicKey(), signer(operator))));
for (const [who, kp] of [["saver", seller], ["buyer", buyer]] as const) {
  const held = await tokenBalance(USDC, kp.publicKey());
  await call(`${who} returns the test USDC`, kp, POOL, "submit", submitArgs(kp.publicKey(), [{ type: REQUEST.Repay, asset: USDC, amount: held < 205n * UNIT ? held : 205n * UNIT }]));
}
console.log(`\nDone. The vault refused the withdrawal, and the saver still left with ${usd(received)}.\nThe swap: ${swap.explorer}`);
