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
// transaction. The test money goes back to the pools at the end. If the page closes first, /api/payback does it, and if
// that fails too, the next visit does: the keys of unfinished runs stay in this browser until their money is back.
type Stage = "idle" | "setup" | "refused" | "leaving" | "left" | "failed";
const KEEP = "switch:saver-demos", BEAT_MS = 15_000, STALE_MS = 3 * 60 * 1000, IDLE_MS = 5 * 60 * 1000, DAY_MS = 24 * 60 * 60 * 1000;
const SETUP = ["Opening your test account", "Putting your 200 USDC in the pool", "Someone borrows almost all the cash", "Asking for your money back"];
const usdc = (v: bigint) => (Number(v) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The Stellar code loads on the first press, so the page itself stays light. */
const load = () => import("../../../sdk/seat-demo");
/** Unfinished runs in this browser: the first account's key, when its page was last seen, and all three keys. */
type Runs = Record<string, { made: number; at: number; secrets: string[] }>;
const runs = (): Runs => { try { return JSON.parse(localStorage.getItem(KEEP) ?? "{}") as Runs; } catch { return {}; } };
const save = (r: Runs) => { try { localStorage.setItem(KEEP, JSON.stringify(r)); } catch { /* private window */ } };
const keep = (secrets: string[]) => { const r = runs(), now = Date.now(); save({ ...r, [secrets[0]]: { made: r[secrets[0]]?.made ?? now, at: now, secrets } }); };
const forget = (secrets: string[]) => { const r = runs(); delete r[secrets[0]]; save(r); };
/** Pays back the runs whose page has been gone for a while. */
const finishOld = () => {
  for (const { made, at, secrets } of Object.values(runs())) {
    if (Date.now() - at < STALE_MS) continue;
    if (Date.now() - made > DAY_MS) { forget(secrets); continue; }
    keep(secrets); // so no other tab starts on it too
    void load().then((m) => m.seatDemo(deploy, () => {}, { secrets }).payBack()).then(() => forget(secrets)).catch(() => {});
  }
};

/** `own`: where "Do it with your own wallet" goes, or null where that is already on the screen. */
export function SaverDemo({ log = false, own = "/offer" }: { log?: boolean; own?: string | null }) {
  const [stage, setStage] = useState<Stage>("idle");
  const [at, setAt] = useState(0);
  const [cash, setCash] = useState(0n);
  const [left, setLeft] = useState<SeatDemoLeft | null>(null);
  const [err, setErr] = useState("");
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [cheat, setCheat] = useState<{ how: "again" | "change"; said?: string; failed?: boolean } | null>(null);
  const demo = useRef<SeatDemo | null>(null);
  const open = useRef<SeatDemo | null>(null); // a run whose pay back has not started
  const unpaid = useRef<SeatDemo | null>(null); // a run whose test money is not back yet
  const alive = useRef<string[] | null>(null); // the keys of the run this page looks after

  // Keto follows the run, so the bubble never asks for a press that is already done.
  useEffect(() => {
    const message = { setup: "Asking the pool for your money. Every step is a real Testnet transaction.", refused: "The pool said no. Press Leave anyway.", leaving: "Somebody's deposit is taking your offer.", left: "You left! Somebody's deposit paid you.", failed: "Testnet did not finish this one. You can try again." }[stage as Exclude<Stage, "idle">];
    if (message) dispatchMascotEvent({ type: "info", message });
  }, [stage]);

  const payBack = (d: SeatDemo) => {
    open.current = null;
    return d.payBack().then(() => { forget(d.secrets); if (unpaid.current === d) unpaid.current = null; }).catch(() => {})
      .finally(() => { if (alive.current === d.secrets) alive.current = null; }); // if it failed, finishOld tries again
  };

  useEffect(() => {
    finishOld();
    const beat = setInterval(() => { if (alive.current) keep(alive.current); finishOld(); }, BEAT_MS);
    // The page closes in the middle: the server returns the test money.
    const leaving = () => {
      if (unpaid.current) navigator.sendBeacon("/api/payback", JSON.stringify(unpaid.current.secrets));
    };
    const back = (e: PageTransitionEvent) => { if (e.persisted && unpaid.current) window.location.reload(); };
    window.addEventListener("pagehide", leaving); window.addEventListener("pageshow", back);
    return () => { clearInterval(beat); window.removeEventListener("pagehide", leaving); window.removeEventListener("pageshow", back); if (open.current) void payBack(open.current); };
  }, []);

  // Nobody pressed Leave anyway for five minutes: the test money goes back and the demo starts over.
  useEffect(() => {
    if (stage !== "refused") return;
    const t = setTimeout(() => { if (demo.current) void payBack(demo.current); setStage("idle"); }, IDLE_MS);
    return () => clearTimeout(t);
  }, [stage]);

  const fail = (e: unknown) => {
    setErr((e as Error).message.split("\n")[0].slice(0, 200)); setStage("failed");
    if (open.current) void payBack(open.current);
  };

  async function withdraw() {
    setStage("setup"); setAt(0); setErr(""); setLeft(null); setEvents([]); setCheat(null);
    demo.current = null;
    try {
      const d = (await load()).seatDemo(deploy, (e) => {
        setEvents((v) => [...v, e]);
        if (e.kind === "tx" && e.step === "saver gets test USDC") setAt(1);
        if (e.kind === "step" && e.n === 2) setAt(2);
        if (e.kind === "step" && e.n === 3) setAt(3);
      });
      demo.current = open.current = unpaid.current = d; alive.current = d.secrets;
      keep(d.secrets);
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
    void payBack(d);
  }

  /** Only asks the network, so it cannot touch the pay back that runs at the same time. */
  async function tryCheat(how: "again" | "change") {
    setCheat({ how });
    try { setCheat({ how, said: await demo.current!.cheat(how) }); }
    catch { setCheat({ how, said: "Testnet did not answer. Try again.", failed: true }); }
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
            <b>You left with {usdc(left.received)} USDC.</b> Somebody else was saving 200 USDC. Their deposit went to you, and your savings are theirs now.{" "}
            {left.cashAfter === left.cashBefore ? "The pool paid nothing." : ""}
          </div>
        )}
        {stage === "failed" && <div className="sd-note bad"><b>Testnet did not finish this run.</b> {err}</div>}
      </div>
      <div className="sd-act">
        {(stage === "idle" || stage === "setup") && <button className="sd-btn" disabled={stage === "setup"} onClick={withdraw}>{stage === "setup" ? "Withdrawing…" : "Withdraw 200 USDC"}</button>}
        {(stage === "refused" || stage === "leaving") && <button className="sd-btn go" disabled={stage === "leaving"} onClick={leave}>{stage === "leaving" ? "Signing your offer, somebody's deposit takes it…" : "Leave anyway"}</button>}
        {stage === "left" && left && <a className="sd-btn go" href={left.swap.explorer} target="_blank" rel="noreferrer">See the transaction</a>}
        {stage === "left" && own && <Link className="sd-link" href={own}>Do it with your own wallet</Link>}
        {stage === "failed" && <button className="sd-btn" onClick={withdraw}>Try again</button>}
      </div>
      {log && stage === "left" && (
        <div className="sd-log">
          <p>Now play a buyer who cheats. This only asks the contract, it sends nothing.</p>
          <div className="sd-act">
            <button className="sd-link" disabled={!!cheat && !cheat.said} onClick={() => tryCheat("again")}>Use the same offer twice</button>
            <button className="sd-link" disabled={!!cheat && !cheat.said} onClick={() => tryCheat("change")}>Change it to half price</button>
          </div>
          <div aria-live="polite">
            {cheat && !cheat.said && <p>Asking the contract…</p>}
            {cheat?.said && (cheat.failed ? <p>{cheat.said}</p> : <div className="sd-note bad"><b>Refused:</b> {cheat.said}.</div>)}
          </div>
        </div>
      )}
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
