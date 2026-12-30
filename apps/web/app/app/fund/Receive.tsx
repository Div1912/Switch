"use client";
// Receive: how anyone puts money in this wallet. It works for a passkey wallet too, because a payment to it needs
// nothing from its owner. On Testnet the same screen gives free test money.
import { useEffect, useState } from "react";
import { useApp } from "../../../lib/app-context";
import { Row, amt } from "../../../lib/ui";
import { ReceiveModal } from "../pay/QrModals";

export default function Receive() {
  const { address, me, balances, load } = useApp();
  const [open, setOpen] = useState(false), [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<"XLM" | "USDC" | null>(null), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [faucet, setFaucet] = useState(false);
  useEffect(() => { fetch("/api/faucet").then((r) => r.json()).then((j) => setFaucet(!!j.available)).catch(() => {}); }, []);
  const get = async (what: "XLM" | "USDC", ask: () => Promise<Response>, done: string, no: string) => {
    setBusy(what); setMsg(null);
    try {
      const r = await ask(), j = await r.json().catch(() => ({}));
      setMsg(r.ok ? { ok: true, text: done } : { ok: false, text: what === "USDC" && j.error ? j.error : no });
      if (r.ok) await load();
    } catch { setMsg({ ok: false, text: no }); } finally { setBusy(null); }
  };
  const copy = () => { navigator.clipboard?.writeText(me ? `${me.name}@switch` : address).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); };
  return (
    <div className="grid2">
      <section className="card">
        <div className="card-head"><h2>Receive from anyone</h2></div>
        <p className="muted" style={{ marginTop: 0 }}>Someone with SWITCH can pay your name. Any other Stellar Testnet wallet can send XLM or USDC to your address.</p>
        {me && <Row k="Your name" v={`${me.name}@switch`} />}
        <Row k="Your address" v={<span className="mono" style={{ overflowWrap: "anywhere" }}>{address}</span>} />
        <div className="actions"><button className="btn btn-primary" onClick={() => setOpen(true)}>Show my QR</button><button className="btn btn-ghost" onClick={copy}>{copied ? "Copied" : me ? "Copy my name" : "Copy address"}</button></div>
      </section>
      <section className="card">
        <div className="card-head"><h2>Free test money</h2><span className="badge">Testnet</span></div>
        <p className="muted" style={{ marginTop: 0 }}>It has no real value. It lets you try everything here.</p>
        <Row k="XLM in your wallet" v={balances ? amt(balances.xlm, 7) : "…"} />
        <Row k="USDC in your wallet" v={balances ? amt(balances.usdc, 7) : "…"} />
        <div className="actions">
          <button className="btn btn-primary" disabled={busy !== null || !balances || balances.xlm > 0n} onClick={() => get("XLM", () => fetch(`https://friendbot.stellar.org?addr=${address}`), "Test XLM is in your wallet.", "The faucet could not send XLM right now. Try again in a minute.")}>{busy === "XLM" ? "Sending…" : balances && balances.xlm > 0n ? "You have test XLM" : "Get test XLM"}</button>
          {faucet && <button className="btn btn-ghost" disabled={busy !== null} onClick={() => get("USDC", () => fetch("/api/faucet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ wallet: address }) }), "500 test USDC is in your wallet.", "The faucet could not send USDC right now. Try again in a minute.")}>{busy === "USDC" ? "Sending…" : "Get 500 test USDC"}</button>}
        </div>
        {msg && <div className={`alert ${msg.ok ? "alert-ok" : "alert-bad"}`}>{msg.text}</div>}
      </section>
      {open && <ReceiveModal address={address} id={me?.name} onClose={() => setOpen(false)} />}
    </div>
  );
}
