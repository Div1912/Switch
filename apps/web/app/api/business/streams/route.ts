// Which wallets a salary vault pays. GET ?employee= (the vaults that registered this wallet, for the Pay screen),
// GET ?vault= (the employees of a vault; the chain already shows them), POST (the owner registers one, checked on chain).
import { backedTemplateOf, readBacked, readPromises, trustedConfig } from "../../../../../../sdk/backed";
import { vaultIsPinned } from "../../../../../../sdk/delegate";
import deploy from "../../../../../cli/testnet.json";
import { readStream } from "../../../../../../sdk/streaming";
import { ADDRESS, VAULT, requireSponsor } from "../../../../lib/business-server";
import { Refused, body, db, json, throttle } from "../../../../lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export const GET = (req: Request) => json(async () => {
  throttle(req);
  const q = new URL(req.url).searchParams, employee = q.get("employee"), vault = q.get("vault");
  const filter = employee && ADDRESS.test(employee) ? `employee=eq.${employee}` : vault && VAULT.test(vault) ? `vault_id=eq.${vault}` : null;
  if (!filter) throw new Refused(400, "employee or vault is required");
  return { items: await db<object[]>(`v5_streaming_lines?${filter}&select=vault_id,employee,label&limit=100`) };
});

/** Whether this account or vault has promised the wallet pay or a limit. */
async function isPaid(vault: string, employee: string): Promise<boolean> {
  if (!(await vaultIsPinned(vault, deploy.backed.wasmHash))) return !!(await readStream(vault, employee));
  if (!(await trustedConfig(vault, deploy.backed.wasmHash, backedTemplateOf(deploy)))) return false;
  const { pays, limits } = await readPromises(vault, (await readBacked(vault)).nextId);
  return pays.some((p) => p.pay.payee === employee) || limits.some((l) => l.payee === employee);
}

export const POST = (req: Request) => json(async () => {
  throttle(req);
  const b = await body<{ wallet: string; vault: string; employee: string; label: string }>(req);
  const { wallet, vault } = await requireSponsor(req, b.wallet, b.vault);
  if (typeof b.employee !== "string" || !ADDRESS.test(b.employee)) throw new Refused(400, "employee must be a Stellar address");
  if (!(await isPaid(vault, b.employee))) throw new Refused(422, "That wallet has no stream on this vault.");
  await db("v5_streaming_lines?on_conflict=vault_id,employee", {
    method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ vault_id: vault, sponsor: wallet, employee: b.employee, label: typeof b.label === "string" ? b.label.slice(0, 80) : null }),
  });
  return { ok: true };
});
