"use client";
// Reads for backed pay: the account of this wallet (one lock of XLM behind its salaries, bills and limits), and what
// other accounts have promised to this wallet. Only accounts that run the app's own contract count.
import { useEffect, useState } from "react";
import deploy from "../../cli/testnet.json";
import { backedAddress, backedTemplateOf, deployBackedOp, findPromisesTo, readBacked, readPromises, trustedConfig, type BackedAccount, type BackedLimit, type PayView } from "../../../sdk/backed";
import { vaultExists } from "../../../sdk/delegate";
import { nameOf } from "../../../sdk/names";
import { borrowApr } from "../../../sdk/rates";
import { getReserve } from "../../../sdk/positions";
import { vaultDeployer } from "./passkey";
import { signInToApi } from "./profile";

const B = deploy.backed;
export const backedTemplate = backedTemplateOf(deploy);
export const deployMyBacked = async (address: string) => deployBackedOp(address, B.wasmHash, backedTemplate, await vaultDeployer(address));

export type LimitView = BackedLimit & { id: number };
export interface MyBacked { id: string; exists: boolean; account: BackedAccount | null; pays: PayView[]; limits: LimitView[]; names: Record<string, string>; /** yearly interest on the loan, 7 decimals */ apr: bigint }

/** The words a payee is shown by: what the owner typed, then the wallet's own ID, else nothing. */
async function namesFor(id: string, people: string[]): Promise<Record<string, string>> {
  const saved = await fetch(`/api/business/streams?vault=${id}`).then((r) => (r.ok ? r.json() : null)).then((j) => (j?.items ?? []) as { employee: string; label: string | null }[], () => []);
  return Object.fromEntries(await Promise.all([...new Set(people)].map(async (p) => [
    p, saved.find((s) => s.employee === p)?.label || (await nameOf(deploy.names.contract, p).then((n) => (n ? n.label || `${n.name}@switch` : ""), () => "")),
  ])));
}

/** null while it is still looking. */
export function useMyBacked(address: string, tick = 0): { data: MyBacked | null; err: string | null } {
  const [data, setData] = useState<(MyBacked & { address: string }) | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!address) return;
    let live = true;
    (async () => {
      const id = address === B.demoSponsor ? B.demo : backedAddress(address, await vaultDeployer(address));
      const apr = await getReserve(deploy.pools.B, deploy.assets.USDC).then((r) => borrowApr(r.config as never, r.data as never), () => 0n);
      if (!(await vaultExists(id))) { if (live) setData({ address, id, exists: false, account: null, pays: [], limits: [], names: {}, apr }); return; }
      const account = await readBacked(id), { pays, limits } = await readPromises(id, account.nextId);
      const names = await namesFor(id, [...pays.map((p) => p.pay.payee), ...limits.map((l) => l.payee)]);
      if (live) { setErr(null); setData({ address, id, exists: true, account, pays, limits, names, apr }); }
    })().catch((e) => live && setErr((e as Error).message.split("\n")[0]));
    return () => { live = false; };
  }, [address, tick]);
  return { data: data?.address === address ? data : null, err };
}

export interface Promised { account: string; sponsor: string; from: string; pays: PayView[]; limits: LimitView[] }
/** Pay and limits that others hold ready for this wallet. null while it is still looking. */
export function usePromisesToMe(address: string, tick = 0): Promised[] | null {
  const [found, setFound] = useState<{ address: string; list: Promised[] } | null>(null);
  useEffect(() => {
    if (!address) return;
    let live = true;
    (async () => {
      const [seen, saved] = await Promise.all([
        findPromisesTo(address, B.wasmHash, backedTemplate).catch(() => [] as string[]),
        fetch(`/api/business/streams?employee=${address}`).then((r) => (r.ok ? r.json() : null)).then((j) => ((j?.items ?? []) as { vault_id: string }[]).map((x) => x.vault_id), () => []),
      ]);
      const ids = [...new Set([...seen, ...saved, ...(address === B.demoPayee ? [B.demo] : [])])];
      const list = await Promise.all(ids.map(async (account): Promise<Promised | null> => {
        try {
          const config = await trustedConfig(account, B.wasmHash, backedTemplate);
          if (!config) return null;
          const { sponsor } = config, { nextId } = await readBacked(account);
          const all = await readPromises(account, nextId), now = BigInt(Math.floor(Date.now() / 1000));
          // Pay that was taken in full stays on the screen for a week.
          const pays = all.pays.filter((p) => p.pay.payee === address && (p.pay.drawn < p.pay.total || p.pay.end + 604_800n > now));
          const limits = all.limits.filter((l) => l.payee === address && l.active && l.expires > now && l.spent < l.amount);
          if (!pays.length && !limits.length) return null;
          const n = await nameOf(deploy.names.contract, sponsor).catch(() => null);
          return { account, sponsor, from: n ? n.label || `${n.name}@switch` : "", pays, limits };
        } catch { return null; }
      }));
      if (live) setFound({ address, list: list.filter((x): x is Promised => !!x) });
    })().catch(() => live && setFound({ address, list: [] }));
    return () => { live = false; };
  }, [address, tick]);
  return found?.address === address ? found.list : null;
}

export const DAY = 86_400;
export const nowSec = () => Math.floor(Date.now() / 1000);
export const dateText = (s: bigint) => new Date(Number(s) * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
/** How far XLM can fall, in percent, before all promised pay may move into USDC. The contract leaves limits out of this
 *  alarm, so they are left out here too. Null when nothing is owed or promised. */
export function roomToFall(a: BackedAccount): number | null {
  const owed = Number(a.debt + a.payOpen);
  if (!owed || a.cover <= 0n) return null;
  const cover = Number(a.cover) * (owed + Number(a.limitOpen)) / owed;
  return Math.max(0, Math.floor(100 - 1_150_000_000 / cover));
}
/** How far XLM can fall, in percent, before Blend may sell part of it, once all promised pay is borrowed. */
export function roomBeforeSale(a: BackedAccount): number | null {
  const owed = Number(a.debt + a.payOpen);
  if (!owed || a.cover <= 0n) return null;
  return Math.max(0, Math.floor(100 - 1e9 / (Number(a.cover) * (owed + Number(a.limitOpen)) / owed)));
}
/** scripts/replay/compare.mjs: how often a lock this large was partly sold within 90 days, on XLM prices since 2018. */
const SOLD: [number, string][] = [[1.5, "up to 6 of 10"], [2, "up to 4 of 10"], [3, "up to 1 of 6"]];
/** What a new promise does to the lock. `more` is the XLM to add for 3 times cover, where that fell to 1 or 2 in 100. */
export function afterPromise(a: BackedAccount, total: bigint): { fall: number; often: string | null; more: bigint } | null {
  const owed = Number(a.debt + a.payOpen + a.limitOpen);
  // With nothing owed yet the contract gives no cover, but it says how much can be promised at 1.30.
  const carries = owed ? (Number(a.cover) / 1e7) * owed : Number(a.room) * 1.3, cover = carries / (owed + Number(total));
  if (!(cover > 0) || !Number.isFinite(cover)) return null;
  return { fall: Math.max(0, Math.floor(100 - 100 / cover)), often: SOLD.find(([c]) => cover < c)?.[1] ?? null, more: cover < 3 ? BigInt(Math.ceil((Number(a.collateral) / 1e7) * (3 / cover - 1))) * 10_000_000n : 0n };
}
/** Keeps who was promised something with the account, so that they and the owner still find it when the network has
 *  forgotten the event. Needs one sign in to the app. */
export async function savePayee(wallet: string, account: string, payee: string, label: string): Promise<void> {
  const send = () => fetch("/api/business/streams", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ wallet, vault: account, employee: payee, label }) });
  let r = await send();
  if (r.status === 401) { await signInToApi(wallet); r = await send(); }
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "could not be saved");
}
