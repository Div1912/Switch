"use client";
// Add money. Receive: your name, address and QR, for every wallet. Swap: change one asset for another, or repay a debt with an asset you already have.
// Buy: through a Stellar anchor (SEP-24). Bridge: USDC from or to an EVM testnet with Circle CCTP V2. The tab, and what it starts with, can be set by the link that brought you here.
import Link from "next/link";
import { useState } from "react";
import { useApp } from "../../../lib/app-context";
import { clearSession } from "../../../lib/passkey";
import { PageHead, Pills } from "../../../lib/ui";
import BridgeTab from "./BridgeTab";
import BuyForm from "./BuyForm";
import Receive from "./Receive";
import SwapTab from "./SwapTab";

const TABS = [{ id: "receive", label: "Receive" }, { id: "swap", label: "Swap" }, { id: "buy", label: "Buy" }, { id: "bridge", label: "Bridge" }] as const;
type Tab = (typeof TABS)[number]["id"];
const NEEDS_VARIAL: Record<Exclude<Tab, "receive">, { title: string; text: string }> = {
  swap: { title: "Swapping needs a Varial wallet", text: "Stellar's exchange only accepts classic G… wallets, and you are signed in with a passkey wallet." },
  buy: { title: "Buying needs a Varial wallet", text: "The anchor signs you in with a classic G… wallet (SEP-10), and you are signed in with a passkey wallet." },
  bridge: { title: "Bridging needs a Varial wallet", text: "Transfers here are signed by a classic G… wallet on the Stellar side, and you are signed in with a passkey wallet." },
};

export default function Fund() {
  const { address } = useApp();
  // This page renders only in the browser (the app shell waits for the wallet first), so the URL is readable here.
  const [tab, setTab] = useState<Tab>(() => TABS.find((t) => t.id === new URLSearchParams(window.location.search).get("tab"))?.id ?? (address.startsWith("C") ? "receive" : "swap"));
  const passkey = address.startsWith("C");

  return (
    <>
      <PageHead title="Add money" sub="Receive from anyone, buy or bridge assets, change XLM and USDC on Stellar's exchange, or repay a loan with the asset you already have." />
      <Pills tabs={TABS.map((t) => t.label)} tab={TABS.findIndex((t) => t.id === tab)} onTab={(i) => setTab(TABS[i].id)} />
      {tab === "receive" ? <Receive /> : passkey ? (
        <div className="gate">
          <h2>{NEEDS_VARIAL[tab].title}</h2>
          <p>{NEEDS_VARIAL[tab].text} Connect Varial (formerly Freighter) to continue. Your passkey wallet stays as it is, and it can still receive money.</p>
          <div className="actions">
            <Link href="/login?choose=1" onClick={clearSession} className="btn btn-primary">Connect Varial</Link>
            <button className="btn btn-ghost" onClick={() => setTab("receive")}>Receive money instead</button>
          </div>
        </div>
      ) : tab === "swap" ? <SwapTab /> : tab === "buy" ? <div className="app-grid"><BuyForm /></div> : <BridgeTab />}
    </>
  );
}
