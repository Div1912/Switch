"use client";
import { useRef, useState } from "react";
import deploy from "../../cli/testnet.json";
import type { DemoEvent } from "../../../sdk/demo";
import type { Together, TogetherDemo as Run } from "../../../sdk/together-demo";
import "./saver-demo.css";
import "./together-demo.css";

// Three savers are stuck in a pool, and one borrower who changes pools takes them out in the same transaction. No wallet.
// The accounts are made in this browser (sdk/together-demo.ts, the same code as `npm run demo:together`), each run has two
// pools of its own, and every step is a real Testnet transaction.
type Stage = "idle" | "setup" | "ready" | "asking" | "refused" | "leaving" | "left" | "failed";
const SETUP = ["Building two lending pools for you", "Three people save in Pool A, and Leo borrows there", "The fastest saver takes the cash, and the pool is frozen"];
const PEOPLE = [{ name: "Maya", saved: 200 }, { name: "Ravi", saved: 200 }, { name: "Ana", saved: 100 }];
const usdc = (v: bigint) => (Number(v) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The Stellar code loads on the first press, so the page itself stays light. */
const load = () => import("../../../sdk/together-demo");

export function TogetherDemo() {
  const [stage, setStage] = useState<Stage>("idle");
  const [at, setAt] = useState(0);
  const [cash, setCash] = useState(0n);
  const [end, setEnd] = useState<Together | null>(null);
  const [err, setErr] = useState("");
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [cheat, setCheat] = useState<{ how: "again" | "change"; said?: string; failed?: boolean } | null>(null);
  const run = useRef<Run | null>(null);

  const fail = (e: unknown) => { setErr((e as Error).message.split("\n")[0].slice(0, 200)); setStage("failed"); };

  async function start() {
    setStage("setup"); setAt(0); setEnd(null); setErr(""); setEvents([]); setCheat(null);
    try {
      run.current = (await load()).togetherDemo(deploy, (e) => {
        setEvents((v) => [...v, e]);
        if (e.kind === "step" && e.n <= 3) setAt(e.n - 1);
      });
      await run.current.prepare();
      setStage("ready");
    } catch (e) { fail(e); }
  }
  async function ask() {
    setStage("asking");
    try { setCash((await run.current!.ask()).cash); setStage("refused"); } catch (e) { fail(e); }
  }
  async function leave() {
    setStage("leaving");
    try { setEnd(await run.current!.leave()); setStage("left"); } catch (e) { fail(e); }
  }
  /** Only asks the network, sends nothing. */
  async function tryCheat(how: "again" | "change") {
    setCheat({ how });
    try { setCheat({ how, said: await run.current!.cheat(how) }); }
    catch { setCheat({ how, said: "Testnet did not answer. Try again.", failed: true }); }
  }

  const stuck = stage === "refused" || stage === "leaving";

  return (
    <div className="sd tg" data-stage={stage}>
      <div className="sd-top"><span>Pool A: one loan, three savers</span><span className="sd-net">Stellar Testnet</span></div>
      <ul className="tg-list">
        {PEOPLE.map((p, i) => (
          <li key={p.name} className={end ? "ok" : stuck ? "bad" : ""}>
            <b>{p.name}</b><span>{end ? `out with ${usdc(end.received[i])}` : stuck ? "refused" : `saved ${p.saved}.00`}</span>
          </li>
        ))}
        <li className={end ? "ok" : ""}><b>Leo</b><span>{end ? `loan now in Pool B, earned ${usdc(end.gain)}` : "owes 500.00"}</span></li>
      </ul>
      <div aria-live="polite">
        {stage === "idle" && <p>Play dollars, real Blend pools. No wallet needed.</p>}
        {stage === "setup" && <ol className="sd-steps">{SETUP.map((t, i) => <li key={t} className={i < at ? "ok" : i === at ? "now" : ""}>{t}</li>)}</ol>}
        {(stage === "ready" || stage === "asking") && <p>Pool A is frozen and its cash is gone. Leo has spent what he borrowed.</p>}
        {stuck && <div className="sd-note bad"><b>The pool said no to all three.</b> They saved 500.00 and it has {usdc(cash)} left.</div>}
        {end && (
          <div className="sd-note ok">
            <b>All four left in one transaction.</b> Pool B lent Leo the money for his old loan, and the same money paid the savers. Leo
            brought none of his own. Pool A had {usdc(end.cashBefore)} before and has {usdc(end.cashAfter)} now.
          </div>
        )}
        {stage === "failed" && <div className="sd-note bad"><b>Testnet did not finish this run.</b> {err}</div>}
      </div>
      <div className="sd-act">
        {(stage === "idle" || stage === "setup") && <button className="sd-btn" disabled={stage === "setup"} onClick={start}>{stage === "setup" ? "Setting up…" : "Run the pool dry"}</button>}
        {(stage === "ready" || stage === "asking") && <button className="sd-btn" disabled={stage === "asking"} onClick={ask}>{stage === "asking" ? "Asking the pool…" : "Ask for the savings back"}</button>}
        {stuck && <button className="sd-btn go" disabled={stage === "leaving"} onClick={leave}>{stage === "leaving" ? "Four signatures, one transaction…" : "Move Leo's loan to Pool B"}</button>}
        {end && <a className="sd-btn go" href={end.receipt.explorer} target="_blank" rel="noreferrer">See the transaction</a>}
        {(end || stage === "failed") && <button className={end ? "sd-link" : "sd-btn"} onClick={start}>{end ? "Play again" : "Try again"}</button>}
      </div>
      {end && (
        <div className="sd-log">
          <p>Now play a borrower who cheats. We ask the contract to take the offer again, and send nothing.</p>
          <div className="sd-act">
            <button className="sd-link" disabled={!!cheat && !cheat.said} onClick={() => tryCheat("again")}>Use Maya&apos;s offer twice</button>
            <button className="sd-link" disabled={!!cheat && !cheat.said} onClick={() => tryCheat("change")}>Change it to half price</button>
          </div>
          <div aria-live="polite">
            {cheat && !cheat.said && <p>Asking the contract…</p>}
            {cheat?.said && (cheat.failed ? <p>{cheat.said}</p> : <div className="sd-note bad"><b>Refused:</b> {cheat.said}.</div>)}
          </div>
        </div>
      )}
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
