// Tells WayOut which signed ways out on the public list their pools cannot pay now, and which they can pay again
// (sdk/offer-board.ts). The app asks for it when somebody opens a screen that shows them, so a saver who is away needs to
// press nothing. Anyone may call it: the contract looks at the pool itself, and nothing is sent when the marks are right.
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import deploy from "../../../../../cli/testnet.json";
import { tellWayOut } from "../../../../../../sdk/offer-board";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const GAP_MS = 15_000;
let last = 0, running: Promise<string[]> | null = null;
const payer = () => {
  for (const s of [process.env.SWITCH_KEEPER_SECRET, process.env.SWITCH_RELAYER_SECRET]) { try { if (s) return Keypair.fromSecret(s); } catch { /* next */ } }
  return null;
};

export async function POST() {
  const k = payer();
  if (!k) return Response.json({ error: "The keeper is not set up on this server." }, { status: 503 });
  if (!running) {
    if (Date.now() - last < GAP_MS) return Response.json({ sent: [] });
    last = Date.now();
    running = tellWayOut(deploy.wayOut, [deploy.pools.A, deploy.pools.B], deploy.assets.USDC, k.publicKey(), async (x, o) => {
      const tx = TransactionBuilder.fromXDR(x, o.networkPassphrase); tx.sign(k); return tx.toXDR();
    }).then((done) => done.filter((r) => r.status === "confirmed").map((r) => r.hash)).finally(() => { running = null; });
  }
  try { return Response.json({ sent: await running }); } catch (e) { return Response.json({ error: (e as Error).message.slice(0, 200) }, { status: 502 }); }
}
