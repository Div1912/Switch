"use client";
// The savers of a pool with a way out on the public list, for the screens where somebody brings money to that pool: Pay back
// and Save. Read again while the screen is open, because discounts grow.
import { useEffect, useState } from "react";
import { takeOpenOffers, takeable, type How } from "../../../sdk/way-out";
import type { Receipt, Status } from "../../../sdk/tx";
import { OUT, poolOuts, stillThere, tellPools, type ListedOut, type PoolOuts } from "./way-out-data";
import { gainOf } from "./way-out-state";
import { varialSigner } from "./wallet";

/** Null while it reads. `again` is anything that changes when the chain should be read once more. */
export function useWaiting(pool: string, address: string, again: unknown): PoolOuts | null {
  const [outs, setOuts] = useState<PoolOuts | null>(null);
  useEffect(() => {
    let live = true;
    setOuts(null);
    const read = async () => {
      let now = await poolOuts(pool);
      if (!now) return;
      // The pool is dry and the contract was not told, perhaps because the savers are away: the app tells it.
      if (now.list.some((x) => x.drySince === null && x.amount > now!.cash) && (await tellPools())) now = (await poolOuts(pool))!;
      // One offer whose savings are gone would stop the whole payment, so the waiting ones are checked first.
      const real = await Promise.all(now.list.map(async (x) => x.signed.offer.seller !== address && (x.price === x.amount || (await stillThere(x.signed.offer, now.reserve).catch(() => false)))));
      if (live) setOuts({ ...now, list: now.list.filter((_, i) => real[i]) });
    };
    const go = () => void read().catch(() => {}); // the list is an extra: the screens work without it
    go();
    const id = setInterval(go, 20_000);
    return () => { live = false; clearInterval(id); };
  }, [pool, address, again]);
  return outs;
}

/** Takes offers from the list in one transaction. When one of them is the reason it cannot go, the others go without it,
 *  and `onFewer` hears which ones are left. */
export async function takeListed(list: ListedOut[], wallet: string, how: How, on: (s: Status) => void, onFewer: (left: ListedOut[]) => void): Promise<Receipt> {
  const signed = list.map((x) => x.signed);
  try { return await takeOpenOffers(OUT.contract, signed, wallet, how, gainOf(list), varialSigner, on); }
  catch (e) { // nothing was sent
    const good = await takeable(OUT.contract, signed, wallet, how), left = list.filter((x) => good.includes(x.signed));
    if (!left.length || left.length === list.length) throw e;
    onFewer(left);
    return takeOpenOffers(OUT.contract, good, wallet, how, gainOf(left), varialSigner, on);
  }
}
