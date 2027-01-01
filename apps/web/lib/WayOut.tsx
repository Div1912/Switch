"use client";
// The way out in the app: sign one right after saving (SignWayOut), see where each one stands (MyWayOut), the savings
// card on Home (SavingsCard) and the public list anyone can read (PublicOuts). Reads are in way-out-data.ts.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cancelOpenOffer, encodeOpenOffers, markOffers, type SignedOpenOffer } from "../../../sdk/way-out";
import type { Deposit } from "../../../sdk/seat";
import { POOLS, USDC, poolLabel, tokenName } from "./app-context";
import { OFFERS_EVENT, forgetOut } from "./offers";
import { Row, Skel } from "./ui";
import { varialSigner, walletName } from "./wallet";
import { BOARD, OUT, TX, outFor, outLink, poolOuts, putOnList, readMyOuts, say, savingsOf, signOut, tellPools, type MyOut, type MyOuts, type PoolOuts } from "./way-out-data";
import { GIVE_UP, GROWS, OPEN_FOR, isLive, leastPrice, money, saversWord, waiting } from "./way-out-state";

const placeOf = (d: Pick<Deposit, "pool" | "asset" | "collateral">) => `${d.pool}${d.asset}${d.collateral}`;
/** Where a deposit is taken out of the pool the plain way. */
const takeOutHref = (pool: string) => `/app/save?pool=${pool === POOLS[1].id ? "B" : "A"}&out=1`;

/** The ways out this wallet signed. With `ask` off it never opens the wallet. */
export function useMyOuts(wallet: string, ask = true, again?: unknown) {
  const [mine, setMine] = useState<MyOuts | null>(null), [err, setErr] = useState("");
  const turn = useRef(0);
  const load = useCallback(async () => {
    const now = ++turn.current;
    try { const m = await readMyOuts(wallet, ask); if (now === turn.current) { setMine(m); setErr(""); }
      // The pool is dry and the contract does not know yet: the app tells it, and reads once more.
      if (m.outs.some((x) => x.state.kind === "unmarked" && x.listed) && (await tellPools()) && now === turn.current) { const again = await readMyOuts(wallet, ask); if (now === turn.current) setMine(again); }
    } catch (e) { if (now === turn.current) setErr(say(e)); }
  }, [wallet, ask]);
  useEffect(() => {
    void load();
    const id = setInterval(load, 30_000);
    addEventListener(OFFERS_EVENT, load);
    return () => { turn.current++; clearInterval(id); removeEventListener(OFFERS_EVENT, load); };
  }, [load, again]);
  return { mine, err, load };
}

function Choice({ label, options, value, onPick, disabled }: { label: string; options: [string, number][]; value: number; onPick: (v: number) => void; disabled: boolean }) {
  return (
    <div className="row" style={{ gap: 8, flexWrap: "wrap" }} role="group" aria-label={label}><span>{label}</span>
      {options.map(([name, v]) => <button key={v} type="button" className={`btn btn-sm ${v === value ? "btn-primary" : "btn-ghost"}`} aria-pressed={v === value} disabled={disabled} onClick={() => onPick(v)}>{name}</button>)}
    </div>
  );
}

/** Saved, signed, on the list. `deposit` can be left out right after saving: then the whole deposit is read again. */
export function SignWayOut({ wallet, pool, deposit, justSaved, onSkip, onDone }: {
  wallet: string; pool: string; deposit?: Deposit; justSaved?: boolean; onSkip?: () => void; onDone?: () => void;
}) {
  const [found, setFound] = useState<Deposit | null>(null), d = deposit ?? found;
  const [bps, setBps] = useState(200), [rise, setRise] = useState(GROWS[1][1]), [open, setOpen] = useState(OPEN_FOR[2][1]);
  const [signed, setSigned] = useState<SignedOpenOffer | null>(null);
  const [listed, setListed] = useState<string | null>(null); // the transaction that put it on the list
  const [busy, setBusy] = useState<"" | "sign" | "post">(""), [err, setErr] = useState(""), [noDeposit, setNoDeposit] = useState(false);

  const read = useCallback(async () => {
    if (deposit) return deposit;
    const now = (await savingsOf(wallet)).find((x) => x.pool === pool && !x.collateral) ?? null;
    setFound(now); setNoDeposit(!now);
    return now;
  }, [deposit, wallet, pool]);
  useEffect(() => { read().catch((e) => setErr(say(e))); }, [read]);

  async function post(s: SignedOpenOffer) {
    if (!BOARD) { onDone?.(); return; }
    setBusy("post"); setErr("");
    try { setListed(await putOnList(s)); onDone?.(); } catch (e) { setErr(say(e)); }
    setBusy("");
  }
  async function sign() {
    setBusy("sign"); setErr("");
    try {
      const now = await read(); // interest keeps arriving, so the amount is read once more
      if (!now) throw new Error(`You have no savings in ${poolLabel(pool)} yet.`);
      const s = await signOut(wallet, now, { bps, rise, open });
      setSigned(s); setBusy("");
      await post(s);
    } catch (e) { setErr(say(e)); setBusy(""); }
  }

  const amount = signed?.offer.amount ?? d?.amount ?? 0n, token = tokenName(USDC);
  const steps: [string, "done" | "now" | "fail" | ""][] = [
    [justSaved ? "Saved" : "Savings in the pool", d ? "done" : ""],
    [signed ? "Way out signed" : "Sign your way out", signed ? "done" : busy === "sign" ? "now" : ""],
    [listed ? "On the public list" : signed && err ? "Not on the public list yet" : "Put it on the public list", listed ? "done" : busy === "post" ? "now" : signed && err ? "fail" : ""],
  ];
  return (
    <section id="sign" aria-label="Sign your way out" style={{ display: "grid", gap: 14, marginTop: 18 }}>
      <div>
        <h2 style={{ margin: "0 0 6px" }}>Sign your way out</h2>
        <p className="muted" style={{ margin: 0 }}>One day {poolLabel(pool)} may have no cash for you. Sign now, and a borrower who pays back or a new saver can let you out then, even while you are away. It gives up nothing while the pool can pay you.</p>
      </div>
      <ul className="status">{steps.map(([t, s]) => <li key={t} className={s}><span className="s" />{t}</li>)}</ul>
      {!signed && (
        <>
          <Choice label="Most I give up" options={GIVE_UP} value={bps} onPick={setBps} disabled={!!busy} />
          <Choice label="Reached after" options={GROWS} value={rise} onPick={setRise} disabled={!!busy} />
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>Pools often run dry for an hour or less, so a short time gives others a reason to come sooner. It also makes it cheaper to empty a pool on purpose for the discount. You never give up more than you picked.</p>
          <Choice label="Open for" options={OPEN_FOR} value={open} onPick={setOpen} disabled={!!busy} />
          {d ? <p style={{ margin: 0 }}>You get back between {money(leastPrice({ amount, maxDiscountBps: bps }))} and {money(amount)} {token}. That is your whole deposit in {poolLabel(pool)}. Signing itself sends nothing.</p>
            : noDeposit ? <p style={{ margin: 0 }}>You have no savings in {poolLabel(pool)} yet. If you just saved, give it a few seconds.</p> : !err && <p className="muted" style={{ margin: 0 }}>Reading your deposit…</p>}
          {d?.collateral && <p className="muted" style={{ margin: 0, fontSize: 13 }}>This USDC also backs your loan there, so it can leave only while the loan stays healthy without it.</p>}
        </>
      )}
      {err && <div className="alert alert-bad" style={{ margin: 0 }} role="alert">{signed ? `Your way out is signed and kept, but it is not on the public list: ${err}` : err}</div>}
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {!signed && d && <button type="button" className="btn btn-primary" disabled={!!busy} onClick={sign}>{busy ? `Waiting for your ${walletName(wallet)}…` : `Sign with ${walletName(wallet)}`}</button>}
        {!signed && !d && (noDeposit || err) && <button type="button" className="btn btn-ghost" onClick={() => { setErr(""); read().catch((e) => setErr(say(e))); }}>Look again</button>}
        {!signed && onSkip && <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={onSkip}>Skip for now</button>}
        {signed && !listed && BOARD && <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => post(signed)}>{busy ? "Putting it on the list…" : "Try the list again"}</button>}
      </div>
      {signed && !BOARD && <p style={{ margin: 0 }}>Signed and kept. The public list is not set up yet, so share it with its link from <Link href="/app/leave">Way out</Link>.</p>}
      {listed && (
        <div className="alert alert-ok" style={{ margin: 0 }}>
          Your way out is ready. It still needs a borrower or a new saver who acts, so it is no promise of a date. <a href={listed} target="_blank" rel="noreferrer">See it on Stellar Expert</a>{justSaved && <> · <Link href="/app/leave">See my way out</Link></>}
        </div>
      )}
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>{BOARD ? "Your wallet asks twice: once to sign, once to put it on the list. " : ""}You can cancel it any time. The list keeps one way out per pool for you, so a new one takes the place of the last.</p>
    </section>
  );
}

/** "My way out" on top of Way out: every signed offer with its state in words and what can be done about it. */
export function MyWayOut({ wallet }: { wallet: string }) {
  const { mine, err: readErr, load } = useMyOuts(wallet);
  const [signing, setSigning] = useState<string | null>(null); // the deposit being signed for
  const [busy, setBusy] = useState(""), [err, setErr] = useState(""), [note, setNote] = useState(""), [copied, setCopied] = useState("");
  const act = async (name: string, done: string, fn: () => Promise<void>) => {
    setErr(""); setNote(""); setBusy(name);
    try { await fn(); setNote(done); await load(); } catch (e) { setErr(say(e)); }
    setBusy("");
  };
  const sure = (r: { status: string; error?: string }) => { if (r.status !== "confirmed") throw new Error(r.error ?? "It did not go through. Nothing changed."); };
  const mark = (x: MyOut) => act(`mark${x.text}`, "The contract knows now. From here the discount grows, up to the most you signed.", async () => {
    if (!wallet.startsWith("C")) return sure(await markOffers(OUT.contract, [x.signed.offer], wallet, varialSigner));
    if (!(await tellPools())) throw new Error("Could not tell the contract right now. Try again in a minute."); // the app's keeper pays for a passkey wallet
  });
  const cancel = (x: MyOut) => act(`cancel${x.text}`, "Cancelled. Nobody can take it any more.", async () => { sure(await cancelOpenOffer(OUT.contract, x.signed.offer, varialSigner)); setSigning(null); });
  const list = (x: MyOut) => act(`list${x.text}`, "It is on the public list now.", async () => { await putOnList(x.signed); });
  const copy = (x: MyOut) => navigator.clipboard.writeText(`${window.location.origin}${outLink([x.signed])}`).then(() => setCopied(x.text)).catch(() => {});

  const open = mine?.savings.filter((d) => !outFor(mine, d)) ?? [];
  const now = mine?.savings.find((d) => placeOf(d) === signing);
  const refs = useRef<HTMLDivElement>(null);
  useEffect(() => { if (signing) refs.current?.scrollIntoView({ block: "nearest" }); }, [signing]);
  return (
    <section className="card" style={{ marginBottom: 16 }}>
      <div className="card-head"><h2>My way out</h2><button type="button" className="btn btn-ghost btn-sm" onClick={load}>Refresh</button></div>
      {(err || readErr) && <div className="alert alert-bad" role="alert">{err || readErr}</div>}
      {note && <div className="alert alert-ok" role="status">{note}</div>}
      {!mine ? !readErr && <div className="empty">Looking for your savings and your way out…</div> : (
        <>
          {!mine.savings.length && !mine.outs.length && (
            <div className="empty-box"><p>You have no savings in Pool A or Pool B yet. Save first, and sign your way out in the same sitting.</p><Link href="/app/save" className="btn btn-primary btn-sm">Save</Link></div>
          )}
          {mine.outs.map((x) => {
            const { offer: o } = x.signed, { kind, badge, good, text } = x.state, over = kind === "taken" || kind === "cancelled" || kind === "closed" || kind === "ended";
            return (
              <div key={x.text} className="kvrow" style={{ alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <span style={{ flex: "1 1 260px", minWidth: 0 }}>
                  <b>{money(o.amount)} {tokenName(o.asset)} in {poolLabel(o.door.place)}</b> <span className={`badge ${good ? "ok" : ""}`}>{badge}</span>
                  <br /><span style={{ fontSize: 13 }}>{text}{isLive(kind) && x.listed === true && " On the public list."}{isLive(kind) && x.listed === false && " Not on the public list, so only people with its link find it."} {x.tx && <a href={TX + x.tx} target="_blank" rel="noreferrer">See it on Stellar Expert</a>}</span>
                </span>
                <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  {kind === "ready" && <Link href={takeOutHref(o.door.place)} className="btn btn-primary btn-sm">Take my money out</Link>}
                  {kind === "unmarked" && <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => mark(x)}>{busy === `mark${x.text}` ? "Telling the contract…" : "Tell the contract the pool is dry"}</button>}
                  {isLive(kind) && x.listed === false && <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => list(x)}>{busy === `list${x.text}` ? "Putting it on the list…" : "Put it on the public list"}</button>}
                  {isLive(kind) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(x)}>{copied === x.text ? "Copied" : "Copy link"}</button>}
                  {(isLive(kind) || kind === "short" || kind === "unknown") && <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => cancel(x)}>{busy === `cancel${x.text}` ? "Cancelling…" : "Cancel"}</button>}
                  {over && <button type="button" className="btn btn-ghost btn-sm" onClick={() => forgetOut(wallet, x.text)}>Remove from list</button>}
                </span>
              </div>
            );
          })}
          {open.map((d) => {
            const some = mine.outs.some((x) => isLive(x.state.kind) && x.signed.offer.door.place === d.pool);
            return (
              <div key={placeOf(d)} className="kvrow" style={{ alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <span style={{ flex: "1 1 260px" }}><b>{money(d.amount)} {tokenName(d.asset)} in {poolLabel(d.pool)}</b> <span className="badge">{some ? "Only partly covered" : "No way out yet"}</span>
                  <br /><span style={{ fontSize: 13 }}>{poolLabel(d.pool)} can pay out {money(mine.cash[d.pool] ?? 0n)} USDC right now. {some ? "Sign a new one for all of it. The old one stays valid until you cancel it." : "Sign one now, and it is ready if that runs out."}</span></span>
                {signing !== placeOf(d) && <button type="button" className="btn btn-primary btn-sm" onClick={() => setSigning(placeOf(d))}>{some ? "Sign a new one" : "Sign my way out"}</button>}
              </div>
            );
          })}
          <div ref={refs}>{signing && now && <SignWayOut key={signing} wallet={wallet} pool={now.pool} deposit={now} onSkip={() => setSigning(null)} onDone={load} />}</div>
          {!!mine.outs.length && <p className="muted" style={{ margin: "12px 0 0", fontSize: 13 }}>
            A way out needs a borrower or a new saver who acts. It cannot make a pool pay, and it does not cure bad debt. {mine.everywhere ? "Your signed ones are saved with your wallet, so they show in any browser where you sign in here." : "Your signed ones are kept in this browser, and those on the public list show everywhere."}
          </p>}
        </>
      )}
    </section>
  );
}

/** The one card on top of Home. */
export function SavingsCard({ wallet, again }: { wallet: string; again?: unknown }) {
  const { mine, err } = useMyOuts(wallet, false, again);
  const total = mine?.savings.reduce((s, d) => s + d.amount, 0n) ?? 0n;
  const bare = mine?.savings.filter((d) => !outFor(mine, d)) ?? [], none = !!mine && !mine.savings.length;
  const dry = mine?.savings.filter((d) => (mine.cash[d.pool] ?? 0n) < d.amount) ?? [];
  const unseen = !!mine && !bare.length && mine.savings.some((d) => outFor(mine, d)?.listed === false);
  const [label, href] = none ? ["Save", "/app/save"] : bare.length ? ["Sign my way out", "/app/leave"] : ["See my way out", "/app/leave"];
  return (
    <section className="card">
      <div className="card-head"><h2>Your savings</h2>{mine && !none && <span className={`badge ${bare.length || unseen ? "" : "ok"}`}>{bare.length ? "Way out not ready" : unseen ? "Way out not on the list" : "Way out ready"}</span>}</div>
      {!mine ? err ? <p className="muted" style={{ margin: "0 0 14px" }}>Could not read your savings: {err}</p> : <Skel w="55%" h={48} r={12} /> : (
        <>
          <div className="num" style={{ fontSize: "clamp(34px, 9vw, 46px)", fontWeight: 300, letterSpacing: "-0.05em", lineHeight: 1.1, margin: "0 0 10px" }}>{money(total)} <small style={{ fontSize: 18, letterSpacing: 0 }}>USDC</small></div>
          <p style={{ margin: "0 0 14px" }}>{none ? "Put USDC in a pool, earn what borrowers pay, and sign your way out in the same sitting."
            : dry.length ? `${[...new Set(dry.map((d) => poolLabel(d.pool)))].join(" and ")} cannot pay you in full right now. ${bare.length ? "Sign your way out, so that a borrower who pays back or a new saver can let you out." : "Your way out is signed, so a borrower who pays back or a new saver can let you out."}`
            : bare.length ? "The pool can pay you today. Sign your way out now, so it is ready if that changes." : unseen ? "Your way out is signed, but not on the public list, so borrowers cannot find it yet." : "The pool can pay you today, and your way out is signed for the day it cannot."}</p>
          {(none ? [...POOLS] : POOLS.filter((p) => mine.savings.some((d) => d.pool === p.id))).map((p) => {
            const here = mine.savings.filter((d) => d.pool === p.id).reduce((s, d) => s + d.amount, 0n);
            return <div key={p.id}>{here > 0n && <Row k={`Yours in ${p.label}`} v={`${money(here)} USDC`} strong />}<Row k={`${p.label} can pay out now`} v={`${money(mine.cash[p.id] ?? 0n)} USDC`} /></div>;
          })}
        </>
      )}
      <Link href={mine ? href : "/app/save"} className="btn btn-primary" style={{ marginTop: 14 }}>{mine ? label : "Save"}</Link>
    </section>
  );
}

/** Ways out on the public list of both pools. Needs no wallet. Each one opens the same screen as a shared link. */
export function PublicOuts() {
  const [pools, setPools] = useState<Record<string, PoolOuts | null>>({}), [err, setErr] = useState("");
  useEffect(() => {
    if (!BOARD) return;
    let live = true;
    void tellPools().then((changed) => { if (changed && live) void load(); });
    const load = () => Promise.all(POOLS.map(async (p) => [p.id, await poolOuts(p.id)] as const)).then((all) => { if (live) { setPools(Object.fromEntries(all)); setErr(""); } }).catch((e) => live && setErr(say(e)));
    void load();
    const id = setInterval(load, 30_000);
    return () => { live = false; clearInterval(id); };
  }, []);
  return (
    <section className="card">
      <div className="card-head"><h2>Ways out on the public list</h2><span className="badge ok">{BOARD ? "Live" : "Testnet"}</span></div>
      <p className="muted" style={{ margin: "0 0 12px" }}>Savers who signed their way out in advance. You need no wallet to look. With a loan in the same pool, you can let them out by paying back. Without one, you can take their place as a saver.</p>
      {err && <div className="alert alert-bad">Could not read the list: {err}</div>}
      {!BOARD ? <p style={{ margin: 0 }}>The list is not set up yet. A saver can still share a way out as a link.</p> : (
        <div className="grid2s">
          {POOLS.map((p) => {
            const now = pools[p.id];
            return (
              <div key={p.id} style={{ minWidth: 0 }}>
                <h3 style={{ margin: "0 0 4px", fontSize: 16 }}>{p.label}</h3>
                {!now ? !err && <Skel w="70%" h={16} /> : (
                  <>
                    <p className="muted" style={{ margin: "0 0 6px", fontSize: 13 }}>Can pay out {money(now.cash)} USDC now. {now.list.length ? `${saversWord(now.list.length)} with a way out, ${waiting(now.list).length} waiting.` : "Nobody is on its list."}</p>
                    {[...now.list].sort((a, b) => Number(b.amount - b.price - (a.amount - a.price))).map((x) => {
                      const { offer: o } = x.signed;
                      return (
                        <div key={`${o.seller}${o.id}`} className="kvrow" style={{ alignItems: "center" }}>
                          <span style={{ minWidth: 0 }}><b>{money(o.amount)} USDC</b> <span className="mono">{o.seller.slice(0, 4)}…{o.seller.slice(-4)}</span><br />
                            <span style={{ fontSize: 13 }}>{x.price < x.amount ? `Waiting. Gives you ${money(x.amount - x.price)} now` : now.cash >= x.amount ? "Ready. The pool can pay it today" : "The pool is dry. No discount yet"}</span></span>
                          <a className="btn btn-ghost btn-sm" href={`#${encodeOpenOffers([x.signed])}`} aria-label={`Open the way out of ${money(o.amount)} USDC in ${p.label}`} onClick={() => window.scrollTo({ top: 0 })}>Open</a>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
