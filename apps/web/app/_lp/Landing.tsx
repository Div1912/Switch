"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { LiveCash } from "../../lib/LiveCash";
import { SaverDemo } from "../../lib/SaverDemo";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { ThemeToggle } from "../../lib/ThemeToggle";
import "./landing.css";

const sans = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--lp-font", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--lp-mono", display: "swap" });

const Arrow = () => (<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M4 9h10M10 5l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>);
const Mark = ({ s = 26 }: { s?: number }) => (
  <span className="l-mk" style={{ "--s": s + "px" } as React.CSSProperties} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="2.8" y="6.6" width="18.4" height="10.8" rx="5.4" /><path d="M6.6 9.6 9.2 12l-2.6 2.4M10.6 9.6 13.2 12l-2.6 2.4" strokeWidth="1.7" /><circle cx="17" cy="12" r="2.6" fill="#fff" stroke="none" /></svg>
  </span>
);
const Finger = () => (<svg viewBox="0 0 24 24" fill="none" stroke="var(--iris)" strokeWidth="1.3" strokeLinecap="round"><path d="M12 4a7 7 0 0 0-7 7v2" /><path d="M19 11a7 7 0 0 0-3-5.7" /><path d="M8.5 20c.8-1.8 1.5-4 1.5-7a2 2 0 1 1 4 0c0 1.5-.1 2.9-.4 4.2" /><path d="M12 13c0 3-.7 5.6-1.8 7.7M16.5 13.5c0 2-.3 4-.9 5.8M5 15c.2 1.2 0 2.4-.5 3.5" /></svg>);


export default function Landing() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current!;
    document.documentElement.classList.add("lp-on");
    gsap.registerPlugin(ScrollTrigger);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wide = matchMedia("(min-width: 901px)").matches; // the 3D card and the pinned hero need the room
    const q = <T extends Element>(s: string) => [...el.querySelectorAll<T>(s)];
    const one = <T extends Element>(s: string) => el.querySelector<T>(s)!;

    let lenis: Lenis | null = null;
    let tick: ((t: number) => void) | null = null;
    if (!reduced) {
      lenis = new Lenis({ lerp: 0.12 });
      lenis.on("scroll", ScrollTrigger.update);
      tick = (t: number) => lenis!.raf(t * 1000);
      gsap.ticker.add(tick); gsap.ticker.lagSmoothing(0);
    }
    const onScroll = () => one("#l-nav").classList.toggle("scrolled", scrollY > 40);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();

    const cleanups: (() => void)[] = [];
    const ctx = gsap.context(() => {
      // ----- reveals -----
      if (reduced) gsap.set(".l-rv", { opacity: 1, y: 0 });
      else {
        gsap.to(".l-hero .l-rv", { opacity: 1, y: 0, duration: 1.3, ease: "expo.out", stagger: 0.1, delay: 0.3 });
        q(".lp section:not(.l-hero) .l-rv").forEach((n) => gsap.to(n, { opacity: 1, y: 0, duration: 1.1, ease: "expo.out", scrollTrigger: { trigger: n, start: "top 88%" } }));
      }

      // ----- numbers roll into place like a slot machine -----
      q<HTMLElement>(".l-n .v").forEach((v) => {
        const str = v.dataset.to!, small = v.querySelector("small")!.outerHTML, digits = "01234567890123456789".split("");
        v.innerHTML = `<span class="l-odo">${[...str].map((ch) => (/\d/.test(ch) ? `<span class="col" data-d="${ch}">${digits.map((d) => `<span>${d}</span>`).join("")}</span>` : `<span class="st">${ch}</span>`)).join("")}</span>${small}`;
      });
      const roll = () => q<HTMLElement>(".l-odo .col").forEach((c, i) => { c.style.transitionDelay = `${i * 0.09}s`; c.style.transform = `translateY(-${10 + +c.dataset.d!}em)`; });
      if (reduced) roll(); else ScrollTrigger.create({ trigger: "#l-nums", start: "top 80%", once: true, onEnter: roll });

      // ----- statement: every word sharpens out of a blur as you scroll -----
      {
        const st = one<HTMLElement>("#l-statement"); st.dataset.orig ??= st.innerHTML; const html = st.dataset.orig.replace(/<em>(.*?)<\/em>/g, "\u0001$1\u0002");
        st.innerHTML = html.split(" ").map((w) => `<span class="w${w.includes("\u0001") ? " soft" : ""}">${w.replace(/[\u0001\u0002]/g, "")}</span>`).join(" ");
        if (reduced) gsap.set("#l-statement .w", { opacity: 1, filter: "none", y: 0 });
        else gsap.to("#l-statement .w", { opacity: 1, filter: "blur(0px)", y: 0, stagger: 0.06, ease: "none", scrollTrigger: { trigger: "#l-statement", start: "top 80%", end: "bottom 45%", scrub: true } });
      }

      // ----- oracle list: one price feed lights up at a time -----
      { const w = q("#l-wlist span"); let i = 0; const id = setInterval(() => { w.forEach((x, j) => x.classList.toggle("on", j === i)); i = (i + 1) % w.length; }, 1300); cleanups.push(() => clearInterval(id)); }

      if (!reduced) gsap.fromTo("#l-giant", { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, ease: "none", scrollTrigger: { trigger: "#l-giant", start: "top bottom", end: "bottom bottom", scrub: true } });

      // ----- hero: the panel colour drifts lilac -> lemon -> peach -> sage -> rose as you scroll through the pinned hero -----
      if (!reduced && wide) {
        const hl = q<HTMLElement>(".l-hero .l-lyr");
        const ht = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: ".l-hero", start: "top top", end: "bottom bottom", scrub: true } });
        ht.to({}, { duration: 0.3 });
        hl.forEach((l, i) => { ht.to(l, { opacity: 1, duration: 0.7 }, 0.3 + i * 1); if (i > 0) ht.to(hl[i - 1], { opacity: 0, duration: 0.7 }, 0.3 + i * 1); });
        ht.to({}, { duration: 0.3 });
      }

      // ----- iOS Notification Center deck sink: outgoing page sinks back into depth as the next page crosses over it -----
      if (!reduced) {
        if (wide) gsap.fromTo(".l-hero-card",
          { scale: 1, yPercent: 0, opacity: 1 },
          { scale: 0.88, yPercent: 24, opacity: 0.14, ease: "none", immediateRender: false, scrollTrigger: { trigger: ".l-hero", start: "bottom bottom", end: "bottom top", scrub: true } }
        );
        [
          ["#l-checks", "#l-checks > .l-wrap"],
          [".l-statement", ".l-statement > .l-wrap"],
          ["#l-cash", "#l-cash > .l-wrap"],
        ].forEach(([sec, inner]) => {
          gsap.fromTo(inner,
            { scale: 1, y: 0, opacity: 1 },
            { scale: 0.93, y: 52, opacity: 0.22, ease: "none", immediateRender: false, scrollTrigger: { trigger: sec, start: "bottom 72%", end: "bottom top", scrub: true } }
          );
        });
        gsap.fromTo(".l-cta",
          { scale: 1, y: 0, opacity: 1 },
          { scale: 0.92, y: 48, opacity: 0.25, ease: "none", immediateRender: false, scrollTrigger: { trigger: ".l-cta", start: "bottom 72%", end: "bottom top", scrub: true } }
        );
      }
    }, el);

    // ----- the 3D card (loaded on demand) -----
    let disposeScene: (() => void) | null = null, gone = false;
    // The demo starts in the middle (l-flat) and makes room when the card is ready. It stays there with no card: a narrow
    // window, no WebGL, a slow download, or a demo that somebody already started.
    const opened = performance.now();
    if (wide) import("./scene").then((m) => {
      if (gone || performance.now() - opened > 5000 || !el.querySelector('.sd[data-stage="idle"]')) return;
      disposeScene = m.initScene(el, one<HTMLCanvasElement>("#l-stage"))?.dispose ?? null;
      if (disposeScene) el.classList.remove("l-flat");
    }).catch(() => {});

    return () => {
      gone = true; disposeScene?.(); el.classList.add("l-flat");
      cleanups.forEach((c) => c());
      ctx.revert(); ScrollTrigger.getAll().forEach((s) => s.kill());
      removeEventListener("scroll", onScroll);
      if (tick) gsap.ticker.remove(tick);
      lenis?.destroy();
      document.documentElement.classList.remove("lp-on");
    };
  }, []);

  return (
    <div ref={root} className={`lp l-flat ${sans.variable} ${mono.variable}`}>
      <canvas id="l-stage" aria-hidden="true" />

      <div className="l-nav" id="l-nav"><div className="l-wrap"><div className="l-nav-in">
        <Link className="l-logo" href="/"><Mark />SWITCH</Link>
        <nav className="l-links"><Link href="/try">Try it</Link><Link href="/leave">Can you leave?</Link><Link href="/offer">Make an offer</Link><Link href="/proof">Proof</Link></nav>
        <div className="l-actions"><ThemeToggle variant="lp" /><Link className="l-btn l-dark" href="/login">Launch app</Link></div>
      </div></div></div>

      <section className="l-hero">
        <div className="l-hero-card l-grain" id="l-hero">
          {[0, 1, 2, 3].map((i) => <div key={i} className={`l-lyr s${i}`} />)}
          <div className="l-hero-copy">
            <div className="l-badge l-mono"><b />Blend V2 on Stellar · live on Testnet</div>
            <h1 className="l-h1 l-rv">The pool can&apos;t pay.<br /><span className="l-soft">Leave anyway.</span></h1>
            <p className="l-lede l-rv">Your savings are lent out and the pool does not have the cash to pay you. SWITCH hands them to someone who wants to save. They pay you, the pool pays nothing.</p>
            <div className="l-rv"><SaverDemo /></div>
          </div>
          <div className="l-hint l-mono">Scroll<i /></div>
        </div>
      </section>

      <section className="l-sec" id="l-cash"><div className="l-wrap">
        <div className="l-split"><div className="l-hglass"><div className="l-eyebrow l-mono">Why it matters</div><h2 className="l-h2 l-rv">Your savings<br /><span className="l-soft">are lent out.</span></h2></div>
          <p>A pool or vault can only pay you with the cash it still has. When that runs out, you wait. <Link href="/leave">Check whether you could leave today</Link>.</p></div>
        <div className="l-fee">
          <div className="l-fee-in" style={{ display: "grid", gap: 18, alignContent: "start" }}><h3>One offer. Any buyer.</h3>
            <p><b>You sign.</b> What you hold, and the most you would give up. It names no buyer and costs nothing.</p>
            <p><b>The discount rises from zero.</b> The first buyer who finds it worth it takes it.</p>
            <p><b>You trade places.</b> Their money goes to you and your savings go to them, in one transaction.</p>
            <p><b>Who buys?</b> Someone who was going to save there anyway. They get the same savings for less. At 1% off, 10,000 USDC of savings costs 9,900. That is 77 days of interest at the main Blend pool&apos;s rate on Dec 30, on day one.</p>
            <p><Link href="/offer">Make an offer on Testnet</Link></p>
          </div>
          <LiveCash />
        </div>
        <div className="l-nums" id="l-nums" style={{ marginTop: 72 }}>
          <div className="l-n"><div className="v" data-to="1"><small>tx</small></div><p>The money and the savings change hands together.</p></div>
          <div className="l-n"><div className="v" data-to="0"><small>USDC</small></div><p>That is what the pool has to pay.</p></div>
          <div className="l-n"><div className="v" data-to="0"><small>admins</small></div><p>Nobody else can change your offer or hold your money.</p></div>
          <div className="l-n"><div className="v" data-to="72"><small>tests</small></div><p>Contract tests, on the real Blend V2 pool code.</p></div>
        </div>
      </div></section>

      <section className="l-sec" id="l-checks"><div className="l-wrap">
        <div className="l-hglass" style={{ marginBottom: 72 }}><div className="l-eyebrow l-mono">On chain checks</div><h2 className="l-h2 l-rv">Three rules.<br /><span className="l-soft">Enforced in the contract.</span></h2></div>
        <div className="l-gcards">
          <div className="l-gcard"><div className="inner" /><div className="l-gvis"><div className="l-fp"><Finger /><i className="scan" /></div></div><div className="k l-mono">01 · Your signature</div><h3>Only your exact offer.</h3><p>You sign what you hold and the least you accept. Nobody can change it, and you can cancel it.</p></div>
          <div className="l-gcard"><div className="inner" /><div className="l-gvis"><div className="l-wlist" id="l-wlist"><span>First minute <i>200 USDC</i></span><span>Halfway <i>198 USDC</i></span><span>At the end <i>196 USDC</i></span></div></div><div className="k l-mono">02 · Your lowest price</div><h3>Never below it.</h3><p>With a 2% limit, 200 USDC never sells for less than 196. The first buyer who likes the price takes it.</p></div>
          <div className="l-gcard"><div className="inner" /><div className="l-gvis"><div className="l-zero"><span>Paid by the pool <i>0</i></span><span>Held by SWITCH <i>0</i></span><span>Admins <i>0</i></span></div></div><div className="k l-mono">03 · All or nothing</div><h3>One transaction, or none.</h3><p>If any part fails, everything undoes and your savings stay where they were.</p></div>
        </div>
      </div></section>

      <section className="l-statement"><div className="l-wrap"><p id="l-statement">You should be able to leave when <em>you want to</em>, and not when the pool can afford it: in one step, with nothing left to trust but the contract.</p><span className="sig l-mono">SWITCH · Stellar Testnet · unaudited</span></div></section>

      <section className="l-cta l-grain">
        <div className="l-cta-glass">
          <h2 className="l-h2 l-rv">Ready to leave?</h2>
          <p className="l-rv">Sign an offer on your own Testnet deposit and share it as a link. Owe money instead? <Link href="/exit" style={{ textDecoration: "underline" }}>Move the whole loan</Link> to another pool.</p>
          <div className="l-ctas l-rv"><Link className="l-btn l-dark l-big" href="/offer">Make an offer <span className="l-dot"><Arrow /></span></Link><Link className="l-link" href="/leave">Can you leave today?</Link></div>
        </div>
      </section>

      <footer className="l-foot-wrap"><div className="l-wrap">
        <div className="l-foot">
          <div><Link className="l-logo" href="/"><Mark />SWITCH</Link><p className="tagl">A way out of lending pools on Stellar Testnet. Unaudited.</p></div>
          <div><h6>Product</h6><Link href="/try">Try it</Link><Link href="/leave">Can you leave?</Link><Link href="/offer">Make an offer</Link><Link href="/login">Launch app</Link></div>
          <div><h6>Trust</h6><Link href="/proof">Proof</Link><a href="https://github.com/Div1912/Switch/tree/full-orbit" target="_blank" rel="noreferrer">Source code</a></div>
          <div><h6>Network</h6><a href="https://stellar.expert/explorer/testnet" target="_blank" rel="noreferrer">Stellar Testnet</a><a href="https://varialwallet.com" target="_blank" rel="noreferrer">Varial (Freighter)</a></div>
        </div>
        <div className="l-giant" id="l-giant">SWITCH</div>
      </div></footer>
    </div>
  );
}
