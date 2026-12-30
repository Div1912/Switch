"use client";
// The offers a wallet has signed. An offer is on chain only once somebody takes or cancels it, so losing its link would
// lose the offer. Each one is kept in this browser the moment it is signed, and, for a Varial wallet inside the app, with
// that wallet's other saved data, so it is there in another browser too.
import deploy from "../../cli/testnet.json";
import { decodeOffer, type SignedOffer } from "../../../sdk/seat";
import { getList, putSaved } from "./saved";

const SEAT = deploy.seatSwap.contract;
export const OFFERS_EVENT = "switch:offers";
const here = (wallet: string) => `switch:offers:${wallet}`;
const saved = `lines:${SEAT}`; // the database keeps one list of texts per contract under this kind of key
const ROOM = 15_000; // the most the database takes in one value

const readHere = (wallet: string): string[] => {
  try { const v = JSON.parse(localStorage.getItem(here(wallet)) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
};
const writeHere = (wallet: string, texts: string[]) => {
  if (texts.length) localStorage.setItem(here(wallet), JSON.stringify(texts)); else localStorage.removeItem(here(wallet));
};
const inDatabase = (wallet: string) => wallet.startsWith("G"); // a passkey wallet's settings stay in its browser
/** Newest first, as many as fit. */
const fit = (texts: string[]) => { const out = [...texts]; while (JSON.stringify(out).length > ROOM) out.pop(); return out; };

export function keepOffer(wallet: string, text: string) {
  try { writeHere(wallet, [text, ...readHere(wallet).filter((x) => x !== text)]); } catch { /* storage is full or off: the link on screen still works */ }
  dispatchEvent(new Event(OFFERS_EVENT));
}

export interface MyOffer extends SignedOffer { text: string }
/** Every offer known for this wallet, newest first, and whether another browser would find them too. */
export async function myOffers(wallet: string): Promise<{ list: MyOffer[]; everywhere: boolean }> {
  let texts = readHere(wallet), everywhere = false;
  if (inDatabase(wallet)) {
    const there = await getList(wallet, saved, "switch:none");
    const all = [...new Set([...texts, ...there])];
    const put = all.length === there.length || (await putSaved(wallet, saved, JSON.stringify(fit(all))));
    everywhere = put && localStorage.getItem(`switch:unsent:${wallet}:${saved}`) === null; // left there when the database did not take it
    texts = all;
  }
  const list = texts.flatMap((text) => { try { const s = decodeOffer(SEAT, text); return s.offer.seller === wallet ? [{ ...s, text }] : []; } catch { return []; } });
  return { list: list.sort((a, b) => (a.offer.id < b.offer.id ? 1 : -1)), everywhere };
}

/** Takes an offer that is over off the list. The chain is not changed. */
export async function forgetOffer(wallet: string, text: string) {
  writeHere(wallet, readHere(wallet).filter((x) => x !== text));
  if (inDatabase(wallet)) await putSaved(wallet, saved, JSON.stringify((await getList(wallet, saved, "switch:none")).filter((x) => x !== text)));
  dispatchEvent(new Event(OFFERS_EVENT));
}
