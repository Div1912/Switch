"use client";
// My salary on the Overview: what this wallet has earned, what it took, and a button to take the rest. It shows only
// when a company pays this wallet. Taking it borrows from the company's vault, so nothing here is the employee's debt.
import Link from "next/link";
import { useEffect, useState } from "react";
import deploy from "../../cli/testnet.json";
import { hasUsdcTrustline } from "../../../sdk/credit";
import { nameOf } from "../../../sdk/names";
import { fmt, parseUnits } from "../../../sdk/positions";
import { STREAM_ERRORS, drawCall, drawInput } from "../../../sdk/streaming";
import { useApp } from "./app-context";
import { useSalaries, type Salary } from "./salaries";
import { AmountField, Stat, TxPanel, amt, useTx } from "./ui";
import { short, walletName } from "./wallet";

export function MySalary() {
  const { address, load } = useApp();
  const [tick, setTick] = useState(0);
  const list = useSalaries(address, null, tick);
  const changed = async () => { setTick((t) => t + 1); await load(); };
  if (!list?.length) return null;
  return <>{list.map((s) => <SalaryCard key={s.vault} s={s} address={address} onChanged={changed} />)}</>;
}

const LEDGERS_PER_DAY = 17_280;
function SalaryCard({ s, address, onChanged }: { s: Salary; address: string; onChanged: () => Promise<void> }) {
  const l = s.q.line, tx = useTx(address, onChanged);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [payer, setPayer] = useState(short(s.sponsor));
  const [canHold, setCanHold] = useState(true);
  useEffect(() => { let live = true; nameOf(deploy.names.contract, s.sponsor).then((n) => live && n && setPayer(n.label || `${n.name}@switch`)).catch(() => {}); return () => { live = false; }; }, [s.sponsor]);
  useEffect(() => { let live = true; hasUsdcTrustline(address).then((ok) => live && setCanHold(ok)).catch(() => {}); return () => { live = false; }; }, [address]);
  const pct = (v: bigint) => (l.total_allocation > 0n ? Number((v * 100n) / l.total_allocation) : 0);
  const daysLeft = Math.max(0, Math.ceil((l.end_ledger - s.q.ledger) / LEDGERS_PER_DAY));
  const amount = text.trim() === "" ? s.spendable : parseUnits(text, 7);
  const bad = amount === null || amount <= 0n || amount > s.spendable;
  async function take() {
    if (amount === null || bad) return;
    const note = `Took ${amt(amount, 7, 4)} USDC of my salary from ${payer}`;
    setErr(null);
    try {
      const c = drawCall(s.vault, await drawInput(s.vault, address, address, amount, note));
      const r = await tx.run(c.contract, c.fn, c.args, "pay", note, STREAM_ERRORS);
      if (r?.status === "confirmed") setText("");
    } catch (e) { setErr((e as Error).message.split("\n")[0]); }
  }
  return (
    <section className="card salary">
      <div className="card-head"><h2>My salary</h2><span className="badge ok">Paid by {payer}</span></div>
      <div className="salary-bar" role="img" aria-label={`${pct(s.q.vestedNow)}% earned, ${pct(l.drawn)}% taken`}><i style={{ width: `${pct(s.q.vestedNow)}%` }} /><i className="taken" style={{ width: `${pct(l.drawn)}%` }} /></div>
      <div className="stats">
        <Stat label="Earned so far" value={amt(s.q.vestedNow, 7)} unit="USDC" sub={`of ${amt(l.total_allocation, 7)} for this cycle${l.frozen_cap !== null ? " · stopped here" : daysLeft ? ` · ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left` : ""}`} />
        <Stat label="Taken" value={amt(l.drawn, 7)} unit="USDC" />
        <Stat label="Ready to take" value={amt(s.spendable, 7)} unit="USDC" sub={s.spendable < s.q.availableNow ? "The company's vault can pay this much now" : undefined} />
      </div>
      {!canHold && <div className="alert alert-warn">Your wallet needs a USDC trustline before it can receive this. <Link href="/app/fund">Add it with a swap</Link>.</div>}
      <AmountField label="How much to take" unit="USDC" value={text} onChange={(v) => { setText(v); tx.reset(); }} max={`${amt(s.spendable, 7, 4)} USDC`} onMax={() => setText(fmt(s.spendable, 7))} disabled={tx.running} hint="Leave it empty to take all of it." />
      <div className="actions">
        <button className="btn btn-primary" disabled={tx.running || bad || !canHold} onClick={take}>{tx.running ? "Working…" : s.spendable === 0n ? "Nothing to take yet" : `Take ${amount !== null && !bad ? `${amt(amount, 7)} USDC` : "it"} with ${walletName(address)}`}</button>
        <Link className="btn btn-ghost" href={`/app/pay?stream=${s.vault}`}>Pay someone with it</Link>
      </div>
      {err && <div className="alert alert-bad">{err}</div>}
      <TxPanel tx={tx} done="It is in your wallet" />
      <p className="muted account-note">The company locks the XLM and owes the loan. You owe nothing.</p>
    </section>
  );
}
