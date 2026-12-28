// Gives the test money of a closed demo back to the Testnet pools. The page sends the three throwaway test accounts it
// made (lib/SaverDemo.tsx) as it closes. They hold test money only; they are used here once and never stored or logged.
import { after } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import deploy from "../../../../cli/testnet.json";
import { seatDemo } from "../../../../../sdk/seat-demo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const WINDOW_MS = 10 * 60 * 1000, PER_IP = 10, ALL = 60;
const hits = new Map<string, number[]>();
let all: number[] = [];

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const now = Date.now(), mine = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  all = all.filter((t) => now - t < WINDOW_MS);
  if (mine.length >= PER_IP || all.length >= ALL) return new Response(null, { status: 429 });
  const body = (await req.text()).slice(0, 400);
  let secrets: unknown;
  try { secrets = JSON.parse(body); } catch { secrets = null; }
  if (!Array.isArray(secrets) || secrets.length !== 3 || !secrets.every((s) => typeof s === "string" && StrKey.isValidEd25519SecretSeed(s))) return new Response(null, { status: 400 });
  mine.push(now); hits.set(ip, mine); all.push(now);
  after(async () => {
    // A step the page had just sent may still be on its way into a ledger.
    await new Promise((r) => setTimeout(r, 12_000));
    await seatDemo(deploy, () => {}, { secrets: secrets as string[] }).payBack().catch(() => {});
  });
  return new Response(null, { status: 202 });
}
