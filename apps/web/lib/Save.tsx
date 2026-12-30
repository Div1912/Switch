"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import deploy from "../../cli/testnet.json";
import { parseUnits } from "../../../sdk/positions";
import { checkPlan, openOffers, planSave, saveWith, type OpenOffer } from "../../../sdk/save";
import { POOLS, TOKENS, num, say } from "./Offer";
import { connect, varialSigner } from "./wallet";

// Save, and pay less: an ordinary deposit that first takes the offers of savers who are leaving (sdk/save.ts). The
// offers come from the list in the SaveDesk contract on Stellar Testnet. With none, it is a plain deposit.
type Spot = { pool: string; asset: string; offers: OpenOffer[] };
const SPOTS = Object.keys(POOLS).flatMap((pool) => [deploy.assets.USDC, deploy.assets.XLM].map((asset) => ({ pool, asset })));
const off = (x: OpenOffer) => { const v = x.signed.offer.amount; return `${(Number(((v - x.price) * 10_000n) / v) / 100).toFixed(2)}%`; };

export function Save({ inApp = false }: { inApp?: boolean }) {
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [pick, setPick] = useState(0);
  const [amount, setAmount] = useState("");
  const [state, setState] = useState("");
  const [note, setNote] = useState("");
  const [done, setDone] = useState<{ text: string; explorer: string } | null>(null);

  const load = useCallback(async () => {
    const all = await Promise.all(SPOTS.map(async (s) => ({ ...s, offers: await openOffers(deploy, s.pool, s.asset) })));
    setSpots(all);
    return all;
  }, []);
  useEffect(() => {
    load().then((all) => setPick(Math.max(0, all.findIndex((s) => s.offers.length > 0)))).catch((e) => { setSpots(SPOTS.map((s) => ({ ...s, offers: [] }))); setNote(`Could not read the offers just now: ${say(e)}`); });
  }, [load]);

  const spot = spots?.[pick], token = spot ? TOKENS[spot.asset] : "";
  const units = parseUnits(amount, 7);
  const plan = spot && units !== null && units > 0n ? planSave(spot.offers, units) : null;
  const onSale = spots?.flatMap((s, i) => s.offers.map((x) => ({ x, s, i }))) ?? [];

  const save = async () => {
    if (!spot || !plan) return;
    setNote(""); setDone(null);
    try {
      setState("Waiting for your wallet…");
      const w = await connect();
      if ("error" in w) throw new Error(w.error);
      setState("Checking the offers…");
      const ready = await checkPlan(deploy, w.address, spot.pool, spot.asset, planSave(spot.offers, plan.amount, w.address));
      if (ready.paid > plan.paid) {
        // An offer went away, so this costs more than the screen said. Show the new numbers and let the person decide.
        setSpots((v) => v!.map((s, i) => (i === pick ? { ...s, offers: ready.take } : s)));
        setNote("An offer is gone, so the numbers changed. Look again, then press Save."); setState(""); return;
      }
      setState("Saving…");
      const r = await saveWith(deploy, w.address, spot.pool, spot.asset, ready, varialSigner);
      if (r.status !== "confirmed") throw new Error(r.error ?? "It did not go through. Nothing changed.");
      setDone({ text: `Saved ${num(ready.amount)} ${token} for ${num(ready.paid)} or a little less.`, explorer: r.explorer });
      setAmount(""); void load().catch(() => {});
    } catch (e) { setNote(say(e)); }
    setState("");
  };

  return (
    <>
      {!inApp && <div>
        <h1 style={{ margin: "0 0 6px" }}>Save, and pay less</h1>
        <p className="muted" style={{ margin: 0 }}>Some savers want to leave now, for a small discount. Save as usual and you take their place first. The rest goes into the pool.</p>
      </div>}
      <section className="card">
        <div className="card-head"><h2>Savings on sale</h2><span className="badge">Stellar Testnet</span></div>
        {!spots && <p className="muted" style={{ margin: 0 }}>Reading the list from the contract…</p>}
        {spots && !onSale.length && <p style={{ margin: 0 }}>Nobody is leaving right now, so a deposit costs what it always costs. <Link href="/try">Watch how it works</Link> or <Link href="/offer">make an offer</Link>.</p>}
        {onSale.length > 0 && (
          <table className="cmp wide">
            <thead><tr><th>You get</th><th>You pay now</th><th>Less</th><th></th></tr></thead>
            <tbody>{onSale.map(({ x, s, i }) => {
              const o = x.signed.offer;
              return <tr key={`${o.seller}${o.id}`}><td>{num(o.amount)} {TOKENS[s.asset]} in {POOLS[s.pool]}</td><td>{num(x.price)} {TOKENS[s.asset]}</td><td>{off(x)}</td>
                <td><button className="btn btn-ghost btn-sm" onClick={() => { setPick(i); setAmount(String(Number(o.amount) / 1e7)); }}>Pick</button></td></tr>;
            })}</tbody>
          </table>
        )}
      </section>
      {spots && spot && (
        <section className="card" style={{ display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0 }}>Your deposit</h2>
          <label style={{ display: "grid", gap: 6 }}>Where
            <select value={pick} onChange={(e) => setPick(Number(e.target.value))}>
              {spots.map((s, i) => <option key={s.pool + s.asset} value={i}>{TOKENS[s.asset]} in {POOLS[s.pool]}{s.offers.length ? `, ${s.offers.length} on sale` : ""}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: 6 }}>How much
            <input className="num" inputMode="decimal" placeholder={`100 ${token}`} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          {plan && (
            <table className="cmp wide"><tbody>
              <tr><td>You will have saved</td><td>{num(plan.amount)} {token}</td></tr>
              <tr><td>You pay at most</td><td><b>{num(plan.paid)} {token}</b>{plan.gain > 0n ? `, ${num(plan.gain)} less` : ""}</td></tr>
              <tr><td>From savers who are leaving</td><td>{num(plan.fromOffers)} {token}</td></tr>
              <tr><td>Into the pool as usual</td><td>{num(plan.rest)} {token}</td></tr>
            </tbody></table>
          )}
          <button className="btn btn-primary" style={{ justifySelf: "start" }} disabled={!plan || !!state} onClick={save}>{state || (plan ? `Save ${num(plan.amount)} ${token}` : "Save")}</button>
          {note && <p style={{ margin: 0 }}>{note}</p>}
          {done && <p style={{ margin: 0 }}><b>{done.text}</b> <a href={done.explorer} target="_blank" rel="noreferrer">See it on Stellar Expert</a>.</p>}
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>One signature in Varial, test money only. The pool may be short of cash, so you may have to wait before you can withdraw, or leave the same way.</p>
        </section>
      )}
    </>
  );
}
