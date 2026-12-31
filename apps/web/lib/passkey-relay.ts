// Fee payer for passkey smart wallets (Testnet only). A C-address cannot be a transaction source, so this pays the fee
// for: deploying the canonical passkey wallet, and calls such a wallet signs to this app's own contracts (tokens, names,
// pools, routers, credit vaults). The wallet authorizes with its own passkey signature. The one thing the relayer
// authorizes itself is creating such a wallet's credit vault, with the app's standard limits and that wallet as owner.
import { Address, BASE_FEE, Keypair, Networks, Operation, StrKey, TransactionBuilder, hash, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { vaultIsPinned } from "../../../sdk/delegate";

export const WALLET_WASM = "97ce047884106b1c6c3bb40b8973cc48db1c4dad95c9e20462bf2c701daa764e";
/** Passkey Kit's shared public deployer: it only salts wallet addresses, it controls nothing. */
export const DEPLOYER = Keypair.fromRawEd25519Seed(hash(Buffer.from("kalepail"))).publicKey();
const HORIZON = "https://horizon-testnet.stellar.org";
const MAX_FEE = 30_000_000n; // 3 XLM
const MAX_BODY = 48_000; // an offer carries its seller's signature, and several can be taken at once
const WINDOW_MS = 10 * 60 * 1000, PER_IP = 30, DEPLOYS_PER_IP = 5;

/** A vault type the relayer may create for a passkey wallet, and call: its WASM, its per-owner salt and its exact arguments. */
export interface CreatedVault { wasm: string; count: number; salt: (sponsor: string, relayer: string) => Uint8Array; args: (sponsor: string) => Promise<string> }
export interface PasskeyRelayDeps { key: () => Keypair | null; server: rpc.Server; apps: string[]; vaultWasm: string; /** SeatSwap and WayOut: taking an offer carries each seller's signature beside the wallet's own */ takes?: string[]; vaultConfig: (sponsor: string) => Promise<string>; /** private card and salary vaults */ created?: CreatedVault[]; /** a Set-Cookie header to send when a passkey wallet's own signed call succeeded (signs it in to the app's API) */ signedBy?: (req: Request, wallet: string) => string | null; /** calls a wallet may make to itself, such as adding the app's MoveGuard policy signer: (function, args as base64 XDR) */ selfCalls?: (fn: string, args: string[]) => boolean }

const fail = (status: number, error: string) => Response.json({ error }, { status });
const hex = (b: { toBytes?: () => Uint8Array } | Uint8Array) => Buffer.from("toBytes" in b && b.toBytes ? b.toBytes() : (b as Uint8Array)).toString("hex"); // SDK 17 wraps XDR opaques
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- decoded XDR unions, checked field by field
const who = (a: Any) => Address.fromScAddress(a).toString();

/** Whether to pay. `wallet`, `vault` and `config` must still be checked on chain. */
export function judge(func: Any, auth: Any[], deps: { apps: string[]; vaultWasm: string; created?: Pick<CreatedVault, "wasm" | "count" | "salt">[]; relayer: string; selfCalls?: (fn: string, args: string[]) => boolean; takes?: string[] }): { why: string } | { wallet?: string; vault?: string; config?: string; made?: { wasm: string; args: string } } {
  const made = func.type === "hostFunctionTypeCreateContractV2" ? func.createContractV2 : null;
  if (made?.contractIdPreimage.type === "contractIdPreimageFromAddress" && who(made.contractIdPreimage.fromAddress.address) === deps.relayer) {
    const args: Any[] = made.constructorArgs, config = args[0];
    const wasm = made.executable.type === "contractExecutableWasm" ? hex(made.executable.wasmHash) : "";
    const kind = deps.created?.find((k) => k.wasm === wasm);
    const sponsor = args.length === (kind?.count ?? 1) ? String((scValToNative(config) as { sponsor?: unknown } | null)?.sponsor ?? "") : "";
    const ok = StrKey.isValidContract(sponsor) && (!!kind || wasm === deps.vaultWasm)
      && hex(made.contractIdPreimage.fromAddress.salt) === hex(kind ? kind.salt(sponsor, deps.relayer) : hash(Buffer.from(sponsor)));
    if (!ok) return { why: "only a passkey wallet's own credit vault can be created" };
    return kind ? { wallet: sponsor, made: { wasm, args: args.map((a: Any) => a.toXDR("base64")).join() } } : { wallet: sponsor, config: config.toXDR("base64") };
  }
  const signerOf = (e: Any): string | null => { const c = e.credentials.address ?? e.credentials.addressV2; return c ? who(c.address) : null; }; // source-account credentials have neither
  // Offers are taken with the signature of each seller, given when the offer was made, and the buyer's. WayOut takes a list.
  const take = func.type === "hostFunctionTypeInvokeContract" && deps.takes?.includes(who(func.invokeContract.contractAddress)) && String(func.invokeContract.functionName) === "take" ? func.invokeContract : null;
  const list = take ? scValToNative(take.args[0]) : null, count = Array.isArray(list) ? Math.min(list.length, 15) : 1;
  if (auth.length !== (take ? count + 1 : 1)) return { why: take ? "taking an offer needs the seller's signature and yours" : "exactly one authorization is expected" };
  const buyer = take && take.args.length >= 3 ? String(scValToNative(take.args[1])) : null;
  if (take) {
    const sellers = auth.filter((e) => signerOf(e) !== buyer);
    const real = (e: Any) => { const f = e.rootInvocation.function.contractFn; return !!signerOf(e) && signerOf(e) !== deps.relayer && !!f && who(f.contractAddress) === who(take.contractAddress) && String(f.functionName) === "take"; };
    if (!buyer || sellers.length !== count || !sellers.every(real)) return { why: "the relayer only sends an offer with its seller's own signature" };
  }
  const entry = take ? auth.find((e) => signerOf(e) === buyer) : auth[0];
  const signer = signerOf(entry);
  if (!signer || signer === deps.relayer) return { why: "the relayer does not authorize anything" };

  if (func.type === "hostFunctionTypeCreateContractV2") {
    const c = func.createContractV2;
    if (c.contractIdPreimage.type !== "contractIdPreimageFromAddress" || who(c.contractIdPreimage.fromAddress.address) !== signer || c.executable.type !== "contractExecutableWasm") return { why: "a wallet can only deploy under its own address" };
    const wasm = hex(c.executable.wasmHash);
    if (signer === DEPLOYER) return wasm === WALLET_WASM && !entry.rootInvocation.subInvocations.length ? {} : { why: "only the canonical passkey wallet can be deployed" };
    return StrKey.isValidContract(signer) && wasm === deps.vaultWasm ? { wallet: signer } : { why: "only a credit line vault can be deployed" };
  }
  if (func.type !== "hostFunctionTypeInvokeContract") return { why: "unsupported host function" };
  if (!StrKey.isValidContract(signer)) return { why: "only a passkey wallet's own calls are paid for" };
  const call = func.invokeContract;
  const contract = who(call.contractAddress);
  const signed = entry.rootInvocation.function.contractFn;
  const same = (a: Any) => xdr.HostFunction.hostFunctionTypeInvokeContract(a).toXDR("base64");
  if (!signed || same(signed) !== same(call)) return { why: "the signature is for a different call" };
  if (contract === signer) {
    const fn = String(call.functionName);
    return deps.selfCalls?.(fn, call.args.map((a: Any) => a.toXDR("base64"))) ? { wallet: signer } : { why: "the relayer does not pay for this change to the wallet" };
  }
  return { wallet: signer, vault: deps.apps.includes(contract) ? undefined : contract };
}

/** Whether the network really checks this wallet's signature in the call: then it uses up a nonce of the wallet. A call that
 *  asks nobody, such as marking a dry pool, runs with any signature beside it, so it proves nothing about the sender. */
export const signatureUsed = (data: xdr.SorobanTransactionData, wallet: string): boolean => data.resources.footprint.readWrite.some((k: Any) =>
  k.type === "contractData" && k.contractData.key.type === "scvLedgerKeyNonce" && who(k.contractData.contract) === wallet);

export function createPasskeyRelay(deps: PasskeyRelayDeps) {
  const s = deps.server;
  const hits = new Map<string, number[]>();
  const recent = (k: string) => { const now = Date.now(); const v = (hits.get(k) ?? []).filter((t) => now - t < WINDOW_MS); hits.set(k, v); return v; };
  let queue: Promise<unknown> = Promise.resolve(); // one submission at a time: they share the relayer's sequence number

  /** The deployment of the wallet that belongs to `keyId`, found in the relayer's own transaction history. */
  async function lookup(relayer: string, keyId: string): Promise<Response> {
    const salt = hex(hash(Buffer.from(keyId, "base64url")));
    const latest = (await s.getLatestLedger()).sequence;
    let url: string | null = `${HORIZON}/accounts/${relayer}/transactions?order=desc&limit=200`;
    for (let page = 0; url && page < 10; page++) {
      const r: Response = await fetch(url, { cache: "no-store" });
      if (!r.ok) return fail(502, "could not read the wallet history");
      const j = (await r.json()) as { _links: { next: { href: string } }; _embedded: { records: { hash: string; ledger: number; envelope_xdr: string }[] } };
      for (const t of j._embedded.records) {
        const op = (TransactionBuilder.fromXDR(t.envelope_xdr, Networks.TESTNET) as Any).operations?.[0];
        const c = op?.func?.type === "hostFunctionTypeCreateContractV2" ? op.func.createContractV2 : null;
        if (!c || hex(c.contractIdPreimage.fromAddress.salt) !== salt) continue;
        const contractId = StrKey.encodeContract(hash(xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
          networkId: hash(Buffer.from(Networks.TESTNET)), contractIdPreimage: c.contractIdPreimage,
        })).toXDR()));
        return Response.json({ schema: 2, complete: true, indexedThroughLedger: latest, candidates: [{ contractId, birthWasmHash: WALLET_WASM, creationTransactionHash: t.hash, creationLedger: t.ledger }] });
      }
      url = j._embedded.records.length === 200 ? j._links.next.href : null;
    }
    return Response.json({ schema: 2, complete: true, indexedThroughLedger: latest, candidates: [] });
  }

  async function get(req: Request) {
    const k = deps.key();
    if (!k) return Response.json({ available: false });
    const keyId = new URL(req.url).searchParams.get("keyId");
    if (keyId === null) return Response.json({ available: true, relayer: k.publicKey() });
    if (!/^[A-Za-z0-9_-]{8,400}$/.test(keyId)) return fail(400, "invalid keyId");
    return lookup(k.publicKey(), keyId).catch(() => fail(502, "could not look up the wallet"));
  }

  async function post(req: Request): Promise<Response> {
    const k = deps.key();
    if (!k) return fail(503, "Passkey wallets are not set up on this server.");
    const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
    if (recent(ip).length >= PER_IP) return fail(429, "Too many requests, try again in a few minutes.");
    recent(ip).push(Date.now());

    const text = await req.text();
    if (text.length > MAX_BODY) return fail(413, "body too large");
    let func: Any, auth: Any[];
    try {
      const b = JSON.parse(text) as { func?: string; auth?: string[] };
      func = xdr.HostFunction.fromXDR(String(b.func), "base64");
      auth = (b.auth ?? []).map((a) => xdr.SorobanAuthorizationEntry.fromXDR(a, "base64"));
    } catch { return fail(400, "invalid transaction data"); }
    const verdict = judge(func, auth, { apps: deps.apps, vaultWasm: deps.vaultWasm, created: deps.created, relayer: k.publicKey(), selfCalls: deps.selfCalls, takes: deps.takes });
    if ("why" in verdict) return fail(403, verdict.why);
    try {
      if (verdict.wallet && !(await vaultIsPinned(verdict.wallet, WALLET_WASM))) return fail(403, "only passkey wallets are paid for");
      const pinned = async (vault: string) => { for (const w of [deps.vaultWasm, ...(deps.created ?? []).map((k) => k.wasm)]) if (await vaultIsPinned(vault, w)) return true; return false; };
      if (verdict.vault && !(await pinned(verdict.vault))) return fail(403, "this contract is not part of the app");
      const made = verdict.made, kind = made && deps.created?.find((k) => k.wasm === made.wasm);
      if (made && made.args !== (await kind?.args(verdict.wallet!))) return fail(403, "a vault must use the app's standard limits");
      if (verdict.config && verdict.config !== (await deps.vaultConfig(verdict.wallet!))) return fail(403, "a vault must use the app's standard limits");
    } catch { return fail(403, "could not verify the contracts in this call"); }
    const deploy = func.type === "hostFunctionTypeCreateContractV2" && !verdict.wallet; // a new passkey wallet
    const byRelayer = !!(verdict.config || verdict.made); // a vault the relayer creates: simulation supplies its authorization
    // The wallet signed this call itself (not a deployment, not something the relayer authorizes): once the network
    // accepts it, that proves this browser holds the wallet's passkey.
    const selfSigned = !deploy && !byRelayer && !!verdict.wallet && auth.some((a) => { const c = a.credentials.address ?? a.credentials.addressV2; return !!c && who(c.address) === verdict.wallet; });
    if (deploy && recent("deploy:" + ip).length >= DEPLOYS_PER_IP) return fail(429, "Too many new wallets from this address, try again later.");

    const turn = queue.then(async () => {
      const tx = new TransactionBuilder(await s.getAccount(k.publicKey()), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
        .addOperation(Operation.invokeHostFunction({ func, auth: byRelayer ? [] : auth })).setTimeout(60).build();
      const sim = await s.simulateTransaction(tx);
      if (rpc.Api.isSimulationError(sim)) return Response.json({ error: "The network would reject this. Nothing was sent.", detail: sim.error.slice(0, 400) }, { status: 422 });
      const proved = selfSigned && signatureUsed(sim.transactionData.build(), verdict.wallet!);
      if (selfSigned && !proved) return fail(403, "this call does not use the wallet's signature, so the relayer does not pay for it");
      const ready = rpc.assembleTransaction(tx, sim).build();
      if (BigInt(ready.fee) > MAX_FEE) return fail(422, `The network fee (${(Number(ready.fee) / 1e7).toFixed(2)} XLM) is above the relayer's cap.`);
      ready.sign(k);
      const sent = await s.sendTransaction(ready);
      if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") return fail(502, "The network refused the transaction. Try again.");
      if (deploy) recent("deploy:" + ip).push(Date.now());
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const got = await s.getTransaction(sent.hash);
        if (got.status === "SUCCESS") {
          const cookie = proved ? deps.signedBy?.(req, verdict.wallet!) : null;
          return Response.json({ hash: sent.hash }, cookie ? { headers: { "Set-Cookie": cookie } } : undefined);
        }
        if (got.status === "FAILED") return Response.json({ error: "The transaction failed on the network.", hash: sent.hash }, { status: 502 });
      }
      return Response.json({ error: "Still pending. Check again in a minute.", hash: sent.hash }, { status: 504 });
    });
    queue = turn.catch(() => {});
    try { return await turn; } catch (e) {
      console.error("passkey relay failed:", e instanceof Error ? e.message.slice(0, 200) : "unknown error");
      return fail(502, "Could not reach the network. Check your balance before retrying.");
    }
  }
  return { get, post };
}
