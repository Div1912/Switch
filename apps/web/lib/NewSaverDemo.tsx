"use client";
import { useState } from "react";
import deploy from "../../cli/testnet.json";
import type { DemoEvent } from "../../../sdk/demo";
import type { NewSaver } from "../../../sdk/together-demo";
import "./saver-demo.css";
import "./together-demo.css";

// The way out when no borrower acts: somebody who comes to save takes the waiting saver's place. One press, two pools made
// for this run, every step a real Testnet transaction (newSaverDemo in sdk/together-demo.ts).
const STEPS = ["Maya saves 200 and signs her way out", "Leo borrows the cash, and the pool refuses Maya", "Zoe comes to save, and her money lets Maya out"];
const usdc = (v: bigint) => (Number(v) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function NewSaverDemo() {
  const [at, setAt] = useState(-1);
  const [done, setDone] = useState<NewSaver | null>(null);
  const [err, setErr] = useState("");
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const busy = at >= 0 && !done && !err;

  async function start() {
    setAt(0); setDone(null); setErr(""); setEvents([]);
    try {
      const { newSaverDemo } = await import("../../../sdk/together-demo");
      setDone(await newSaverDemo(deploy, (e) => { setEvents((v) => [...v, e]); if (e.kind === "step") setAt(e.n - 1); }));
    } catch (e) { setErr((e as Error).message.split("\n")[0].slice(0, 200)); }
  }

  return (
    <div className="sd tg">
      <div className="sd-top"><span>And when no borrower pays back?</span><span className="sd-net">Stellar Testnet</span></div>
      <div aria-live="polite">
        {at < 0 && <p>Then a new saver can let you out. They pay you, and your savings become theirs.</p>}
        {busy && <ol className="sd-steps">{STEPS.map((t, i) => <li key={t} className={i < at ? "ok" : i === at ? "now" : ""}>{t}</li>)}</ol>}
        {done && (
          <div className="sd-note ok">
            <b>Zoe saved, and Maya is out with {usdc(done.received)}.</b> One transaction. Zoe paid {usdc(done.paid)} and has 200.00 saved. The
            pool had {usdc(done.cashBefore)} before and has {usdc(done.cashAfter)} now. Zoe waits in Maya&apos;s place, and can sign a way out too.
          </div>
        )}
        {err && <div className="sd-note bad"><b>Testnet did not finish this run.</b> {err}</div>}
      </div>
      <div className="sd-act">
        {done ? <a className="sd-btn go" href={done.receipt.explorer} target="_blank" rel="noreferrer">See this transaction</a>
          : <button className="sd-btn" disabled={busy} onClick={start}>{busy ? "Working on Testnet…" : err ? "Try again" : "Let a new saver in"}</button>}
        {done && <button className="sd-link" onClick={start}>Play again</button>}
      </div>
      {events.length > 0 && (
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
