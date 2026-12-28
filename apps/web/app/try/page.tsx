"use client";
import Link from "next/link";
import { useState } from "react";
import { SaverDemo } from "../../lib/SaverDemo";
import { ThemeToggle } from "../../lib/ThemeToggle";

// Try it with no wallet: you are the saver in a pool that runs out of cash (SaverDemo, the same code as
// `npm run demo:seat`). Below it, one click runs a loan move on the server (`npm run demo`).
type Ev =
  | { kind: "step"; n: number; title: string }
  | { kind: "info"; text: string }
  | { kind: "tx"; step: string; status: string; hash: string; explorer: string; error?: string }
  | { kind: "done"; account: string; usedV3?: boolean }
  | { kind: "error"; text: string };

export default function Try() {
  const [events, setEvents] = useState<Ev[]>([]);
  const [state, setState] = useState<"idle" | "running" | "done" | "failed">("idle");

  async function run() {
    setEvents([]); setState("running");
    const r = await fetch("/api/try", { method: "POST" }).catch(() => null);
    if (!r || !r.ok || !r.body) {
      const j = r ? await r.json().catch(() => ({})) : {};
      setEvents([{ kind: "error", text: j.error ?? "Could not start the run just now." }]); setState("failed"); return;
    }
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buf = "", end: "done" | "failed" = "failed";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n"); buf = lines.pop() ?? "";
      for (const l of lines) {
        if (!l.trim()) continue;
        const e = JSON.parse(l) as Ev;
        if (e.kind === "done") end = "done";
        setEvents((v) => [...v, e]);
      }
    }
    setState(end);
  }

  const move = events.find((e): e is Extract<Ev, { kind: "tx" }> => e.kind === "tx" && e.step.startsWith("move loan") && e.status === "confirmed");
  const done = events.find((e): e is Extract<Ev, { kind: "done" }> => e.kind === "done");

  return (
    <>
      <header className="wrap topbar">
        <Link href="/" className="brand"><span className="brand-mark" />SWITCH</Link>
        <div className="row"><span className="badge">Stellar Testnet · no wallet needed</span><ThemeToggle /><Link href="/proof" className="btn btn-ghost btn-sm">Proof</Link></div>
      </header>
      <main className="wrap" style={{ display: "grid", gap: 20, padding: "24px 24px 48px" }}>
        <div>
          <h1 style={{ margin: "0 0 6px" }}>The pool can&apos;t pay. Leave anyway.</h1>
          <p className="muted" style={{ margin: 0 }}>You are the saver. Ask the pool for your money. When it says no, leave anyway.</p>
        </div>
        <SaverDemo log />
        <p className="muted" style={{ margin: 0 }}>
          We also play the big borrower and the buyer, each with its own test account. The accounts are made in your browser, Friendbot pays the
          test XLM, and the test money goes back to the pools at the end. If you close the page early, our server uses those test accounts once to return it. Same run from a terminal: <span className="mono">npm install &amp;&amp; npm run demo:seat</span>.
          See <Link href="/leave">how much cash is ready on Mainnet</Link>.
        </p>
        <section className="card" style={{ display: "grid", gap: 10, justifyItems: "start" }}>
          <h2 style={{ margin: 0 }}>Owe money instead?</h2>
          <p className="muted" style={{ margin: 0 }}>One click moves a test loan from Pool A to Pool B in one transaction, from a fresh account.</p>
          <button className="btn btn-ghost" disabled={state === "running"} onClick={run}>{state === "running" ? "Moving the loan…" : "Move a loan"}</button>
        </section>
        {events.length > 0 && (
          <section className="card" style={{ display: "grid", gap: 6 }}>
            {events.map((e, i) =>
              e.kind === "step" ? <h3 key={i} style={{ margin: "10px 0 0" }}>{e.n}. {e.title}</h3>
              : e.kind === "info" ? <p key={i} className="muted mono" style={{ margin: 0, fontSize: 13 }}>{e.text}</p>
              : e.kind === "tx" ? <p key={i} style={{ margin: 0 }}><span className={`badge ${e.status === "confirmed" ? "ok" : ""}`}>{e.status}</span> {e.step}: <a href={e.explorer} target="_blank" rel="noreferrer" className="mono">{e.hash.slice(0, 10)}…</a>{e.error ? ` ${e.error}` : ""}</p>
              : e.kind === "error" ? <p key={i} style={{ margin: 0 }}>Stopped: {e.text}</p>
              : null)}
          </section>
        )}
        {state === "done" && move && done && (
          <section className="card">
            <h2 style={{ margin: "0 0 6px" }}>The loan moved from Pool A to Pool B in one transaction.</h2>
            <p style={{ margin: 0 }}>
              <a href={move.explorer} target="_blank" rel="noreferrer">Open the move on Stellar Expert</a> to see the flash loan, the repay on Pool A,
              the collateral moving and the new loan on Pool B inside one transaction.
              {done.usedV3 ? " PriceGuard had no fresh price from two feeds just now, so this run used router v3, which checks Pool B against Reflector only." : ""}
            </p>
            <p className="muted" style={{ margin: "8px 0 0" }}>
              Same run from a terminal: <span className="mono">npm install &amp;&amp; npm run demo</span>. With your own loan, sign in and use <Link href="/app/switch">Switch</Link>. Holding a Blend loan on Mainnet? Check it on the <Link href="/exit">Exit desk</Link>.
            </p>
          </section>
        )}
      </main>
      <footer className="wrap footer">SWITCH is experimental software on Stellar Testnet. It is unaudited. Moves run here show up in the app&apos;s live move counter.</footer>
    </>
  );
}
