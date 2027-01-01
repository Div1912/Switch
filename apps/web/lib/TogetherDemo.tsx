"use client";
import { useRef, useState } from "react";
import deploy from "../../cli/testnet.json";
import type { DemoEvent } from "../../../sdk/demo";
import type { Exit, TogetherDemo as Run } from "../../../sdk/together-demo";
import "./saver-demo.css";
import "./together-demo.css";

// Three savers signed a way out on the day they saved. Their pool runs dry, one borrower pays back and another moves a
// loan, and each time savers leave in the same transaction. No wallet: the accounts are made in this browser
// (sdk/together-demo.ts, the same code as `npm run demo:together`), and every step is a real Testnet transaction.
type Stage = "idle" | "setup" | "ready" | "asking" | "refused" | "paying" | "paid" | "moving" | "left" | "failed";
const SETUP = ["Building two lending pools for you", "Three people save in Pool A, and each signs a way out", "The fastest saver takes the cash, and the pool is frozen"];
const PEOPLE = [{ name: "Maya", saved: 200 }, { name: "Ravi", saved: 200 }, { name: "Ana", saved: 100 }];
const usdc = (v: bigint) => (Number(v) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The Stellar code loads on the first press, so the page itself stays light. */
const load = () => import("../../../sdk/together-demo");

export function TogetherDemo() {
  const [stage, setStage] = useState<Stage>("idle");
  const [at, setAt] = useState(0);
  const [cash, setCash] = useState(0n);
  const [paid, setPaid] = useState<Exit | null>(null);
  const [moved, setMoved] = useState<Exit | null>(null);
  const [err, setErr] = useState("");
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [cheat, setCheat] = useState<{ how: "again" | "change"; said?: string; failed?: boolean } | null>(null);
  const run = useRef<Run | null>(null);

  const fail = (e: unknown) => { setErr((e as Error).message.split("\n")[0].slice(0, 200)); setStage("failed"); };

  async function start() {
    setStage("setup"); setAt(0); setPaid(null); setMoved(null); setErr(""); setEvents([]); setCheat(null);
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
  async function payBack() {
    setStage("paying");
    try { setPaid(await run.current!.payBack()); setStage("paid"); } catch (e) { fail(e); }
  }
  async function move() {
    setStage("moving"); setCheat(null);
    try { setMoved(await run.current!.move()); setStage("left"); } catch (e) { fail(e); }
  }
  /** Only asks the network, sends nothing. */
  async function tryCheat(how: "again" | "change") {
    setCheat({ how });
    try { setCheat({ how, said: await run.current!.cheat(how) }); }
    catch { setCheat({ how, said: "Testnet did not answer. Try again.", failed: true }); }
  }

  const stuck = stage === "refused" || stage === "paying", got = (moved ?? paid)?.received;

  return (
    <div className="sd tg" data-stage={stage}>
      <div className="sd-top"><span>Pool A: three savers, two loans</span><span className="sd-net">Stellar Testnet</span></div>
      <ul className="tg-list">
        {PEOPLE.map((p, i) => (
          <li key={p.name} className={got?.[i] ? "ok" : stuck || paid ? "bad" : ""}>
            <b>{p.name}</b><span>{got?.[i] ? `out with ${usdc(got[i])}` : stuck || paid ? "refused" : `saved ${p.saved}.00${stage === "ready" || stage === "asking" ? ", way out signed" : ""}`}</span>
          </li>
        ))}
        <li className={paid ? "ok" : ""}><b>Leo</b><span>{paid ? `loan paid, earned ${usdc(paid.gain)}` : "owes 300.00"}</span></li>
        <li className={moved ? "ok" : ""}><b>Nina</b><span>{moved ? `loan now in Pool B, earned ${usdc(moved.gain)}` : "owes 200.00"}</span></li>
      </ul>
      <div aria-live="polite">
        {stage === "idle" && <p>Play dollars, real Blend pools. No wallet needed.</p>}
        {stage === "setup" && <ol className="sd-steps">{SETUP.map((t, i) => <li key={t} className={i < at ? "ok" : i === at ? "now" : ""}>{t}</li>)}</ol>}
        {(stage === "ready" || stage === "asking") && <p>The three signed a way out on the day they saved. Now the cash is gone and Pool A is frozen.</p>}
        {stuck && (
          <div className="sd-note bad">
            <b>The pool said no to all three.</b> They saved 500.00 and it has {usdc(cash)} left. Maya showed the contract, so the discount on
            their ways out now grows from 0 to 1%. Here that takes half a minute, in the app from an hour to a week.
          </div>
        )}
        {paid && !moved && (
          <div className="sd-note ok">
            <b>Leo paid back, and Maya and Ana are out.</b> One transaction. He cleared a loan of 300.00 and got {usdc(paid.gain)} of it back.
            Pool A had {usdc(paid.cashBefore)} before and has {usdc(paid.cashAfter)} now. Ravi still waits, and Nina has no dollars to pay back.
          </div>
        )}
        {moved && (
          <div className="sd-note ok">
            <b>Nina moved her loan, and Ravi is out too.</b> Pool B lent her the money for the old loan, and the same money paid Ravi. She
            brought none of her own.
          </div>
        )}
        {stage === "failed" && <div className="sd-note bad"><b>Testnet did not finish this run.</b> {err}</div>}
      </div>
      <div className="sd-act">
        {(stage === "idle" || stage === "setup") && <button className="sd-btn" disabled={stage === "setup"} onClick={start}>{stage === "setup" ? "Setting up…" : "Run the pool dry"}</button>}
        {(stage === "ready" || stage === "asking") && <button className="sd-btn" disabled={stage === "asking"} onClick={ask}>{stage === "asking" ? "Asking the pool…" : "Ask for the savings back"}</button>}
        {stuck && <button className="sd-btn go" disabled={stage === "paying"} onClick={payBack}>{stage === "paying" ? "Waiting for the full 1%, then one transaction…" : "Leo pays back 300"}</button>}
        {paid && !moved && stage !== "failed" && <button className="sd-btn go" disabled={stage === "moving"} onClick={move}>{stage === "moving" ? "One transaction…" : "Nina moves her loan to Pool B"}</button>}
        {moved && <a className="sd-btn go" href={moved.receipt.explorer} target="_blank" rel="noreferrer">See this transaction</a>}
        {paid && <a className="sd-link" href={paid.receipt.explorer} target="_blank" rel="noreferrer">{moved ? "See Leo's" : "See the transaction"}</a>}
        {(moved || stage === "failed") && <button className={moved ? "sd-link" : "sd-btn"} onClick={start}>{moved ? "Play again" : "Try again"}</button>}
      </div>
      {(stage === "paid" || stage === "left") && (
        <div className="sd-log">
          <p>Now play a borrower who cheats. We ask the contract to take Maya&apos;s offer once more, and send nothing.</p>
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
