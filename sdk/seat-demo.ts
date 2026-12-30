// The way out of an empty pool, on Stellar Testnet with the real Blend V2 pools and three fresh accounts:
// 1. a saver puts 200 USDC in Pool A
// 2. one big borrower takes almost all of Pool A's cash, as on Mainnet on Dec 24, 2026. Its test XLM grows with
//    the cash, so the demo works however much people save in the pool
// 3. the saver asks for the money back and Blend refuses
// 4. the saver signs one offer, a buyer takes it: the saver is paid and Pool A's cash does not move
// 5. everyone pays back, so the pools are ready for the next run
// `seatDemo` gives the parts, so a page can stop and let a person press Withdraw and Leave (apps/web/lib/SaverDemo.tsx).
// `runSeatDemo` runs them in a row, for `npm run demo:seat` and /api/try. The accounts hold test money only.
import { Asset, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { addr, fmt, getReserve, read } from "./positions";
import { REQUEST, USDC_CLASSIC, readMarket, submitArgs, tokenBalance, type BlendRequest } from "./credit";
import { executeCall, executeClassic, prepareCall, trustlineOp, untilIncluded, type Receipt, type Signer } from "./tx";
import { changedOfferRefused, decodeOffer, depositsIn, encodeOffer, readQuote, signOffer, takeOffer, type Offer, type SignedOffer } from "./seat";
import type { DemoEvent } from "./demo";

const UNIT = 10_000_000n;
const SAVED = 200n * UNIT;
const FIRST_BACKING = 9_500n * UNIT, TOP_UP = 9_990n * UNIT, MAX_TOP_UPS = 12;

/** Test XLM a borrower must put in to owe `debt`, with 3% to spare. Prices and factors have 7 decimals, as Blend gives them. */
export const backingFor = (debt: bigint, m: { collPrice: bigint; debtPrice: bigint; cFactor: number; lFactor: number }): bigint =>
  debt * m.debtPrice * UNIT * UNIT * 103n / (m.collPrice * BigInt(m.cFactor) * BigInt(m.lFactor) * 100n) + 1n;

export interface SeatDemoDeploy { pools: { A: string; B: string }; assets: { XLM: string; USDC: string }; seatSwap: { contract: string } }
export interface SeatDemoLeft { received: bigint; cashBefore: bigint; cashAfter: bigint; swap: Receipt }
export interface SeatDemoResult extends SeatDemoLeft { seller: string; buyer: string; refused: string }
export interface SeatDemo {
  seller: string;
  buyer: string;
  /** The three test accounts, so that a run whose page was closed can still be paid back. */
  secrets: string[];
  prepare(): Promise<void>;
  /** The saver asks the pool for the money. Returns why the pool refused and the cash it has. */
  ask(): Promise<{ refused: string; cash: bigint }>;
  leave(): Promise<SeatDemoLeft>;
  /** After `leave`: a buyer who tries to use the taken offer again, or to change it and keep the saver's signature. Sends
   *  nothing. Returns the refusal, and throws when the answer was something else. */
  cheat(how: "again" | "change"): Promise<string>;
  payBack(): Promise<void>;
}

export function seatDemo(deploy: SeatDemoDeploy, emit: (e: DemoEvent) => void, o: { friendbot?: string; secrets?: string[] } = {}): SeatDemo {
  const { A, B } = deploy.pools, { XLM, USDC } = deploy.assets, seat = deploy.seatSwap.contract;
  const [seller, buyer, whale] = o.secrets?.length === 3 ? o.secrets.map((s) => Keypair.fromSecret(s)) : [Keypair.random(), Keypair.random(), Keypair.random()];
  const usd = (v: bigint) => `${fmt(v, 7).slice(0, -5)} USDC`;
  const info = (text: string) => emit({ kind: "info", text });
  const signer = (kp: Keypair): Signer => async (x, { networkPassphrase }) => { const tx = TransactionBuilder.fromXDR(x, networkPassphrase); tx.sign(kp); return tx.toXDR(); };
  const record = (step: string, r: Receipt) => {
    emit({ kind: "tx", step, status: r.status, hash: r.hash, explorer: r.explorer, ...(r.error ? { error: r.error } : {}) });
    if (r.status !== "confirmed") throw new Error(`stopped at "${step}": ${r.error ?? r.status}`);
    return r;
  };
  const submit = async (step: string, kp: Keypair, pool: string, reqs: BlendRequest[]) =>
    record(step, await untilIncluded(() => executeCall(pool, "submit", submitArgs(kp.publicKey(), reqs), kp.publicKey(), signer(kp))));
  const cash = () => tokenBalance(USDC, A);
  let taken: SignedOffer | null = null;

  /** One Friendbot account gives 10,000 XLM. When the pool holds more cash than that can borrow, more accounts send theirs. */
  const topUp = async () => {
    const kp = Keypair.random();
    const fb = await fetch(`${o.friendbot ?? "https://friendbot.stellar.org"}/?addr=${kp.publicKey()}`);
    if (!fb.ok) throw new Error(`Friendbot answered ${fb.status}. Try again in a minute.`);
    const pay = Operation.payment({ destination: whale.publicKey(), asset: Asset.native(), amount: String(TOP_UP / UNIT) });
    const r = await untilIncluded(() => executeClassic(pay, kp.publicKey(), signer(kp)));
    if (r.status !== "confirmed") throw new Error(`test XLM for the big borrower: ${r.error ?? r.status}`);
  };

  /** The big borrower takes all the cash Blend lets anyone borrow, with as much test XLM behind it as that needs. */
  let backed = 0n, borrowed = 0n;
  const empty = async () => {
    const [r, m] = await Promise.all([getReserve(A, USDC), readMarket(A, XLM, USDC)]);
    const supplied = BigInt(r.data.b_supply) * BigInt(r.data.b_rate) / 10n ** 12n, owed = BigInt(r.data.d_supply) * BigInt(r.data.d_rate) / 10n ** 12n;
    const take = supplied * (BigInt(r.config.max_util) - 5_000n) / UNIT - owed;
    if (take <= 0n) return;
    if (m.collPrice === 0n || m.debtPrice === 0n) throw new Error("Pool A has no price right now. Try again in a minute.");
    const short = backingFor(borrowed + take, m) - (backed || FIRST_BACKING);
    const topUps = short > 0n ? Number((short + TOP_UP - 1n) / TOP_UP) : 0;
    if (topUps > MAX_TOP_UPS) throw new Error("Pool A holds more test cash than this demo can borrow. Try again later.");
    await Promise.all(Array.from({ length: topUps }, topUp));
    const add = (backed ? 0n : FIRST_BACKING) + BigInt(topUps) * TOP_UP;
    await submit("big borrower empties Pool A", whale, A, [
      ...(add > 0n ? [{ type: REQUEST.SupplyCollateral, asset: XLM, amount: add }] : []), { type: REQUEST.Borrow, asset: USDC, amount: take },
    ]);
    backed += add; borrowed += take;
  };

  const savedIn = async (kp: Keypair) => (await depositsIn(A, kp.publicKey())).filter((d) => d.asset === USDC && d.amount > 2n * UNIT);
  const returnAll = async () => {
    const owed = await tokenBalance(USDC, whale.publicKey());
    if (owed > 0n) await submit("big borrower pays back", whale, A, [{ type: REQUEST.Repay, asset: USDC, amount: owed }]);
    for (const [who, kp] of [["saver", seller], ["buyer", buyer]] as const) {
      for (const d of await savedIn(kp)) await submit(`${who} withdraws, now that there is cash`, kp, A, [{ type: d.collateral ? REQUEST.WithdrawCollateral : REQUEST.Withdraw, asset: USDC, amount: SAVED * 2n }]);
      const held = await tokenBalance(USDC, kp.publicKey());
      if (held > UNIT) await submit(`${who} returns the test USDC`, kp, B, [{ type: REQUEST.Repay, asset: USDC, amount: held < 205n * UNIT ? held : 205n * UNIT }]);
    }
  };
  const allReturned = async () => {
    const held = await Promise.all([seller, buyer, whale].map((kp) => tokenBalance(USDC, kp.publicKey())));
    const saved = await Promise.all([seller, buyer].map(savedIn));
    return held.every((v) => v <= UNIT) && saved.every((d) => d.length === 0);
  };

  return {
    seller: seller.publicKey(), buyer: buyer.publicKey(), secrets: [seller, buyer, whale].map((k) => k.secret()),

    async prepare() {
      emit({ kind: "step", n: 1, title: "A saver puts 200 USDC in Pool A" });
      await Promise.all([seller, buyer, whale].map(async (kp) => {
        const fb = await fetch(`${o.friendbot ?? "https://friendbot.stellar.org"}/?addr=${kp.publicKey()}`);
        if (!fb.ok) throw new Error(`Friendbot answered ${fb.status}. Try again in a minute.`);
        const r = await untilIncluded(() => executeClassic(trustlineOp(new Asset(USDC_CLASSIC.code, USDC_CLASSIC.issuer)), kp.publicKey(), signer(kp)));
        if (r.status !== "confirmed") throw new Error(`trustline: ${r.error ?? r.status}`);
      }));
      // Testnet has no shop for this USDC, so the saver and the buyer borrow theirs from Pool B against test XLM.
      const lend = [{ type: REQUEST.SupplyCollateral, asset: XLM, amount: 9_000n * UNIT }, { type: REQUEST.Borrow, asset: USDC, amount: 205n * UNIT }];
      await Promise.all([
        submit("saver gets test USDC", seller, B, lend).then(() => submit("save 200 USDC", seller, A, [{ type: REQUEST.SupplyCollateral, asset: USDC, amount: SAVED + UNIT }])),
        submit("buyer gets test USDC", buyer, B, lend),
      ]);

      emit({ kind: "step", n: 2, title: "One big borrower takes almost all the cash" });
      info(`cash in Pool A: ${usd(await cash())}`);
      await empty();
      info(`cash in Pool A: ${usd(await cash())}`);
    },

    async ask() {
      emit({ kind: "step", n: 3, title: "The saver asks for 200 USDC back" });
      for (let i = 0; i < 3; i++) {
        try {
          await prepareCall(A, "submit", submitArgs(seller.publicKey(), [{ type: REQUEST.WithdrawCollateral, asset: USDC, amount: SAVED }]), seller.publicKey());
        } catch (e) {
          const refused = (e as Error).message.replace("simulation failed: ", "");
          info(`refused. ${refused}`);
          return { refused, cash: await cash() };
        }
        info("someone else just paid cash back into Pool A, so the big borrower takes it again");
        await empty();
      }
      throw new Error("Pool A still had enough cash to pay, so there is nothing to show. Try again.");
    },

    async leave() {
      emit({ kind: "step", n: 4, title: "The saver signs one offer and a buyer takes it" });
      const [cashBefore, { ledger }] = await Promise.all([cash(), read<bigint>(USDC, "balance", addr(A))]);
      const offer: Offer = {
        seller: seller.publicKey(), door: { kind: "Blend", place: A, collateral: true }, asset: USDC, amount: SAVED,
        start: ledger, end: ledger + 200, maxDiscountBps: 200, minReceive: SAVED * 98n / 100n, id: 1n,
      };
      // The offer travels as text, as it would in a link. The buyer never talks to the seller.
      const link = encodeOffer(await signOffer(seat, offer, seller));
      info(`offer: leave with 200 USDC, for a discount that starts at 0 and reaches 2% in about ${Math.round(200 * 5 / 60)} minutes`);
      const before = await tokenBalance(USDC, seller.publicKey());
      const swap = record("buyer takes the offer", await untilIncluded(() => takeOffer(seat, decodeOffer(seat, link), buyer.publicKey(), SAVED, signer(buyer))));
      taken = decodeOffer(seat, link);
      const received = (await tokenBalance(USDC, seller.publicKey())) - before, cashAfter = await cash();
      info(`the saver received ${usd(received)}, from the buyer`);
      info(`cash in Pool A: ${usd(cashAfter)}, ${cashAfter === cashBefore ? "the same as before" : "changed by someone else's transaction"}`);
      return { received, cashBefore, cashAfter, swap };
    },

    async cheat(how) {
      if (!taken) throw new Error("nobody has taken the offer yet");
      if (how === "change") {
        const half: Offer = { ...taken.offer, maxDiscountBps: 5_000, minReceive: 0n, id: 2n };
        if (await changedOfferRefused(seat, taken, half, buyer.publicKey())) return "the saver's signature is not for this offer";
        throw new Error("Testnet did not answer. Try again.");
      }
      const said = await readQuote(seat, taken.offer).then(() => "", (e) => (e as Error).message);
      if (/already taken|not open now/.test(said)) return said;
      throw new Error("Testnet did not answer. Try again.");
    },

    // Works from any point, from what the accounts hold on chain: the big borrower repays Pool A, then whoever still has
    // savings there takes them out, and the saver and the buyer repay Pool B. A step that fails, or a node that has not
    // seen the last step yet, is tried again until the accounts hold nothing of the pools' money.
    async payBack() {
      emit({ kind: "step", n: 5, title: "Everyone pays back" });
      for (let i = 0; ; i++) {
        let failed: unknown = null;
        try { await returnAll(); } catch (e) { failed = e; }
        if (!failed && await allReturned().catch(() => false)) return;
        if (i === 4) {
          emit({ kind: "info", text: "some test USDC is not back in the pools yet, because Testnet did not finish a step" });
          throw failed ?? new Error("some test USDC is still out of the pools");
        }
        await new Promise((r) => setTimeout(r, 3_000 * (i + 1)));
      }
    },
  };
}

export async function runSeatDemo(deploy: SeatDemoDeploy, emit: (e: DemoEvent) => void, o: { friendbot?: string } = {}): Promise<SeatDemoResult> {
  const d = seatDemo(deploy, emit, o);
  try {
    await d.prepare();
    const { refused } = await d.ask();
    const left = await d.leave();
    await d.payBack();
    return { seller: d.seller, buyer: d.buyer, refused, ...left };
  } catch (e) {
    await d.payBack().catch(() => {});
    throw e;
  }
}
