// The way out of a dry pool, on Stellar Testnet with fresh accounts and no wallet:
// 1. this run gets two Blend pools of its own (contracts/demo-pools), so Pool A can be broken without touching anyone
// 2. three savers put 500 dollars in Pool A, and on the same day each signs a way out and puts it on the public list
// 3. Leo and Nina borrow the 500. The fastest saver leaves with the cash and the pool is frozen: Blend refuses the three
// 4. one of them shows the contract that the pool cannot pay, and the discount starts to grow
// 5. Leo finds the offers on the list and pays back his loan. In the same transaction two savers are out
// 6. Nina has no dollars, so she moves her loan to Pool B. That lets the third saver out
// `newSaverDemo` is the other case, with no borrower who acts: a new saver's money lets the waiting saver out.
// The contracts at work (way-out, its till, offer-board) are the shared ones; the pools run Blend's own code, the dollar
// is a play dollar. In the app the discount grows over a day or a week. Here it takes about half a minute.
import { Keypair, Operation, StrKey, TransactionBuilder, hash, nativeToScVal, xdr, Address } from "@stellar/stellar-sdk";
import { NET, addr, fmt, getReserve, read, server } from "./positions";
import { REQUEST, submitArgs, tokenBalance, type BlendRequest } from "./credit";
import { executeCall, executeOp, prepareCall, untilIncluded, type Receipt, type Signer } from "./tx";
import { WAY_OUT_ERRORS, changedOpenOfferRefused, leastRepay, signOpenOffer, markOffers, takeOpenOffers, takenAgainRefused, type How, type SignedOpenOffer } from "./way-out";
import { postArgs, readBoard } from "./offer-board";
import { depositsIn } from "./seat";
import type { DemoEvent } from "./demo";

const UNIT = 10_000_000n;
const PRICE = 2_000_000n; // XLM at $0.20
export const SAVERS = [{ name: "Maya", saved: 200n * UNIT }, { name: "Ravi", saved: 200n * UNIT }, { name: "Ana", saved: 100n * UNIT }] as const;
/** Leo pays back and lets Maya and Ana out, Nina moves her loan and lets Ravi out. */
const BORROWERS = [{ name: "Leo", loan: 300n * UNIT, frees: [0, 2] }, { name: "Nina", loan: 200n * UNIT, frees: [1] }] as const;
const BACKING = 6_000n * UNIT, RISE = 6, MAX_BPS = 100;

export interface TogetherDeploy { assets: { XLM: string }; wayOut: { contract: string; till: string; board: string; demoHash: string; worldHash: string; poolHash: string } }
/** One borrower's transaction. */
export interface Exit {
  /** What each saver has received so far, in the order of SAVERS. */
  received: bigint[];
  /** What the borrower gained, and what they still owe on each pool. */
  gain: bigint; owesA: bigint; owesB: bigint;
  cashBefore: bigint; cashAfter: bigint;
  receipt: Receipt;
}
export interface TogetherDemo {
  prepare(): Promise<void>;
  /** All three savers ask for their money, and one shows the contract that the pool cannot pay. Returns the cash it has. */
  ask(): Promise<{ refused: string; cash: bigint }>;
  payBack(): Promise<Exit>;
  /** After `payBack`. */
  move(): Promise<Exit>;
  /** After `payBack`: someone uses a taken offer again, or changes it and keeps the saver's signature. Sends nothing. */
  cheat(how: "again" | "change"): Promise<string>;
}

const usd = (v: bigint) => `${fmt(v, 7).slice(0, -5)} dollars`;
const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" }), bytes = (h: string) => xdr.ScVal.scvBytes(Buffer.from(h, "hex"));
const least = (amount: bigint) => amount - (amount * BigInt(MAX_BPS)) / 10_000n;
const signer = (kp: Keypair): Signer => async (x, { networkPassphrase }) => { const tx = TransactionBuilder.fromXDR(x, networkPassphrase); tx.sign(kp); return tx.toXDR(); };

/** What both runs below need: sending with a line for each transaction, and two pools of their own. */
function stage(deploy: TogetherDeploy, emit: (e: DemoEvent) => void, friendbot = "https://friendbot.stellar.org") {
  const { XLM } = deploy.assets, W = deploy.wayOut;
  const info = (text: string) => emit({ kind: "info", text });
  const record = (step: string, r: Receipt) => {
    emit({ kind: "tx", step, status: r.status, hash: r.hash, explorer: r.explorer, ...(r.error ? { error: r.error } : {}) });
    if (r.status !== "confirmed") throw new Error(`stopped at "${step}": ${r.error ?? r.status}`);
    return r;
  };
  const send = async (step: string, kp: Keypair, contract: string, fn: string, args: xdr.ScVal[]) =>
    record(step, await untilIncluded(() => executeCall(contract, fn, args, kp.publicKey(), signer(kp))));
  const fund = (all: Keypair[]) => Promise.all(all.map(async (kp) => {
    const fb = await fetch(`${friendbot}/?addr=${kp.publicKey()}`);
    if (!fb.ok) throw new Error(`Friendbot answered ${fb.status}. Try again in a minute.`);
  }));
  /** Two pools with the first money in them, and play dollars for each person in the list. */
  async function pools(director: Keypair, first: [Keypair, bigint][]) {
    const me = director.publicKey(), salt = Buffer.from(Keypair.random().rawPublicKey());
    record("open Pool A and Pool B", await untilIncluded(() => executeOp(Operation.createCustomContract({
      address: new Address(me), wasmHash: Buffer.from(W.demoHash, "hex"), salt, constructorArgs: [addr(me), addr(XLM), i128(PRICE), bytes(W.poolHash), bytes(W.worldHash)],
    }), me, signer(director))));
    const demo = contractId(me, salt);
    await send("put the first money in both pools", director, demo, "open", [xdr.ScVal.scvVec(first.map(([kp, v]) => xdr.ScVal.scvVec([addr(kp.publicKey()), i128(v)])))]);
    const p = (await read<{ world: string; dry: string; open: string }>(demo, "pools")).value;
    return { demo, A: String(p.dry), B: String(p.open), USD: String(p.world) };
  }
  const signOut = async (kp: Keypair, place: string, asset: string, amount: bigint) => {
    const { sequence } = await server().getLatestLedger();
    return signOpenOffer(W, { seller: kp.publicKey(), door: { kind: "Blend", place, collateral: false }, asset, amount, start: sequence, end: sequence + 1_000, rise: RISE, maxDiscountBps: MAX_BPS, id: 1n }, kp);
  };
  const post = (name: string, kp: Keypair, s: SignedOpenOffer) => send(`${name}'s way out is on the public list`, kp, W.board, "post", postArgs(W, s));
  const borrow = (name: string, kp: Keypair, pool: string, dollar: string, loan: bigint) =>
    send(`${name} locks 6,000 XLM and borrows ${usd(loan)}`, kp, pool, "submit", submitArgs(kp.publicKey(), [{ type: REQUEST.SupplyCollateral, asset: XLM, amount: BACKING }, { type: REQUEST.Borrow, asset: dollar, amount: loan }]));
  /** Empty when the pool could pay. */
  const refusal = (kp: Keypair, pool: string, dollar: string, amount: bigint) =>
    prepareCall(pool, "submit", submitArgs(kp.publicKey(), [{ type: REQUEST.Withdraw, asset: dollar, amount }]), kp.publicKey()).then(() => "", (e) => (e as Error).message.replace("simulation failed: ", ""));
  const until = async (ledger: number) => { while ((await server().getLatestLedger()).sequence < ledger) await new Promise((r) => setTimeout(r, 2000)); };
  return { info, record, send, fund, pools, signOut, post, borrow, refusal, until };
}

export function togetherDemo(deploy: TogetherDeploy, emit: (e: DemoEvent) => void, o: { friendbot?: string } = {}): TogetherDemo {
  const { XLM } = deploy.assets, W = deploy.wayOut, { info, record, send, fund, pools, signOut, post, borrow, refusal, until } = stage(deploy, emit, o.friendbot);
  const savers = SAVERS.map(() => Keypair.random()), borrowers = BORROWERS.map(() => Keypair.random()), fastest = Keypair.random();
  const [leo, nina] = borrowers;
  let demo = "", A = "", B = "", USD = "";
  let signed: SignedOpenOffer[] = [], ripe = 0;
  const submit = (step: string, kp: Keypair, reqs: BlendRequest[]) => send(step, kp, A, "submit", submitArgs(kp.publicKey(), reqs));
  const owes = async (pool: string, kp: Keypair) => {
    const [{ value: p }, r] = await Promise.all([read<{ liabilities: Record<string, bigint> }>(pool, "get_positions", addr(kp.publicKey())), getReserve(pool, USD)]);
    return (BigInt(p.liabilities[String(r.config.index)] ?? 0n) * BigInt(r.data.d_rate) + 10n ** 12n - 1n) / 10n ** 12n;
  };

  /** A borrower finds the offers on the public list and takes the ones that fit the loan. */
  async function takeOut(i: 0 | 1, step: string): Promise<Exit> {
    const kp = borrowers[i], me = kp.publicKey(), mine = BORROWERS[i].frees.map((n) => savers[n].publicKey());
    await until(ripe);
    const [list, reserve, debt, cashBefore, had] = await Promise.all([
      readBoard(W, A, USD), getReserve(A, USD), owes(A, kp), tokenBalance(USD, A), tokenBalance(USD, me),
    ]);
    const take = list.filter((s) => mine.includes(s.offer.seller));
    if (take.length !== mine.length) throw new Error("the list does not show every offer yet. Try again.");
    // A little over the debt, because interest runs until the transaction lands. What is too much comes back.
    const total = take.reduce((sum, s) => sum + s.offer.amount, 0n), whole = debt + debt / 100_000n + 10n, needed = leastRepay(reserve, total);
    const amount = whole > needed ? whole : needed, gain = (total * BigInt(MAX_BPS)) / 10_000n;
    const how: How = i === 0 ? { kind: "Repay", pool: A, amount } : { kind: "Move", move: { from: A, to: B, repay: amount, collateral: XLM, withdraw: BACKING, deposit: BACKING } };
    const receipt = record(step, await untilIncluded(() => takeOpenOffers(W.contract, take, me, how, gain, signer(kp))));
    const [cashAfter, owesA, owesB, has, received] = await Promise.all([
      tokenBalance(USD, A), owes(A, kp), owes(B, kp), tokenBalance(USD, me), Promise.all(savers.map((s) => tokenBalance(USD, s.publicKey()))),
    ]);
    BORROWERS[i].frees.forEach((n) => info(`${SAVERS[n].name} received ${usd(received[n])}`));
    info(`${BORROWERS[i].name} earned ${usd(gain)} and owes ${usd(owesA)} to Pool A${i === 0 ? "" : ` and ${usd(owesB)} to Pool B`}`);
    info(`cash in Pool A: ${usd(cashBefore)} before, ${usd(cashAfter)} after`);
    const paid = i === 0 ? debt : 0n; // the one who moves brings no dollars
    if (BORROWERS[i].frees.some((n) => received[n] !== least(SAVERS[n].saved)) || owesA !== 0n || cashAfter < cashBefore || has < had - paid + gain - 1_000n)
      throw new Error("the amounts on chain are not what they should be");
    return { received, gain, owesA, owesB, cashBefore, cashAfter, receipt };
  }

  return {
    async prepare() {
      emit({ kind: "step", n: 1, title: "This run gets two lending pools of its own" });
      await fund([...savers, ...borrowers, fastest]);
      // Leo gets one dollar of his own, for the interest.
      ({ demo, A, B, USD } = await pools(fastest, [...savers.map((kp, i): [Keypair, bigint] => [kp, SAVERS[i].saved]), [leo, UNIT]]));

      emit({ kind: "step", n: 2, title: "Three people save in Pool A, and each signs a way out on the same day" });
      await Promise.all(savers.map((kp, i) => submit(`${SAVERS[i].name} saves ${usd(SAVERS[i].saved)}`, kp, [{ type: REQUEST.Supply, asset: USD, amount: SAVERS[i].saved }])));
      signed = await Promise.all(SAVERS.map((x, i) => signOut(savers[i], A, USD, x.saved)));
      info("each offer: if this pool cannot pay me, let me out for at most 1% less. It names nobody and sends no money");
      // One after the other, because every post makes the same list longer. The loans come after, because a post reads the pool.
      for (const [i, x] of signed.entries()) await post(SAVERS[i].name, savers[i], x);
      await Promise.all(borrowers.map((kp, i) => borrow(BORROWERS[i].name, kp, A, USD, BORROWERS[i].loan)));

      emit({ kind: "step", n: 3, title: "The fastest saver leaves with the cash, and the pool is frozen" });
      await Promise.all([
        send("Nina spends the money", nina, USD, "transfer", [addr(nina.publicKey()), addr(fastest.publicKey()), i128(BORROWERS[1].loan)]),
        send("the cash is gone and Pool A is frozen", fastest, demo, "run_dry", []),
      ]);
    },

    async ask() {
      const said = await Promise.all(savers.map((kp, i) => refusal(kp, A, USD, SAVERS[i].saved)));
      if (said.some((s) => !s)) throw new Error("Pool A could still pay, so there is nothing to show. Try again.");
      SAVERS.forEach((s, i) => info(`${s.name} asks for ${usd(s.saved)}. Refused: ${said[i]}`));

      emit({ kind: "step", n: 4, title: "Maya shows the contract that the pool cannot pay" });
      const mark = record("Pool A is marked dry", await untilIncluded(() => markOffers(W.contract, signed.map((s) => s.offer), savers[0].publicKey(), signer(savers[0]))));
      ripe = mark.ledger + RISE;
      info("from here the discount grows from 0 to 1%, in half a minute. In the app it takes a day or a week");
      return { refused: said[0], cash: await tokenBalance(USD, A) };
    },

    async payBack() {
      emit({ kind: "step", n: 5, title: "Leo pays back his loan, and two savers leave with his repayment" });
      return takeOut(0, "Leo's loan is paid, Maya and Ana are out");
    },

    async move() {
      emit({ kind: "step", n: 6, title: "Nina has no dollars. She moves her loan to Pool B, and the third saver leaves" });
      return takeOut(1, "Nina's loan is in Pool B, Ravi is out");
    },

    async cheat(how) {
      if (!ripe) throw new Error("nobody has taken an offer yet");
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

/** A way out that no borrower takes: a new saver does. */
export interface NewSaver { refused: string; received: bigint; paid: bigint; savings: bigint; cashBefore: bigint; cashAfter: bigint; receipt: Receipt }
/** When no borrower pays back: the pool is lent out, and somebody who comes to save takes the waiting saver's place. Two
 *  pools of its own and four fresh accounts. The pool is not frozen here, because a frozen pool takes no new savings. */
export async function newSaverDemo(deploy: TogetherDeploy, emit: (e: DemoEvent) => void, o: { friendbot?: string } = {}): Promise<NewSaver> {
  const { info, record, send, fund, pools, signOut, post, borrow, refusal, until } = stage(deploy, emit, o.friendbot), W = deploy.wayOut;
  const [director, maya, leo, zoe] = Array.from({ length: 4 }, () => Keypair.random()), amount = SAVERS[0].saved, me = zoe.publicKey();
  emit({ kind: "step", n: 1, title: "Maya saves 200 and signs her way out on the same day" });
  await fund([director, maya, leo, zoe]);
  const { A, USD } = await pools(director, [[maya, amount], [zoe, amount]]);
  await send(`Maya saves ${usd(amount)}`, maya, A, "submit", submitArgs(maya.publicKey(), [{ type: REQUEST.Supply, asset: USD, amount }]));
  const signed = await signOut(maya, A, USD, amount);
  await post("Maya", maya, signed);

  emit({ kind: "step", n: 2, title: "Leo borrows nearly all the cash, and the pool refuses Maya" });
  await borrow("Leo", leo, A, USD, 560n * UNIT);
  const refused = await refusal(maya, A, USD, amount);
  if (!refused) throw new Error("Pool A could still pay, so there is nothing to show. Try again.");
  info(`Maya asks for ${usd(amount)}. Refused: ${refused}`);
  const mark = record("Pool A is marked dry", await untilIncluded(() => markOffers(W.contract, [signed.offer], maya.publicKey(), signer(maya))));

  emit({ kind: "step", n: 3, title: "Zoe comes to save 200. Her money lets Maya out, and Maya's savings become hers" });
  await until(mark.ledger + RISE);
  const [offers, cashBefore, had] = await Promise.all([readBoard(W, A, USD), tokenBalance(USD, A), tokenBalance(USD, me)]);
  const take = offers.filter((s) => s.offer.seller === maya.publicKey());
  if (!take.length) throw new Error("the list does not show the offer yet. Try again.");
  const receipt = record("Zoe saves, Maya is out", await untilIncluded(() => takeOpenOffers(W.contract, take, me, { kind: "Save" }, amount - least(amount), signer(zoe))));
  const [received, left, cashAfter, held] = await Promise.all([tokenBalance(USD, maya.publicKey()), tokenBalance(USD, me), tokenBalance(USD, A), depositsIn(A, me)]);
  const paid = had - left, savings = held.find((d) => d.asset === USD && !d.collateral)?.amount ?? 0n;
  info(`Maya received ${usd(received)}`);
  info(`Zoe paid ${usd(paid)} and has ${usd(savings + 10n)} saved in Pool A`);
  info(`cash in Pool A: ${usd(cashBefore)} before, ${usd(cashAfter)} after. Zoe now waits in Maya's place, and can sign a way out of her own`);
  if (received !== least(amount) || paid !== received || savings + 10n < amount || cashAfter < cashBefore) throw new Error("the amounts on chain are not what they should be");
  return { refused, received, paid, savings, cashBefore, cashAfter, receipt };
}

function contractId(deployer: string, salt: Buffer): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
    networkId: hash(Buffer.from(NET.passphrase)),
    contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(new xdr.ContractIdPreimageFromAddress({ address: new Address(deployer).toScAddress(), salt })),
  }));
  return StrKey.encodeContract(hash(preimage.toXDR()));
}
