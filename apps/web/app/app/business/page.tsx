"use client";
import Link from "next/link";
// Business treasury, one job per tab: overview, salaries, cards, payables, statement. A tab stays mounted once opened,
// so a half-filled form, an opened vendor book or a loaded statement is still there when you come back.
import { useCallback, useEffect, useState } from "react";
import type { ViewKey } from "../../../../../sdk/memo";
import { useApp } from "../../../lib/app-context";
import { PageHead, Pills } from "../../../lib/ui";
import { useBusiness } from "./model";
import { Start, Treasury } from "./Treasury";
import { CompanyCards, Salaries } from "./Team";
import { Payables } from "./Vendors";
import { Statements } from "./Statements";

const TABS = ["Overview", "Salaries", "Cards", "Payables", "Statement"];

export default function BusinessPage() {
  const { address } = useApp();
  const biz = useBusiness(address);
  const [tab, setTab] = useState(0);
  const [seen, setSeen] = useState<number[]>([0]);
  const [tick, setTick] = useState(0);
  const [view, setView] = useState<ViewKey | null>(null);
  const changed = useCallback(() => setTick((t) => t + 1), []);
  const go = (i: number) => { setTab(i); setSeen((s) => (s.includes(i) ? s : [...s, i])); };
  useEffect(() => { setView(null); }, [address]);

  const panes = [
    biz.vaults.length ? <Treasury key="o" vaults={biz.vaults} tick={tick} onGo={go} /> : <Start key="o" onGo={go} onDemo={() => biz.showDemo(true)} />,
    <Salaries key="s" address={address} biz={biz} onChange={changed} />,
    <CompanyCards key="c" address={address} onChange={changed} />,
    <Payables key="p" address={address} biz={biz} view={view} onView={setView} onChange={changed} />,
    <Statements key="t" address={address} biz={biz} view={view} onView={setView} tick={tick} />,
  ];
  return (
    <>
      <PageHead title="Business treasury" sub="Pay your team and vendors from company credit, then hand your accountant one statement. Testnet, unaudited." />
      {!address.startsWith("C") && <p className="muted" style={{ margin: "0 0 4px", fontSize: 14 }}>Company debt to clear? <Link href="/app/fund?tab=swap&mode=repay">Repay it with XLM or Circle USDC</Link>, or <Link href="/app/fund?tab=bridge">repay treasury from Base or Arbitrum</Link>.</p>}
      <div className="fit-tabs"><Pills tabs={TABS} tab={tab} onTab={go} /></div>
      {biz.demo && (
        <div className="vault-strip" style={{ marginTop: 16 }}>
          <span className="badge">Demo company</span>
          <span className="muted">A real company account on Testnet that we run. None of this is yours, and you can only look.</span>
          <button className="btn btn-ghost btn-sm" onClick={() => biz.showDemo(false)}>Back to my business</button>
        </div>
      )}
      <div style={{ marginTop: 16 }}>
        {biz.loading ? <section className="card"><div className="empty">Looking for your vaults…</div></section>
          : panes.map((pane, i) => (seen.includes(i) ? <div key={TABS[i]} hidden={tab !== i}>{pane}</div> : null))}
      </div>
    </>
  );
}
