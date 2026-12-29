"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { MakeOffer, TakeOffer } from "../../lib/Offer";
import { ThemeToggle } from "../../lib/ThemeToggle";

// Where every shared offer link opens (the offer is in the part after #), and the offer page for people outside the app.
// Signed in, the same thing is /app/leave.
export default function OfferPage() {
  const [hash, setHash] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setHash(window.location.hash.slice(1));
    read(); window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return (
    <>
      <header className="wrap topbar">
        <Link href="/" className="brand"><span className="brand-mark" />SWITCH</Link>
        <div className="row"><span className="badge">Stellar Testnet</span><ThemeToggle /><Link href="/leave" className="btn btn-ghost btn-sm">Mainnet cash</Link></div>
      </header>
      <main className="wrap" style={{ display: "grid", gap: 20, padding: "24px 24px 48px" }}>
        {hash === null ? null : hash ? <TakeOffer text={hash} /> : <MakeOffer />}
      </main>
      <footer className="wrap footer">SWITCH is experimental software on Stellar Testnet. It is unaudited.</footer>
    </>
  );
}
