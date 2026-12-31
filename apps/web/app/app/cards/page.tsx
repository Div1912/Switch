"use client";
import { relayer, vaultDeployer } from "../../../lib/passkey";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import deploy from "../../../../cli/testnet.json";
import { DEFAULT_STRESS, hasUsdcTrustline, repayEffect, USDC_CLASSIC } from "../../../../../sdk/credit";
import {
  DELEGATE_ERRORS, LINE_DEFAULT_LEDGERS, deployVaultOp, findVaultsFor, lineEvents, vaultAddressFor, vaultExists, vaultIsPinned, depositCall, effectiveLimit, grantCall, lineStatus, lineStress, parsePayLink, payLinkQuery, quoteDelegatedSpend,
  quoteVaultRepay, readLine, readVaultState, remainingLimit, repayCall, revokeCall, spendCall, spendInput, vaultCapacity, withdrawCall,
  type Call, type LineEvent, type VaultLine, type VaultState,
} from "../../../../../sdk/delegate";
import { fmt, parseUnits } from "../../../../../sdk/positions";
import { loadActivity, poolLabel, useApp, type ActivityItem } from "../../../lib/app-context";
import { short, walletName } from "../../../lib/wallet";
import { getList, putSaved } from "../../../lib/saved";
import { BackedDesk } from "../../../lib/BackedDesk";
import { MyPromises } from "../../../lib/MyPromises";
import { CreditCard } from "../../../lib/CreditCard";
import { WalletField, useRecipient } from "../../../lib/ids";
import { Icon } from "../../../lib/icons";
import { AmountField, Details, HfBadge, PageHead, Pills, Row, Skel, Stat, Stepper, TxPanel, amt, hfText, useTx } from "../../../lib/ui";

const LIVE = deploy.delegate.vaults.B; // the deployed Pool B2 sponsor vault, so anyone can inspect live Testnet state
const LEDGERS_PER_DAY = 17_280;
const RENEW_DAYS = 30;
const trim = (v: bigint) => fmt(v, 7).replace(/0+$/, "").replace(/\.$/, "");
const tracked = (me: string, vault: string) => getList(me, `lines:${vault}`, `switch:lines:${vault}`);
const track = async (me: string, vault: string, d: string) => {
  const next = [d, ...(await tracked(me, vault)).filter((x) => x !== d)].slice(0, 20);
  await putSaved(me, `lines:${vault}`, JSON.stringify(next));
  return next;
};

function TextField({ label, value, onChange, placeholder, mono, disabled }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean; disabled?: boolean }) {
  return (
    <label className="field">
      <span className="field-l">{label}</span>
      <span className="field-in"><input className={mono ? "font-mono !text-[14px]" : ""} placeholder={placeholder} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} /></span>
    </label>
  );
}

const STATUS_TEXT = { none: "No limit", revoked: "Cancelled", expired: "Expired", active: "Active" } as const;

export default function Cards() {
  const { address, balances, load } = useApp();
  const [picked, setVaultId] = useState<string | null>(null); // a vault chosen by hand or by a pay link
  const [mine, setMine] = useState("");
  useEffect(() => {
    if (!address) return;
    let live = true;
    vaultDeployer(address).then((d) => live && setMine(vaultAddressFor(address, d))).catch((e) => live && setErr((e as Error).message));
    return () => { live = false; };
  }, [address]);
  const [mineState, setMineState] = useState<"checking" | "none" | "ready">("checking");
  const vaultId = picked ?? (mineState === "ready" ? mine : mineState === "none" ? LIVE.vault : "");
  const [vaultInput, setVaultInput] = useState("");
  const [vs, setVs] = useState<VaultState | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<"sponsor" | "delegate" | null>(null);
  const [link, setLink] = useState<{ to?: string; amount?: string; label?: string }>({});
  const [viewAs, setViewAs] = useState<string | null>(null); // read-only look at another delegate's card
  const [tick, setTick] = useState(0);

  // A pay link prefills the delegate checkout (and can point at another vault); it never sends anything.
  useEffect(() => {
    const p = parsePayLink(window.location.search);
    const issuer = new URLSearchParams(window.location.search).get("issuer");
    if (p.vault) { setVaultId(p.vault); setView("delegate"); }
    else if (issuer && StrKey.isValidEd25519PublicKey(issuer)) { setVaultId(vaultAddressFor(issuer)); setView("delegate"); }
    if (p.to || p.amount || p.label) { setLink({ to: p.to, amount: p.amount, label: p.label }); setView("delegate"); }
  }, []);

  // Credit lines other people issued to this wallet, found from on-chain events: no manual linking needed.
  const [found, setFound] = useState<string[] | null>(null);
  useEffect(() => {
    if (!address) return;
    let live = true;
    findVaultsFor(address, deploy.delegate.wasmHash).then((v) => live && setFound(v.filter((x) => x !== mine))).catch(() => live && setFound([]));
    return () => { live = false; };
  }, [address, mine, tick]);

  // Every wallet gets its own vault; its address is fixed, so we only need to check whether it was deployed yet.
  useEffect(() => {
    if (!mine) return;
    let live = true;
    setMineState("checking");
    vaultExists(mine).then((ok) => live && setMineState(ok ? "ready" : "none"));
    return () => { live = false; };
  }, [mine]);

  // Changing vault clears the screen; refreshing after a transaction keeps what is shown so no step or message is lost.
  useEffect(() => { setVs(null); setErr(null); }, [vaultId]);
  useEffect(() => {
    if (!vaultId) return;
    let live = true;
    readVaultState(vaultId).then((s) => live && setVs(s)).catch((e) => live && setErr((e as Error).message.includes("MissingValue") ? "This vault does not exist yet. Check the wallet or vault address, or ask the issuer to create their vault first." : `Could not read this vault: ${(e as Error).message.split("\n")[0]}`));
    return () => { live = false; };
  }, [vaultId, tick]);

  const refresh = useCallback(async () => { setTick((t) => t + 1); await load(); }, [load]);
  const isSponsor = !!vs && vs.config.sponsor === address;
  const noVault = mineState === "none";
  const [tab, setTab] = useState<number | null>(null);
  const shown = tab ?? (view === "delegate" ? 1 : 0);
  const me = viewAs ?? address;
  const [given, setGiven] = useState(0); // limits given to this wallet from somebody's account
  // Issuing always happens in your own vault; spending happens in the vault of whoever gave you the line. Remember each side's vault.
  const [spendVault, setSpendVault] = useState<string | null>(null);
  const switchTab = (i: number) => {
    if (i === 0 && shown === 1) { setSpendVault(picked); setViewAs(null); setVaultId(null); }
    if (i === 1 && shown === 0) { const target = spendVault ?? found?.[0] ?? null; if (target) setVaultId(target); }
    setTab(i);
  };
  useEffect(() => { if (view === "delegate") setTab(1); }, [view]);
  useEffect(() => { if (vs && tab === null && found !== null) { const spend = view === "delegate" || (mineState === "none" && found.length > 0); setTab(spend ? 1 : 0); if (spend && !picked && found[0]) setVaultId(found[0]); } }, [vs, tab, view, found, mineState, picked]);

  return (
    <>
      <PageHead title="Family limits" sub="Let family, a teammate or a bot spend up to a limit you set. You back it with your XLM, and you can cancel any time." right={<span className="chips"><Link href="/app/private" className="btn btn-ghost btn-sm">Private cards</Link><Link href="/app/business" className="btn btn-ghost btn-sm">Business treasury</Link></span>} />
      <Pills tabs={["Limits I give", "My limit"]} tab={shown} onTab={switchTab} />
      {err && <div className="alert alert-bad evac"><span>{err}</span>{picked && <button className="btn btn-sm" onClick={() => { setViewAs(null); setVaultId(null); }}>Back to my vault</button>}</div>}
      {(!vs || mineState === "checking") && !err && (
        <section className="card"><div className="skel-box"><Skel h={18} w="35%" /><div className="stats"><Skel h={74} r={20} /><Skel h={74} r={20} /><Skel h={74} r={20} /></div><Skel h={14} w="70%" /></div></section>
      )}
      {shown === 0 && address && <BackedDesk kind="limit" />}
      {vs && mineState !== "checking" && shown === 0 && (
        <>
          {noVault ? (
            <details className="card fold">
              <summary>Another way: a separate vault, only for limits</summary>
              <MyVault state={mineState} mine={mine} viewing={vaultId} vs={vs} address={address} onPick={(v) => setVaultId(v)} onCreated={() => { setVaultId(null); setMineState("ready"); setTick((x) => x + 1); }} />
            </details>
          ) : <>
          <div className="lines-head"><div><h2>Your separate vault</h2><p className="muted" style={{ margin: "4px 0 0", fontSize: 14 }}>It keeps its own XLM, apart from the account above, and holds only the limits listed here.</p></div></div>
          <MyVault state={mineState} mine={mine} viewing={vaultId} vs={vs} address={address} onPick={(v) => { setViewAs(null); setVaultId(v); }} onCreated={() => {}} />
          <Sponsor vs={vs} isSponsor={isSponsor} address={address} refresh={refresh} balances={balances} />
          </>}
        </>
      )}
      {vs && mineState !== "checking" && shown === 1 && (
        <>
          <p className="role-note">Spend from a limit you were given. You lock nothing and owe nothing.</p>
          <MyPromises only="limit" onLimits={setGiven} />
          {given === 0 || found?.length || picked ? <Delegate found={found} vs={vs} address={address} me={me} setViewAs={setViewAs} onVault={(v) => { setViewAs(null); setVaultId(v); }} refresh={refresh} link={link} /> : null}
        </>
      )}
    </>
  );
}

/** Every wallet owns one vault. This card shows it, lets you switch to the demo vault, or creates it. */
function MyVault({ state, mine, viewing, vs, address, onPick, onCreated }: { state: "checking" | "none" | "ready"; mine: string; viewing: string; vs: VaultState; address: string; onPick: (v: string | null) => void; onCreated: () => void }) {
  const tx = useTx(address, async () => { onCreated(); });
  if (state === "ready") {
    const onMine = viewing === mine;
    return (
      <div className="vault-strip">
        <span className={`badge ${onMine ? "ok" : ""}`}>{onMine ? "Your vault" : "Demo vault, view only"}</span>
        <span className="mono" title={viewing}>{viewing.slice(0, 8)}…{viewing.slice(-6)}</span>
        <button className="btn btn-ghost btn-sm" onClick={() => onPick(onMine ? LIVE.vault : null)}>{onMine ? "Look at the demo vault" : "Back to my vault"}</button>
      </div>
    );
  }
  return (
    <div className="fold-body">
      <p className="muted" style={{ margin: 0, maxWidth: 620 }}>Use this when limits should have their own XLM, apart from your salaries. Only your wallet controls the vault. {address.startsWith("C") ? "Creating it is free for you." : "You sign once, and it costs a small network fee."} Then you add XLM and give limits from it.</p>
      <div className="actions" style={{ marginTop: 4 }}>
        <button className="btn btn-primary" disabled={tx.running || state === "checking"} onClick={async () => tx.runOp(deployVaultOp(address, deploy.delegate.wasmHash, vs.config, await vaultDeployer(address)), "open", "Created my credit vault")}>{tx.running ? "Working…" : "Create my vault"}</button>
      </div>
      <TxPanel tx={tx} done="Vault created" />
      <Details title="Technical details">
        <p className="mono">Your vault will be {mine}</p>
        <p className="muted" style={{ fontSize: 13 }}>It is a new instance of the same (unaudited, Testnet only) vault contract the demo uses, with you as the only owner. The demo vault is untouched.</p>
      </Details>
    </div>
  );
}

/** Vault hero: the sponsor's real Blend position and what the vault could still lend. Anyone can read it. */
function Hero({ vs, isSponsor }: { vs: VaultState; isSponsor: boolean }) {
  const coll = vs.risk.lines.find((l) => l.asset === vs.config.coll_asset)?.collateral ?? 0n;
  const debt = vs.risk.lines.find((l) => l.asset === vs.config.debt_asset)?.debt ?? 0n;
  const cap = vaultCapacity(vs, DEFAULT_STRESS);
  return (
    <section className="card" style={{ marginBottom: 16 }}>
      <div className="card-head"><h2>Shared vault · {poolLabel(vs.config.pool)}</h2><span className="badge ok">{isSponsor ? "You are the owner" : `Owner ${short(vs.config.sponsor)}`}</span></div>
      <div className="stats">
        <Stat label="Collateral in vault" value={amt(coll, 7)} unit="XLM" />
        <Stat label="Vault debt" value={amt(debt, 7, 4)} unit="USDC" sub={`Idle USDC in vault ${amt(vs.vaultUsdc, 7, 4)}`} />
        <Stat label="Safe to lend now" value={amt(cap, 7, 2)} unit="USDC" sub={`${Number(DEFAULT_STRESS.shockBps) / 100}% price drop, floor ${hfText(DEFAULT_STRESS.minHf)}`} />
      </div>
      <HfBadge hf={vs.risk.health.hf} />
      <Details title="Advanced details">
        <p className="mono">Vault {vs.vault}</p>
        <p className="mono">Sponsor {vs.config.sponsor}</p>
        <p className="mono">Pool {vs.config.pool}</p>
        <p className="mono">Debt token {vs.config.debt_asset}</p>
        <p className="mono">Collateral token {vs.config.coll_asset}</p>
        <p className="muted" style={{ fontSize: 13 }}>Pinned at deploy: max oracle age {String(vs.config.max_oracle_age)}s, max oracle deviation {Number(vs.config.max_deviation_bps) / 100}%, vault stress floor {hfText(vs.config.vault_min_stress_hf)}. No admin, no upgrade. Latest ledger {vs.ledger}.</p>
      </Details>
    </section>
  );
}

function Sponsor({ vs, isSponsor, address, refresh, balances }: { vs: VaultState; isSponsor: boolean; address: string; refresh: () => Promise<void>; balances: { xlm: bigint; usdc: bigint } | null }) {
  const [xlmText, setXlmText] = useState("");
  const [dText, setDText] = useState(""), [limText, setLimText] = useState("50"), [daysText, setDaysText] = useState("20"), [shockText, setShockText] = useState("20"), [floorText, setFloorText] = useState("1.30"), [reset, setReset] = useState(false);
  const spender = useRecipient(dText), d = spender.address;
  const [trackText, setTrackText] = useState("");
  const toTrack = useRecipient(trackText);
  const [list, setList] = useState<string[]>([]);
  const vaultColl = vs.risk.lines.find((l) => l.asset === vs.config.coll_asset)?.collateral ?? 0n;
  const hasColl = vaultColl > 0n;
  const [panel, setPanel] = useState<"collateral" | "new" | null>(hasColl ? null : "collateral");
  const activity = useActivity(address, vs.ledger);
  const tx = useTx(address, async () => { await refresh(); });
  useEffect(() => { tx.reset(); }, [panel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let live = true;
    tracked(address, vs.vault).then((t) => live && setList([...new Set([...t, ...(vs.vault === LIVE.vault ? [LIVE.demoDelegate] : [])])]));
    return () => { live = false; };
  }, [address, vs.vault, vs.ledger]);

  const run = (c: Call, kind: "open" | "repay", note: string) => tx.run(c.contract, c.fn, c.args, kind, note, DELEGATE_ERRORS);
  const xlm = xlmText.trim() === "" ? 0n : parseUnits(xlmText, 7);
  const lim = parseUnits(limText, 7), days = Number(daysText), shock = Number(shockText), floor = parseUnits(floorText, 7);
  const problems: string[] = [];
  if (d === address) problems.push("The spender must be a different wallet from yours. You cannot give a limit to yourself.");
  if (lim === null || lim <= 0n) problems.push("Limit must be a USDC amount like 50");
  if (!Number.isInteger(days) || days < 1 || days > 90) problems.push("Valid for must be 1 to 90 days");
  if (!Number.isInteger(shock) || shock < 1 || shock > 90) problems.push("Price fall must be 1 to 90 percent");
  if (floor === null || floor < 1_1000000n) problems.push("Lowest health must be a number of at least 1.10");
  const canIssue = isSponsor && d !== "" && problems.length === 0 && !tx.running;

  return (
    <div className="stack">
      <div className="lines-head">
        <div><h2>Limits you give</h2><p className="muted" style={{ margin: "4px 0 0", fontSize: 14 }}>Collateral in your vault: <b className="num">{amt(vaultColl, 7)} XLM</b></p></div>
        <div className="actions" style={{ margin: 0 }}>
          <button className="btn btn-primary" disabled={!isSponsor || !hasColl} onClick={() => setPanel(panel === "new" ? null : "new")}>+ New limit</button>
          <button className="btn btn-ghost" disabled={!isSponsor} onClick={() => setPanel(panel === "collateral" ? null : "collateral")}>Add or withdraw collateral</button>
        </div>
      </div>
      {!isSponsor && <div className="alert alert-warn" style={{ marginTop: 0 }}>This vault belongs to {short(vs.config.sponsor)}. You can look, but only its owner can change it.</div>}
      {panel === "collateral" && (
        <section className="card">
      <div className="card-head"><h2>Collateral</h2><span className="badge ok">{amt(vaultColl, 7)} XLM in vault</span></div>
      <p className="muted" style={{ fontSize: 13.5, marginTop: 0 }}>Collateral is the XLM that backs every limit you give. Nobody can be given credit until some is added.</p>
      {!isSponsor && <div className="alert alert-warn">Only the owner wallet ({short(vs.config.sponsor)}) can add or withdraw collateral and manage lines. You can still read everything here.</div>}
      <AmountField label="XLM amount" unit="XLM" value={xlmText} onChange={(v) => { setXlmText(v); tx.reset(); }} max={balances ? `${amt(balances.xlm, 7)} XLM in wallet` : undefined} disabled={tx.running || !isSponsor} />
      <div className="row" style={{ gap: 8 }}>
        <button className="btn btn-accent" disabled={!isSponsor || !xlm || xlm <= 0n || tx.running} onClick={() => xlm && run(depositCall(vs.vault, xlm), "open", `Added ${amt(xlm, 7, 2)} XLM collateral to the shared vault`)}>Add XLM</button>
        <button className="btn" disabled={!isSponsor || !xlm || xlm <= 0n || tx.running} onClick={() => xlm && run(withdrawCall(vs.vault, xlm), "open", `Withdrew ${amt(xlm, 7, 2)} XLM collateral from the shared vault`)}>Withdraw XLM</button>
      </div>
    <div className="actions"><button className="btn btn-ghost btn-sm" onClick={() => setPanel(null)}>Close</button></div>
          <TxPanel tx={tx} done="Confirmed" />
        </section>
      )}
      {panel === "new" && (
        <div className="app-grid">
          <section className="card">
          <div className="card-head"><h2>New limit</h2></div>
          <WalletField label="Who can spend" value={dText} onChange={(v) => { setDText(v); tx.reset(); }} who={spender} disabled={tx.running || !isSponsor} />
          <div className="grid2s">
            <AmountField label="Spending limit" unit="USDC" value={limText} onChange={setLimText} disabled={tx.running || !isSponsor} hint="Total the spender can borrow in all." />
            <AmountField label="Valid for" unit="days" value={daysText} onChange={setDaysText} disabled={tx.running || !isSponsor} />
          </div>
          <Details title="Safety settings, already filled in">
            <p className="muted" style={{ fontSize: 13 }}>A payment is refused if XLM could then fall this far and leave your vault below this health. Higher numbers are safer for you.</p>
            <div className="grid2s">
              <AmountField label="Price fall to plan for" unit="%" value={shockText} onChange={setShockText} disabled={tx.running || !isSponsor} />
              <AmountField label="Lowest health after it" unit="health" value={floorText} onChange={setFloorText} disabled={tx.running || !isSponsor} />
            </div>
          </Details>
          <label className="consent"><input type="checkbox" checked={reset} onChange={(e) => setReset(e.target.checked)} /><span>Start the used amount again from zero (for a spender who already has a limit)</span></label>
          {problems.map((p) => <div key={p} className="alert alert-bad">{p}</div>)}
          <button className="btn btn-accent wide" disabled={!canIssue} onClick={async () => {
            if (!lim || floor === null) return;
            const r = await run(grantCall(vs.vault, { delegate: d, limit: lim, expiryLedger: vs.ledger + days * LEDGERS_PER_DAY, shockBps: BigInt(shock * 100), minStressHf: floor, resetSpent: reset }), "open", `Gave ${short(d)} a ${amt(lim, 7, 2)} USDC limit`);
            if (r?.status === "confirmed") { setPanel(null); setList(await track(address, vs.vault, d)); }
          }}>{tx.running ? "Working…" : `Give limit with ${walletName(address)}`}</button>
          <TxPanel tx={tx} done="Confirmed" />
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setPanel(null)}>Close</button>
        </section>
          <aside className="cards-col">
            <CreditCard holder={spender.named ? `${spender.named.name}@switch` : d ? short(d) : "SPENDER WALLET"} amount={lim !== null ? amt(lim, 7) : "0.00"} limit={lim !== null ? amt(lim, 7, 0) : "0"} usedPct={0} valid={`${Number.isInteger(days) ? days : 0} DAYS`} status="draft" />
            <p className="muted" style={{ fontSize: 13, textAlign: "center", margin: 0 }}>This is how the spender sees their limit.</p>
          </aside>
        </div>
      )}
      {list.length === 0 ? (
        <div className="gate">
          <span className="lock-ico"><Icon name="credit" /></span>
          <h2>{hasColl ? "No limits yet" : "Add collateral to start"}</h2>
          <p>{hasColl ? "Give a wallet a spending limit. It shows up here as a card with how much is used and when it ends." : "A limit needs XLM behind it. Add some, then give your first one."}</p>
          <button className="btn btn-primary" disabled={!isSponsor} onClick={() => setPanel(hasColl ? "new" : "collateral")}>{hasColl ? "Give a limit" : "Add collateral"}</button>
        </div>
      ) : list.map((d) => (
        <LineItem key={d + vs.ledger} vs={vs} delegate={d} address={address} balances={balances} refresh={refresh} history={activity.filter((a) => a.note.includes(short(d)))} canManage={isSponsor && !tx.running} onRenew={(l) => run(grantCall(vs.vault, { delegate: d, limit: l.limit, expiryLedger: vs.ledger + RENEW_DAYS * LEDGERS_PER_DAY, shockBps: l.shock_bps, minStressHf: l.min_stress_hf, resetSpent: true }), "open", `Renewed the limit of ${short(d)} for ${RENEW_DAYS} days, limit ${amt(l.limit, 7, 2)} USDC`)}
          onRevoke={() => run(revokeCall(vs.vault, d), "open", `Cancelled the limit of ${short(d)}`)} />
      ))}
      {panel === null && <TxPanel tx={tx} done="Confirmed" />}
      <section className="card">
        <div className="card-head"><h2>Track another spender</h2></div>
        <p className="muted" style={{ fontSize: 13.5, marginTop: 0 }}>The vault cannot list its limits, so this page shows the ones saved for your wallet. Add a spender to see theirs too.</p>
        <WalletField label="Spender" value={trackText} onChange={setTrackText} who={toTrack} />
        <button className="btn btn-sm" disabled={!toTrack.address} onClick={async () => { const one = toTrack.address; setTrackText(""); setList(await track(address, vs.vault, one)); }}>Track</button>
      </section>
      <Hero vs={vs} isSponsor={isSponsor} />
    </div>
  );
}

/** Repay the vault's debt (anyone can; the connected wallet signs). Lives inside a line card. */
function RepayPanel({ vs, address, balances, refresh }: { vs: VaultState; address: string; balances: { xlm: bigint; usdc: bigint } | null; refresh: () => Promise<void> }) {
  const [targetText, setTargetText] = useState("1.50"), [repayText, setRepayText] = useState("");
  const tx = useTx(address, async () => { setRepayText(""); await refresh(); });
  const target = parseUnits(targetText, 7);
  const spendable = balances?.usdc ?? 0n;
  const rq = target !== null && target > 1_0000100n ? quoteVaultRepay(vs, spendable, { targetHf: target }) : null;
  const debtLine = vs.risk.lines.find((l) => l.asset === vs.config.debt_asset);
  const repayAmt = repayText.trim() === "" ? 0n : parseUnits(repayText, 7);
  const fx = rq && repayAmt !== null && debtLine && target !== null ? repayEffect({ debt: debtLine.debt, decimals: debtLine.decimals, price: debtLine.price, lFactor: debtLine.lFactor, C: vs.risk.health.C, targetHf: target, spendable }, repayAmt) : null;
  const repayBad = repayAmt === null || (balances !== null && repayAmt > balances.usdc);

  const run = (c: Call, kind: "open" | "repay", note: string) => tx.run(c.contract, c.fn, c.args, kind, note, DELEGATE_ERRORS);
  return (
    <div className="inline-panel">

      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Suggests how much of your wallet USDC to repay to reach a target health. Anyone can repay; you sign.</p>
      {!debtLine || debtLine.debt === 0n ? <div className="empty">The vault has no debt.</div> : (
        <>
          <AmountField label="Target health factor" unit="HF" value={targetText} onChange={(v) => { setTargetText(v); tx.reset(); }} />
          {rq && <div className={`suggest ${rq.reachesTarget ? "ok" : "warn"}`}>
            <div><b>Suggested: {amt(rq.repay, 7, 4)} USDC</b></div>
            <div className="muted" style={{ fontSize: 13 }}>{rq.needed === 0n ? "The vault already meets this target." : rq.reachesTarget ? `Brings health to ${hfText(rq.newHf)}.` : `Limited by your wallet. Reaches ${hfText(rq.newHf)}; ${amt(rq.gap, 7, 4)} USDC more would reach the target.`}</div>
            {rq.repay > 0n && <button type="button" className="chip" style={{ marginTop: 6 }} onClick={() => setRepayText(trim(rq.repay))}>Use suggestion</button>}
          </div>}
          <AmountField label="Amount to repay" unit="USDC" value={repayText} onChange={(v) => { setRepayText(v); tx.reset(); }} max={balances ? `${amt(balances.usdc, 7)} USDC in wallet` : undefined}
            onMax={() => balances && setRepayText(trim(balances.usdc < debtLine.debt ? balances.usdc : debtLine.debt))} disabled={tx.running} />
          {fx && <Row k="Health after" v={fx.cleared ? "No debt" : hfText(fx.newHf)} strong />}
          {repayBad && <div className="alert alert-bad">{repayAmt === null ? "Amount must be a number like 10" : `You only have ${amt(balances?.usdc ?? 0n, 7)} USDC in your wallet`}</div>}
          <button className="btn btn-accent wide" disabled={!repayAmt || repayAmt <= 0n || repayBad || tx.running} onClick={() => repayAmt && run(repayCall(vs.vault, address, repayAmt), "repay", `Repaid ${amt(repayAmt, 7, 4)} USDC of shared-vault debt`)}>Repay with {walletName(address)}</button>
          <p className="muted" style={{ fontSize: 12.5 }}>Blend refunds anything above what the vault owes straight to you.</p>
        </>
      )}
    
    </div>
  );
}

/** The activity saved for this wallet, newest first. */
function useActivity(address: string, tick: number): ActivityItem[] {
  const [items, setItems] = useState<ActivityItem[]>([]);
  useEffect(() => {
    let live = true;
    loadActivity(address).then((list) => live && setItems(list));
    return () => { live = false; };
  }, [address, tick]);
  return items;
}

/** On-chain events for one line (issued, spent, cancelled), shown as history items. */
function useLineHistory(vault: string, delegate: string, tick: number): ActivityItem[] {
  const [items, setItems] = useState<ActivityItem[]>([]);
  useEffect(() => {
    let live = true;
    lineEvents(delegate, [vault]).then((ev: LineEvent[]) => live && setItems(ev.map((e) => ({
      hash: e.hash, at: Date.parse(e.at) || 0, kind: e.kind === "spent" ? "pay" : "open",
      note: e.kind === "granted" ? `Limit given, ${amt(e.amount ?? 0n, 7)} USDC` : e.kind === "revoked" ? "Limit cancelled" : `Spent ${amt(e.amount ?? 0n, 7, 4)} USDC to ${short(e.recipient ?? "")}`,
    })))).catch(() => {});
    return () => { live = false; };
  }, [vault, delegate, tick]);
  return items;
}
const mergeHist = (...lists: ActivityItem[][]): ActivityItem[] => { const m = new Map<string, ActivityItem>(); lists.flat().forEach((i) => { if (!m.has(i.hash)) m.set(i.hash, i); }); return [...m.values()].sort((a, b) => b.at - a.at); };

function HistoryList({ items, empty }: { items: ActivityItem[]; empty: string }) {
  if (items.length === 0) return <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{empty}</p>;
  return (
    <ul className="hist">
      {items.slice(0, 6).map((a) => (
        <li key={a.hash}>
          <span>{a.note}</span>
          <span className="muted">{new Date(a.at).toLocaleString()} · <a href={`https://stellar.expert/explorer/testnet/tx/${a.hash}`} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>View transaction</a></span>
        </li>
      ))}
    </ul>
  );
}

function LineItem({ vs, delegate, address, balances, refresh, history, canManage, onRenew, onRevoke }: { vs: VaultState; delegate: string; address: string; balances: { xlm: bigint; usdc: bigint } | null; refresh: () => Promise<void>; history: ActivityItem[]; canManage: boolean; onRenew: (l: VaultLine) => void; onRevoke: () => void }) {
  const [line, setLine] = useState<VaultLine | null | undefined>(undefined);
  const [repay, setRepay] = useState(false), [copied, setCopied] = useState(false);
  const chain = useLineHistory(vs.vault, delegate, vs.ledger);
  useEffect(() => { let live = true; readLine(vs.vault, delegate).then((l) => live && setLine(l)).catch(() => live && setLine(null)); return () => { live = false; }; }, [vs.vault, delegate, vs.ledger]);
  const st = line === undefined ? null : lineStatus(line, vs.ledger);
  if (line === undefined) return <div className="line-item"><Skel h={200} r={26} /><div className="skel-box"><Skel h={16} w="60%" /><Skel h={16} /><Skel h={16} w="80%" /></div></div>;
  if (!line) return <section className="card"><div className="card-head"><h2>{short(delegate)}</h2><span className="badge">No limit</span></div><p className="muted" style={{ margin: 0 }}>This wallet has no limit on this vault.</p></section>;
  const left = remainingLimit(line);
  const usedPct = line.limit > 0n ? Number((line.spent * 100n) / line.limit) : 0;
  const days = Math.max(0, Math.round((line.expiry_ledger - vs.ledger) / LEDGERS_PER_DAY));
  return (
    <div className="line-item">
      <CreditCard holder={short(delegate)} amount={st === "active" ? amt(left, 7) : "0.00"} limit={amt(line.limit, 7, 0)} usedPct={usedPct} valid={st === "active" ? `${days} DAYS LEFT` : STATUS_TEXT[st ?? "none"].toUpperCase()} status={st === "active" ? "active" : st === "revoked" ? "revoked" : "expired"} />
      <div className="line-meta">
        <div className="kvrow"><span>Spender</span><b className="mono" title={delegate}>{short(delegate)}</b></div>
        <div className="kvrow"><span>Status</span><b>{st ? STATUS_TEXT[st] : "…"}</b></div>
        <div className="kvrow"><span>Limit</span><b className="num">{amt(line.limit, 7)} USDC</b></div>
        <div className="kvrow"><span>Used so far</span><b className="num">{amt(line.spent, 7)} USDC</b></div>
        <div className="kvrow"><span>Still available</span><b className="num">{amt(left, 7)} USDC</b></div>
        <div className="kvrow"><span>Ends</span><b className="num">{st === "active" ? `in ${days} days` : STATUS_TEXT[st ?? "none"]}</b></div>
        <div className="actions" style={{ marginTop: 10 }}>
          <button className="btn btn-sm" onClick={() => setRepay((r) => !r)}>{repay ? "Hide repay" : "Repay"}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/app/cards?${payLinkQuery({ vault: vs.vault })}`); setCopied(true); setTimeout(() => setCopied(false), 1600); }}>{copied ? "Link copied" : "Copy link for spender"}</button>
          {st === "active" && <button className="btn btn-ghost btn-sm" disabled={!canManage} onClick={onRevoke}>Cancel this limit</button>}
          <button className="btn btn-ghost btn-sm" disabled={!canManage} onClick={() => onRenew(line)}>Renew for {RENEW_DAYS} days</button>
        </div>
        <p className="muted" style={{ fontSize: 12.5, margin: "8px 0 0" }}>Renewing keeps the {amt(line.limit, 7)} USDC limit, sets the used amount back to zero and ends {RENEW_DAYS} days from today. What was already borrowed stays owed.</p>
      </div>
      {repay && <div className="line-wide"><RepayPanel vs={vs} address={address} balances={balances} refresh={refresh} /></div>}
      <div className="line-wide">
        <div className="mini-l">History of this limit</div>
        <HistoryList items={mergeHist(chain, history)} empty="Nothing spent from this limit yet." />
      </div>
    </div>
  );
}

const spendKey = (a: string) => `switch:spendvaults:${a}`;
const known = (a: string) => getList(a, "vaults", spendKey(a));
const remember = async (a: string, vault: string) => {
  const list = await known(a);
  if (!list.includes(vault)) await putSaved(a, "vaults", JSON.stringify([vault, ...list].slice(0, 10)));
};

/** Shown when this wallet has no line in the vault on screen: find the vault of whoever gave you credit. */
function FindLine({ me, own, vault, found, onVault, onDemo }: { me: string; own: boolean; vault: string; found: string[] | null; onVault: (v: string) => void; onDemo?: () => void }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const issuer = useRecipient(text);
  const [mine, setMine] = useState<string[]>([]);
  useEffect(() => { let live = true; setMine([]); if (own) known(me).then((l) => live && setMine(l)); return () => { live = false; }; }, [me, own]);
  const saved = [...new Set([...(found ?? []), ...mine])].filter((v) => v !== vault);
  async function find() {
    const x = issuer.address;
    // A C-address is either a vault itself or a passkey wallet whose vault we have to work out.
    const v = StrKey.isValidEd25519PublicKey(x) ? vaultAddressFor(x)
      : StrKey.isValidContract(x) ? (await vaultIsPinned(x, deploy.delegate.wasmHash)) ? x : vaultAddressFor(x, await relayer().catch(() => undefined))
      : "";
    if (!v) { setMsg("Type the ID or paste the address of the person who gave you the limit."); return; }
    setBusy(true); setMsg(null);
    try {
      const line = await readLine(v, me);
      if (!line) { setMsg("No limit for this wallet was found there. Check the address with the issuer."); return; }
      if (own) await remember(me, v);
      onVault(v);
    } catch { setMsg("That wallet has no vault yet, or the address is wrong."); } finally { setBusy(false); }
  }
  return (
    <div className="empty-box" style={{ width: "100%" }}>
      <p><b>{found === null ? "Looking for limits given to you…" : saved.length > 0 ? "We found limits given to this wallet. Pick one:" : `No limit has been given to ${short(me)} yet.`}</b> {saved.length === 0 && "When someone gives you a limit, it appears here by itself. You can also type their ID or address below."}</p>
      <WalletField label="Who gave you the limit (optional)" value={text} onChange={setText} who={issuer} disabled={busy} />
      {msg && <div className="alert alert-bad" style={{ margin: 0 }}>{msg}</div>}
      <div className="actions" style={{ marginTop: 0 }}>
        <button className="btn btn-primary btn-sm" disabled={!issuer.address || busy} onClick={find}>{busy ? "Looking…" : "Find my limit"}</button>
        {onDemo && <button className="btn btn-ghost btn-sm" onClick={onDemo}>Look at the demo card</button>}
      </div>
      {saved.length > 0 && <div className="chips">{saved.map((v) => <button key={v} className="chip" onClick={() => onVault(v)}>Vault {v.slice(0, 5)}…{v.slice(-4)}</button>)}</div>}
      
    </div>
  );
}

function Delegate({ found, vs, address, me, setViewAs, onVault, refresh, link }: { vs: VaultState; address: string; me: string; setViewAs: (a: string | null) => void; onVault: (v: string) => void; found: string[] | null; refresh: () => Promise<void>; link: { to?: string; amount?: string; label?: string } }) {
  const [line, setLine] = useState<VaultLine | null | undefined>(undefined);
  const [to, setTo] = useState(link.to ?? ""), [amountText, setAmountText] = useState(link.amount ?? ""), [label, setLabel] = useState(link.label ?? "");
  const [repayText, setRepayText] = useState("");
  const [noTrust, setNoTrust] = useState(false);
  const [copied, setCopied] = useState(false);
  const [panel, setPanel] = useState(0);
  const activity = useActivity(address, vs.ledger);
  const chain = useLineHistory(vs.vault, me, vs.ledger);
  const own = me === address; // only the connected wallet can sign
  const tx = useTx(address, async () => { await refresh(); setAmountText(""); });
  useEffect(() => { setTo((t) => t || link.to || ""); setAmountText((t) => t || link.amount || ""); setLabel((t) => t || link.label || ""); }, [link]);
  useEffect(() => { let live = true; setLine(undefined); readLine(vs.vault, me).then((l) => live && setLine(l)).catch(() => live && setLine(null)); return () => { live = false; }; }, [vs.vault, me, vs.ledger]);

  const payee = useRecipient(to), recipient = payee.address;

  // A G-address can only receive this USDC with a trustline (the delegate itself needs none: it never holds USDC).
  useEffect(() => {
    setNoTrust(false);
    if (!StrKey.isValidEd25519PublicKey(recipient)) return;
    let live = true; hasUsdcTrustline(recipient).then((ok) => live && setNoTrust(!ok)).catch(() => {});
    return () => { live = false; };
  }, [recipient]);

  const amount = amountText.trim() === "" ? 0n : parseUnits(amountText, 7);
  useEffect(() => { if (line && own) remember(address, vs.vault); }, [line, own, address, vs.vault]);
  const status = lineStatus(line ?? null, vs.ledger);
  const cap = line ? vaultCapacity(vs, lineStress(line, vs.config)) : 0n;
  const spendable = effectiveLimit(line ?? null, vs.ledger, cap);
  const quote = useMemo(() => quoteDelegatedSpend(amount ?? 0n, vs, line ?? null, recipient), [amount, vs, line, recipient]);
  const problems: string[] = [];
  if (amount === null) problems.push("Amount must be a number like 12.5");
  if (recipient === me) problems.push("You cannot pay yourself");
  if (noTrust) problems.push(`This recipient cannot receive the USDC used by this vault yet. It needs a trustline to the Testnet USDC issued by ${USDC_CLASSIC.issuer.slice(0, 6)}…${USDC_CLASSIC.issuer.slice(-4)}.`);
  const blocks = (amount ?? 0n) > 0n || status !== "active" ? quote.blocks.filter((b) => b.code !== "amount") : [];
  const ready = own && !!line && quote.ok && problems.length === 0 && recipient !== "" && (amount ?? 0n) > 0n && !tx.running;

  async function pay() {
    if (!ready || amount === null || !line) return;
    const ledger = vs.ledger;
    const note = `Paid ${amt(amount, 7, 4)} USDC to ${short(recipient)} from a shared limit${label ? ` (${label})` : ""}`;
    const c = spendCall(vs.vault, spendInput(address, recipient, quote, ledger));
    await tx.run(c.contract, c.fn, c.args, "pay", note, DELEGATE_ERRORS);
  }
  const href = typeof window === "undefined" ? "" : `${window.location.origin}/app/cards?${payLinkQuery({ vault: vs.vault, to: recipient || undefined, amount: (amount ?? 0n) > 0n ? amountText.trim() : undefined, label: label.trim() || undefined })}`;

  const repayAmt = repayText.trim() === "" ? 0n : parseUnits(repayText, 7);
  async function selfRepay() {
    if (!repayAmt || !own) return;
    const c = repayCall(vs.vault, address, repayAmt);
    await tx.run(c.contract, c.fn, c.args, "repay", `Repaid ${amt(repayAmt, 7, 4)} USDC of shared-vault debt`, DELEGATE_ERRORS);
    setRepayText("");
  }

  return (
    <div className="stack">
      <section className="card">
          <div className="card-head"><h2>Your limit</h2><span className={`badge ${status === "active" ? "ok" : ""}`}>{STATUS_TEXT[status]}</span></div>
          {!own && <div className="alert alert-warn">Read-only view of {short(me)}. Connect that wallet to pay from it.</div>}
          {line === undefined ? <div className="skel-box"><Skel h={210} r={26} /><Skel h={14} w="60%" /></div> : !line ? (
            <FindLine me={me} own={own} vault={vs.vault} found={found} onVault={onVault} onDemo={vs.vault === LIVE.vault ? () => setViewAs(LIVE.demoDelegate) : undefined} />
          ) : (
            <div className="cards-col">
              {found && found.length > 1 && <div className="chips">{found.map((v) => <button key={v} className={`chip ${v === vs.vault ? "on" : ""}`} onClick={() => onVault(v)}>Vault {v.slice(0, 5)}…{v.slice(-4)}</button>)}</div>}
              <CreditCard holder={short(me)} amount={status === "active" ? amt(spendable, 7) : "0.00"} limit={amt(line.limit, 7, 0)} usedPct={line.limit > 0n ? Number((line.spent * 100n) / line.limit) : 0} valid={status === "active" ? `${Math.max(0, Math.round((line.expiry_ledger - vs.ledger) / LEDGERS_PER_DAY))} DAYS LEFT` : STATUS_TEXT[status].toUpperCase()} status={status === "active" ? "active" : status === "revoked" ? "revoked" : "expired"} />
              <div className="stats two" style={{ width: "100%", margin: 0 }}>
                <Stat label="Spent so far" value={amt(line.spent, 7)} unit="USDC" />
                <Stat label="Still available" value={amt(remainingLimit(line), 7)} unit="USDC" />
              </div>
              {status === "active" && own && <a className="btn btn-accent wide" href={`/app/pay?method=card&vault=${vs.vault}`}>Pay with this card →</a>}
              {status !== "active" && <div className="alert alert-bad" style={{ width: "100%" }}>{status === "revoked" ? "The owner cancelled this line. You cannot spend from it." : "This line has expired."}</div>}
<div style={{ width: "100%" }}>
                <div className="mini-l">History</div>
                <HistoryList items={mergeHist(chain, activity.filter((a) => a.kind === "pay" || a.note.includes("shared-vault")))} empty="Nothing spent from this limit yet." />
              </div>
              {!own && <button className="btn btn-ghost btn-sm" onClick={() => setViewAs(null)}>Back to my wallet</button>}
            </div>
          )}
        </section>
      {line && own && status === "active" && <Pills tabs={["Make a payment", "Repay what you used"]} tab={panel} onTab={setPanel} />}
      {line && own && status === "active" && panel === 0 && (
        <div className="app-grid">
          <section className="card">
            <div className="card-head"><h2>Make a payment</h2></div>
            <WalletField label="Recipient" value={to} onChange={(v) => { setTo(v); tx.reset(); }} who={payee} disabled={tx.running || !own} />
            <AmountField label="Amount" unit="USDC" value={amountText} onChange={(v) => { setAmountText(v); tx.reset(); }} disabled={tx.running || !own}
              hint={spendable > 0n && <span className="chips"><button type="button" className="chip" onClick={() => setAmountText(trim(spendable))}>Use all {amt(spendable, 7, 2)}</button></span>} />
            <TextField label="Label (optional)" value={label} onChange={(v) => setLabel(v.slice(0, 40))} placeholder="Coffee, rent, invoice 12" disabled={tx.running || !own} />
            {blocks.map((b) => <div key={b.code} className="alert alert-bad">{b.text}</div>)}
            {problems.map((p) => <div key={p} className="alert alert-bad">{p}</div>)}
            <button className="btn btn-accent wide" disabled={!ready} onClick={pay}>{tx.running ? "Working…" : (amount ?? 0n) === 0n ? "Enter an amount" : "Pay with my limit"}</button>
            <p className="muted" style={{ fontSize: 12.5 }}>One signature from you; the owner signs nothing. You pay the small network fee in XLM, so this wallet needs a funded account.</p>
            <TxPanel tx={tx} done="Payment confirmed" />
            <div className="mini-l" style={{ marginTop: 12 }}>Payment link</div>
            <div className="row" style={{ gap: 8 }}>
              <input readOnly className="font-mono !text-[12px]" style={{ flex: 1 }} value={href} onFocus={(e) => e.target.select()} />
              <button className="btn btn-sm" onClick={() => { navigator.clipboard?.writeText(href); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy"}</button>
            </div>
            <p className="muted" style={{ fontSize: 12.5 }}>Anyone who opens this link sees the checkout prefilled. It never sends money by itself.</p>
          </section>
          <aside className="stack">
            <section className="card">
          <div className="card-head"><h2>What happens when you pay</h2></div>
          {!line ? <div className="empty">Needs a limit.</div> : (
            <>
              <Row k="Recipient gets" v={`${amt(amount ?? 0n, 7, 4)} USDC`} strong />
              <Row k="Your collateral" v="None needed" />
              <Row k="Vault debt after" v={`${amt(quote.finalDebt, 7, 4)} USDC`} />
              <Row k="Vault health after" v={hfText(quote.hfAfter)} />
              <div className="mini-l" style={{ marginTop: 8 }}>Vault health after a {Number(lineStress(line, vs.config).shockBps) / 100}% price drop (floor {hfText(lineStress(line, vs.config).minHf)})</div>
              <HfBadge hf={quote.stressedAfter} />
              <Row k="Left on your line" v={`${amt(amount !== null && quote.remaining > (amount ?? 0n) ? quote.remaining - (amount ?? 0n) : 0n, 7, 4)} USDC`} />
              <p className="muted" style={{ fontSize: 12.5 }}>An estimate. The contract re-checks the line, prices, health and your signed debt cap when it runs, and reverts with nothing changed if any check fails.</p>
            </>
          )}
        </section>
          </aside>
        </div>
      )}
      {line && own && status === "active" && panel === 1 && (
        <section className="card">
            <div className="card-head"><h2>Repay what you used</h2></div>
            <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>If you hold USDC you can pay down the vault debt your spending created.</p>
            <AmountField label="Amount" unit="USDC" value={repayText} onChange={setRepayText} disabled={tx.running} />
            <button className="btn wide" disabled={!repayAmt || repayAmt <= 0n || tx.running} onClick={selfRepay}>Repay with {walletName(address)}</button>
          </section>
      )}
      <section className="card">
          <Details title="Advanced details">
            <p className="mono">Vault {vs.vault}</p>
            <p className="mono">Delegate {me}</p>
            <p className="mono">USDC {vs.config.debt_asset}</p>
            {line && <p className="muted" style={{ fontSize: 13 }}>Line: limit {fmt(line.limit, 7)}, used {fmt(line.spent, 7)}, expires ledger {line.expiry_ledger}, stress {Number(line.shock_bps) / 100}% to floor {hfText(line.min_stress_hf)}. The signed spend carries a debt cap (quoted debt + 0.1% + 0.0001 USDC) and expires after 120 ledgers.</p>}
          </Details>
        </section>
    </div>
  );
}
