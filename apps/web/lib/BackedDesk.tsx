"use client";
// The owner's side of backed pay: one lock of XLM, then salaries, bills and limits on it. The next paydays are borrowed
// ahead and held in USDC, so a payee does not depend on the owner, the price of XLM or the pool later on.
// Used on Business, Salaries (kind "pay") and on Family limits (kind "limit"): the same account, two lists.
import { useCallback, useState } from "react";
import { BACKED_ERRORS, backedRepayCall, closeLimitCall, grantLimitCall, isDue, lockCall, openNow, openPayCall, revokeLimitCall, stopPayCall, topUpCall, unlockCall, type BackedCall, type PayView } from "../../../sdk/backed";
import { pctText } from "../../../sdk/rates";
import { DAY, afterPromise, dateText, deployMyBacked, nowSec, roomBeforeSale, roomToFall, savePayee, useMyBacked, type LimitView, type MyBacked } from "./backed";
import { useApp } from "./app-context";
import { WalletField, useRecipient } from "./ids";
import { Icon } from "./icons";
import { AmountField, Row, Skel, Stat, TxPanel, amt, parseUnits, useTx } from "./ui";
import { short, walletName } from "./wallet";

type Kind = "pay" | "limit";
type Run = (c: BackedCall, note: string, what?: "open" | "repay") => Promise<{ status: string } | null>;
const WORDS = {
  pay: { title: "Backed salaries", sub: "Lock XLM once. Each payday is set aside in USDC before the work starts, and earned pay cannot be taken back.", add: "+ Add a salary or bill" },
  limit: { title: "Limits you give", sub: "Your locked XLM backs them. Nothing is borrowed until somebody spends.", add: "+ Give a limit" },
} as const;
/** Hold every payday from the first day on. */
const ALL = 60;
const LENGTHS: [string, number][] = [["Every week", 7], ["Every two weeks", 14], ["Every 30 days", 30]];

export function BackedDesk({ kind, onChange }: { kind: Kind; onChange?: () => void }) {
  const { address, load } = useApp();
  const [tick, setTick] = useState(0);
  const [panel, setPanel] = useState<"add" | "lock" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { data, err } = useMyBacked(address, tick);
  const refresh = useCallback(async () => { setTick((t) => t + 1); onChange?.(); await load(); }, [onChange, load]);
  const tx = useTx(address, refresh);
  const run: Run = (c, text, what = "open") => tx.run(c.contract, c.fn, c.args, what, text, BACKED_ERRORS);
  const w = WORDS[kind], a = data?.account, list = kind === "pay" ? data?.pays : data?.limits;
  const toggle = (p: "add" | "lock") => { tx.reset(); setPanel(panel === p ? null : p); };

  /** After a promise: keep who it is for, then show it. */
  async function promised(payee: string, label: string) {
    setPanel(null); setNote(null);
    try { await savePayee(address, data!.id, payee, label); }
    catch { setNote("It is on chain and they can see it. The app could not keep the name you gave."); }
    await refresh();
  }
  async function create() {
    const r = await tx.runOp(await deployMyBacked(address), "open", "Opened my backed account");
    if (r?.status === "confirmed") setPanel("lock");
  }

  return (
    <section className="stack">
      <div className="lines-head">
        <div><h2>{w.title}</h2><p className="muted" style={{ margin: "4px 0 0", fontSize: 14, maxWidth: 620 }}>{w.sub}</p></div>
        {data?.exists && (
          <div className="actions" style={{ margin: 0 }}>
            <button className="btn btn-primary" aria-expanded={panel === "add"} disabled={!a || a.collateral === 0n} onClick={() => toggle("add")}>{w.add}</button>
            <button className={`btn ${a?.collateral === 0n ? "btn-primary" : "btn-ghost"}`} aria-expanded={panel === "lock"} onClick={() => toggle("lock")}>{a?.collateral === 0n ? "Lock XLM" : "XLM and loan"}</button>
          </div>
        )}
      </div>
      {err && <div className="alert alert-bad">Could not read your account: {err}</div>}
      {note && <div className="alert alert-warn">{note}</div>}
      {!data && !err && <section className="card"><div className="skel-box"><div className="stats"><Skel h={74} r={20} /><Skel h={74} r={20} /><Skel h={74} r={20} /></div></div></section>}
      {data && !data.exists && (
        <section className="card">
          <div className="how3">
            <div><b>1</b><span>Open your account</span><p>It is a contract that only your wallet controls.</p></div>
            <div><b>2</b><span>Lock XLM</span><p>You keep it. {kind === "pay" ? "It backs every salary and bill." : "It backs every limit, and the salaries you promise."}</p></div>
            {kind === "pay" ? <div><b>3</b><span>Promise a salary or a bill</span><p>The next payday is set aside in USDC at once.</p></div>
              : <div><b>3</b><span>Give someone a limit</span><p>Pick the person, the amount and the last day. End it when you like.</p></div>}
          </div>
          <div className="actions"><button className="btn btn-primary" disabled={tx.running} onClick={create}>{tx.running ? "Working…" : "Open my account"}</button></div>
        </section>
      )}
      {a && data && a.collateral > 0n && <Standing d={data} />}
      {a && data && panel === "lock" && <LockPanel d={data} run={run} busy={tx.running} />}
      {data && panel === "add" && kind === "pay" && <NewSalary d={data} run={run} busy={tx.running} onDone={promised} />}
      {data && panel === "add" && kind === "limit" && <NewLimit d={data} run={run} busy={tx.running} onDone={promised} />}
      <TxPanel tx={tx} done="Confirmed" />
      {data?.exists && a!.collateral > 0n && !list?.length && panel !== "add" && (
        <div className="gate"><span className="lock-ico"><Icon name={kind === "pay" ? "business" : "credit"} /></span><h2>{kind === "pay" ? "No salaries yet" : "No limits yet"}</h2><p>{kind === "pay" ? "Add a person, what they earn and how many paydays to hold ahead." : "Add a person or a bot, and how much they may spend."}</p></div>
      )}
      {data && kind === "pay" && data.pays.map((p) => <PayCard key={p.id} p={p} d={data} run={run} busy={tx.running} />)}
      {data && kind === "limit" && data.limits.map((l) => <LimitCard key={l.id} l={l} d={data} run={run} busy={tx.running} />)}
    </section>
  );
}

const ALARM = {
  calm: null, price: "XLM has fallen far. All promised pay may move into USDC now.", "pool busy": "The pool has little left to lend. People you pay can move their pay into USDC now.",
  "backstop leaving": "The pool's insurance is leaving. People you pay can move their pay into USDC now.", blocked: "The pool is not lending right now. Pay already set aside is safe. The rest waits.",
} as const;

function Standing({ d }: { d: MyBacked }) {
  const a = d.account!, fall = roomToFall(a), sale = roomBeforeSale(a), said = ALARM[a.alarm];
  return (
    <section className="card">
      <div className="stats four">
        <Stat label="Locked" value={amt(a.collateral, 7, 0)} unit="XLM" sub="Still yours" />
        <Stat label="Set aside for people" value={amt(a.cash, 7)} unit="USDC" sub="Waiting in the contract" />
        <Stat label="Promised, not borrowed yet" value={amt(a.payOpen + a.limitOpen, 7)} unit="USDC" sub={`Loan now ${amt(a.debt, 7)} USDC`} />
        <Stat label="You can still promise" value={amt(a.room, 7)} unit="USDC" />
      </div>
      {fall !== null && a.payOpen > 0n && <Row k="All promised pay may move into USDC if XLM falls by" v={`${fall}%`} />}
      {sale !== null && <Row k="Blend may sell part of your XLM if it falls by" v={`${sale}%`} />}
      {said && (a.payOpen > 0n || a.alarm === "blocked") && <div className="alert alert-warn">{said}</div>}
    </section>
  );
}

function LockPanel({ d, run, busy }: { d: MyBacked; run: Run; busy: boolean }) {
  const { address, balances } = useApp();
  const [xlm, setXlm] = useState(""), [usdc, setUsdc] = useState("");
  const x = parseUnits(xlm, 7), u = parseUnits(usdc, 7), a = d.account!;
  return (
    <section className="card">
      <div className="grid2s">
        <div>
          <AmountField label="XLM" unit="XLM" value={xlm} onChange={setXlm} max={balances ? `${amt(balances.xlm, 7)} XLM` : undefined} disabled={busy} />
          <div className="chips">
            <button className="btn btn-primary btn-sm" disabled={busy || !x || (!!balances && x > balances.xlm)} onClick={async () => { if ((await run(lockCall(d.id, x!), `Locked ${amt(x!, 7)} XLM behind my promises`))?.status === "confirmed") setXlm(""); }}>Lock with {walletName(address)}</button>
            <button className="btn btn-ghost btn-sm" disabled={busy || !x || x > a.collateral} onClick={() => run(unlockCall(d.id, x!), `Unlocked ${amt(x!, 7)} XLM`)}>Take back</button>
          </div>
          <p className="muted" style={{ fontSize: 13 }}>You can take back what your promises do not need. The contract refuses the rest.</p>
        </div>
        <div>
          <AmountField label={`Loan: ${amt(a.debt, 7, 4)} USDC`} unit="USDC" value={usdc} onChange={setUsdc} max={balances ? `${amt(balances.usdc, 7)} USDC` : undefined} disabled={busy} hint="Anything above the loan comes back to you." />
          <button className="btn btn-ghost btn-sm" disabled={busy || !u || (!!balances && u > balances.usdc)} onClick={async () => { if ((await run(backedRepayCall(d.id, address, u!), `Repaid ${amt(u!, 7, 4)} USDC of my backed account`, "repay"))?.status === "confirmed") setUsdc(""); }}>Repay</button>
          <p className="muted" style={{ fontSize: 13 }}>Interest right now: {pctText(d.apr)} a year.</p>
        </div>
      </div>
    </section>
  );
}

function NewSalary({ d, run, busy, onDone }: { d: MyBacked; run: Run; busy: boolean; onDone: (payee: string, label: string) => Promise<void> }) {
  const [bill, setBill] = useState(false), [dueDay, setDueDay] = useState(""), [who, setWho] = useState(""), [label, setLabel] = useState(""), [pay, setPay] = useState(""), [days, setDays] = useState(30), [count, setCount] = useState("3"), [ahead, setAhead] = useState(1), [firm, setFirm] = useState(false);
  const person = useRecipient(who), each = parseUnits(pay, 7), n = bill ? 1 : Number(count), a = d.account!;
  // A bill is due on one day, at noon where the owner is. It is set aside today or a week before.
  const today = nowSec(), dueAt = dueDay ? Math.floor(new Date(`${dueDay}T12:00`).getTime() / 1000) : 0, early = bill && (ahead === 1 || dueAt - today <= 7 * DAY);
  const valid = Number.isInteger(n) && n >= 1 && n <= 60 && each !== null && each > 0n && (!bill || (dueAt > today && dueAt < today + 366 * DAY));
  const held = Math.min(ahead, valid ? n : 1), total = valid ? each * BigInt(n) : 0n, first = !valid ? 0n : bill ? (early ? total : 0n) : each * BigInt(held);
  // The loan starts with what is held and grows by one payday per period, so on average it carries this much.
  const years = bill ? (early ? dueAt - today : 7 * DAY) / (365 * DAY) : (n * days) / 365, average = !valid ? 0 : bill ? Number(total) : Number(first) + Number(total - first) / 2;
  const interest = valid ? BigInt(Math.round(average * years * (Number(d.apr) / 1e7))) : 0n;
  const over = total > a.room, dry = first > a.lendable, after = valid && !over ? afterPromise(a, total) : null;
  async function start() {
    const now = nowSec();
    const when = bill ? { start: dueAt, end: dueAt, period: early ? dueAt - now + DAY : 7 * DAY } : { start: now, end: now + n * days * DAY, period: held * days * DAY };
    const r = await run(openPayCall(d.id, { payee: person.address, total, firm, ...when }), `Promised ${amt(total, 7)} USDC to ${label.trim() || short(person.address)}`);
    if (r?.status === "confirmed") await onDone(person.address, label.trim());
  }
  return (
    <div className="app-grid">
      <section className="card">
        <div className="seg" style={{ marginBottom: 14 }}>{[false, true].map((v) => <button key={String(v)} type="button" className={bill === v ? "on" : ""} disabled={busy} onClick={() => { setBill(v); setAhead(1); }}>{v ? "A bill on one day" : "A salary"}</button>)}</div>
        <WalletField label="Who gets paid" value={who} onChange={setWho} who={person} disabled={busy} />
        <label className="field"><span className="field-l">Name</span><span className="field-in"><input value={label} maxLength={80} disabled={busy} onChange={(e) => setLabel(e.target.value)} /></span></label>
        <div className="grid2s">
          <AmountField label={bill ? "Amount" : "Each payday"} unit="USDC" value={pay} onChange={setPay} disabled={busy} />
          {bill ? <label className="field"><span className="field-l">Due on</span><span className="field-in"><input type="date" value={dueDay} disabled={busy} onChange={(e) => setDueDay(e.target.value)} /></span></label>
          : <label className="field"><span className="field-l">How often</span><span className="field-in"><select value={days} disabled={busy} onChange={(e) => setDays(Number(e.target.value))}>{LENGTHS.map(([t, v]) => <option key={v} value={v}>{t}</option>)}</select></span></label>}
        </div>
        {!bill && <AmountField label="How many paydays" unit="paydays" value={count} onChange={setCount} disabled={busy} />}
        <div className="field"><span className="field-l">{bill ? "Set aside in USDC" : "Hold ahead in USDC"}</span>
          <div className="seg">{(bill ? [1, 2] : [1, 2, 3, ALL]).map((v) => <button key={v} type="button" className={ahead === v ? "on" : ""} disabled={busy} onClick={() => setAhead(v)}>{bill ? (v === 1 ? "Today" : "A week before") : v === ALL ? "All of it" : `${v} payday${v > 1 ? "s" : ""}`}</button>)}</div></div>
        <label className="row" style={{ gap: 10, margin: "4px 0 14px" }}><input type="checkbox" checked={firm} disabled={busy} onChange={(e) => setFirm(e.target.checked)} /> <span>Make it firm. I cannot stop it early.</span></label>
        <button className="btn btn-accent wide" disabled={busy || !valid || !person.address || over || dry} onClick={start}>{valid ? `Promise ${amt(total, 7)} USDC` : bill ? "Promise the bill" : "Promise the salary"}</button>
      </section>
      <aside className="stack">
        <section className="card">
          <div className="card-head"><h2>What it takes</h2></div>
          <Row k="Set aside today" v={valid ? `${amt(first, 7)} USDC` : "–"} strong />
          <Row k={bill ? "Borrowed a week before it is due" : "Borrowed later, before each payday"} v={valid ? `${amt(total - first, 7)} USDC` : "–"} />
          <Row k="Interest over the whole time, about" v={valid ? `${amt(interest, 7)} USDC` : "–"} />
          <Row k="You can still promise" v={`${amt(a.room, 7)} USDC`} />
          {after && <Row k="Then Blend may sell part of your XLM if it falls by" v={`${after.fall}%`} />}
          {after?.often && <div className="alert alert-warn">That is a thin lock. On XLM prices since 2018 the lender sold part of one within 90 days in {after.often} cases. Lock {amt(after.more, 7, 0)} XLM more and it was 1 or 2 in 100.</div>}
          {valid && over && <div className="alert alert-warn">Your locked XLM does not cover this. Lock more, or promise less.</div>}
          {valid && !over && dry && <div className="alert alert-warn">The pool can lend {amt(a.lendable, 7)} USDC right now.</div>}
          <p className="muted" style={{ fontSize: 13 }}>{firm || (!bill && held === n) ? "It runs to the end. You cannot stop it." : bill ? "Until it is set aside you can still stop it." : `If you stop it, they keep everything earned and ${held === 1 ? "one payday" : `${held} paydays`} of notice.`} If you expect XLM to fall, selling it now and paying from USDC costs less.</p>
        </section>
      </aside>
    </div>
  );
}

function NewLimit({ d, run, busy, onDone }: { d: MyBacked; run: Run; busy: boolean; onDone: (payee: string, label: string) => Promise<void> }) {
  const [who, setWho] = useState(""), [label, setLabel] = useState(""), [usdc, setUsdc] = useState(""), [days, setDays] = useState("30");
  const person = useRecipient(who), u = parseUnits(usdc, 7), n = Number(days), a = d.account!;
  const ok = !!person.address && !!u && u <= a.room && Number.isInteger(n) && n >= 1 && n <= 365;
  return (
    <section className="card">
      <WalletField label="Who may spend" value={who} onChange={setWho} who={person} disabled={busy} />
      <label className="field"><span className="field-l">Name</span><span className="field-in"><input value={label} maxLength={80} disabled={busy} onChange={(e) => setLabel(e.target.value)} /></span></label>
      <div className="grid2s">
        <AmountField label="Up to" unit="USDC" value={usdc} onChange={setUsdc} max={`${amt(a.room, 7)} USDC`} disabled={busy} />
        <AmountField label="For" unit="days" value={days} onChange={setDays} disabled={busy} />
      </div>
      {!!u && u > a.room && <div className="alert alert-warn">Your locked XLM does not cover this. Lock more, or give less.</div>}
      <button className="btn btn-accent" disabled={busy || !ok} onClick={async () => { if ((await run(grantLimitCall(d.id, person.address, u!, nowSec() + n * DAY), `Gave ${short(person.address)} a limit of ${amt(u!, 7)} USDC`))?.status === "confirmed") await onDone(person.address, label.trim()); }}>Give the limit</button>
    </section>
  );
}

const pct = (v: bigint, of: bigint) => (of > 0n ? Number((v * 100n) / of) : 0);
const Who = ({ d, who }: { d: MyBacked; who: string }) => <h2>{d.names[who] || short(who)} {d.names[who] && <span className="muted mono" style={{ fontSize: 12, fontWeight: 400 }}>{short(who)}</span>}</h2>;

function PayCard({ p, d, run, busy }: { p: PayView; d: MyBacked; run: Run; busy: boolean }) {
  const { pay } = p, now = BigInt(nowSec()), over = now >= pay.end, name = d.names[pay.payee] || short(pay.payee);
  const full = pay.held === pay.total, open = openNow(pay, now), due = isDue(p, now, d.account!.alarm), bill = pay.start === pay.end;
  // Nothing is left to stop once it ends inside the notice.
  const canStop = !pay.firm && !over && now + pay.period < pay.end;
  return (
    <section className="card">
      <div className="card-head"><Who d={d} who={pay.payee} /><span className={`badge ${pay.drawn === pay.total ? "" : "ok"}`}>{pay.drawn === pay.total ? "Paid in full" : full ? "All of it is set aside" : bill ? `Due ${dateText(pay.end)}` : `Paid up to ${dateText(p.paidUntil)}`}</span></div>
      <div className="salary-bar" role="img" aria-label={`${pct(pay.held, pay.total)}% set aside, ${pct(pay.drawn, pay.total)}% taken`}><i style={{ width: `${pct(pay.held, pay.total)}%` }} /><i className="taken" style={{ width: `${pct(pay.drawn, pay.total)}%` }} /></div>
      <div className="stats">
        <Stat label="Set aside" value={amt(pay.held, 7)} unit="USDC" sub={`of ${amt(pay.total, 7)}, ends ${dateText(pay.end)}`} />
        <Stat label="Ready to take" value={amt(open, 7)} unit="USDC" />
        <Stat label="Taken" value={amt(pay.drawn, 7)} unit="USDC" />
      </div>
      {!full || canStop ? (
        <div className="chips">
          {!full && <button className={`btn btn-sm ${due ? "btn-primary" : "btn-ghost"}`} disabled={busy || !due} onClick={() => run(topUpCall(d.id, p.id), `Set more pay aside for ${name}`)}>{due ? (d.account!.alarm === "price" ? "Move all of it into USDC" : "Set more aside") : bill ? "Set aside a week before" : "Next payday is set aside"}</button>}
          {canStop && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => window.confirm(`Stop this salary? ${name} keeps everything earned so far and the full notice.`) && run(stopPayCall(d.id, p.id), `Stopped the salary of ${name}`)}>Stop</button>}
        </div>
      ) : null}
      {pay.firm && !over && <p className="muted" style={{ fontSize: 13, margin: 0 }}>Firm: it cannot be stopped early.</p>}
    </section>
  );
}

function LimitCard({ l, d, run, busy }: { l: LimitView; d: MyBacked; run: Run; busy: boolean }) {
  const expired = Number(l.expires) < nowSec(), name = d.names[l.payee] || short(l.payee);
  return (
    <section className="card">
      <div className="card-head"><Who d={d} who={l.payee} /><span className={`badge ${l.active && !expired ? "ok" : ""}`}>{!l.active ? "Ended" : expired ? "Expired" : `Until ${dateText(l.expires)}`}</span></div>
      <div className="salary-bar" role="img" aria-label={`${pct(l.spent, l.amount)}% spent`}><i className="taken" style={{ width: `${pct(l.spent, l.amount)}%` }} /></div>
      <div className="stats"><Stat label="Spent" value={amt(l.spent, 7)} unit="USDC" sub={`of ${amt(l.amount, 7)}`} /><Stat label="Left" value={amt(l.active && !expired ? l.amount - l.spent : 0n, 7)} unit="USDC" /></div>
      {l.active && <div className="chips"><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(expired ? closeLimitCall(d.id, l.id) : revokeLimitCall(d.id, l.id), `Ended the limit of ${name}`)}>{expired ? "Free its room" : "End it now"}</button></div>}
    </section>
  );
}
