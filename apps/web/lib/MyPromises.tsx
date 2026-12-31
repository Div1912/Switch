"use client";
// The payee's side of backed pay on the Overview: what is earned, what is already set aside in USDC, and one button to
// take it. It shows only when someone has promised this wallet pay or a limit. The payee locks nothing and owes nothing.
import Link from "next/link";
import { useEffect, useState } from "react";
import { BACKED_ERRORS, drawPayCall, earned, openNow, securePayCall, spendLimitCall, type PayView } from "../../../sdk/backed";
import { hasUsdcTrustline } from "../../../sdk/credit";
import { fmt } from "../../../sdk/positions";
import { useApp } from "./app-context";
import { dateText, nowSec, usePromisesToMe, type LimitView, type Promised } from "./backed";
import { WalletField, useRecipient } from "./ids";
import { AmountField, Stat, TxPanel, amt, parseUnits, useTx } from "./ui";
import { short, walletName } from "./wallet";

/** `only="limit"` leaves the salaries out, and `onLimits` tells the page how many limits there are. */
export function MyPromises({ only, onLimits }: { only?: "limit"; onLimits?: (n: number) => void } = {}) {
  const { address, load } = useApp();
  const [tick, setTick] = useState(0);
  const list = usePromisesToMe(address, tick);
  const [canHold, setCanHold] = useState(true);
  useEffect(() => { let live = true; hasUsdcTrustline(address).then((ok) => live && setCanHold(ok)).catch(() => {}); return () => { live = false; }; }, [address, tick]);
  const changed = async () => { setTick((t) => t + 1); await load(); };
  const limits = list?.reduce((n, s) => n + s.limits.length, 0) ?? 0;
  useEffect(() => { onLimits?.(limits); }, [limits, onLimits]);
  if (!list?.length) return null;
  return (
    <>
      {!canHold && !only && <div className="alert alert-warn">Your wallet needs a USDC trustline before it can receive pay. <Link href="/app/fund">Add it with a swap</Link>.</div>}
      {list.flatMap((s) => [
        ...(only ? [] : s.pays).map((p) => <PayCard key={`${s.account}${p.id}`} s={s} p={p} canHold={canHold} onChanged={changed} />),
        ...s.limits.map((l) => <LimitCard key={`${s.account}${l.id}`} s={s} l={l} onChanged={changed} />),
      ])}
    </>
  );
}

function PayCard({ s, p, canHold, onChanged }: { s: Promised; p: PayView; canHold: boolean; onChanged: () => Promise<void> }) {
  const { address } = useApp();
  const tx = useTx(address, onChanged), from = s.from || short(s.sponsor), { pay } = p;
  const [text, setText] = useState("");
  const [now, setNow] = useState(nowSec());
  useEffect(() => { const t = setInterval(() => setNow(nowSec()), 1000); return () => clearInterval(t); }, []);
  // The clock of the network can be a few seconds behind this one, so the button asks for what was open a moment ago.
  const open = openNow(pay, BigInt(now - 15)), worked = earned(pay, BigInt(now)), safe = worked < pay.held ? worked : pay.held; // earned means worked and in cash, as in the contract
  const amount = text.trim() === "" ? open : parseUnits(text, 7), bad = amount === null || amount <= 0n || amount > open;
  const late = worked > pay.held, more = pay.held < pay.total;
  const pct = (v: bigint) => Number((v * 1000n) / pay.total) / 10;
  async function take() {
    if (amount === null || bad) return;
    const r = await tx.run(s.account, "draw", drawPayCall(s.account, p.id, address, amount).args, "pay", `Took ${amt(amount, 7, 4)} USDC of my pay from ${from}`, BACKED_ERRORS);
    if (r?.status === "confirmed") setText("");
  }
  return (
    <section className="card salary">
      <div className="card-head"><h2>My pay</h2><span className="badge ok">From {from}</span></div>
      <div className="salary-bar" role="img" aria-label={`${pct(safe)}% earned, ${pct(pay.drawn)}% taken`}><i style={{ width: `${pct(safe)}%` }} /><i className="taken" style={{ width: `${pct(pay.drawn)}%` }} /></div>
      <div className="stats">
        <Stat label="Earned so far" value={amt(safe, 7)} unit="USDC" sub={`of ${amt(pay.total, 7)}, ${pay.start === pay.end ? "due" : "ends"} ${dateText(pay.end)}`} />
        <Stat label="Set aside for you" value={amt(pay.held - pay.drawn, 7)} unit="USDC" sub={!more ? "All of the promise" : pay.start === pay.end ? `Due ${dateText(pay.end)}` : `Safe up to ${dateText(p.paidUntil)}`} />
        <Stat label="Ready to take" value={amt(open, 7)} unit="USDC" />
      </div>
      {late && <div className="alert alert-warn">You have worked for {amt(worked - pay.held, 7)} USDC more than is set aside. Press “Set more aside” to have it borrowed for you now.</div>}
      <AmountField label="How much to take" unit="USDC" value={text} onChange={(v) => { setText(v); tx.reset(); }} max={`${amt(open, 7, 4)} USDC`} onMax={() => setText(fmt(open, 7))} disabled={tx.running} hint="Leave it empty to take all of it." />
      <div className="actions">
        <button className="btn btn-primary" disabled={tx.running || bad || !canHold} onClick={take}>{tx.running ? "Working…" : open === 0n ? (pay.drawn === pay.total ? "You took all of it" : "Nothing to take yet") : `Take ${amount !== null && !bad ? `${amt(amount, 7, amount < 100_000n ? 4 : 2)} USDC` : "it"} with ${walletName(address)}`}</button>
        {more && <button className="btn btn-ghost" disabled={tx.running} onClick={() => tx.run(s.account, "secure", securePayCall(s.account, address, p.id).args, "open", `Had more of my pay from ${from} set aside`, BACKED_ERRORS)}>Set more aside</button>}
      </div>
      <TxPanel tx={tx} done="Confirmed" />
      <p className="muted account-note">What is set aside is USDC that waits in a contract for you. {from} owes the loan. You owe nothing.</p>
    </section>
  );
}

function LimitCard({ s, l, onChanged }: { s: Promised; l: LimitView; onChanged: () => Promise<void> }) {
  const { address } = useApp();
  const tx = useTx(address, onChanged), from = s.from || short(s.sponsor);
  const [who, setWho] = useState(""), [text, setText] = useState("");
  const person = useRecipient(who), amount = parseUnits(text, 7), left = l.amount - l.spent;
  const ok = !!person.address && amount !== null && amount > 0n && amount <= left;
  return (
    <section className="card salary">
      <div className="card-head"><h2>My limit</h2><span className="badge ok">From {from}</span></div>
      <div className="stats"><Stat label="Left to spend" value={amt(left, 7)} unit="USDC" sub={`of ${amt(l.amount, 7)}`} /><Stat label="Until" value={dateText(l.expires)} /></div>
      <WalletField label="Who to pay" value={who} onChange={(v) => { setWho(v); tx.reset(); }} who={person} disabled={tx.running} />
      <AmountField label="Amount" unit="USDC" value={text} onChange={(v) => { setText(v); tx.reset(); }} max={`${amt(left, 7)} USDC`} disabled={tx.running} />
      <div className="actions"><button className="btn btn-primary" disabled={tx.running || !ok} onClick={async () => { const r = await tx.run(s.account, "spend", spendLimitCall(s.account, l.id, person.address, amount!).args, "pay", `Paid ${amt(amount!, 7, 4)} USDC from the limit ${from} gave me`, BACKED_ERRORS); if (r?.status === "confirmed") { setText(""); setWho(""); } }}>{tx.running ? "Working…" : "Pay"}</button></div>
      <TxPanel tx={tx} done="Paid" />
      <p className="muted account-note">{from} locks the XLM and owes the loan. You owe nothing.</p>
    </section>
  );
}
