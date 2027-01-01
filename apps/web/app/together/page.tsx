import Link from "next/link";
import type { Metadata } from "next";
import { NewSaverDemo } from "../../lib/NewSaverDemo";
import { TogetherDemo } from "../../lib/TogetherDemo";
import { TogetherDesk } from "../../lib/TogetherDesk";
import { ThemeToggle } from "../../lib/ThemeToggle";

export const metadata: Metadata = { title: "Sign your way out | SWITCH", description: "Sign your way out on the day you save. If the pool runs dry, the next borrower who pays back lets you out in the same transaction. Try it on Stellar Testnet, with no wallet." };

export default function TogetherPage() {
  return (
    <>
      <header className="wrap topbar">
        <Link href="/" className="brand"><span className="brand-mark" />SWITCH</Link>
        <div className="row"><span className="badge" style={{ whiteSpace: "nowrap" }}>Testnet<span className="max-[560px]:hidden"> · no wallet needed</span></span><ThemeToggle /><Link href="/proof" className="btn btn-ghost btn-sm">Proof</Link></div>
      </header>
      <main className="wrap" style={{ display: "grid", gap: 20, padding: "24px 24px 48px" }}>
        <div>
          <h1 style={{ margin: "0 0 6px" }}>Sign your way out on the day you save.</h1>
          <p className="muted" style={{ margin: 0, maxWidth: 660 }}>If the pool runs dry, the next borrower who pays back lets you out: their money becomes your withdrawal, in one transaction. A borrower who moves the loan to another pool can do the same. So can somebody who comes to save.</p>
        </div>
        <TogetherDesk>
          <div style={{ display: "grid", gap: 14 }}>
            <TogetherDemo />
            <NewSaverDemo />
            <p className="muted" style={{ margin: 0, maxWidth: 560, fontSize: 14 }}>
              The pools are made for each run only and run Blend&apos;s own code. We play all the people, each with its own test account
              made in your browser. In a terminal: <span className="mono" style={{ whiteSpace: "nowrap" }}>npm run demo:together</span>.
              No way out signed? <Link href="/try">Sell your place to a new saver</Link>.
            </p>
          </div>
        </TogetherDesk>
      </main>
      <footer className="wrap footer">SWITCH is experimental software on Stellar Testnet. It is unaudited.</footer>
    </>
  );
}
