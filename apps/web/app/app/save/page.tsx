"use client";
// Save: put USDC in a Blend pool and take it out again, one call to the pool each way, from Varial or a passkey wallet.
// It goes in as plain savings, not as collateral, so it never touches a loan. When the pool is short of cash the way out is /app/leave.
import Link from "next/link";
import { useEffect, useState } from "react";
import { REQUEST, submitArgs, tokenBalance } from "../../../../../sdk/credit";
import { poolRates } from "../../../../../sdk/discover";
import { fmt, parseUnits } from "../../../../../sdk/positions";
import { pctText } from "../../../../../sdk/rates";
import { depositsIn, type Deposit } from "../../../../../sdk/seat";
import { POOLS, POOL_A, USDC, poolLabel, useApp } from "../../../lib/app-context";
import { AmountField, PageHead, Row, TxPanel, amt, useTx } from "../../../lib/ui";
import { walletName } from "../../../lib/wallet";

const trim = (v: bigint) => fmt(v, 7).replace(/0+$/, "").replace(/\.$/, "");
interface PoolNow { cash: bigint; apy: bigint; frozen: boolean }

export default function Save() {
  const { address, balances, snap, load } = useApp();
  const [pool, setPool] = useState<string>(POOL_A);
  const [out, setOut] = useState(false);
  const [text, setText] = useState("");
  const [now, setNow] = useState<PoolNow | null>(null);
  const [mine, setMine] = useState<Deposit[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const tx = useTx(address, async () => { setText(""); await load(); });

  useEffect(() => {
    let live = true;
    setErr(null);
    Promise.all([tokenBalance(USDC, pool), poolRates(pool, USDC, USDC), depositsIn(pool, address)])
      .then(([cash, r, d]) => { if (live) { setNow({ cash, apy: r.collSupplyApy, frozen: r.status > 3 }); setMine(d.filter((x) => x.asset === USDC)); } })
      .catch((e) => live && setErr((e as Error).message.split("\n")[0]));
    return () => { live = false; };
  }, [pool, address, snap]);

  const pickPool = (id: string) => { setPool(id); setNow(null); setMine(null); setText(""); tx.reset(); };
  const pickSide = (o: boolean) => { setOut(o); setText(""); tx.reset(); };
  // One withdrawal takes from one place: the plain savings, or USDC that was put in as collateral.
  const place = mine?.find((d) => !d.collateral) ?? mine?.[0];
  const saved = mine?.reduce((s, d) => s + d.amount, 0n) ?? 0n;
  const most = out ? place?.amount ?? 0n : balances?.usdc ?? 0n;
  const amount = text.trim() === "" ? 0n : parseUnits(text, 7);
  const short = out && !!now && amount !== null && amount > now.cash;
  const problems: string[] = [];
  if (amount === null) problems.push("Type an amount like 50");
  else if (amount > most) problems.push(out ? `You can take out at most ${amt(most, 7)} USDC here` : `Your wallet holds ${amt(most, 7)} USDC`);
  if (!out && now?.frozen) problems.push(`${poolLabel(pool)} takes no new savings right now`);
  const ready = !!now && !!mine && !!amount && amount > 0n && !problems.length && !short && !tx.running;

  function send() {
    if (!ready || !amount) return;
    // Interest keeps arriving, so taking everything out asks for a little more. The pool pays what is there.
    const all = out && amount === place!.amount;
    const type = !out ? REQUEST.Supply : place!.collateral ? REQUEST.WithdrawCollateral : REQUEST.Withdraw;
    void tx.run(pool, "submit", submitArgs(address, [{ type, asset: USDC, amount: all ? amount + amount / 1000n + 10n : amount }]), "open", `${out ? "Took" : "Saved"} ${amt(amount, 7, 2)} USDC ${out ? "out of" : "in"} ${poolLabel(pool)}`);
  }

  return (
    <>
      <PageHead title="Save" sub="Put USDC in a lending pool and earn what borrowers pay. Take it out any time the pool has the cash." />
      <div className="app-grid">
        <section className="card">
          <div className="seg">{["Put in", "Take out"].map((t, i) => <button key={t} type="button" className={out === !!i ? "on" : ""} onClick={() => pickSide(!!i)} disabled={tx.running}>{t}</button>)}</div>
          <div className="seg" style={{ marginTop: 8 }}>{POOLS.map((p) => <button key={p.id} type="button" className={pool === p.id ? "on" : ""} onClick={() => pickPool(p.id)} disabled={tx.running}>{p.label}</button>)}</div>
          {err && <div className="alert alert-bad">Could not read the pool: {err}</div>}
          <AmountField label={out ? "Amount to take out" : "Amount to save"} unit="USDC" value={text} onChange={(v) => { setText(v); tx.reset(); }}
            max={out ? (mine ? `${amt(most, 7)} USDC` : undefined) : balances ? `${amt(most, 7)} USDC` : undefined} onMax={() => { setText(trim(most)); tx.reset(); }} disabled={tx.running} />
          {problems.map((p) => <div key={p} className="alert alert-bad">{p}</div>)}
          {!out && balances?.usdc === 0n && <div className="alert alert-warn">Your wallet has no test USDC yet. The button at the top of the app sends you some for free.</div>}
          {short && (
            <div className="alert alert-warn evac">
              <span>{poolLabel(pool)} has only {amt(now!.cash, 7)} USDC to pay out now. You can leave anyway by handing your savings to a buyer.</span>
              <Link href="/app/leave" className="btn btn-primary btn-sm">Leave a pool</Link>
            </div>
          )}
          <button className="btn btn-accent wide" onClick={send} disabled={!ready}>{tx.running ? "Working…" : !amount ? "Enter an amount" : `${out ? "Take out" : "Save"} with ${walletName(address)}`}</button>
          <TxPanel tx={tx} done={out ? "Your USDC is back in your wallet" : "Saved. It earns from now on"} />
        </section>
        <aside className="stack">
          <section className="card">
            <div className="card-head"><h2>{poolLabel(pool)}</h2></div>
            <Row k="Your USDC here" v={mine ? `${amt(saved, 7)} USDC` : "Reading…"} strong />
            <Row k="You earn" v={now ? `${pctText(now.apy)} a year` : "Reading…"} />
            <Row k="Cash the pool can pay now" v={now ? `${amt(now.cash, 7)} USDC` : "Reading…"} />
            <p className="muted" style={{ fontSize: 13 }}>The rate moves with how much is borrowed. These savings are not collateral, so they never touch your loan. Testnet, no real value.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
