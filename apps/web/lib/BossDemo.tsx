"use client";
import { useEffect, useRef, useState } from "react";
import deploy from "../../cli/testnet.json";
import type { PayView } from "../../../sdk/backed";
import type { Attack, BossDemo as Run } from "../../../sdk/boss-demo";
import type { DemoEvent } from "../../../sdk/demo";
import "./saver-demo.css";
import "./boss-demo.css";

// You are the boss who promised a salary: try every way out of it, then let the worker take the pay. No wallet. The
// accounts are made in this browser (sdk/boss-demo.ts, the same code as `npm run demo:pay`), each run has a pool of its
// own, and every step is a real Testnet transaction.
type Stage = "idle" | "setup" | "ready" | "failed";
const SETUP = ["Opening an account for you and for Asha", "Building a lending pool that you may break", "Locking your XLM and promising the salary"];
const ATTACKS: [Attack, string][] = [["take", "Take my XLM back"], ["crash", "Crash the price of XLM"], ["freeze", "Freeze the lending pool"], ["stop", "Stop the salary"]];
const usdc = (v: bigint) => (Number(v) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The Stellar code loads on the first press, so the page itself stays light. */
const load = () => import("../../../sdk/boss-demo");

/** What is open for the worker at this moment, by the same rule as the contract: by the second, never past the cash held. */
function meter({ pay }: PayView, now: number) {
  const gone = Math.min(Math.max(now / 1000 - Number(pay.start), 0), Number(pay.end - pay.start));
  const worked = (Number(pay.total) * gone) / Number(pay.end - pay.start);
  const open = BigInt(Math.floor(worked));
  return { worked: open < pay.held ? open : pay.held, done: gone === Number(pay.end - pay.start) };
}

export function BossDemo() {
  const [stage, setStage] = useState<Stage>("idle");
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState<Attack | "collect" | null>(null);
  const [said, setSaid] = useState<Partial<Record<Attack, string>>>({});
  const [view, setView] = useState<PayView | null>(null);
  const [paid, setPaid] = useState<{ total: bigint; link: string } | null>(null);
  const [err, setErr] = useState("");
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [now, setNow] = useState(0);
  const run = useRef<Run | null>(null);

  useEffect(() => {
    if (stage !== "ready") return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [stage]);

  // The app's keeper, played by a third account in this page: while nobody presses anything it keeps the next month held.
  useEffect(() => {
    if (stage !== "ready" || busy) return;
    const t = setInterval(() => { void run.current?.tend().then((did) => (did ? look() : undefined)).catch(() => {}); }, 8_000);
    return () => clearInterval(t);
  }, [stage, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const message = (e: unknown) => (e as Error).message.split("\n")[0].slice(0, 200);
  const look = async () => { setView((await run.current!.look()).pay); setNow(Date.now()); };

  async function start() {
    setStage("setup"); setAt(0); setSaid({}); setView(null); setPaid(null); setErr(""); setEvents([]);
    try {
      run.current = (await load()).bossDemo(deploy, (e) => {
        setEvents((v) => [...v, e]);
        if (e.kind === "step" && e.n <= 3) setAt(e.n - 1);
      });
      await run.current.prepare();
      await look();
      setStage("ready");
    } catch (e) { setErr(message(e)); setStage("failed"); }
  }
  async function attack(how: Attack) {
    setBusy(how); setErr("");
    try { const s = await run.current!.attack(how); setSaid((v) => ({ ...v, [how]: s })); await look(); } catch (e) { setErr(message(e)); }
    setBusy(null);
  }
  async function collect() {
    setBusy("collect"); setErr("");
    try {
      const { received, receipt } = await run.current!.collect();
      setPaid((v) => ({ total: (v?.total ?? 0n) + received, link: receipt.explorer }));
      await look();
    } catch (e) { setErr(message(e)); }
    setBusy(null);
  }

  const m = view && meter(view, now), total = view?.pay.total ?? 1n, tried = Object.keys(said).length;
  const share = (v: bigint) => `${Number((v * 1000n) / total) / 10}%`;
  const allOut = !!view && view.pay.drawn === view.pay.total;

  return (
    <div className="sd bd" data-stage={stage}>
      <div className="sd-top"><span>{view ? "Asha has earned" : "Asha's salary"}</span><span className="sd-net">Stellar Testnet</span></div>
      <div className="sd-sum"><b>{m ? usdc(m.worked) : "300.00"}</b><span>{view ? `of ${usdc(total)} USDC` : "USDC"}</span></div>
      {view && m && (
        <>
          <div className="bd-bar" aria-hidden><i style={{ width: share(view.pay.held) }} /><b style={{ width: share(m.worked) }} /></div>
          <p><span className="bd-key" />{usdc(view.pay.held)} USDC is set aside for Asha{view.pay.held === total ? ", all of the promise." : `, ahead of the work.`}</p>
        </>
      )}
      <div aria-live="polite">
        {stage === "idle" && <p>You promised Asha 300 USDC over three months. Here a month lasts 40 seconds. Try not to pay.</p>}
        {stage === "setup" && <ol className="sd-steps">{SETUP.map((t, i) => <li key={t} className={i < at ? "ok" : i === at ? "now" : ""}>{t}</li>)}</ol>}
        {stage === "failed" && <div className="sd-note bad"><b>Testnet did not finish this run.</b> {err}</div>}
      </div>
      {stage === "ready" && (
        <ul className="bd-list">
          {ATTACKS.map(([how, label]) => (
            <li key={how}>
              <button className="bd-try" disabled={busy !== null || !!said[how] || allOut} onClick={() => attack(how)}>{busy === how ? `${label}…` : label}</button>
              {said[how] && <p aria-live="polite">{said[how]}</p>}
            </li>
          ))}
        </ul>
      )}
      {paid && (
        <div className="sd-note ok" aria-live="polite">
          <b>Asha took {usdc(paid.total)} USDC.</b> {tried === 0 ? "You have not tried anything yet." : tried === 4 ? "You tried everything." : `You tried ${tried} of 4 ways out.`}{" "}
          <a href={paid.link} target="_blank" rel="noreferrer">See the payment</a>
        </div>
      )}
      {stage === "ready" && err && <div className="sd-note bad"><b>That step did not finish.</b> {err}</div>}
      <div className="sd-act">
        {(stage === "idle" || stage === "setup") && <button className="sd-btn" disabled={stage === "setup"} onClick={start}>{stage === "setup" ? "Setting up…" : "Be the boss"}</button>}
        {stage === "ready" && !allOut && <button className="sd-btn go" disabled={busy !== null} onClick={collect}>{busy === "collect" ? "Paying Asha…" : paid ? "Asha takes the rest" : "Asha takes the pay"}</button>}
        {(stage === "failed" || allOut) && <button className="sd-btn" onClick={start}>{allOut ? "Play again" : "Try again"}</button>}
      </div>
      {events.length > 0 && (
        <details className="sd-log">
          <summary>Every step and transaction</summary>
          {events.map((e, i) =>
            e.kind === "step" ? <h4 key={i}>{e.title}</h4>
            : e.kind === "info" ? <p key={i}>{e.text}</p>
            : <p key={i}>{e.step}, {e.status}: <a href={e.explorer} target="_blank" rel="noreferrer">{e.hash.slice(0, 10)}…</a></p>)}
        </details>
      )}
    </div>
  );
}
