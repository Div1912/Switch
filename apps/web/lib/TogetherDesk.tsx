"use client";
import { useEffect, useState, type ReactNode } from "react";
import { MakeOffer } from "./Offer";
import { TakeTogether } from "./TakeTogether";
import { PublicOuts } from "./WayOut";

/** /together: the no wallet demo (`children`) beside the desk for real wallets. A shared link carries its offers after the
 *  #, so they never reach a server, and whoever opens one sees the offers first. */
export function TogetherDesk({ children }: { children: ReactNode }) {
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash.slice(1));
    read(); window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  if (hash) return <><TakeTogether text={hash} /><h2 style={{ margin: "12px 0 0" }}>See how it works, with no wallet</h2>{children}<PublicOuts /></>;
  return <><div className="grid2" style={{ alignItems: "start" }}>{children}<div><MakeOffer together /></div></div><PublicOuts /></>;
}
