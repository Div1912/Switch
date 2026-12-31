"use client";
// The other half of an open offer (contracts/way-out, Stellar Testnet): a borrower opens the link, sees what each way of
// taking the savers out costs, gives and does to their loan, and signs once. Several links can be taken together.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import deploy from "../../cli/testnet.json";
import { fmt, getPosition, getReserve, read } from "../../../sdk/positions";
import { readMarket, readRisk, tokenBalance } from "../../../sdk/credit";
import { setContractWallet } from "../../../sdk/tx";
import { cancelOpenOffer, decodeOpenOffers, healthAfter, readOpenPrice, takeOpenOffers, waysToTake, type How, type SignedOpenOffer, type Ways } from "../../../sdk/way-out";
import { poolLabel, POOL_A, POOL_B, tokenName, USDC, XLM } from "./app-context";
import { connect, varialSigner } from "./wallet";
import { loadSession, passkeyWallet } from "./passkey";
import { hfText } from "./ui";

const W = deploy.wayOut;
const num = (v: bigint) => Number(fmt(v, 7)).toLocaleString("en-US", { maximumFractionDigits: 2 });
const say = (e: unknown) => ((e as Error)?.message ?? String(e)).replace("simulation failed: ", "").split("\n")[0].slice(0, 200);
const sum = (list: bigint[]) => list.reduce((a, b) => a + b, 0n);
/** Only offers on the pools and tokens this app knows are shown, all from one pool. An unknown contract could be a trap. */
function readLink(text: string): SignedOpenOffer[] {
  const list = decodeOpenOffers(W, text), [first] = list;
  const known = ({ offer: { door, asset } }: SignedOpenOffer) => door.kind === "Blend" && [POOL_A, POOL_B].includes(door.place) && [XLM, USDC].includes(asset);
  if (!list.every(known)) throw new Error("This offer is on a pool SWITCH does not know, so it is not shown.");
  if (list.some(({ offer: o }) => o.door.place !== first.offer.door.place || o.asset !== first.offer.asset)) throw new Error("These offers are in different pools or tokens. Take them one by one.");
  return list;
}

type Health = Partial<Record<"Repay" | "Move", string>>;
/** The loan's safety before and after paying back or moving, in words. Left out when a price is missing. */
async function healthOfWays(address: string, from: string, to: string, asset: string, ways: Ways): Promise<Health> {
  const here = await readRisk(from, address);
  if (here.unpriced.length) return {};
  const out: Health = {};
  if (ways.repay) {
    const h = healthAfter({ lines: here.lines, asset, how: { kind: "Repay", pool: from, amount: ways.repay } });
    out.Repay = `Loan safety: ${hfText(h.before.hf)} now, ${hfText(h.after.hf)} after.`;
  }
  if (ways.move) {
    const [there, market] = await Promise.all([readRisk(to, address), readMarket(to, ways.move.collateral, asset)]);
    if (!there.unpriced.length && market.usable) {
      const h = healthAfter({ lines: here.lines, asset, how: { kind: "Move", move: ways.move }, there: { lines: there.lines, market } });
      out.Move = `Loan safety: ${hfText(h.before.hf)} now, ${hfText(h.there!.hf)} in ${poolLabel(to)} after.`;
    }
  }
  return out;
}

export function TakeTogether({ text }: { text: string }) {
  const [offers, setOffers] = useState<SignedOpenOffer[]>([]);
  const [prices, setPrices] = useState<bigint[] | null>(null);
  const [me, setMe] = useState<{ address: string; ways: Ways; health: Health } | null>(null);
  const [more, setMore] = useState("");
  const [state, setState] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ text: string; explorer: string } | null>(null);

  const price = useCallback(async (list: SignedOpenOffer[]) => {
    try { setPrices(await Promise.all(list.map((s) => readOpenPrice(W.contract, s.offer)))); setErr(""); } catch (e) { setPrices(null); setErr(say(e)); }
  }, []);
  useEffect(() => {
    setOffers([]); setPrices(null); setMe(null); setErr(""); setDone(null);
    try {
      const list = readLink(text);
      setOffers(list); void price(list);
      const id = setInterval(() => void price(list), 15_000);
      return () => clearInterval(id);
    } catch (e) { setErr(say(e)); }
  }, [text, price]);

  const first = offers[0]?.offer, exits = sum(offers.map((s) => s.offer.amount));
  const from = first?.door.place ?? "", to = from === POOL_A ? POOL_B : POOL_A, token = first ? tokenName(first.asset) : "";
  const gain = prices ? exits - sum(prices) : 0n;

  const wallet = async () => {
    const passkey = loadSession();
    if (passkey) { setContractWallet(passkeyWallet(passkey)); return passkey.contractId; }
    const w = await connect();
    if ("error" in w) throw new Error(w.error);
    return w.address;
  };
  const waysOf = async (address: string): Promise<Ways> => {
    const [position, reserve, balance, config] = await Promise.all([
      getPosition(from, address), getReserve(from, first.asset), tokenBalance(first.asset, address), read<{ status: number }>(from, "get_config"),
    ]);
    const loan = { debt: position.lines.find((l) => l.asset === first.asset)?.debt ?? 0n, collateral: position.lines.filter((l) => l.collateral > 0n).map((l) => ({ asset: l.asset, amount: l.collateral })) };
    return waysToTake({ exits, asset: first.asset, from, to, reserve, loan, balance, frozen: Number(config.value.status) > 3 });
  };
  const act = async (label: string, fn: () => Promise<void>) => { setErr(""); setState(label); try { await fn(); } catch (e) { setErr(say(e)); } setState(""); };
  const look = () => act("Reading your loan…", async () => {
    const address = await wallet();
    if (offers.some((s) => s.offer.seller === address)) throw new Error("You signed this way out yourself. Somebody else has to take it. You can cancel it.");
    const ways = await waysOf(address);
    setMe({ address, ways, health: await healthOfWays(address, from, to, first.asset, ways).catch(() => ({})) });
  });
  const take = (kind: How["kind"]) => act("Waiting for your signature…", async () => {
    const ways = await waysOf(me!.address); // interest and cash move, so read once more
    const how: How | null = kind === "Move" ? ways.move ? { kind, move: ways.move } : null : kind === "Repay" ? ways.repay ? { kind, pool: from, amount: ways.repay } : null : ways.save ? { kind } : null;
    if (!how) { setMe({ ...me!, ways }); throw new Error("Your loan or your balance changed. Look again."); }
    const r = await takeOpenOffers(W.contract, offers, me!.address, how, gain, varialSigner);
    if (r.status !== "confirmed") throw new Error(r.error ?? "It did not go through. Nothing changed.");
    setDone({ text: `Done. ${offers.length === 1 ? "The saver is" : `${offers.length} savers are`} out${kind === "Move" ? `, and your loan is in ${poolLabel(to)}` : kind === "Repay" ? ", and your loan is smaller" : ", and the savings are yours"}.`, explorer: r.explorer });
  });
  const cancel = () => act("Cancelling…", async () => {
    if ((await wallet()) !== first.seller) throw new Error("Only the wallet that signed this offer can cancel it.");
    const r = await cancelOpenOffer(W.contract, first, varialSigner);
    if (r.status !== "confirmed") throw new Error(r.error ?? "It did not go through. The offer is still open.");
    setDone({ text: "Cancelled. This link no longer works.", explorer: r.explorer });
  });
  const add = () => act("Reading the link…", async () => {
    const joined = [...text.split("."), ...(more.split("#").pop() ?? "").split(".")].filter(Boolean).join(".");
    readLink(joined); setMore(""); window.location.hash = joined;
  });

  const choices: { kind: How["kind"]; title: string; sub: string; why?: string }[] = me ? [
    { kind: "Repay", title: "Pay back part of my loan", why: me.ways.why.repay, sub: me.ways.repay ? `You pay ${num(me.ways.repay)} ${token}${gain > 0n ? ` and get ${num(gain)} back at once` : ""}. You owe ${num(me.ways.repay)} less. ${me.health.Repay ?? ""}` : "" },
    { kind: "Move", title: `Move my loan to ${poolLabel(to)}`, why: me.ways.why.move, sub: `${poolLabel(to)} lends you what you owe in ${poolLabel(from)}. You bring no ${token}, and you owe the same there.${gain > 0n ? ` You get ${num(gain)} at once.` : ""} ${me.health.Move ?? ""}` },
    { kind: "Save", title: "Take their place as a saver", why: me.ways.why.save, sub: `You pay ${num(exits - gain)} ${token}, and ${num(exits)} of savings here are yours. You may have to wait before you can withdraw. No loan is needed, and none changes.` },
  ] : [];

  return (
    <section className="card" style={{ display: "grid", gap: 14 }}>
      <div>
        <h2 style={{ margin: "0 0 6px" }}>{first ? `${offers.length === 1 ? "A saver wants" : `${offers.length} savers want`} to leave ${poolLabel(from)}` : "Let a saver out"}</h2>
        <p className="muted" style={{ margin: 0 }}>Do you have a loan there? What you pay back can go straight to {offers.length > 1 ? "them" : "this saver"}, and you keep the discount.</p>
      </div>
      {err && <p style={{ margin: 0 }} role="alert">{err}</p>}
      {done ? <p style={{ margin: 0 }}><b>{done.text}</b> <a href={done.explorer} target="_blank" rel="noreferrer">See it on Stellar Expert</a>.</p> : first && (
        <>
          <table className="cmp wide"><tbody>
            {offers.map(({ offer: o }, i) => (
              <tr key={`${o.seller}${o.id}`}><td className="mono">{o.seller.slice(0, 6)}…{o.seller.slice(-4)}</td><td>{num(o.amount)} {token}{prices ? `, takes ${num(prices[i])} now` : ""}. Gives up {o.maxDiscountBps / 100}% at most</td></tr>
            ))}
            <tr><td>You gain</td><td>{!prices ? "not open now" : gain > 0n ? `${num(gain)} ${token} now. It grows up to what each saver signed, and ends when the pool has cash again` : "nothing right now. Either the pool can pay them, or the contract has not been told that it is dry"}</td></tr>
          </tbody></table>
          {!me && <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <button className="btn btn-primary" disabled={!!state || !prices} onClick={look}>{state || "See what I can do"}</button>
            {offers.length === 1 && <button className="btn btn-ghost btn-sm" disabled={!!state} onClick={cancel}>I signed this, cancel it</button>}
          </div>}
          {choices.map((c) => (
            <div key={c.kind} className="kvrow" style={{ alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ flex: "1 1 260px" }}><b>{c.title}</b>{c.kind === "Repay" && !c.why && <span className="badge ok" style={{ marginLeft: 8 }}>Simplest</span>}<br /><span className="muted" style={{ fontSize: 13 }}>{c.why ?? c.sub}</span></span>
              <button className="btn btn-primary btn-sm" aria-label={c.title} disabled={!!c.why || !!state || !prices} onClick={() => take(c.kind)}>{c.kind === "Move" ? "Move" : c.kind === "Repay" ? "Pay back" : "Take it"}</button>
            </div>
          ))}
          {me && state && <p className="muted" style={{ margin: 0 }} aria-live="polite">{state}</p>}
          <label className="field" style={{ margin: 0 }}><span className="field-l">Have another offer link? Take them together</span>
            <span className="field-in"><input placeholder="Paste the link" value={more} onChange={(e) => setMore(e.target.value)} /><button type="button" className="chip" disabled={!more || !!state} onClick={add}>Add</button></span>
          </label>
        </>
      )}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>All of it happens in one transaction, or none of it. Only want to pay back? <Link href="/app/repay">Pay back in the app</Link> takes waiting savers along. <a href="/together">Sign your own way out</a></p>
    </section>
  );
}
