"use client";
// Save: put USDC in a Blend pool and take it out again, one call to the pool each way, from Varial or a passkey wallet.
// It goes in as plain savings, not as collateral, so it never touches a loan. After saving, the same panel goes on with the
// way out: sign it and put it on the public list, for the day the pool has no cash.
import Link from "next/link";
import { useEffect, useState } from "react";
import { REQUEST, submitArgs, tokenBalance } from "../../../../../sdk/credit";
import { poolRates } from "../../../../../sdk/discover";
import { fmt, parseUnits } from "../../../../../sdk/positions";
import { pctText } from "../../../../../sdk/rates";
import { depositsIn, type Deposit } from "../../../../../sdk/seat";
import { POOLS, POOL_A, POOL_B, USDC, poolLabel, useApp } from "../../../lib/app-context";
import { AmountField, PageHead, Row, TxPanel, amt, useTx } from "../../../lib/ui";
import { SignWayOut } from "../../../lib/WayOut";
import { walletName } from "../../../lib/wallet";

const trim = (v: bigint) => fmt(v, 7).replace(/0+$/, "").replace(/\.$/, "");
interface PoolNow { cash: bigint; apy: bigint; frozen: boolean }

export default function Save() {
  const { address, balances, snap, load } = useApp();
  // Way out links here with ?pool=B&out=1 when the pool can pay.
  const [pool, setPool] = useState<string>(POOL_A);
  const [out, setOut] = useState(false);
  const [wantOut, setWantOut] = useState(true); // go on with the way out after saving
  const [text, setText] = useState("");
  const [now, setNow] = useState<PoolNow | null>(null);
  const [mine, setMine] = useState<Deposit[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const tx = useTx(address, async () => { setText(""); await load(); });

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("pool") === "B") setPool(POOL_B);
    if (q.get("out") === "1") setOut(true);
  }, []);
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
              <span>{poolLabel(pool)} has only {amt(now!.cash, 7)} USDC to pay out now. A signed way out lets a borrower who pays back pay you, or you can hand your savings to a buyer.</span>
              <Link href="/app/leave" className="btn btn-primary btn-sm">Way out</Link>
            </div>
          )}
          {!out && tx.status !== "confirmed" && <label className="consent" style={{ margin: "4px 0 8px" }}><input type="checkbox" checked={wantOut} disabled={tx.running} onChange={(e) => setWantOut(e.target.checked)} /><span>Then sign my way out, for the day this pool has no cash. It takes a minute, and you can skip it.</span></label>}
          <button className="btn btn-accent wide" onClick={send} disabled={!ready}>{tx.running ? "Working…" : !amount ? "Enter an amount" : `${out ? "Take out" : "Save"} with ${walletName(address)}`}</button>
          <TxPanel tx={tx} done={out ? "Your USDC is back in your wallet" : "Saved. It earns from now on"} />
          {!out && tx.status === "confirmed" && tx.receipt && (wantOut
            ? <SignWayOut key={tx.receipt.hash} wallet={address} pool={pool} justSaved onSkip={() => setWantOut(false)} />
            : <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 14 }}><span className="muted" style={{ fontSize: 14 }}>No way out signed.</span><button type="button" className="btn btn-ghost btn-sm" onClick={() => setWantOut(true)}>Sign it now</button></div>)}
          {out && tx.status === "confirmed" && <p className="muted" style={{ margin: "12px 0 0", fontSize: 13 }}>If you signed a way out for these savings, it works again when you save here again. <Link href="/app/leave">Cancel it</Link> if you do not want that.</p>}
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
