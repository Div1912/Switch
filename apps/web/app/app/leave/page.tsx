"use client";
// Leave a pool, inside the app: the wallet's own savings on one side, the no wallet run to watch first on the other.
import { useApp } from "../../../lib/app-context";
import { MakeOffer } from "../../../lib/Offer";
import { MyOffers } from "../../../lib/MyOffers";
import { SaverDemo } from "../../../lib/SaverDemo";
import { PageHead } from "../../../lib/ui";

export default function LeavePage() {
  const { address } = useApp();
  return (
    <>
      <PageHead title="Leave a pool" sub="Hand your savings to someone who wants to save. You sign one offer and share the link. The buyer pays you, so it works even when the pool has no cash." />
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
