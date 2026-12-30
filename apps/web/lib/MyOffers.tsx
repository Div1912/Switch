"use client";
// My offers, on Leave a pool: every offer this wallet signed that can still be found, where it stands, its link, and
// cancelling. Works for a Varial and a passkey wallet, whose signer the app shell has already set.
import { useCallback, useEffect, useState } from "react";
import deploy from "../../cli/testnet.json";
import { fmt, server } from "../../../sdk/positions";
import { SEAT_ERRORS, cancelOffer, depositsIn, offerHash, priceAt, readQuote, sellerHistory, type SellerSwap } from "../../../sdk/seat";
import { poolLabel, tokenName } from "./app-context";
import { offerLink } from "./Offer";
import { OFFERS_EVENT, forgetOffer, myOffers, type MyOffer } from "./offers";
import { varialSigner } from "./wallet";

const SEAT = deploy.seatSwap.contract, EXPLORER = "https://stellar.expert/explorer/testnet/tx/";
const num = (v: bigint) => Number(fmt(v, 7)).toLocaleString("en-US", { maximumFractionDigits: 2 });
/** Ledgers close about every 5 seconds. */
const left = (ledgers: number) => { const m = Math.round((ledgers * 5) / 60); return m < 60 ? `about ${Math.max(1, m)} min` : m < 2880 ? `about ${Math.round(m / 60)} hours` : `about ${Math.round(m / 1440)} days`; };

type Where = "open" | "short" | "taken" | "cancelled" | "closed" | "ended" | "unknown";
const BADGE: Record<Where, string> = { open: "Open", short: "Savings moved", taken: "Taken", cancelled: "Cancelled", closed: "Taken or cancelled", ended: "Ended", unknown: "Could not read" };
interface Item { o: MyOffer; where: Where; text: string; tx?: string }
interface View { items: Item[]; other: SellerSwap[]; everywhere: boolean }

async function read(wallet: string): Promise<View> {
  const [{ list, everywhere }, history, { sequence }] = await Promise.all([
    myOffers(wallet), sellerHistory(SEAT, wallet).catch(() => ({ swaps: [] as SellerSwap[], cancelled: new Set<string>() })), server().getLatestLedger(),
  ]);
  const swaps = [...history.swaps];
  const items = await Promise.all(list.map(async (o): Promise<Item> => {
    const { door, asset, amount, end } = o.offer, token = tokenName(asset);
    try {
      const q = await readQuote(SEAT, o.offer);
      const held = door.kind === "Blend" ? (await depositsIn(door.place, wallet)).find((d) => d.asset === asset && d.collateral === door.collateral)?.amount ?? 0n : amount;
      if (held < amount) return { o, where: "short", text: `You now hold ${num(held)} ${token} there, less than the offer, so nobody can take it.` };
      return { o, where: "open", text: `A buyer pays ${num(q.price)} ${token} now, and never less than ${num(priceAt(o.offer, q.value, end))}. Closes in ${left(end - q.ledger)}.` };
    } catch (e) {
      const why = (e as Error).message;
      if (why === SEAT_ERRORS[3]) {
        if (history.cancelled.has(offerHash(o.offer))) return { o, where: "cancelled", text: "You cancelled it. The link no longer works." };
        const i = swaps.findIndex((s) => s.place === door.place && s.value === amount);
        if (i < 0) return { o, where: "closed", text: "The link no longer works." };
        const [s] = swaps.splice(i, 1);
        return { o, where: "taken", text: `You were paid ${num(s.price)} ${token} on ${new Date(s.at).toLocaleString()}.`, tx: s.hash };
      }
      if (sequence > end) return { o, where: "ended", text: "Its time ran out. Nothing moved, and the savings are still yours unless you took them out." };
      return { o, where: "unknown", text: why.slice(0, 160) };
    }
  }));
  return { items, other: swaps, everywhere };
}

export function MyOffers({ wallet }: { wallet: string }) {
  const [view, setView] = useState<View | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState("");
  const load = useCallback(() => read(wallet).then((v) => { setView(v); setErr(""); }).catch((e) => setErr((e as Error).message.split("\n")[0])), [wallet]);
  useEffect(() => {
    void load();
    addEventListener(OFFERS_EVENT, load);
    return () => removeEventListener(OFFERS_EVENT, load);
  }, [load]);

  async function cancel(o: MyOffer) {
    setErr(""); setBusy(o.text);
    try {
      const r = await cancelOffer(SEAT, o.offer, varialSigner);
      if (r.status !== "confirmed") throw new Error(r.error ?? "It did not go through. The offer is still open.");
      await load();
    } catch (e) { setErr((e as Error).message.replace("simulation failed: ", "").split("\n")[0]); }
    setBusy("");
  }

  return (
    <section className="card" style={{ marginTop: 16 }}>
      <div className="card-head"><h2>My offers</h2><button className="btn btn-ghost btn-sm" onClick={load}>Refresh</button></div>
      {err && <div className="alert alert-bad">{err}</div>}
      {!view ? <div className="empty">Looking for your offers…</div> : (
        <>
          {!view.items.length && !view.other.length && <p style={{ margin: 0 }}>No offers yet. One you sign above shows up here with its link.</p>}
          {view.items.map(({ o, where, text, tx }) => (
            <div key={o.text} className="kvrow" style={{ alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
              <span style={{ flex: "1 1 260px" }}>
                <b>{num(o.offer.amount)} {tokenName(o.offer.asset)} in {poolLabel(o.offer.door.place)}</b> <span className={`badge ${where === "open" || where === "taken" ? "ok" : ""}`}>{BADGE[where]}</span>
                <br /><span className="muted" style={{ fontSize: 13 }}>{text} {tx && <a href={EXPLORER + tx} target="_blank" rel="noreferrer">See it on Stellar Expert</a>}</span>
              </span>
              <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                {(where === "open" || where === "short" || where === "unknown") && <>
                  <button className="btn btn-primary btn-sm" onClick={() => navigator.clipboard.writeText(offerLink(o.text)).then(() => setCopied(o.text)).catch(() => {})}>{copied === o.text ? "Copied" : "Copy link"}</button>
                  <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => cancel(o)}>{busy === o.text ? "Cancelling…" : "Cancel offer"}</button>
                </>}
                {(where === "taken" || where === "cancelled" || where === "closed" || where === "ended") && <button className="btn btn-ghost btn-sm" onClick={() => forgetOffer(wallet, o.text)}>Remove from list</button>}
              </span>
            </div>
          ))}
          {view.other.map((s) => (
            <div key={s.hash} className="kvrow"><span><b>{num(s.value)} from {poolLabel(s.place)}</b> <span className="badge ok">Taken</span><br /><span className="muted" style={{ fontSize: 13 }}>You were paid {num(s.price)} on {new Date(s.at).toLocaleString()}. Its link is not saved here. <a href={EXPLORER + s.hash} target="_blank" rel="noreferrer">See it on Stellar Expert</a></span></span></div>
          ))}
          <p className="muted" style={{ margin: "12px 0 0", fontSize: 13 }}>
            {view.everywhere ? "Your offers are saved with your wallet, so they show in any browser where you sign in here." : "Your offers are saved in this browser only. One you sign in another browser shows only there."}{" "}
            An open offer is not on the chain until someone takes it, so one that was signed elsewhere and never saved cannot be found. If you lost one, take your savings out or let it end, and it can no longer be taken.
          </p>
        </>
      )}
    </section>
  );
}
