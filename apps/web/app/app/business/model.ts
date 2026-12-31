"use client";
// The business behind this wallet: which vaults it owns (or the demo, when asked for), signed calls to the business API,
// and the view key that opens its vendor and invoice records.
import { useCallback, useEffect, useState } from "react";
import { signMessage } from "@stellar/varial-sdk";
import deploy from "../../../../cli/testnet.json";
import { vaultAddressFor, vaultExists } from "../../../../../sdk/delegate";
import { backedAddress } from "../../../../../sdk/backed";
import { streamVaultAddress } from "../../../../../sdk/streaming";
import { viewKeyFromSecret, viewKeyFromSignature, viewKeyMessage, fromB64, type ViewKey } from "../../../../../sdk/memo";
import { NET } from "../../../../../sdk/positions";
import { newViewSecret, storedViewSecret } from "../../../lib/card-vaults";
import { vaultDeployer } from "../../../lib/passkey";
import { signInToApi } from "../../../lib/profile";

export const LEDGERS_PER_DAY = 17_280;
export interface BizVault { kind: "Backed" | "Salary" | "Shared card" | "Private card"; vault: string; sponsor: string }
export interface Business {
  owner: boolean; demo: boolean; showDemo: (on: boolean) => void; vaults: BizVault[]; salaryVault: string | null; recordsVault: string | null; loading: boolean; reload: () => void;
}
const DEMO: BizVault[] = [
  { kind: "Backed", vault: deploy.backed.demo, sponsor: deploy.backed.demoSponsor },
  { kind: "Salary", vault: deploy.streaming.vault, sponsor: deploy.streaming.sponsor },
  { kind: "Shared card", vault: deploy.delegate.vaults.B.vault, sponsor: deploy.delegate.vaults.B.sponsor },
  { kind: "Private card", vault: deploy.private.vault, sponsor: deploy.private.sponsor },
];

export function useBusiness(address: string): Business {
  const [mine, setMine] = useState<BizVault[] | null>(null);
  const [tick, setTick] = useState(0);
  const [asked, setAsked] = useState(false);
  useEffect(() => { setMine(null); setAsked(false); }, [address]);
  useEffect(() => {
    if (!address) return;
    let live = true;
    (async () => {
      const own: BizVault[] = DEMO.filter((v) => v.sponsor === address);
      const by = await vaultDeployer(address);
      const salary = streamVaultAddress(address, by), cards = vaultAddressFor(address, by), backed = backedAddress(address, by);
      const [s, c, b] = await Promise.all([vaultExists(salary), vaultExists(cards), vaultExists(backed)]);
      if (b && !own.some((v) => v.vault === backed)) own.push({ kind: "Backed", vault: backed, sponsor: address });
      if (s && !own.some((v) => v.vault === salary)) own.push({ kind: "Salary", vault: salary, sponsor: address });
      if (c && !own.some((v) => v.vault === cards)) own.push({ kind: "Shared card", vault: cards, sponsor: address });
      if (live) setMine(own);
    })().catch(() => live && setMine([]));
    return () => { live = false; };
  }, [address, tick]);
  // The demo company shows only when somebody asks for it, so its money never looks like this wallet's own.
  const owner = !!mine?.length, demo = asked && !owner, vaults = owner ? mine! : demo ? DEMO : [];
  const salaryVault = vaults.find((v) => v.kind === "Salary")?.vault ?? null;
  return {
    owner, demo, showDemo: setAsked, vaults, salaryVault, loading: mine === null, reload: useCallback(() => setTick((t) => t + 1), []),
    recordsVault: owner ? salaryVault ?? vaults.find((v) => v.kind === "Shared card")?.vault ?? vaults.find((v) => v.kind === "Backed")?.vault ?? null : null,
  };
}

/** Calls the business API, asking for one wallet signature when the server does not know this wallet yet. */
export async function bizApi<T>(wallet: string, path: string, method = "GET", body?: object): Promise<T> {
  const call = () => fetch(path, { method, cache: "no-store", ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  let r = await call();
  if (r.status === 401) { await signInToApi(wallet); r = await call(); }
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? "The server refused the request.");
  return j;
}

/** The sponsor's view key. A Varial wallet derives it from a signature and it stays in this tab. A passkey cannot sign a
 *  message, so its key is made here and kept in this browser. */
export async function unlockView(wallet: string, vault: string): Promise<ViewKey> {
  if (wallet.startsWith("C")) return viewKeyFromSecret(storedViewSecret(vault) ?? newViewSecret(vault));
  const r = await signMessage(viewKeyMessage(vault), { networkPassphrase: NET.passphrase, address: wallet });
  if (r.error || !r.signedMessage) throw new Error("The wallet did not sign the message.");
  return viewKeyFromSignature(typeof r.signedMessage === "string" ? fromB64(r.signedMessage) : new Uint8Array(r.signedMessage));
}
export const why = (e: unknown) => (e as Error).message.split("\n")[0];
