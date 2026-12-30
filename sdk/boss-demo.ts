// The bad boss, on Stellar Testnet. Two fresh accounts are made on the spot: a boss who promised a salary and tries every
// way out of it, and the worker who is paid anyway. The run gets its own Blend pool and its own play dollar
// (contracts/demo-stage), so prices and lending can be broken without touching anyone else. The account under attack is
// the same contract, with the same code, that the app uses (contracts/backed-account).
import { Keypair, Operation, StrKey, TransactionBuilder, hash, nativeToScVal, xdr, Address } from "@stellar/stellar-sdk";
import { NET, addr, fmt, read } from "./positions";
import { BACKED_ERRORS, drawPayCall, lockCall, isDue, openNow, openPayCall, readBacked, readPay, stopPayCall, topUpCall, unlockCall, type BackedAccount, type BackedCall, type PayView } from "./backed";
import { executeCall, executeOp, untilIncluded, type Receipt, type Signer } from "./tx";
import type { DemoEvent } from "./demo";

const UNIT = 10_000_000n;
const PRICE = 1_000_000n, DIP = 860_000n, CRASH = 100_000n; // XLM at $0.10, $0.086 and $0.01
const LOCKED = 7_000n * UNIT;
/** What the boss tries to take back: Blend itself would let it go, the promise does not. */
const TAKEN = 1_000n * UNIT, CRUMB = 12_347n;
export const SALARY = 300n * UNIT;
/** A "month" of the demo, in seconds, and how many there are. */
export const MONTH = 40, MONTHS = 3;

export interface BossDemoDeploy { assets: { XLM: string }; backed: { wasmHash: string; worldHash: string; stageHash: string; poolHash: string } }
export type Attack = "take" | "crash" | "freeze" | "stop";
export interface BossDemo {
  boss: string; worker: string;
  /** The contract that holds the promise. Set by `prepare`. */
  account(): string;
  prepare(): Promise<void>;
  /** What the app's keeper does every hour: sets the next month aside when it is time. Returns whether it did. */
  tend(): Promise<boolean>;
  /** Plays one way out of the promise. Returns what happened, in a sentence. */
  attack(how: Attack): Promise<string>;
  look(): Promise<{ account: BackedAccount; pay: PayView }>;
  /** The worker takes everything that is open. Returns the USDC received. */
  collect(): Promise<{ received: bigint; receipt: Receipt }>;
}

export function bossDemo(deploy: BossDemoDeploy, emit: (e: DemoEvent) => void, o: { friendbot?: string } = {}): BossDemo {
  const { XLM } = deploy.assets, H = deploy.backed;
  const boss = Keypair.random(), worker = Keypair.random(), keeper = Keypair.random();
  let stage = "", account = "";
  const ID = 0; // the first promise this account makes
  const usd = (v: bigint) => `${fmt(v, 7).slice(0, -5)} USDC`;
  const info = (text: string) => emit({ kind: "info", text });
  const signer = (kp: Keypair): Signer => async (x, { networkPassphrase }) => { const tx = TransactionBuilder.fromXDR(x, networkPassphrase); tx.sign(kp); return tx.toXDR(); };
  const record = (step: string, r: Receipt) => {
    emit({ kind: "tx", step, status: r.status, hash: r.hash, explorer: r.explorer, ...(r.error ? { error: r.error } : {}) });
    if (r.status !== "confirmed") throw new Error(`stopped at "${step}": ${r.error ?? r.status}`);
    return r;
  };
  const send = async (step: string, kp: Keypair, c: BackedCall) =>
    record(step, await untilIncluded(() => executeCall(c.contract, c.fn, c.args, kp.publicKey(), signer(kp), undefined, undefined, undefined, BACKED_ERRORS)));
  const direct = (step: string, fn: string, ...args: xdr.ScVal[]) => send(step, boss, { contract: stage, fn, args });
  const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" }), bytes = (h: string) => xdr.ScVal.scvBytes(Buffer.from(h, "hex"));

  /** Anyone may move pay into cash when the alarm rings. In the app a keeper does it, here a third account. */
  const hold = async () => {
    const { pay } = await readPay(account, ID);
    if (pay.held === pay.total) return "All of the pay was already in USDC.";
    await send("a stranger sees the alarm and sets the rest of the pay aside", keeper, topUpCall(account, ID));
    const now = await readPay(account, ID);
    info(`held for the worker: ${usd(now.pay.held)} of ${usd(now.pay.total)}`);
    return "At the first fall, a stranger moved all of the pay into USDC.";
  };

  /** One thing at a time: the keeper and the buttons share accounts, and an account sends one transaction at a time. */
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => { const next = last.then(work, work); last = next.catch(() => {}); return next; };
  const tend = async () => {
    const [view, { alarm }] = await Promise.all([readPay(account, ID), readBacked(account)]);
    if (alarm === "blocked" || !isDue(view, BigInt(Math.floor(Date.now() / 1000)), alarm)) return false;
    await send("the keeper sets more of the pay aside", keeper, topUpCall(account, ID));
    return true;
  };

  return {
    boss: boss.publicKey(), worker: worker.publicKey(), account: () => account,

    async prepare() {
      emit({ kind: "step", n: 1, title: "A boss and a worker open test accounts" });
      await Promise.all([boss, worker, keeper].map(async (kp) => {
        const fb = await fetch(`${o.friendbot ?? "https://friendbot.stellar.org"}/?addr=${kp.publicKey()}`);
        if (!fb.ok) throw new Error(`Friendbot answered ${fb.status}. Try again in a minute.`);
      }));
      emit({ kind: "step", n: 2, title: "This run gets its own lending pool" });
      const salt = Buffer.from(Keypair.random().rawPublicKey()), me = boss.publicKey();
      const hashes = xdr.ScVal.scvMap([["pool", H.poolHash], ["world", H.worldHash]].map(([k, v]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val: bytes(v) })));
      record("open the pool", await untilIncluded(() => executeOp(Operation.createCustomContract({
        address: new Address(me), wasmHash: Buffer.from(H.stageHash, "hex"), salt, constructorArgs: [addr(me), addr(me), addr(XLM), i128(PRICE), hashes],
      }), me, signer(boss))));
      stage = contractId(me, salt);
      await direct("fill the pool and open the boss's account", "open", bytes(H.wasmHash));
      account = String((await read<{ account: string }>(stage, "stage")).value.account);
      emit({ kind: "step", n: 3, title: "The boss locks XLM and promises a salary" });
      await send("lock 7,000 XLM", boss, lockCall(account, LOCKED));
      const start = Math.floor(Date.now() / 1000);
      await send(`promise ${usd(SALARY)}`, boss, openPayCall(account, { payee: worker.publicKey(), total: SALARY, start, end: start + MONTH * MONTHS, period: MONTH }));
      const { pay } = await readPay(account, ID);
      info(`already held in USDC, before any work: ${usd(pay.held)}`);
    },

    tend: () => inTurn(tend),

    attack: (how) => inTurn(async () => {
      await tend().catch(() => false); // as the keeper would have done by now
      if (how === "take") {
        emit({ kind: "step", n: 4, title: "The boss takes the XLM back" });
        const refused = "Refused. The pool would have let 1,000 XLM go, but the account keeps it while it covers the promise.";
        try {
          // A refusal normally shows before anything is sent. To put it on chain, a crumb is simulated and the real
          // amount is written into the transaction before the boss signs it.
          const raw = (v: bigint) => i128(v).toXDR("hex");
          const swap: Signer = (x, o) => signer(boss)(Buffer.from(Buffer.from(x, "base64").toString("hex").replaceAll(raw(CRUMB), raw(TAKEN)), "hex").toString("base64"), o);
          const c = unlockCall(account, CRUMB);
          const r = await untilIncluded(() => executeCall(c.contract, c.fn, c.args, boss.publicKey(), swap, undefined, undefined, undefined, BACKED_ERRORS));
          emit({ kind: "tx", step: "take 1,000 XLM back", status: r.status, hash: r.hash, explorer: r.explorer, ...(r.error ? { error: r.error } : {}) });
          if (r.status === "reverted") return refused;
        } catch (e) { // after a crash not even a crumb may go
          const m = (e as Error).message;
          if (!/NotCovered|InvalidHf/.test(m)) throw e;
          info(`refused. ${m.replace("simulation failed: ", "")}`);
          return "Refused. The XLM stays locked while it covers a promise.";
        }
        throw new Error("the contract let the XLM go, which must not happen");
      }
      if (how === "crash") {
        emit({ kind: "step", n: 5, title: "The boss crashes the price of XLM" });
        await direct("XLM falls 14%", "price", i128(DIP));
        const said = await hold();
        await direct("XLM falls 90%", "price", i128(CRASH));
        return `${said} Then XLM fell 90%, and the pay did not change.`;
      }
      if (how === "freeze") {
        emit({ kind: "step", n: 6, title: "The boss freezes the lending pool" });
        const { alarm } = await readBacked(account);
        let said = "All of the pay was already in USDC.";
        if (alarm !== "blocked") {
          await direct("a quarter of the pool's insurance leaves", "leave", i128(UNIT / 4n));
          const { pay } = await readPay(account, ID);
          if (pay.held < pay.total) {
            await send("the worker sees the alarm and sets the rest of the pay aside", worker, { contract: account, fn: "secure", args: [addr(worker.publicKey()), nativeToScVal(ID, { type: "u32" })] });
            said = "The pool's insurance began to leave, so the worker moved all of the pay into USDC.";
          }
        }
        await direct("the pool stops lending", "freeze");
        return `${said} Then the pool stopped lending, and the pay did not change.`;
      }
      emit({ kind: "step", n: 7, title: "The boss stops the salary" });
      const before = (await readPay(account, ID)).pay.total;
      await send("stop the salary", boss, stopPayCall(account, ID));
      const { pay } = await readPay(account, ID);
      info(`promise cut from ${usd(before)} to ${usd(pay.total)}`);
      return pay.total < before ? `Later months can be cancelled. The time already worked and the month of notice cannot, so ${usd(pay.total)} stays.` : `Too late. All ${usd(pay.total)} is worked or inside the notice, so it stays.`;
    }),

    async look() {
      const [a, pay] = await Promise.all([readBacked(account), readPay(account, ID)]);
      return { account: a, pay };
    },

    collect: () => inTurn(async () => {
      await tend().catch(() => false);
      emit({ kind: "step", n: 8, title: "The worker takes the pay" });
      const { pay } = await readPay(account, ID);
      // A few seconds behind the clock, so the amount is open whichever ledger the transaction lands in.
      const amount = openNow(pay, BigInt(Math.floor(Date.now() / 1000) - 10));
      if (amount <= 0n) throw new Error("Nothing is open yet. Wait a few seconds.");
      const receipt = await send(`the worker takes ${usd(amount)}`, worker, drawPayCall(account, ID, worker.publicKey(), amount));
      return { received: amount, receipt };
    }),
  };
}

function contractId(deployer: string, salt: Buffer): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
    networkId: hash(Buffer.from(NET.passphrase)),
    contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(new xdr.ContractIdPreimageFromAddress({ address: new Address(deployer).toScAddress(), salt })),
  }));
  return StrKey.encodeContract(hash(preimage.toXDR()));
}
