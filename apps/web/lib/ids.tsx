"use client";
// Universal IDs in the UI: the claim form, the one-word payee search and the "paid before" memory.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import deploy from "../../cli/testnet.json";
import { ID_SUFFIX, cleanName, listNames, lookalikes, nameOf, readRecipient, resolveName, searchPayees, validLabel, validName, type Named } from "../../../sdk/names";
import { short } from "./wallet";
import { loadActivity } from "./app-context";

export const NAMES = deploy.names.contract;
const validAddr = (a: string) => StrKey.isValidEd25519PublicKey(a) || StrKey.isValidContract(a);

export interface Payee { owner: string; name?: string; label?: string }

/** Type a word, part of a name or an address. Nothing is ever chosen automatically: the user taps the person. */
export function PayeeSearch({ self, onPick, disabled }: { self: string; onPick: (p: Payee) => void; disabled?: boolean }) {
  const [q, setQ] = useState(""), [names, setNames] = useState<Named[] | null>(null), [exact, setExact] = useState<Named | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => { listNames(NAMES).then(setNames).catch(() => { setNames([]); setFailed(true); }); }, []);
  // People paid before, newest first, from the payment history saved for this wallet.
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { let live = true; loadActivity(self).then((l) => live && setRecent([...new Set(l.flatMap((x) => x.counterparty ?? []))].slice(0, 20))); return () => { live = false; }; }, [self]);
  // An ID claimed after the list was loaded still resolves when typed in full.
  useEffect(() => {
    setExact(null);
    const n = cleanName(q);
    if (!validName(n) || names?.some((x) => x.name === n)) return;
    let live = true;
    const t = setTimeout(() => resolveName(NAMES, n).then((r) => live && setExact(r)).catch(() => {}), 350);
    return () => { live = false; clearTimeout(t); };
  }, [q, names]);

  const text = q.trim();
  const matches = useMemo(() => searchPayees(q, exact ? [...(names ?? []), exact] : names ?? [], recent, self), [q, names, exact, self, recent]);
  const known = validAddr(text) ? names?.find((n) => n.owner === text) : undefined;
  const rows: (Payee & { paidBefore?: boolean; typo?: boolean })[] = validAddr(text)
    ? text === self ? [] : [{ owner: text, name: known?.name, label: known?.label }]
    : matches;
  const pick = (p: Payee) => { onPick({ owner: p.owner, name: p.name, label: p.label }); setQ(""); };

  return (
    <div className="ids-search">
      <label className="field">
        <span className="field-l">Who are you paying?</span>
        <span className="field-in">
          <input placeholder="Type a name, an ID or paste an address" value={q} disabled={disabled} autoComplete="off" spellCheck={false}
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && rows[0] && text) { e.preventDefault(); pick(rows[0]); } }} />
        </span>
      </label>
      {rows.length > 0 && (
        <ul className="ids-list">
          {!text && <li className="ids-hint">Paid before</li>}
          {rows.map((r, i) => (
            <li key={r.owner}>
              <button type="button" className={`ids-row${text && i === 0 ? " top" : ""}`} onClick={() => pick(r)} disabled={disabled}>
                <span className="ids-av" aria-hidden>{(r.label ?? r.name ?? "?").slice(0, 1).toUpperCase()}</span>
                <span className="ids-main">
                  <b>{r.label ?? "Wallet address"}</b>
                  <span>{r.name ? `${r.name}${ID_SUFFIX} · ` : ""}{short(r.owner)}</span>
                </span>
                {r.typo ? <span className="badge">Did you mean?</span> : r.paidBefore ? <span className="badge ok">Paid before</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
      {text && rows.length === 0 && names && <p className="muted ids-none">{text === self ? "That is your own address." : "No ID matches. Check the spelling, or paste a G… or C… address."}</p>}
      {!names && text && <p className="muted ids-none">Loading IDs…</p>}
      {failed && <p className="muted ids-none">Could not read the ID list right now. Pasting an address still works.</p>}
    </div>
  );
}

export interface Recipient { address: string; named: Named | null; near: Named[]; checking: boolean; problem: string }

/** The wallet behind what is typed: an address as it is, or the owner of a name@switch ID. `address` stays empty until
 *  the text on screen right now has been resolved, so nothing can be signed for a name that was typed before. */
export function useRecipient(text: string): Recipient {
  const typed = useMemo(() => readRecipient(text), [text]);
  const [hit, setHit] = useState<{ text: string; named: Named | null; near: Named[]; failed?: boolean } | null>(null);
  useEffect(() => {
    if (typed.kind !== "name" && typed.kind !== "address") return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        if (typed.kind === "address") { const named = await nameOf(NAMES, typed.address); if (live) setHit({ text, named, near: [] }); return; }
        const [named, all] = await Promise.all([resolveName(NAMES, typed.name), listNames(NAMES).catch(() => [])]);
        if (live) setHit({ text, named, near: lookalikes(typed.name, all) });
      } catch { if (live) setHit({ text, named: null, near: [], failed: true }); }
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [text, typed]);
  const now = hit?.text === text ? hit : null;
  if (typed.kind === "empty" || typed.kind === "bad") return { address: "", named: null, near: [], checking: false, problem: typed.kind === "bad" ? typed.why : "" };
  if (typed.kind === "address") return { address: typed.address, named: now?.named ?? null, near: [], checking: false, problem: "" };
  return {
    address: now?.named?.owner ?? "", named: now?.named ?? null, near: now?.near ?? [], checking: !now,
    problem: !now || now.named ? "" : now.failed ? "Could not look up that ID right now. Pasting the address still works." : `Nobody has the ID ${typed.name}${ID_SUFFIX}. Check the spelling.`,
  };
}

/** A field that takes a name@switch ID or an address, and always shows the full address it will use. */
export function WalletField({ label, value, onChange, who, disabled, placeholder = "priya@switch, or a G… or C… address" }: { label: string; value: string; onChange: (v: string) => void; who: Recipient; disabled?: boolean; placeholder?: string }) {
  return (
    <div>
      <label className="field">
        <span className="field-l">{label}</span>
        <span className="field-in"><input className="mono" value={value} placeholder={placeholder} disabled={disabled} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => onChange(e.target.value)} /></span>
      </label>
      {who.checking && <p className="ids-check">Looking up that ID…</p>}
      {who.problem && <p className="ids-check bad" role="alert">{who.problem}</p>}
      {who.address && <WalletBox address={who.address} named={who.named} />}
      {who.near.length > 0 && <div className="alert alert-warn">{who.near.map((n) => `${n.name}${ID_SUFFIX}`).join(" and ")} {who.near.length > 1 ? "look" : "looks"} almost the same and {who.near.length > 1 ? "belong to other wallets" : "belongs to another wallet"}. Compare the address with the person before you sign.</div>}
    </div>
  );
}

/** Who a payment or a limit goes to: the ID if there is one, and every character of the address. */
export function WalletBox({ address, named }: { address: string; named?: { name?: string; label?: string } | null }) {
  return (
    <div className="ids-full">
      {named?.name && <b>{named.label ? `${named.label} · ` : ""}{named.name}{ID_SUFFIX}</b>}
      <span className="mono">{address}</span>
    </div>
  );
}

/**
 * Choose an ID and a display name, with a live availability check. `onClaim` signs and sends the claim. `children`
 * (more questions on the same screen) go between the name and the button, so one press and one signature does it all.
 */
export function ClaimId({ busy, onClaim, children, submitText }: { busy: boolean; onClaim: (name: string, label: string) => void; children?: ReactNode; submitText?: string }) {
  const [name, setName] = useState(""), [label, setLabel] = useState("");
  const [free, setFree] = useState<"" | "checking" | "free" | "taken" | "unknown">("");
  const n = cleanName(name);
  useEffect(() => {
    if (!validName(n)) { setFree(""); return; }
    let live = true;
    setFree("checking");
    const t = setTimeout(() => resolveName(NAMES, n).then((r) => live && setFree(r ? "taken" : "free")).catch(() => live && setFree("unknown")), 350);
    return () => { live = false; clearTimeout(t); };
  }, [n]);
  const hint = !n ? "3 to 20 characters: a-z, 0-9, dot or underscore." : !validName(n) ? "Start with a letter, use 3 to 20 of a-z, 0-9, dot or underscore."
    : free === "free" ? `${n}${ID_SUFFIX} is available` : free === "taken" ? `${n}${ID_SUFFIX} is taken` : free === "unknown" ? "Could not check right now." : "Checking…";
  const ready = validName(n) && (free === "free" || free === "unknown") && validLabel(label) && !busy;
  return (
    <form className="pf" onSubmit={(e) => { e.preventDefault(); if (ready) onClaim(n, label.trim()); }}>
      <label className="field">
        <span className="field-l">Your SWITCH ID</span>
        <span className="field-in"><input autoFocus placeholder="rahul" value={name} maxLength={27} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setName(e.target.value.toLowerCase().replace(/\s/g, ""))} /><span className="unit">{ID_SUFFIX}</span></span>
      </label>
      <p className={`ids-check ${free === "free" ? "ok" : free === "taken" || (n && !validName(n)) ? "bad" : ""}`}>{hint}</p>
      <label className="field">
        <span className="field-l">Your name (people search by this)</span>
        <span className="field-in"><input placeholder="Rahul Sharma" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} /></span>
      </label>
      {children}
      <button className="btn btn-primary wide" disabled={!ready}>{busy ? "Claiming…" : submitText ?? (validName(n) ? `Claim ${n}${ID_SUFFIX}` : "Claim my ID")}</button>
      <p className="muted ids-none">Your ID, name and address are public on Testnet and permanent. Anyone can send money to your ID.</p>
    </form>
  );
}
