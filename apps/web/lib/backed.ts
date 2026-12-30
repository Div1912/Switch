"use client";
// Reads for backed pay: the account of this wallet (one lock of XLM behind its salaries, bills and limits), and what
// other accounts have promised to this wallet. Only accounts that run the app's own contract count.
import { useEffect, useState } from "react";
import deploy from "../../cli/testnet.json";
import { backedAddress, deployBackedOp, findPromisesTo, readBacked, readBackedConfig, readPromises, type BackedAccount, type BackedLimit, type PayView } from "../../../sdk/backed";
import { vaultExists, vaultIsPinned } from "../../../sdk/delegate";
import { nameOf } from "../../../sdk/names";
import { borrowApr } from "../../../sdk/rates";
import { getReserve } from "../../../sdk/positions";
import { vaultDeployer } from "./passkey";

const B = deploy.backed;
export const backedTemplate = {
  pool: deploy.pools.B, backstop: B.backstop, debt_asset: deploy.assets.USDC, coll_asset: deploy.assets.XLM, ref_oracle: B.refOracle, max_price_age: BigInt(B.maxPriceAge),
};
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
        findPromisesTo(address, B.wasmHash).then((l) => l.map((x) => x.account), () => [] as string[]),
        fetch(`/api/business/streams?employee=${address}`).then((r) => (r.ok ? r.json() : null)).then((j) => ((j?.items ?? []) as { vault_id: string }[]).map((x) => x.vault_id), () => []),
      ]);
      const ids = [...new Set([...seen, ...saved, ...(address === B.demoPayee ? [B.demo] : [])])];
      const list = await Promise.all(ids.map(async (account): Promise<Promised | null> => {
        try {
          if (!seen.includes(account) && !(await vaultIsPinned(account, B.wasmHash))) return null;
          const [{ sponsor }, { nextId }] = await Promise.all([readBackedConfig(account), readBacked(account)]);
          const all = await readPromises(account, nextId), now = BigInt(Math.floor(Date.now() / 1000));
          const pays = all.pays.filter((p) => p.pay.payee === address && p.pay.drawn < p.pay.total);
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
/** How far XLM can fall, in percent, before all promised pay is moved into USDC. Null when nothing is owed or promised. */
export const roomToFall = (cover: bigint): number | null => (cover > 1_000n * 10_000_000n ? null : Math.max(0, Math.floor(100 - 1150000000 / Number(cover))));
