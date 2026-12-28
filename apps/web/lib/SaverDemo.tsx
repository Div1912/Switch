"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import deploy from "../../cli/testnet.json";
import type { DemoEvent } from "../../../sdk/demo";
import type { SeatDemo, SeatDemoLeft } from "../../../sdk/seat-demo";
import { dispatchMascotEvent } from "./mascot/MascotContextProvider";
import "./saver-demo.css";

// You are the saver: press Withdraw, the pool refuses, press Leave anyway, get paid. No wallet. The three test accounts
// are made in this browser (sdk/seat-demo.ts, the same code as `npm run demo:seat`), and every step is a real Testnet
// transaction. Their keys stay here until the test money is back in the pools, so a closed page can finish that later.
type Stage = "idle" | "setup" | "refused" | "leaving" | "left" | "failed";
const KEEP = "switch:saver-demo", STALE_MS = 10 * 60 * 1000;
const SETUP = ["Opening your test account", "Putting your 200 USDC in the pool", "Someone borrows almost all the cash", "Asking for your money back"];
const usdc = (v: bigint) => (Number(v) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The Stellar code loads on the first press, so the page itself stays light. */
const load = () => import("../../../sdk/seat-demo");
const forget = () => { try { localStorage.removeItem(KEEP); } catch { /* private window */ } };

export function SaverDemo({ log = false }: { log?: boolean }) {
  const [stage, setStage] = useState<Stage>("idle");
  const [at, setAt] = useState(0);
  const [cash, setCash] = useState(0n);
  const [left, setLeft] = useState<SeatDemoLeft | null>(null);
  const [err, setErr] = useState("");
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const demo = useRef<SeatDemo | null>(null);

  // Keto follows the run, so the bubble never asks for a press that is already done.
  useEffect(() => {
    const message = { setup: "Asking the pool for your money. Every step is a real Testnet transaction.", refused: "The pool said no. Press Leave anyway.", leaving: "A buyer is taking your offer.", left: "You left! The buyer paid you.", failed: "Testnet did not finish this one. You can try again." }[stage as Exclude<Stage, "idle">];
    if (message) dispatchMascotEvent({ type: "info", message });
  }, [stage]);

  // A run that was closed halfway: give its test money back to the pools.
  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(KEEP) ?? "null") as { at: number; secrets: string[] } | null;
      if (kept && Date.now() - kept.at > STALE_MS) { forget(); void load().then((m) => m.seatDemo(deploy, () => {}, { secrets: kept.secrets }).payBack()).catch(() => {}); }
    } catch { /* nothing kept */ }
  }, []);

  const fail = (e: unknown) => {
    setErr((e as Error).message.split("\n")[0].slice(0, 200)); setStage("failed");
    demo.current?.payBack().then(forget).catch(() => {});
  };

  async function withdraw() {
    setStage("setup"); setAt(0); setErr(""); setLeft(null); setEvents([]);
    demo.current = null;
    try {
      const d = (await load()).seatDemo(deploy, (e) => {
        setEvents((v) => [...v, e]);
        if (e.kind === "tx" && e.step === "saver gets test USDC") setAt(1);
        if (e.kind === "step" && e.n === 2) setAt(2);
        if (e.kind === "step" && e.n === 3) setAt(3);
      });
      demo.current = d;
      try { localStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), secrets: d.secrets })); } catch { /* private window */ }
      await d.prepare();
      setCash((await d.ask()).cash);
      setStage("refused");
    } catch (e) { fail(e); }
  }

  async function leave() {
    const d = demo.current;
    if (!d) return;
    setStage("leaving");
    try {
      setLeft(await d.leave()); setStage("left");
    } catch (e) { fail(e); return; }
    void d.payBack().then(forget).catch(() => {});
  }

  return (
    <div className="sd" data-stage={stage}>
      <div className="sd-top"><span>Your savings in a Blend pool</span><span className="sd-net">Stellar Testnet</span></div>
      <div className="sd-sum"><b>{left ? "0.00" : "200.00"}</b><span>USDC</span></div>
      <div aria-live="polite">
        {stage === "idle" && <p>This one is yours to try. No wallet, no sign in, test money only.</p>}
        {stage === "setup" && (
          <ol className="sd-steps">
            {SETUP.map((t, i) => <li key={t} className={i < at ? "ok" : i === at ? "now" : ""}>{t}</li>)}
          </ol>
        )}
        {(stage === "refused" || stage === "leaving") && (
          <div className="sd-note bad"><b>The pool said no.</b> You asked for 200 USDC. It has {usdc(cash)} USDC left, because the rest is lent out.</div>
        )}
        {stage === "left" && left && (
          <div className="sd-note ok">
            <b>You left with {usdc(left.received)} USDC.</b> A buyer paid you and took over your savings.{" "}
            {left.cashAfter === left.cashBefore ? "The pool paid nothing." : ""}
          </div>
        )}
        {stage === "failed" && <div className="sd-note bad"><b>Testnet did not finish this run.</b> {err}</div>}
      </div>
      <div className="sd-act">
        {(stage === "idle" || stage === "setup") && <button className="sd-btn" disabled={stage === "setup"} onClick={withdraw}>{stage === "setup" ? "Withdrawing…" : "Withdraw 200 USDC"}</button>}
        {(stage === "refused" || stage === "leaving") && <button className="sd-btn go" disabled={stage === "leaving"} onClick={leave}>{stage === "leaving" ? "Signing your offer, a buyer takes it…" : "Leave anyway"}</button>}
        {stage === "left" && left && <a className="sd-btn go" href={left.swap.explorer} target="_blank" rel="noreferrer">See the transaction</a>}
        {stage === "left" && <Link className="sd-link" href="/offer">Do it with your own wallet</Link>}
        {stage === "failed" && <button className="sd-btn" onClick={withdraw}>Try again</button>}
      </div>
      {log && events.length > 0 && (
        <details className="sd-log">
          <summary>Every step and transaction</summary>
          {events.map((e, i) =>
            e.kind === "step" ? <h4 key={i}>{e.n}. {e.title}</h4>
            : e.kind === "info" ? <p key={i}>{e.text}</p>
            : <p key={i}>{e.step}, {e.status}: <a href={e.explorer} target="_blank" rel="noreferrer">{e.hash.slice(0, 10)}…</a></p>)}
        </details>
      )}
    </div>
  );
}
