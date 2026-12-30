import type { Metadata } from "next";
import Link from "next/link";
import { Save } from "../../lib/Save";
import { ThemeToggle } from "../../lib/ThemeToggle";

export const metadata: Metadata = { title: "SWITCH: save, and pay less" };

export default function SavePage() {
  return (
    <>
      <header className="wrap topbar">
        <Link href="/" className="brand"><span className="brand-mark" />SWITCH</Link>
        <div className="row"><span className="badge">Stellar Testnet</span><ThemeToggle /><Link href="/offer" className="btn btn-ghost btn-sm">Leave a pool</Link></div>
      </header>
      <main className="wrap" style={{ display: "grid", gap: 20, padding: "24px 24px 48px" }}><Save /></main>
      <footer className="wrap footer">SWITCH is experimental software on Stellar Testnet. It is unaudited.</footer>
    </>
  );
}
