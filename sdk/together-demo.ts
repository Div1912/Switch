// "Leave together", on Stellar Testnet with fresh accounts and no wallet:
// 1. this run gets two Blend pools of its own (contracts/demo-pools), so Pool A can be broken without touching anyone
// 2. three savers put 500 dollars in Pool A, and Leo borrows 500 against his XLM and spends them
// 3. the fastest saver leaves with the cash and the pool is frozen: the three ask for their money and Blend refuses
// 4. each saver signs one offer that names nobody
// 5. Leo moves his loan to Pool B and takes the three offers along. One transaction, and he brings no dollars
// The contract at work (contracts/way-out) is the shared one; the pools run Blend's own code, the dollar is a play dollar.
import { Keypair, Operation, StrKey, TransactionBuilder, hash, nativeToScVal, xdr, Address } from "@stellar/stellar-sdk";
import { NET, addr, fmt, getReserve, read } from "./positions";
import { REQUEST, submitArgs, tokenBalance, type BlendRequest } from "./credit";
import { executeCall, executeOp, prepareCall, untilIncluded, type Receipt, type Signer } from "./tx";
import { WAY_OUT_ERRORS, changedOpenOfferRefused, leastRepay, signOpenOffer, takeOpenOffers, takenAgainRefused, type OpenOffer, type SignedOpenOffer } from "./way-out";
import type { DemoEvent } from "./demo";

const UNIT = 10_000_000n;
const PRICE = 2_000_000n; // XLM at $0.20
export const SAVERS = [{ name: "Maya", saved: 200n * UNIT }, { name: "Ravi", saved: 200n * UNIT }, { name: "Ana", saved: 100n * UNIT }] as const;
export const LOAN = 500n * UNIT, BACKING = 6_000n * UNIT;

export interface TogetherDeploy { assets: { XLM: string }; wayOut: { contract: string; till: string; demoHash: string; worldHash: string; poolHash: string } }
export interface Together {
  /** What each saver received, in the order of SAVERS. */
  received: bigint[];
  /** What Leo gained, and what he still owes on each pool. */
  gain: bigint; owesA: bigint; owesB: bigint;
  cashBefore: bigint; cashAfter: bigint;
  receipt: Receipt;
}
export interface TogetherDemo {
  prepare(): Promise<void>;
  /** All three savers ask for their money. Returns why the pool refused and the cash it has. */
  ask(): Promise<{ refused: string; cash: bigint }>;
  leave(): Promise<Together>;
  /** After `leave`: someone uses a taken offer again, or changes it and keeps the saver's signature. Sends nothing. */
  cheat(how: "again" | "change"): Promise<string>;
}

export function togetherDemo(deploy: TogetherDeploy, emit: (e: DemoEvent) => void, o: { friendbot?: string } = {}): TogetherDemo {
  const { XLM } = deploy.assets, W = deploy.wayOut;
  const savers = SAVERS.map(() => Keypair.random()), leo = Keypair.random(), fastest = Keypair.random();
  let demo = "", A = "", B = "", USD = "";
  let signed: SignedOpenOffer[] = [];
  const usd = (v: bigint) => `${fmt(v, 7).slice(0, -5)} dollars`;
  const info = (text: string) => emit({ kind: "info", text });
  const signer = (kp: Keypair): Signer => async (x, { networkPassphrase }) => { const tx = TransactionBuilder.fromXDR(x, networkPassphrase); tx.sign(kp); return tx.toXDR(); };
  const record = (step: string, r: Receipt) => {
    emit({ kind: "tx", step, status: r.status, hash: r.hash, explorer: r.explorer, ...(r.error ? { error: r.error } : {}) });
    if (r.status !== "confirmed") throw new Error(`stopped at "${step}": ${r.error ?? r.status}`);
    return r;
  };
  const send = async (step: string, kp: Keypair, contract: string, fn: string, args: xdr.ScVal[]) =>
    record(step, await untilIncluded(() => executeCall(contract, fn, args, kp.publicKey(), signer(kp))));
  const submit = (step: string, kp: Keypair, reqs: BlendRequest[]) => send(step, kp, A, "submit", submitArgs(kp.publicKey(), reqs));
  const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" }), bytes = (h: string) => xdr.ScVal.scvBytes(Buffer.from(h, "hex"));
  const owes = async (pool: string) => {
    const [{ value: p }, r] = await Promise.all([read<{ liabilities: Record<string, bigint> }>(pool, "get_positions", addr(leo.publicKey())), getReserve(pool, USD)]);
    return (BigInt(p.liabilities[String(r.config.index)] ?? 0n) * BigInt(r.data.d_rate) + 10n ** 12n - 1n) / 10n ** 12n;
  };

  return {
    async prepare() {
      emit({ kind: "step", n: 1, title: "This run gets two lending pools of its own" });
      await Promise.all([...savers, leo, fastest].map(async (kp) => {
        const fb = await fetch(`${o.friendbot ?? "https://friendbot.stellar.org"}/?addr=${kp.publicKey()}`);
        if (!fb.ok) throw new Error(`Friendbot answered ${fb.status}. Try again in a minute.`);
      }));
      const me = fastest.publicKey(), salt = Buffer.from(Keypair.random().rawPublicKey());
      record("open Pool A and Pool B", await untilIncluded(() => executeOp(Operation.createCustomContract({
        address: new Address(me), wasmHash: Buffer.from(W.demoHash, "hex"), salt, constructorArgs: [addr(me), addr(XLM), i128(PRICE), bytes(W.poolHash), bytes(W.worldHash)],
      }), me, signer(fastest))));
      demo = contractId(me, salt);
      const list = xdr.ScVal.scvVec(savers.map((kp, i) => xdr.ScVal.scvVec([addr(kp.publicKey()), i128(SAVERS[i].saved)])));
      await send("put the first money in both pools", fastest, demo, "open", [list]);
      const p = (await read<{ world: string; dry: string; open: string }>(demo, "pools")).value;
      [A, B, USD] = [String(p.dry), String(p.open), String(p.world)];

      emit({ kind: "step", n: 2, title: "Three people save in Pool A, and Leo borrows there" });
      await Promise.all(savers.map((kp, i) => submit(`${SAVERS[i].name} saves ${usd(SAVERS[i].saved)}`, kp, [{ type: REQUEST.Supply, asset: USD, amount: SAVERS[i].saved }])));
      await submit(`Leo locks 6,000 XLM and borrows ${usd(LOAN)}`, leo, [{ type: REQUEST.SupplyCollateral, asset: XLM, amount: BACKING }, { type: REQUEST.Borrow, asset: USD, amount: LOAN }]);

      emit({ kind: "step", n: 3, title: "The fastest saver leaves with the cash, and the pool is frozen" });
      await Promise.all([
        send("Leo spends the money", leo, USD, "transfer", [addr(leo.publicKey()), addr(me), i128(LOAN)]),
        send("the cash is gone and Pool A is frozen", fastest, demo, "run_dry", []),
      ]);
    },

    async ask() {
      const said = await Promise.all(savers.map((kp, i) =>
        prepareCall(A, "submit", submitArgs(kp.publicKey(), [{ type: REQUEST.Withdraw, asset: USD, amount: SAVERS[i].saved }]), kp.publicKey())
          .then(() => "", (e) => (e as Error).message.replace("simulation failed: ", ""))));
      if (said.some((s) => !s)) throw new Error("Pool A could still pay, so there is nothing to show. Try again.");
      SAVERS.forEach((s, i) => info(`${s.name} asks for ${usd(s.saved)}. Refused: ${said[i]}`));
      return { refused: said[0], cash: await tokenBalance(USD, A) };
    },

    async leave() {
      emit({ kind: "step", n: 4, title: "Each saver signs one offer that names nobody" });
      const [{ ledger }, reserve, debt, cashBefore, had] = await Promise.all([
        read<bigint>(USD, "balance", addr(A)), getReserve(A, USD), owes(A), tokenBalance(USD, A), tokenBalance(USD, leo.publicKey()),
      ]);
      const offers = SAVERS.map((s, i): OpenOffer => ({
        seller: savers[i].publicKey(), door: { kind: "Blend", place: A, collateral: false }, asset: USD, amount: s.saved,
        // Dated over an hour back, so the discount has already risen to about 1%. Nobody has to wait in the demo.
        start: ledger - 1_000, end: ledger + 1_000, maxDiscountBps: 200, id: 1n,
      }));
      signed = await Promise.all(offers.map((offer, i) => signOpenOffer(W, offer, savers[i])));
      info("each offer: let me out, for a discount that rises from 0 to 2%. We date them back, so it is at 1% now");

      emit({ kind: "step", n: 5, title: "Leo moves his loan to Pool B and takes them along" });
      info(`dollars Leo has: ${fmt(had, 7)}`);
      // A little over the debt, because interest runs until the transaction lands. What is too much comes back to Leo.
      const total = SAVERS.reduce((sum, s) => sum + s.saved, 0n), whole = debt + debt / 100_000n + 10n, least = leastRepay(reserve, total);
      const repay = whole > least ? whole : least;
      const receipt = record("Leo's loan and three savers leave Pool A", await untilIncluded(() => takeOpenOffers(
        W.contract, signed, leo.publicKey(), { kind: "Move", move: { from: A, to: B, repay, collateral: XLM, withdraw: BACKING, deposit: BACKING } }, 0n, signer(leo),
      )));
      const [cashAfter, owesA, owesB, got, received] = await Promise.all([
        tokenBalance(USD, A), owes(A), owes(B), tokenBalance(USD, leo.publicKey()), Promise.all(savers.map((kp) => tokenBalance(USD, kp.publicKey()))),
      ]);
      received.forEach((v, i) => info(`${SAVERS[i].name} received ${usd(v)}`));
      info(`Leo owes ${usd(owesA)} to Pool A and ${usd(owesB)} to Pool B`);
      info(`cash in Pool A: ${usd(cashBefore)} before, ${usd(cashAfter)} after`);
      const gain = total - received.reduce((a, b) => a + b, 0n);
      if (received.some((v) => v === 0n) || owesA !== 0n || cashAfter < cashBefore || got < had + gain) throw new Error("the amounts on chain are not what they should be");
      return { received, gain, owesA, owesB, cashBefore, cashAfter, receipt };
    },

    async cheat(how) {
      if (!signed.length) throw new Error("nobody has taken an offer yet");
      const [first] = signed;
      if (how === "change") {
        if (await changedOpenOfferRefused(W.contract, first, { ...first.offer, maxDiscountBps: 5_000, id: 2n }, leo.publicKey())) return "Maya's signature is not for this offer";
        throw new Error("Testnet did not answer. Try again.");
      }
      const said = await takenAgainRefused(W.contract, first.offer, leo.publicKey());
      if (said === WAY_OUT_ERRORS[3]) return said;
      throw new Error("Testnet did not answer. Try again.");
    },
  };
}

function contractId(deployer: string, salt: Buffer): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
    networkId: hash(Buffer.from(NET.passphrase)),
    contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(new xdr.ContractIdPreimageFromAddress({ address: new Address(deployer).toScAddress(), salt })),
  }));
  return StrKey.encodeContract(hash(preimage.toXDR()));
}
