"use client";
// The credit account on the Overview: a wallet's own loans and the vaults behind its credit lines, private cards and
// salaries, with one total, one safety figure, and a guided way to set up a part that is missing. Each part keeps its
// own XLM and its own Blend loan; the sums are in sdk/account.ts.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { xdr } from "@stellar/stellar-sdk";
import deploy from "../../cli/testnet.json";
import { partOf, totalsOf, type Part, type PartKind, type Totals } from "../../../sdk/account";
import { DEFAULT_STRESS, readMarket, readRisk } from "../../../sdk/credit";
import { DELEGATE_ERRORS, depositCall, deployVaultOp, readVaultState, repayCall, vaultAddressFor, contractsExist } from "../../../sdk/delegate";
import { deployPrivateVaultOp, privateVaultAddress, privateVaultArgs } from "../../../sdk/private-vault";
import { BACKED_ERRORS, backedAddress, backedRepayCall, lockCall, readBacked } from "../../../sdk/backed";
import { STREAM_ERRORS, deployStreamVaultOp, readStreamConfig, streamDepositCall, streamRepayCall, streamVaultAddress } from "../../../sdk/streaming";
import { parseUnits } from "../../../sdk/positions";
import { POOLS, POOL_A, POOL_B, USDC, XLM, poolLabel, useApp } from "./app-context";
import { deployMyBacked } from "./backed";
import { APART, ONE_LINE } from "./identity";
import { Icon } from "./icons";
import { vaultDeployer } from "./passkey";
import { worst } from "../../../sdk/guard";
import { AmountField, Row, Skel, Stat, TxPanel, amt, hfText, hfTier, useTx } from "./ui";
import { walletName } from "./wallet";

type VaultKind = Exclude<PartKind, "loan">;
interface VaultInfo { title: string; sub: string; icon: string; href: string; open: string; about: string; first: string }
const VAULTS: Record<VaultKind, VaultInfo> = {
  backed: { title: "Backed pay", sub: "One lock behind salaries, bills and limits", icon: "business", href: "/app/business", open: "Open Business", first: "Promise a salary", about: "Lock XLM once for salaries, bills and limits. Each payday is set aside in USDC first." },
  lines: { title: "Family limits", sub: "Limits you give to other wallets", icon: "credit", href: "/app/cards", open: "Open Family limits", first: "Give someone a limit", about: "Let family, a teammate or a bot spend up to a limit you set. They lock nothing." },
  cards: { title: "Private cards", sub: "Cards whose limit stays hidden", icon: "privatecard", href: "/app/private", open: "Open private cards", first: "Issue a card", about: "Issue cards for your team or an AI agent. The limit and the balance stay hidden." },
  salaries: { title: "Salaries", sub: "Pay that builds up over time", icon: "business", href: "/app/business", open: "Open Business", first: "Add a person", about: "Pay people as they earn. Nothing is borrowed until they take it." },
};
const KINDS = Object.keys(VAULTS) as VaultKind[];

interface Account { address: string; parts: Part[]; totals: Totals; vaults: Record<VaultKind, { id: string; exists: boolean }> }

/** Reads every part of this wallet's credit. `tick` reads it again. */
function useAccount(address: string, tick: number) {
  const { snap } = useApp();
  const [data, setData] = useState<Account | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!snap) return;
    let live = true;
    (async () => {
      const by = await vaultDeployer(address);
      const ids: Record<VaultKind, string> = { backed: backedAddress(address, by), lines: vaultAddressFor(address, by), cards: privateVaultAddress(address, by), salaries: streamVaultAddress(address, by) };
      const [marketA, marketB, exists] = await Promise.all([readMarket(POOL_A, XLM, USDC), readMarket(POOL_B, XLM, USDC), contractsExist(KINDS.map((k) => ids[k]))]);
      const market = { [POOL_A]: marketA, [POOL_B]: marketB };
      const loans = POOLS.map(async (p) => partOf("loan", p.id, address, await readRisk(p.id, address, p.id === POOL_A ? snap.a : snap.b), market[p.id]));
      const vaults = KINDS.filter((_, i) => exists[i]).map(async (k) => {
        const [risk, room] = await Promise.all([readRisk(POOL_B, ids[k]), k === "backed" ? readBacked(ids[k]).then((a) => a.room) : null]);
        const p = partOf(k, POOL_B, ids[k], risk, marketB);
        return room === null ? p : { ...p, safe: room }; // what is promised is already taken, though it is not borrowed yet
      });
      const parts = (await Promise.all([...loans, ...vaults])).filter((p) => p.kind !== "loan" || p.locked > 0n || p.owed > 0n);
      if (live) { setErr(null); setData({ address, parts, totals: totalsOf(parts, market), vaults: Object.fromEntries(KINDS.map((k, i) => [k, { id: ids[k], exists: exists[i] }])) as Account["vaults"] }); }
    })().catch((e) => live && setErr((e as Error).message.split("\n")[0]));
    return () => { live = false; };
  }, [address, snap, tick]);
  return { data: data?.address === address ? data : null, err };
}

const nameOfPart = (p: Part) => (p.kind === "loan" ? `My loan in ${poolLabel(p.pool)}` : VAULTS[p.kind].title);
const SAFETY = { none: "No debt", ok: "Safe", warn: "Watch", bad: "At risk" } as const;

export function CreditAccount() {
  const { address, load, radar } = useApp();
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const { data, err } = useAccount(address, tick);
  const changed = useCallback(async () => { setTick((t) => t + 1); await load(); }, [load]);
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));
  const t = data?.totals;
  const missing = data ? KINDS.filter((k) => !data.vaults[k].exists) : [];
  const noLoan = !!data && !data.parts.some((p) => p.kind === "loan");

  return (
    <section className="card account">
      <div className="card-head"><h2>Credit account</h2>{data && <span className="badge">{data.parts.length} of {data.parts.length + missing.length + (noLoan ? 1 : 0)} parts in use</span>}</div>
      <p className="muted account-sub">{ONE_LINE}</p>
      {err && !data && <div className="alert alert-bad">Could not read your credit: {err}</div>}
      {!data && !err && <div className="skel-box"><div className="stats four"><Skel h={74} r={20} /><Skel h={74} r={20} /><Skel h={74} r={20} /><Skel h={74} r={20} /></div><Skel h={56} r={18} /><Skel h={56} r={18} /></div>}
      {data && t && (
        <>
          <div className="stats four">
            <Stat label="Locked in total" value={amt(t.locked, 7)} unit="XLM" />
            <Stat label="Owed in total" value={amt(t.owed, 7)} unit="USDC" />
            <Stat label="Safe to use now" value={amt(t.safe, 7)} unit="USDC" sub={`Leaves room for a ${Number(DEFAULT_STRESS.shockBps) / 100}% price drop`} />
            <Stat label="Weakest part" value={t.weakest ? hfText(t.weakest.hf) : "No debt"} sub={t.weakest ? `${nameOfPart(t.weakest)} · ${SAFETY[hfTier(t.weakest.hf)]}` : "Nothing can be liquidated"} />
          </div>
          <ul className="parts">
            {data.parts.filter((p) => p.kind === "loan").map((p) => <PartRow key={p.holder + p.pool} p={p} open={open === p.holder + p.pool} onToggle={() => toggle(p.holder + p.pool)} onChanged={changed} />)}
            {noLoan && (
              <li className="part off">
                <span className="part-ic"><Icon name="borrow" /></span>
                <div className="part-name"><b>My loan</b><small>Lock XLM and borrow USDC for yourself.</small></div>
                <Link href="/app/borrow" className="btn btn-primary btn-sm">Start</Link>
              </li>
            )}
            <li className="parts-h"><h3>Family and business</h3></li>
            {data.parts.filter((p) => p.kind !== "loan").map((p) => <PartRow key={p.holder + p.pool} p={p} open={open === p.holder + p.pool} onToggle={() => toggle(p.holder + p.pool)} onChanged={changed} />)}
            {missing.map((k) => <SetUp key={k} kind={k} open={open === k} onToggle={() => toggle(k)} onDone={async () => { await changed(); setOpen(data.vaults[k].id + POOL_B); }} />)}
          </ul>
          <Row k="Risk monitor, checks both pools every 30 seconds" v={radar ? { ok: "All clear", warn: "Watch", alert: "Needs a look" }[worst([...radar.a, ...radar.b])] : "Checking…"} />
          {radar && ([[POOL_A, radar.a], [POOL_B, radar.b]] as const).flatMap(([id, sig]) => sig.filter((x) => x.level !== "ok").map((x) => <div key={id + x.label} className={`radar-sig ${x.level}`}>{poolLabel(id)}, {x.label}: {x.detail}</div>))}
          <p className="muted account-note">{APART} So there is no single shared limit, and trouble in one does not touch the others.</p>
        </>
      )}
    </section>
  );
}

function PartRow({ p, open, onToggle, onChanged }: { p: Part; open: boolean; onToggle: () => void; onChanged: () => Promise<void> }) {
  const tier = hfTier(p.hf), v = p.kind === "loan" ? null : VAULTS[p.kind];
  const empty = p.locked === 0n;
  return (
    <li className={`part${p.kind === "loan" ? " pos" : ""}`}>
      <span className="part-ic"><Icon name={v?.icon ?? "borrow"} /></span>
      <div className="part-name"><b>{nameOfPart(p)}</b><small>{empty && v ? "Ready. Add XLM to start." : v?.sub ?? "Yours to spend or pay with"}</small></div>
      <div className="part-n"><small>Locked</small><b className="num">{amt(p.locked, 7, 0)} XLM</b></div>
      <div className="part-n"><small>Owed</small><b className="num">{amt(p.owed, 7)} USDC</b></div>
      <div className="part-n"><small>Safe to use</small><b className="num">{amt(p.safe, 7)} USDC</b></div>
      <div className={`part-n part-hf ${tier}`}><small>Safety</small><b className="num">{p.hf === null ? "No debt" : `${hfText(p.hf)} ${SAFETY[tier]}`}</b></div>
      <button type="button" className={`btn btn-sm ${empty ? "btn-primary" : "btn-ghost"}`} aria-expanded={open} onClick={onToggle}>{open ? "Close" : empty ? "Add XLM" : "Manage"}</button>
      {open && (
        <div className="part-panel">
          <Row k={`Safety if XLM drops ${Number(DEFAULT_STRESS.shockBps) / 100}%`} v={hfText(p.stressed)} />
          {p.kind === "loan" ? (
            <div className="actions">
              <Link href={`/app/borrow?pool=${p.pool === POOL_A ? "A" : "B"}`} className="btn btn-primary btn-sm">Add XLM or borrow</Link>
              {p.owed > 0n && <Link href="/app/repay" className="btn btn-ghost btn-sm">Pay back</Link>}
              <Link href="/app/pay" className="btn btn-ghost btn-sm">Pay with it</Link>
              {p.owed > 0n && <Link href={`/app/switch?from=${p.pool === POOL_A ? "A" : "B"}`} className="btn btn-ghost btn-sm">Move to Pool {p.pool === POOL_A ? "B" : "A"}</Link>}
            </div>
          ) : <VaultPanel kind={p.kind} vault={p.holder} owed={p.owed} fresh={empty} onChanged={onChanged} />}
        </div>
      )}
    </li>
  );
}

interface VaultCall { contract: string; fn: string; args: xdr.ScVal[] }
/** Private card vaults take the same two calls as credit line vaults: deposit_collateral(amount) and repay(payer, amount). */
const addXlm = (kind: VaultKind, vault: string, v: bigint): VaultCall => (kind === "backed" ? lockCall(vault, v) : kind === "salaries" ? streamDepositCall(vault, v) : depositCall(vault, v));
const repayUsdc = (kind: VaultKind, vault: string, payer: string, v: bigint): VaultCall => (kind === "backed" ? backedRepayCall(vault, payer, v) : kind === "salaries" ? streamRepayCall(vault, payer, v) : repayCall(vault, payer, v));
const errorsOf = (kind: VaultKind) => (kind === "backed" ? BACKED_ERRORS : kind === "lines" ? DELEGATE_ERRORS : kind === "salaries" ? STREAM_ERRORS : {});

function VaultPanel({ kind, vault, owed, fresh, onChanged }: { kind: VaultKind; vault: string; owed: bigint; fresh: boolean; onChanged: () => Promise<void> }) {
  const { address, balances } = useApp();
  const [xlm, setXlm] = useState(""), [usdc, setUsdc] = useState("");
  const tx = useTx(address, onChanged);
  const info = VAULTS[kind], x = parseUnits(xlm, 7), u = parseUnits(usdc, 7);
  const send = (c: VaultCall, what: "open" | "repay", note: string) => tx.run(c.contract, c.fn, c.args, what, note, errorsOf(kind));
  async function repay() {
    const r = await send(repayUsdc(kind, vault, address, u!), "repay", `Repaid ${amt(u!, 7, 4)} USDC: ${info.title.toLowerCase()}`);
    if (r?.status !== "confirmed") return;
    setUsdc("");
    // The private card statement lists repayments it is told about, then checks each one on chain.
    if (kind === "cards") await fetch("/api/v4/records", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "repay", hash: r.hash, vault }) }).catch(() => {});
  }
  return (
    <>
      <div className="grid2s">
        <div>
          <AmountField label="Add XLM" unit="XLM" value={xlm} onChange={setXlm} max={balances ? `${amt(balances.xlm, 7)} XLM` : undefined} disabled={tx.running} />
          <button className="btn btn-primary btn-sm" disabled={tx.running || !x || (!!balances && x > balances.xlm)} onClick={async () => { const r = await send(addXlm(kind, vault, x!), "open", `Added ${amt(x!, 7)} XLM: ${info.title.toLowerCase()}`); if (r?.status === "confirmed") setXlm(""); }}>Add with {walletName(address)}</button>
        </div>
        {owed > 0n && (
          <div>
            <AmountField label={`Repay (${amt(owed, 7)} USDC owed)`} unit="USDC" value={usdc} onChange={setUsdc} max={balances ? `${amt(balances.usdc, 7)} USDC` : undefined} disabled={tx.running} />
            <button className="btn btn-ghost btn-sm" disabled={tx.running || !u || (!!balances && u > balances.usdc)} onClick={repay}>Repay with {walletName(address)}</button>
          </div>
        )}
      </div>
      <TxPanel tx={tx} done="Confirmed" />
      <div className="actions"><Link href={info.href} className="btn btn-ghost btn-sm">{fresh ? info.first : info.open}</Link></div>
    </>
  );
}

/** A part this wallet has not set up yet: what it is for, then one button that creates its vault. Adding XLM comes next. */
function SetUp({ kind, open, onToggle, onDone }: { kind: VaultKind; open: boolean; onToggle: () => void; onDone: () => Promise<void> }) {
  const { address } = useApp();
  const tx = useTx(address, onDone);
  const [err, setErr] = useState<string | null>(null);
  const info = VAULTS[kind];
  async function create() {
    setErr(null);
    try {
      const by = await vaultDeployer(address);
      const op = kind === "backed" ? await deployMyBacked(address)
        : kind === "lines" ? deployVaultOp(address, deploy.delegate.wasmHash, (await readVaultState(deploy.delegate.vaults.B.vault)).config, by)
        : kind === "cards" ? deployPrivateVaultOp(address, deploy.private.wasmHash, await privateVaultArgs(deploy.private.vault, address), by)
        : deployStreamVaultOp(address, deploy.streaming.wasmHash, await readStreamConfig(deploy.streaming.vault), by);
      await tx.runOp(op, "open", `Set up a vault: ${info.title.toLowerCase()}`);
    } catch (e) { setErr((e as Error).message.split("\n")[0]); }
  }
  return (
    <li className="part off">
      <span className="part-ic"><Icon name={info.icon} /></span>
      <div className="part-name"><b>{info.title}</b><small>{info.about}</small></div>
      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={onToggle}>{open ? "Close" : "Set up"}</button>
      {open && (
        <div className="part-panel">
          <ol className="part-steps"><li><b>Create the vault.</b> Only your wallet controls it.</li><li><b>Add XLM.</b> It backs this part and nothing else.</li><li><b>{info.first}.</b></li></ol>
          <button className="btn btn-primary btn-sm" disabled={tx.running} onClick={create}>{tx.running ? "Working…" : "Create the vault"}</button>
          {err && <div className="alert alert-bad">{err}</div>}
          <TxPanel tx={tx} done="Vault created" />
        </div>
      )}
    </li>
  );
}
