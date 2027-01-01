"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { oraclePrices, tokenBalance } from "../../../../sdk/credit";
import { worst } from "../../../../sdk/guard";
import { depositsIn, type Deposit } from "../../../../sdk/seat";
import deploy from "../../../cli/testnet.json";
import { POOL_A, POOL_B, USDC, XLM, poolLabel, tokenName, useApp } from "../../lib/app-context";
import { CreditAccount } from "../../lib/CreditAccount";
import { MyPromises } from "../../lib/MyPromises";
import { MySalary } from "../../lib/MySalary";
import { SavingsCard } from "../../lib/WayOut";
import { Icon } from "../../lib/icons";
import { Odo, Skel, TokenLogo, amt } from "../../lib/ui";
import { PROFILE_EVENT, cachedProfile } from "../../lib/profile";

/** The first name to greet: the saved profile's, then the ID's display name. */
function useFirstName(address: string, label: string | undefined) {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    if (!address) return;
    const read = () => setName(cachedProfile(address)?.displayName ?? null);
    read();
    addEventListener(PROFILE_EVENT, read);
    return () => removeEventListener(PROFILE_EVENT, read);
  }, [address]);
  return (name || label || "").trim().split(" ").filter(Boolean)[0] || null;
}

/** Inline token marks (no external images). */
const XlmLogo = () => (
  <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="18.25" fill="#171b26" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
    <ellipse cx="19" cy="19" rx="10" ry="4.2" transform="rotate(-28 19 19)" fill="none" stroke="#fff" strokeWidth="1.6" />
    <circle cx="19" cy="19" r="2.2" fill="#fff" /><circle cx="27.6" cy="14.2" r="1.7" fill="#fff" /></svg>
);
const UsdcLogo = () => (
  <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="19" fill="#2775ca" />
    <path d="M23.6 22.1c0-2.4-1.5-3.2-4.5-3.6-2.1-.3-2.5-.8-2.5-1.7 0-.9.7-1.4 2-1.4 1.2 0 1.9.4 2.2 1.4.1.2.3.3.5.3h1.1c.3 0 .5-.2.5-.5v-.1c-.3-1.4-1.4-2.4-2.9-2.6v-1.5c0-.3-.2-.5-.5-.6h-1c-.3 0-.5.2-.6.6v1.4c-1.9.3-3.1 1.5-3.1 3.1 0 2.3 1.4 3.1 4.4 3.5 2 .4 2.7.9 2.7 1.8s-.9 1.6-2.1 1.6c-1.7 0-2.3-.7-2.5-1.7-.1-.3-.3-.4-.5-.4H15c-.3 0-.5.2-.5.5v.1c.3 1.6 1.3 2.7 3.4 3v1.5c0 .3.2.5.6.6h1c.3 0 .5-.2.6-.6v-1.5c1.9-.3 3.1-1.6 3.1-3.3z" fill="#fff" /></svg>
);

const TOOLS = [
  ["Pay", "Pay a name, an address or a bank QR.", "/app/pay", "pay"], ["Family limits", "Let someone spend up to a limit you set.", "/app/cards", "credit"],
  ["Private cards", "Cards whose limit and balance stay hidden.", "/app/private", "privatecard"], ["Business", "Payroll, vendors and statements.", "/app/business", "business"],
  ["Add money", "Receive, swap, buy or bridge.", "/app/fund", "swap"], ["Musical chairs", "The loan move as a game with friends.", "/chairs", "activity"],
] as const;

/** What a new wallet does first, with a tick on what is already done. */
function StartCard({ xlm, usdc }: { xlm: bigint | undefined; usdc: bigint | undefined }) {
  const funded = !!xlm && xlm > 0n;
  const steps: [string, string, boolean][] = [
    ["Get test money", funded ? `Done. You hold ${amt(xlm, 7, 0)} XLM and ${amt(usdc ?? 0n, 7, 0)} USDC. It is Testnet money with no real value.` : "Free Testnet XLM, with no real value. Your wallet needs some before anything else. Get it under Add money, USDC too.", funded],
    ["Save USDC in a pool", "It earns what borrowers pay, and you can take it out while the pool has cash.", false],
    ["Sign your way out", "In the same sitting. If the pool ever runs dry, a borrower who pays back or a new saver can let you out.", false],
  ];
  return (
    <section className="card start">
      <div className="card-head"><h2>Start here</h2>{funded ? <div className="row" style={{ gap: 8 }}><Link href="/app/save" className="btn btn-primary btn-sm">Save</Link><Link href="/app/borrow" className="btn btn-ghost btn-sm">Or borrow with XLM</Link></div> : <Link href="/app/fund?tab=receive" className="btn btn-primary btn-sm">Get test money</Link>}</div>
      <ol>{steps.map(([t, d, done], i) => <li key={t}><b>{done ? "✓" : i + 1}</b><div><span>{t}</span><p>{d}</p></div></li>)}</ol>
    </section>
  );
}

/** Savings: what you have in the pools, what the pools could pay now, and the way out when they cannot. */
function LeaveCard({ mine }: { mine: Deposit[] | null }) {
  const [cash, setCash] = useState<Record<string, bigint>>({});
  useEffect(() => {
    let live = true;
    for (const p of [POOL_A, POOL_B]) tokenBalance(USDC, p).then((v) => live && setCash((c) => ({ ...c, [p]: v }))).catch(() => {});
    return () => { live = false; };
  }, [mine]);
  return (
    <section className="card leave-card">
      <div className="leave-say">
        <h2>Pool has no cash? Sell your place.</h2>
        <p>Someone who wants to save there pays you and takes over your deposit.</p>
        <div className="row"><Link href="/app/leave" className="btn btn-primary">{mine?.length === 0 ? "See how it works" : "Way out"}</Link><Link href="/app/save" className="btn btn-ghost">Save USDC</Link></div>
      </div>
      <div className="leave-now">
        {mine?.length ? mine.map((d) => <div key={`${d.pool}${d.asset}${d.collateral}`} className="kvrow"><span>{d.collateral ? "Locked in" : "Your savings in"} {poolLabel(d.pool)}</span><b className="num">{amt(d.amount, d.decimals, 0)} {tokenName(d.asset)}</b></div>)
          : <div className="kvrow"><span>Your savings in the pools</span><b className="num">{mine ? "None yet" : <Skel w={90} h={16} />}</b></div>}
        {[POOL_A, POOL_B].map((p) => <div key={p} className="kvrow"><span>USDC {poolLabel(p)} can pay now</span><b className="num">{cash[p] === undefined ? <Skel w={70} h={16} /> : amt(cash[p], 7, 0)}</b></div>)}
      </div>
    </section>
  );
}

export default function Overview() {
  const { address, me, snap, risk, balances, radar, loadErr, load } = useApp();
  const first = useFirstName(address, me?.label);
  // Everything this wallet has in the pools, as collateral or as plain savings.
  const [mine, setMine] = useState<Deposit[] | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([POOL_A, POOL_B].map((p) => depositsIn(p, address))).then((d) => live && setMine(d.flat())).catch(() => {});
    return () => { live = false; };
  }, [address, snap]);
  // Wallet prices come straight from the oracle, so they show even without a loan. Test USDC falls back to $1.00.
  const [px, setPx] = useState<{ xlm: bigint | null; usdc: bigint } | null>(null);
  useEffect(() => {
    let live = true;
    oraclePrices(deploy.oracle.adapter, [XLM, USDC]).then(([xlm, usdc]) => live && setPx({ xlm, usdc: usdc ?? 1_0000000n }));
    return () => { live = false; };
  }, [snap]);
  const xlmPx = px?.xlm ?? null, usdcPx = px?.usdc ?? null;
  const usdOf = (bal: bigint | undefined, px: bigint | null) => (bal === undefined || px === null ? null : (bal * px) / 10_000_000n); // 7-decimal balance x 7-decimal price
  const usdA = usdOf(balances?.xlm, xlmPx), usdB = usdOf(balances?.usdc, usdcPx);
  const totalUsd = usdA !== null && usdB !== null ? usdA + usdB : null;
  const usdText = (v: bigint) => amt(v, 7, 2);
  const [copied, setCopied] = useState(false);
  const copyAddr = () => { navigator.clipboard?.writeText(address).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); };
  const alertA = radar && worst(radar.a) === "alert";
  const hfA = risk.a?.health.hf ?? null;
  const hfB = risk.b?.health.hf ?? null;
  const open = snap ? [snap.a, snap.b].filter((p) => p.lines.some((l) => l.debt > 0n || l.collateral > 0n)).length : null;
  const isNew = open === 0 && mine?.length === 0;
  const lowest = [hfA, hfB].filter((v): v is bigint => v !== null).sort((x, y) => (x < y ? -1 : 1))[0] ?? null;
  // Only when something needs a hand. With nothing wrong, the screen says nothing.
  const next = alertA && radar && snap?.a.lines.some((l) => l.debt > 0n) ? { t: `Pool A shows risk: ${radar.a.filter((x) => x.level === "alert").map((x) => x.label).join(", ")}`, d: "You can move your loan to Pool B in one transaction.", href: "/app/switch", cta: "Move to Pool B", tone: "bad" }
    : radar?.a.some((x) => x.level === "alert" && x.label.includes("utilization")) && mine?.some((d) => d.pool === POOL_A && d.asset === USDC) ? { t: "Pool A is nearly out of cash", d: "Your savings there may not come out right now. Look at your way out, or hand them to a buyer.", href: "/app/leave", cta: "Way out", tone: "warn" }
    : lowest !== null && lowest < 1_3000000n ? { t: "Your loan safety is low", d: "Repay part of your debt to move away from liquidation. Pay back suggests the exact amount.", href: "/app/repay", cta: "Pay back", tone: "warn" }
    : null;
  return (
    <>
      <header className="hello">
        <div>
          <h1>{first ? `Welcome back, ${first}` : "Welcome back"}</h1>
          <p>{!balances || !snap || !radar ? "Reading your wallet and loans on Stellar Testnet…" : isNew ? "Three steps and you are ready." : next ? "One thing needs a look." : "Nothing of yours needs attention right now."}</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => load()}>Refresh</button>
      </header>
      {loadErr && <div className="alert alert-bad">{loadErr}</div>}
      <SavingsCard wallet={address} again={snap} />

      {next && (
        <section className={`banner ${next.tone}`}>
          <span className="banner-ico">!</span>
          <div><b>{next.t}</b><p>{next.d}</p></div>
          <Link href={next.href} className="btn btn-primary btn-sm">{next.cta}</Link>
        </section>
      )}
      <MyPromises />
      {isNew && <StartCard xlm={balances?.xlm} usdc={balances?.usdc} />}
      <MySalary />
      <CreditAccount />

      <div className="grid2" style={{ marginTop: 4 }}>
        <section className="card">
          <div className="card-head"><h2>Your wallet</h2><span className="badge ok">Connected</span></div>
          <span className="muted" style={{ fontSize: 14 }}>Total wallet value</span>
          <div className="num" style={{ fontSize: 46, fontWeight: 300, letterSpacing: "-0.05em", lineHeight: 1.1, margin: "6px 0 10px" }}>
            {balances && totalUsd !== null ? <Odo text={`$${usdText(totalUsd)}`} /> : balances && px ? "–" : <Skel w="55%" h={48} r={12} />}
          </div>
          <button type="button" className="chip" onClick={copyAddr} title="Copy wallet address" style={{ marginBottom: 14 }}>
            <span className="mono">{address.slice(0, 6)}…{address.slice(-6)}</span> · {copied ? "Copied" : "Copy"}
          </button>
          {[{ k: "XLM", name: "Stellar Lumens", logo: <TokenLogo sym="XLM" fallback={<XlmLogo />} />, bal: balances?.xlm, usd: usdOf(balances?.xlm, xlmPx) },
            { k: "USDC", name: "USD Coin", logo: <TokenLogo sym="USDC" fallback={<UsdcLogo />} />, bal: balances?.usdc, usd: usdOf(balances?.usdc, usdcPx) }].map((r) => (
            <div key={r.k} className="kvrow" style={{ alignItems: "center", gap: 12 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 12 }}>{r.logo}<span><b style={{ display: "block", fontWeight: 600 }}>{r.name}</b><span className="muted" style={{ fontSize: 13 }}>{r.k}</span></span></span>
              <span style={{ textAlign: "right" }}><b className="num" style={{ display: "block" }}>{r.bal === undefined ? <Skel w={90} h={16} /> : amt(r.bal, 7, 2)}</b><span className="muted num" style={{ fontSize: 13 }}>{r.bal === undefined ? "" : r.usd === null ? (px ? "price unavailable" : "price loading…") : `$${usdText(r.usd)}`}</span></span>
            </div>
          ))}
        </section>

        <LeaveCard mine={mine} />
      </div>

      <section>
        <div className="section-row"><h2>More you can do</h2></div>
        <div className="tools">{TOOLS.map(([t, d, href, icon]) => <Link key={href} href={href} className="card tool"><Icon name={icon} /><b>{t}</b><small>{d}</small></Link>)}</div>
      </section>
    </>
  );
}
