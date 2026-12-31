"use client";
// Way out: what this wallet signed for the day its pool has no cash, on top. Below it, handing the savings to one buyer
// with a link, and the no wallet run to watch first.
import Link from "next/link";
import { useApp } from "../../../lib/app-context";
import { MakeOffer } from "../../../lib/Offer";
import { MyOffers } from "../../../lib/MyOffers";
import { SaverDemo } from "../../../lib/SaverDemo";
import { PageHead } from "../../../lib/ui";
import { MyWayOut } from "../../../lib/WayOut";

export default function LeavePage() {
  const { address } = useApp();
  return (
    <>
      <PageHead title="Way out" sub="Sign once while the pool is fine. If it runs out of cash, a borrower who pays back or a new saver can let you out." />
      <MyWayOut wallet={address} />
      <p className="muted" style={{ margin: "0 0 20px", fontSize: 14 }}>Want to see a pool run dry first? <Link href="/together">Watch it with test accounts</Link>. Your wallet is not used.</p>
      <div className="section-row"><h2>Or hand your savings to a buyer</h2></div>
      <p className="muted" style={{ margin: "4px 0 16px" }}>You sign one offer and share the link with someone who wants to save. The buyer pays you, so it works even when the pool has no cash.</p>
      <div className="grid2">
        <MakeOffer wallet={address} />
        <section className="card" style={{ display: "grid", gap: 14 }}>
          <div>
            <h2 style={{ margin: "0 0 6px" }}>Watch it work first</h2>
            <p className="muted" style={{ margin: 0 }}>A test saver with 200 USDC, on real Testnet transactions. Your wallet is not used.</p>
          </div>
          <SaverDemo own={null} />
        </section>
      </div>
      <MyOffers wallet={address} />
    </>
  );
}
