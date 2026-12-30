// Read a Blend V2 position for an owner. Raw i128 as bigint everywhere, no floats.
import { Account, Address, BASE_FEE, Contract, Networks, TransactionBuilder, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
export const NET = {
  rpcUrl: env.SWITCH_RPC ?? "https://soroban-testnet.stellar.org",
  passphrase: env.SWITCH_PASSPHRASE ?? Networks.TESTNET,
  explorer: "https://stellar.expert/explorer/testnet/tx/",
};

const BUSY = /queue full|retry later|too many requests|status code (429|502|503|504)|fetch failed|failed to fetch|network error/i;
/** Asks again, up to five times in all, when a public RPC says it is busy. Any other error is passed on at once. */
export async function steady<T>(ask: () => Promise<T>, wait = 600): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await ask(); } catch (e) {
      if (i === 4 || !BUSY.test((e as Error)?.message ?? String(e))) throw e;
      await new Promise((r) => setTimeout(r, wait * 2 ** i));
    }
  }
}
/** An RPC client whose reads and simulations survive a busy public node. Sending has its own rule in tx.ts. */
class SteadyServer extends rpc.Server {
  override simulateTransaction(...a: Parameters<rpc.Server["simulateTransaction"]>) { return steady(() => super.simulateTransaction(...a)); }
  override getAccount(...a: Parameters<rpc.Server["getAccount"]>) { return steady(() => super.getAccount(...a)); }
  override getLatestLedger() { return steady(() => super.getLatestLedger()); }
}
export const server = (): rpc.Server => new SteadyServer(NET.rpcUrl);
export type Net = { rpcUrl: string; passphrase: string; explorer: string };
/** Stellar Mainnet, for read only views. Nothing in SWITCH sends a Mainnet transaction. */
export const MAINNET: Net = {
  rpcUrl: env.SWITCH_MAINNET_RPC ?? "https://mainnet.sorobanrpc.com",
  passphrase: Networks.PUBLIC,
  explorer: "https://stellar.expert/explorer/public/tx/",
};

const NULL_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
export const SCALAR_7 = 10_000_000n;
export const SCALAR_12 = 1_000_000_000_000n;

// One screen asks for the same pool settings and prices many times over. These answers are shared for a few seconds, so
// the public RPC gets far fewer calls. Balances, loans and pool cash are never shared: they are always read again.
const SHARE_MS: Record<string, number> = { get_config: 15_000, get_reserve_list: 60_000, lastprice: 10_000 };
const shared = new Map<string, { at: number; answer: Promise<{ value: unknown; ledger: number }> }>();
/** Read-only contract call via simulation. Returns the native value and the ledger it was read at. */
export function read<T>(contractId: string, fn: string, ...args: xdr.ScVal[]): Promise<{ value: T; ledger: number }> {
  const keep = SHARE_MS[fn];
  if (!keep) return readOn<T>(NET, contractId, fn, ...args);
  const key = [contractId, fn, ...args.map((a) => a.toXDR("base64"))].join(), had = shared.get(key);
  if (had && Date.now() - had.at < keep) return had.answer as Promise<{ value: T; ledger: number }>;
  const answer = readOn<T>(NET, contractId, fn, ...args);
  shared.set(key, { at: Date.now(), answer });
  answer.catch(() => shared.delete(key)); // a failed read is asked again
  return answer;
}

/** The same read on a given network (used for the Mainnet views). */
export async function readOn<T>(net: Net, contractId: string, fn: string, ...args: xdr.ScVal[]): Promise<{ value: T; ledger: number }> {
  const tx = new TransactionBuilder(new Account(NULL_ACCOUNT, "0"), { fee: BASE_FEE, networkPassphrase: net.passphrase })
    .addOperation(new Contract(contractId).call(fn, ...args))
    .setTimeout(30)
    .build();
  const sim = await new SteadyServer(net.rpcUrl).simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`${contractId.slice(0, 6)}.${fn}: ${sim.error}`);
  return { value: scValToNative(sim.result!.retval) as T, ledger: sim.latestLedger };
}

export const addr = (a: string) => new Address(a).toScVal();
export const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

export interface ReserveConfig { c_factor: number; decimals: number; index: number; l_factor: number; max_util: number }
export interface ReserveData { b_rate: bigint; b_supply: bigint; d_rate: bigint; d_supply: bigint }
export interface Reserve { asset: string; config: ReserveConfig; data: ReserveData }
interface RawPositions { collateral: Record<string, bigint>; liabilities: Record<string, bigint>; supply: Record<string, bigint> }

export interface Line {
  asset: string;
  index: number;
  decimals: number;
  collateral: bigint; // underlying, rounded down (b-tokens * b_rate)
  debt: bigint; // underlying, rounded up (d-tokens * d_rate)
  cFactor: number;
  lFactor: number;
}
export interface Position { pool: string; owner: string; ledger: number; lines: Line[] }

export async function getReserve(pool: string, asset: string): Promise<Reserve> {
  return (await read<Reserve>(pool, "get_reserve", addr(asset))).value;
}

/** Position of `owner` on `pool`, converted to underlying amounts using on-chain rates (as of last accrual). */
export async function getPosition(pool: string, owner: string): Promise<Position> {
  const [{ value: list }, { value: raw, ledger }] = await Promise.all([
    read<string[]>(pool, "get_reserve_list"),
    read<RawPositions>(pool, "get_positions", addr(owner)),
  ]);
  const used = new Set([...Object.keys(raw.collateral), ...Object.keys(raw.liabilities)].map(Number));
  const lines: Line[] = [];
  const order = [...used].sort((a, b) => a - b), reserves = await Promise.all(order.map((index) => getReserve(pool, list[index])));
  for (const [i, index] of order.entries()) {
    const r = reserves[i];
    const b = BigInt(raw.collateral[index] ?? 0n);
    const d = BigInt(raw.liabilities[index] ?? 0n);
    lines.push({
      asset: r.asset,
      index,
      decimals: r.config.decimals,
      collateral: (b * BigInt(r.data.b_rate)) / SCALAR_12,
      debt: ceilDiv(d * BigInt(r.data.d_rate), SCALAR_12),
      cFactor: r.config.c_factor,
      lFactor: r.config.l_factor,
    });
  }
  return { pool, owner, ledger, lines };
}

/** Integer to decimal string, e.g. fmt(3010000000n, 7) = "301.0000000". */
export function fmt(v: bigint, decimals: number): string {
  const neg = v < 0n;
  const s = (neg ? -v : v).toString().padStart(decimals + 1, "0");
  return `${neg ? "-" : ""}${s.slice(0, -decimals)}.${s.slice(-decimals)}`;
}

/** "1.25" -> 12500000n for 7 decimals. Integer string math only; returns null for bad input. */
export function parseUnits(text: string, decimals: number): bigint | null {
  const m = text.trim().match(/^(\d+)(?:\.(\d*))?$/);
  if (!m || (m[2] ?? "").length > decimals) return null;
  return BigInt(m[1]) * 10n ** BigInt(decimals) + BigInt((m[2] ?? "").padEnd(decimals, "0") || "0");
}
