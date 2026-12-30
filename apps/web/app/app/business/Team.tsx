"use client";
// Salaries tab: salary streams, vesting ledger by ledger (freeze, revoke, next cycle, add people, fund the vault).
// Cards tab: the private card of this vault and the way to the shared credit lines.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import deploy from "../../../../cli/testnet.json";
import {
  STREAM_ERRORS, computeVested, createStreamCall, deployStreamVaultOp, findEmployeesOf, readStream, readStreamConfig, rollCycleCall, streamDepositCall, streamRepayCall,
  streamWithdrawCall, terminateStreamCall, type StreamCall, type StreamingLine,
} from "../../../../../sdk/streaming";
import { addr, parseUnits, read, server } from "../../../../../sdk/positions";
import { nameOf } from "../../../../../sdk/names";
import { u256 } from "../../../../../sdk/private";
import type { CardFile } from "../../../../../sdk/card";
import { short, walletName } from "../../../lib/wallet";
import { getSaved, openCard } from "../../../lib/saved";
import { CARD_KEY, localCard } from "../../../lib/zk-card";
import { vaultDeployer } from "../../../lib/passkey";
import { useSponsor } from "../../../lib/card-vaults";
import { BackedDesk } from "../../../lib/BackedDesk";
import { CreditCard } from "../../../lib/CreditCard";
import { WalletField, useRecipient } from "../../../lib/ids";
import { Icon } from "../../../lib/icons";
import { AmountField, Row, Stat, TxPanel, amt, useTx } from "../../../lib/ui";
import { LEDGERS_PER_DAY, bizApi, why, type Business } from "./model";
import { Payroll } from "./Payroll";

interface Person { employee: string; label: string; line: StreamingLine }

export function Salaries({ address, biz, onChange }: { address: string; biz: Business; onChange: () => void }) {
  const vault = biz.salaryVault;
  const [people, setPeople] = useState<Person[] | null>(null);
  const [ledger, setLedger] = useState(0);
  const [tick, setTick] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [panel, setPanel] = useState<"add" | "fund" | "file" | null>(null);
  const refresh = useCallback(() => { setTick((t) => t + 1); onChange(); }, [onChange]);
  const tx = useTx(address, refresh);

  useEffect(() => {
    if (!vault) { setPeople([]); return; }
    let live = true;
    (async () => {
      const [saved, seen, latest] = await Promise.all([
        fetch(`/api/business/streams?vault=${vault}`).then((r) => (r.ok ? r.json() : null)).then((j) => (j?.items ?? []) as { employee: string; label: string | null }[], () => []),
        findEmployeesOf(vault).catch(() => [] as string[]),
        server().getLatestLedger(),
      ]);
      const known = [...saved.map((s) => ({ employee: s.employee, label: s.label ?? "" })), ...(vault === deploy.streaming.vault ? [{ employee: deploy.streaming.demoEmployee, label: "Demo employee" }] : []), ...seen.map((employee) => ({ employee, label: "" }))];
      const rows = await Promise.all(known.filter((k, i) => known.findIndex((x) => x.employee === k.employee) === i).map(async (k) => {
        const line = await readStream(vault, k.employee).catch(() => null);
        const label = k.label || (await nameOf(deploy.names.contract, k.employee).then((n) => (n ? n.label || `${n.name}@switch` : ""), () => ""));
        return line ? { ...k, label, line } : null;
      }));
      if (live) { setLedger(latest.sequence); setPeople(rows.filter((r): r is Person => !!r)); }
    })().catch((e) => live && setNote(why(e)));
    return () => { live = false; };
  }, [vault, tick]);

  const run = (c: StreamCall, text: string) => tx.run(c.contract, c.fn, c.args, "open", text, STREAM_ERRORS);
  const owner = biz.owner && !!vault;
  const hasOwn = biz.vaults.some((v) => v.kind === "Salary" && v.sponsor === address);
  async function createVault() {
    const r = await tx.runOp(deployStreamVaultOp(address, deploy.streaming.wasmHash, await readStreamConfig(deploy.streaming.vault), await vaultDeployer(address)), "open", "Created my salary vault");
    if (r?.status === "confirmed") biz.reload();
  }

  const saveName = useCallback(async (account: string, payee: string, label: string) => { await bizApi(address, "/api/business/streams", "POST", { wallet: address, vault: account, employee: payee, label }); }, [address]);

  return (
    <div className="stack">
      <BackedDesk kind="pay" onChange={biz.reload} saveName={saveName} />
      <div className="lines-head">
        <div>
          <h2>Salary streams</h2>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 14 }}>The lighter way: nothing is set aside ahead, and you can freeze or revoke a stream. Pay vests every ledger. Nothing is borrowed until someone draws.{!owner && vault ? " You are looking at the demo company." : ""}</p>
        </div>
        <div className="actions" style={{ margin: 0 }}>
          <button className={`btn ${owner ? "btn-ghost" : "btn-primary"}`} aria-expanded={panel === "file"} onClick={() => setPanel(panel === "file" ? null : "file")}>Upload payroll file</button>
          {owner && <button className="btn btn-primary" onClick={() => setPanel(panel === "add" ? null : "add")}>+ Add person</button>}
          {owner && <button className="btn btn-ghost" onClick={() => setPanel(panel === "fund" ? null : "fund")}>Fund or repay</button>}
          {!hasOwn && <button className="btn btn-primary" disabled={tx.running} onClick={createVault}>{tx.running ? "Working…" : "Create my salary vault"}</button>}
        </div>
      </div>
      {owner && panel === "fund" && <Funding vault={vault!} busy={tx.running} run={run} address={address} onClose={() => setPanel(null)} />}
      {owner && panel === "add" && <AddPerson vault={vault!} address={address} ledger={ledger} busy={tx.running} run={run} onSaved={() => { setPanel(null); refresh(); }} say={setNote} onClose={() => setPanel(null)} />}
      {panel === "file" && <Payroll address={address} vault={owner ? vault : null} backed={biz.vaults.find((v) => v.kind === "Backed" && v.sponsor === address)?.vault ?? null} tx={tx} onSaved={refresh} onClose={() => setPanel(null)} />}
      {note && <div className="alert alert-bad">{note}</div>}
      {panel !== "file" && <TxPanel tx={tx} done="Confirmed" />}
      {!people ? <section className="card"><div className="empty">Reading streams…</div></section>
        : !people.length ? (
          <div className="gate">
            <span className="lock-ico"><Icon name="business" /></span>
            <h2>{vault ? "No one on the payroll yet" : "Create your salary vault first"}</h2>
            <p>{vault ? "Fund the vault with XLM, then add a person with their pay and cycle length." : "One vault of your own holds the company's XLM. Salaries vest against it."}</p>
          </div>
        ) : people.map((p) => <Stream key={p.employee} p={p} ledger={ledger} owner={owner} busy={tx.running} vault={vault!} run={run} />)}
    </div>
  );
}

type Run = (c: StreamCall, note: string) => Promise<{ status: string } | null | undefined>;

function Stream({ p, ledger, owner, busy, vault, run }: { p: Person; ledger: number; owner: boolean; busy: boolean; vault: string; run: Run }) {
  const l = p.line, vested = computeVested(l, ledger), unspent = vested > l.drawn ? vested - l.drawn : 0n;
  const pct = l.total_allocation > 0n ? Number((vested * 100n) / l.total_allocation) : 0;
  const used = l.total_allocation > 0n ? Number((l.drawn * 100n) / l.total_allocation) : 0;
  const status = !l.active ? "Revoked" : l.frozen_cap !== null ? "Frozen at earned" : ledger >= l.end_ledger ? "Fully vested" : ledger < l.cliff_ledger ? "Before cliff" : "Vesting";
  const [rolling, setRolling] = useState(false);
  const [amount, setAmount] = useState(""), [days, setDays] = useState("30");
  const early = ledger < l.end_ledger || unspent > 0n;
  const usdc = parseUnits(amount, 7), n = Number(days);

  async function roll() {
    if (usdc === null || usdc <= 0n || !(n >= 1)) return;
    if (early && !window.confirm(`This cycle is not finished. ${ledger < l.end_ledger ? "It still has time left to vest. " : ""}${unspent > 0n ? `${amt(unspent, 7, 4)} USDC has been earned and not drawn, and it will be lost. ` : ""}Start the new cycle anyway?`)) return;
    const r = await run(rollCycleCall(vault, p.employee, { allocation: usdc, start: ledger, cliff: ledger, end: ledger + Math.round(n * LEDGERS_PER_DAY) }), `Started a new pay cycle for ${short(p.employee)}`);
    if (r?.status === "confirmed") setRolling(false);
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>{p.label || short(p.employee)} <span className="muted mono" style={{ fontSize: 12, fontWeight: 400 }}>{short(p.employee)} · cycle {l.cycle_id}</span></h2>
        <span className={`badge ${status === "Revoked" ? "bad" : status === "Vesting" || status === "Fully vested" ? "ok" : ""}`}>{status}</span>
      </div>
      <div aria-label={`${pct}% vested, ${used}% drawn`} style={{ position: "relative", height: 10, borderRadius: 99, background: "rgba(120,110,160,0.18)", margin: "8px 0", overflow: "hidden" }}>
        <i style={{ position: "absolute", inset: 0, width: `${pct}%`, background: "rgba(122,103,240,0.45)", transition: "width .6s" }} />
        <i style={{ position: "absolute", inset: 0, width: `${used}%`, background: "#5a46d6", transition: "width .6s" }} />
      </div>
      <div className="stats">
        <Stat label="Vested" value={amt(vested, 7)} unit="USDC" sub={`of ${amt(l.total_allocation, 7)} this cycle`} />
        <Stat label="Drawn" value={amt(l.drawn, 7)} unit="USDC" />
        <Stat label="Can draw now" value={amt(l.active ? unspent : 0n, 7)} unit="USDC" />
      </div>
      {owner && l.active && (
        <div className="chips" style={{ marginTop: 8 }}>
          {l.frozen_cap === null && <button className="btn btn-sm" disabled={busy} onClick={() => run(terminateStreamCall(vault, p.employee, true), `Froze the salary stream of ${short(p.employee)}`)}>Freeze at earned</button>}
          <button className="btn btn-sm" disabled={busy} onClick={() => window.confirm("Revoke now? Nothing more can be drawn, including pay already earned.") && run(terminateStreamCall(vault, p.employee, false), `Revoked the salary stream of ${short(p.employee)}`)}>Revoke now</button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setRolling(!rolling)}>New pay cycle</button>
        </div>
      )}
      {owner && !l.active && <div className="chips" style={{ marginTop: 8 }}><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setRolling(!rolling)}>New pay cycle</button></div>}
      {rolling && (
        <div style={{ marginTop: 8 }}>
          {early && <div className="alert alert-warn">This cycle is not finished. A new cycle replaces it: the drawn amount restarts at zero and {unspent > 0n ? `${amt(unspent, 7, 4)} USDC earned but not drawn is lost.` : "the time left stops counting."}</div>}
          <div className="grid2s">
            <AmountField label="Pay for the cycle" unit="USDC" value={amount} onChange={setAmount} disabled={busy} />
            <AmountField label="Cycle length" unit="days" value={days} onChange={setDays} disabled={busy} />
          </div>
          <button className="btn btn-accent btn-sm" disabled={busy || usdc === null || usdc <= 0n || !(n >= 1)} onClick={roll}>Start the new cycle</button>
        </div>
      )}
    </section>
  );
}

function Funding({ vault, busy, run, address, onClose }: { vault: string; busy: boolean; run: Run; address: string; onClose: () => void }) {
  const [xlm, setXlm] = useState(""), [usdc, setUsdc] = useState("");
  const x = parseUnits(xlm, 7), u = parseUnits(usdc, 7);
  return (
    <section className="card">
      <div className="card-head"><h2>Fund or repay</h2><button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button></div>
      <div className="grid2s">
        <div>
          <AmountField label="XLM collateral" unit="XLM" value={xlm} onChange={setXlm} disabled={busy} />
          <div className="chips">
            <button className="btn btn-sm" disabled={busy || !x} onClick={() => run(streamDepositCall(vault, x!), `Added ${amt(x!, 7)} XLM to the salary vault`)}>Add</button>
            <button className="btn btn-ghost btn-sm" disabled={busy || !x} onClick={() => run(streamWithdrawCall(vault, x!), `Withdrew ${amt(x!, 7)} XLM from the salary vault`)}>Withdraw</button>
          </div>
        </div>
        <div>
          <AmountField label="Repay the vault's debt" unit="USDC" value={usdc} onChange={setUsdc} disabled={busy} hint="Blend refunds anything above the debt." />
          <button className="btn btn-sm" disabled={busy || !u} onClick={() => run(streamRepayCall(vault, address, u!), `Repaid ${amt(u!, 7, 4)} USDC of salary vault debt`)}>Repay</button>
        </div>
      </div>
    </section>
  );
}

function AddPerson({ vault, address, ledger, busy, run, onSaved, say, onClose }: { vault: string; address: string; ledger: number; busy: boolean; run: Run; onSaved: () => void; say: (s: string | null) => void; onClose: () => void }) {
  const [who, setWho] = useState(""), [label, setLabel] = useState(""), [amount, setAmount] = useState(""), [days, setDays] = useState("30"), [cliff, setCliff] = useState("0");
  const usdc = parseUnits(amount, 7), n = Number(days), c = Number(cliff), person = useRecipient(who), employee = person.address;
  const ok = !!employee && usdc !== null && usdc > 0n && n >= 1 && c >= 0 && c <= n && ledger > 0;
  async function add() {
    say(null);
    const end = ledger + Math.round(n * LEDGERS_PER_DAY);
    const r = await run(createStreamCall(vault, employee, { allocation: usdc!, start: ledger, cliff: ledger + Math.round(c * LEDGERS_PER_DAY), end }), `Added ${short(employee)} to the payroll`);
    if (r?.status !== "confirmed") return;
    try { await bizApi(address, "/api/business/streams", "POST", { wallet: address, vault, employee, label: label.trim() }); }
    catch { if (label.trim()) say("The salary has started. Only the name you typed could not be saved, so the address is shown."); }
    setWho(""); setLabel(""); setAmount(""); onSaved();
  }
  return (
    <div className="app-grid">
      <section className="card">
        <div className="card-head"><h2>Add a person</h2><button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button></div>
        <WalletField label="Who gets paid" value={who} onChange={setWho} who={person} disabled={busy} />
        <label className="field"><span className="field-l">Name</span><span className="field-in"><input value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} /></span></label>
        <div className="grid2s">
          <AmountField label="Pay for the cycle" unit="USDC" value={amount} onChange={setAmount} disabled={busy} />
          <AmountField label="Cycle length" unit="days" value={days} onChange={setDays} disabled={busy} />
        </div>
        <AmountField label="Cliff (nothing before)" unit="days" value={cliff} onChange={setCliff} disabled={busy} />
        <button className="btn btn-accent wide" disabled={!ok || busy} onClick={add}>Start vesting</button>
      </section>
      <aside className="stack">
        <section className="card">
          <div className="card-head"><h2>What they get</h2></div>
          <Row k="Each day" v={usdc !== null && n >= 1 ? `${amt(usdc / BigInt(Math.round(n)), 7, 4)} USDC` : "–"} strong />
          <Row k="Whole cycle" v={usdc !== null ? `${amt(usdc, 7)} USDC` : "–"} />
          <Row k="First draw" v={c > 0 ? `after ${c} day${c === 1 ? "" : "s"}` : "as soon as it vests"} />
          <p className="muted" style={{ fontSize: 12.5 }}>The person pays anyone from it on the Pay page, under Salary.</p>
        </section>
      </aside>
    </div>
  );
}

/** Private cards: the chain holds only one root over all cards, so the list comes from a card file of this vault. */
export function CompanyCards({ address, onChange }: { address: string; onChange: () => void }) {
  const [card, setCard] = useState<CardFile | null>(null);
  const vaultId = card?.vaultId ?? "", sponsor = useSponsor(vaultId), owner = sponsor === address;
  const [sealed, setSealed] = useState("");
  const [state, setState] = useState<{ current: boolean; expired: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const tx = useTx(address, () => { setTick((t) => t + 1); onChange(); });

  useEffect(() => {
    if (!address) return;
    const local = localCard();
    if (local) setCard(local); else getSaved(address, "card", CARD_KEY).then((s) => setSealed(s ?? ""));
  }, [address]);
  useEffect(() => {
    if (!card) return;
    let live = true;
    (async () => {
      const { activeTreeOf } = await import("../../../../../sdk/card");
      const [root, latest] = await Promise.all([read<bigint>(card.vaultId, "get_active_root"), server().getLatestLedger()]);
      if (live) setState({ current: activeTreeOf(card).root() === BigInt(root.value), expired: latest.sequence > card.expiryLedger });
    })().catch((e) => live && setErr(why(e)));
    return () => { live = false; };
  }, [card, tick]);

  async function revoke(slot: string) {
    if (!card || !window.confirm(`Revoke the card in slot ${slot}? It stops at once. Other cards need a refreshed card file afterwards.`)) return;
    const { activeTreeOf } = await import("../../../../../sdk/card");
    const tree = activeTreeOf(card);
    tree.set(Number(slot), 0n);
    await tx.run(card.vaultId, "set_active_cards_root", [u256(tree.root())], "open", `Revoked the private card in slot ${slot}`);
  }
  const mine = card;
  const spent = BigInt(mine?.state?.spent ?? "0"), limit = BigInt(mine?.limit ?? "0");
  const status = state?.expired ? "expired" as const : state && !state.current ? "revoked" as const : "active" as const;

  return (
    <div className="stack">
      <div className="lines-head">
        <div><h2>Company cards</h2><p className="muted" style={{ margin: "4px 0 0", fontSize: 14 }}>Private cards keep each limit and balance hidden, and the holder needs no XLM.</p></div>
        <div className="actions" style={{ margin: 0 }}>
          <Link className="btn btn-primary" href="/app/private">Private cards</Link>
          <Link className="btn btn-ghost" href="/app/cards">Family limits</Link>
        </div>
      </div>
      {mine && state && !state.current && <div className="alert alert-warn">This card file is out of date: the vault's card list changed, so this card (and this list) no longer works.</div>}
      {mine ? (
        <div className="line-item">
          <CreditCard holder={mine.nickname} amount={amt(limit > spent ? limit - spent : 0n, 7)} limit={amt(limit, 7, 0)} usedPct={limit > 0n ? Number((spent * 100n) / limit) : 0} valid="PRIVATE" status={status} />
          <div className="line-meta">
            {Object.keys(mine.activeLeaves).map((slot) => {
              const own = Number(slot) === mine.slot;
              return (
                <div key={slot} className="kvrow">
                  <span>{own ? `Card “${mine.nickname}”` : "Another card"} · slot {slot}{own && <span className="muted"> · spent {amt(spent, 7)} of {amt(limit, 7)} USDC</span>}</span>
                  <b>{owner ? <button className="btn btn-sm" disabled={tx.running || !state?.current} onClick={() => revoke(slot)}>Revoke</button> : <span className="muted">{state?.current ? "Active" : "Stopped"}</span>}</b>
                </div>
              );
            })}
            {!owner && <p className="muted" style={{ fontSize: 12.5 }}>Only the vault owner{sponsor ? ` (${short(sponsor)})` : ""} can revoke.</p>}
          </div>
        </div>
      ) : (
        <div className="gate">
          <span className="lock-ico"><Icon name="credit" /></span>
          <h2>{sealed ? "Your card file is saved" : "No card file here yet"}</h2>
          <p>{sealed ? "Open it with one signature to see each card and its spend meter." : "Add or import a card file on Private cards, then its cards and spend meter show up here."}</p>
          {sealed && <button className="btn btn-primary" onClick={async () => { try { setCard(JSON.parse(await openCard(address, sealed)) as CardFile); } catch (e) { setErr(why(e)); } }}>Open my card file</button>}
        </div>
      )}
      {err && <div className="alert alert-bad">{err}</div>}
      <TxPanel tx={tx} done="Card list updated" />
    </div>
  );
}
