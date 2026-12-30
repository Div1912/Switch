"use client";
// Salaries paid to this wallet: the demo company, vaults that registered this employee, vaults seen on chain, and a
// ?stream= link. Only instances of the app's own salary vault count, so a lookalike cannot show a fake salary.
import { useEffect, useState } from "react";
import deploy from "../../cli/testnet.json";
import { vaultIsPinned } from "../../../sdk/delegate";
import { findStreamsFor, readStreamConfig, readStreamQuote, type StreamQuote } from "../../../sdk/streaming";

export interface Salary { vault: string; q: StreamQuote; sponsor: string; pool: string; minHf: bigint; shockBps: bigint; spendable: bigint }

/** null while it is still looking. */
export function useSalaries(address: string, wanted: string | null = null, tick = 0): Salary[] | null {
  const [found, setFound] = useState<{ address: string; list: Salary[] } | null>(null);
  useEffect(() => {
    if (!address) return;
    let live = true;
    (async () => {
      const wasm = deploy.streaming.wasmHash;
      const [saved, seen] = await Promise.all([
        fetch(`/api/business/streams?employee=${address}`).then((r) => (r.ok ? r.json() : null)).then((j) => ((j?.items ?? []) as { vault_id: string }[]).map((x) => x.vault_id), () => []),
        findStreamsFor(address, wasm).catch(() => [] as string[]),
      ]);
      const out: Salary[] = [];
      await Promise.all([...new Set([deploy.streaming.vault, ...seen, ...saved, ...(wanted ? [wanted] : [])])].map(async (vault) => {
        try {
          if (vault !== deploy.streaming.vault && !seen.includes(vault) && !(await vaultIsPinned(vault, wasm))) return;
          const [q, c] = await Promise.all([readStreamQuote(vault, address), readStreamConfig(vault)]);
          if (!q.line.active) return;
          const spendable = q.availableNow < q.vaultSafeCapacity ? q.availableNow : q.vaultSafeCapacity;
          out.push({ vault, q, sponsor: c.sponsor, pool: c.pool, minHf: c.vault_min_stress_hf, shockBps: c.shock_bps, spendable });
        } catch { /* no salary for this wallet on that vault */ }
      }));
      if (live) setFound({ address, list: out.sort((a, b) => (b.spendable > a.spendable ? 1 : -1)) });
    })();
    return () => { live = false; };
  }, [address, wanted, tick]);
  return found?.address === address ? found.list : null;
}
