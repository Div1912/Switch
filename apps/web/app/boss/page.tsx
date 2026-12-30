import Link from "next/link";
import type { Metadata } from "next";
import { BossDemo } from "../../lib/BossDemo";
import { ThemeToggle } from "../../lib/ThemeToggle";

export const metadata: Metadata = { title: "Be the bad boss | SWITCH", description: "You promised a salary. Try every way out of paying it, on Stellar Testnet, with no wallet." };

export default function Boss() {
  return (
    <>
      <header className="wrap topbar">
        <Link href="/" className="brand"><span className="brand-mark" />SWITCH</Link>
        <div className="row"><span className="badge" style={{ whiteSpace: "nowrap" }}>Testnet<span className="max-[560px]:hidden"> · no wallet needed</span></span><ThemeToggle /><Link href="/proof" className="btn btn-ghost btn-sm">Proof</Link></div>
      </header>
      <main className="wrap" style={{ display: "grid", gap: 20, padding: "24px 24px 48px" }}>
        <div>
          <h1 style={{ margin: "0 0 6px" }}>Be the bad boss.</h1>
          <p className="muted" style={{ margin: 0 }}>You promised a salary. Take your money back, crash the price, freeze the pool, or stop paying.</p>
        </div>
        <BossDemo />
        <p className="muted" style={{ margin: 0, maxWidth: 660 }}>
          The salary contract is the one the app uses. The pool and its dollar are made for this run only, so you can break them. In a
          terminal: <span className="mono" style={{ whiteSpace: "nowrap" }}>npm run demo:pay</span>. Prefer to be the saver? <Link href="/try">Leave a pool that can&apos;t pay</Link>.
        </p>
      </main>
      <footer className="wrap footer">SWITCH is experimental software on Stellar Testnet. It is unaudited.</footer>
    </>
  );
}
