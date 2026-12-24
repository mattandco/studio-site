"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { startPaper } from "@/lib/paper";

const EO = "cubic-bezier(.16,1,.3,1)";
const EW = "cubic-bezier(.77,0,.18,1)";
const WIPE = [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }];
const WIPE_RTL = [{ clipPath: "inset(0 0 0 100%)" }, { clipPath: "inset(0 0 0 0%)" }];
const UP = [
  { opacity: 0, transform: "translateY(44px)" },
  { opacity: 1, transform: "none" },
];

// Which parts of a page reveal, and how. The design marks these on each element.
const REVEALS: [string, string][] = [
  ["rule", ".hero-caption, .rule-label, .case-facts, .post-meta, .post-short, .post-sources, .language-row, .fact-row"],
  ["lines", ".hero-title, .statement, .procurement-line, .type-cta, .case-title, .case-summary, .insights-title, .insights-intro, .post-title, .next-capability, .post-body blockquote"],
  ["up", ".hero-lede, .hero-links, .work-lead-text, .work-second-text, .work-card-text, .contact-row, .closing-text, .breadcrumb, .on-this-page, .body-heading, .note-line, .post-lead, .post-body > p, .post-author, .footer-row, .next-case-label, .service-note"],
  ["rows", ".services, .numbered, .standards, .insights-list, .more-list, .questions"],
  ["kids", ".about-text, .procurement-list, .team-list, .service-intro, .case-body section > p, .plan-grid"],
  ["img", ".work-image, .work-mock, .stack-first"],
];

// The six dots of the logo, which follow the pointer everywhere. Each trails at its own speed.
const DOTS = [
  { colour: "#D9480F", x: -6, y: -12, ease: 0.34 },
  { colour: "#2457D6", x: -6, y: 0, ease: 0.27 },
  { colour: "#138A55", x: -6, y: 12, ease: 0.2 },
  { colour: "#B57A00", x: 6, y: -12, ease: 0.3 },
  { colour: "#7B3FE4", x: 6, y: 0, ease: 0.23 },
  { colour: "#D6246E", x: 6, y: 12, ease: 0.16 },
];

type Pending = { el: Element; animations: Animation[] };

function tintFor(path: string) {
  return DOTS[path.length % DOTS.length].colour;
}

/** All the site's movement in one place. Everything is skipped for reduced motion. */
export default function Motion() {
  const path = usePathname();
  const canvas = useRef<HTMLCanvasElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const pending = useRef<Pending[]>([]);
  const covered = useRef(false);

  // The paper background, the header and the dot cursor live for the whole visit.
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    let stopPaper = () => {};
    if (canvas.current && !connection?.saveData) {
      try {
        stopPaper = startPaper(canvas.current, reduced);
      } catch {
        // Without WebGL the page is simply plain white.
      }
    }

    const bar = document.querySelector<HTMLElement>(".header-bar");
    const hero = () => document.querySelector<HTMLElement>(".hero-display");
    let lastY = window.scrollY;
    let frame = 0;
    const tick = () => {
      frame = 0;
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      if (bar) {
        if (y < 60) bar.dataset.state = "top";
        else if (dy > 3 && y > 200) bar.dataset.state = "hide";
        else if (dy < -4) bar.dataset.state = "up";
      }
      if (reduced) return;
      const vh = window.innerHeight;
      const display = hero();
      if (display) display.style.translate = `0 ${(-Math.min(y, vh) * 0.12).toFixed(1)}px`;
      document.querySelectorAll<HTMLElement>(".about-line").forEach((line) => {
        const box = line.getBoundingClientRect();
        const start = vh * 0.88;
        const end = vh * 0.38;
        const progress = Math.min(1, Math.max(0, (start - box.top) / (start - end)));
        const words = Array.from(line.children) as HTMLElement[];
        words.forEach((word, index) => {
          const on = Math.min(1, Math.max(0, (progress * (words.length + 1.5) - index) / 2.5));
          word.style.opacity = String(0.45 + 0.55 * on);
        });
      });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    tick();

    // The pointer: the six dots follow the mouse everywhere on a fine pointer. Over anything that can be
    // pressed they draw together into one blue dot, a little larger, over about two thirds of a second; pressing squeezes
    // it; leaving lets them spread out again (Matthew, 10 November 2026). Sizes are a timed ease-in-out
    // tween, so the change reads as a gather, not a switch.
    const fine = window.matchMedia("(pointer: fine)").matches && !reduced;
    const PRESS = "a, button, [role='button'], input, select, textarea, label, summary";
    const BLUE = 1;
    const GATHER_MS = 680;
    const SQUEEZE_MS = 180;
    type Tween = { from: number; to: number; t0: number };
    let mx = 0;
    let my = 0;
    let on = false;
    let cursorFrame = 0;
    let gather: Tween = { from: 0, to: 0, t0: 0 };
    let squeeze: Tween = { from: 0, to: 0, t0: 0 };
    const dots = Array.from(cursor.current?.children ?? []) as HTMLElement[];
    const places = DOTS.map(() => ({ x: 0, y: 0 }));
    const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const band = (a: number, b: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const valueAt = (tween: Tween, duration: number, now: number) => {
      const t = Math.min(1, Math.max(0, (now - tween.t0) / duration));
      return tween.from + (tween.to - tween.from) * inOut(t);
    };
    const follow = (time?: number) => {
      cursorFrame = 0;
      const now = time ?? performance.now();
      const g = valueAt(gather, GATHER_MS, now);
      const p = valueAt(squeeze, SQUEEZE_MS, now);
      const spread = 1 - g;
      let moving = now - gather.t0 < GATHER_MS || now - squeeze.t0 < SQUEEZE_MS;
      dots.forEach((dot, index) => {
        const place = places[index];
        const { x, y, ease } = DOTS[index];
        const tx = mx + x * spread;
        const ty = my + y * spread;
        place.x += (tx - place.x) * ease;
        place.y += (ty - place.y) * ease;
        if (Math.abs(tx - place.x) + Math.abs(ty - place.y) > 0.2) moving = true;
        dot.style.translate = `${place.x.toFixed(1)}px ${place.y.toFixed(1)}px`;
        const size = index === BLUE ? (1 + 0.8 * g) * (1 - 0.24 * p) : 1 - band(0.2, 1, g);
        dot.style.transform = `scale(${size.toFixed(3)})`;
      });
      if (moving) cursorFrame = requestAnimationFrame(follow);
    };
    const kick = () => {
      if (!cursorFrame) cursorFrame = requestAnimationFrame(follow);
    };
    const tweenTo = (tween: Tween, goal: number, duration: number): Tween => {
      if (goal === tween.to) return tween;
      const now = performance.now();
      const next = { from: valueAt(tween, duration, now), to: goal, t0: now };
      kick();
      return next;
    };
    const show = (next: boolean) => {
      if (next === on) return;
      on = next;
      if (next) {
        places.forEach((place, index) => {
          place.x = mx + DOTS[index].x;
          place.y = my + DOTS[index].y;
        });
        document.documentElement.classList.add("dots");
      } else {
        document.documentElement.classList.remove("dots");
        gather = { from: 0, to: 0, t0: 0 };
        squeeze = { from: 0, to: 0, t0: 0 };
        dots.forEach((dot) => {
          dot.style.transform = "";
        });
      }
      dots.forEach((dot, index) => {
        dot.style.transitionDelay = `${next ? index * 40 : (5 - index) * 25}ms`;
        dot.style.scale = next ? "1" : "0";
      });
      if (next) kick();
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      mx = event.clientX;
      my = event.clientY;
      if (!on) show(true);
      else kick();
      const target = event.target as Element | null;
      gather = tweenTo(gather, target?.closest?.(PRESS) ? 1 : 0, GATHER_MS);
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      if (gather.to === 1) squeeze = tweenTo(squeeze, 1, SQUEEZE_MS);
    };
    const onUp = () => {
      squeeze = tweenTo(squeeze, 0, SQUEEZE_MS);
    };
    const onLeave = () => show(false);
    if (fine) {
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerdown", onDown, { passive: true });
      window.addEventListener("pointerup", onUp, { passive: true });
      window.addEventListener("pointercancel", onUp, { passive: true });
      document.addEventListener("mouseleave", onLeave);
      window.addEventListener("blur", onLeave);
    }
    return () => {
      stopPaper();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("blur", onLeave);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(cursorFrame);
    };
  }, []);

  // Reveals, re-run for each page.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !Element.prototype.animate) return;
    const intro = (window as Window & { __nvCovered?: boolean }).__nvCovered === true;
    covered.current = intro || covered.current;
    const vh = window.innerHeight;
    const made = new Map<Element, Animation[]>();
    const tint = tintFor(path);
    const wipe = document.dir === "rtl" ? WIPE_RTL : WIPE;
    const prepare = (element: Element, kind: string) => {
      const list: Animation[] = [];
      const make = (node: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
        const animation = node.animate(frames, { fill: "backwards", ...options });
        animation.pause();
        list.push(animation);
      };
      if (kind === "rule") make(element, wipe, { duration: 1900, easing: EW });
      if (kind === "up") make(element, UP, { duration: 1600, easing: EO });
      if (kind === "lines") {
        make(element, [{ opacity: 0, transform: "translateY(32px)" }, { opacity: 1, transform: "none" }], { duration: 1700, easing: EO });
        const colour = getComputedStyle(element).color;
        make(element, [{ color: tint }, { color: tint, offset: 0.45 }, { color: colour }], { duration: 3000, easing: "ease-in-out" });
      }
      if (kind === "rows") Array.from(element.children).forEach((child, index) => make(child, wipe, { duration: 1900, delay: index * 170, easing: EW }));
      if (kind === "kids") Array.from(element.children).forEach((child, index) => make(child, UP, { duration: 1600, delay: index * 130, easing: EO }));
      if (kind === "img") {
        make(element, [{ clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)" }], { duration: 2100, easing: EW });
        const layer = element.querySelector(".px");
        if (layer) make(layer, [{ scale: "1.4" }, { scale: "1" }], { duration: 3200, easing: EO });
      }
      made.set(element, list);
    };
    const play = (element: Element, extra: number) => {
      (made.get(element) ?? []).forEach((animation) => {
        try {
          const timing = animation.effect?.getTiming();
          animation.effect?.updateTiming({ delay: Number(timing?.delay ?? 0) + extra });
          animation.play();
        } catch {
          animation.cancel();
        }
      });
    };
    const waiting = new Set<Element>();
    const reveal = (element: Element) => {
      if (!waiting.delete(element)) return;
      observer.unobserve(element);
      if (covered.current) pending.current.push({ el: element, animations: [] });
      else play(element, 0);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) reveal(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px" }
    );
    REVEALS.forEach(([kind, selector]) => {
      document.querySelectorAll(selector).forEach((element) => {
        if (made.has(element)) return;
        // Above the fold, with nothing covering the page, content simply stays put.
        if (!covered.current && element.getBoundingClientRect().top < vh * 0.92) return;
        prepare(element, kind);
        waiting.add(element);
        observer.observe(element);
      });
    });
    // The last lines of a page can never rise past that 8% mark, so the end of the page shows whatever is left.
    const atEnd = () => {
      const end = document.documentElement.scrollHeight - window.innerHeight * 0.08;
      if (window.scrollY + window.innerHeight >= end) waiting.forEach((element) => reveal(element));
    };
    window.addEventListener("scroll", atEnd, { passive: true });
    window.addEventListener("resize", atEnd);
    atEnd();
    const uncover = () => {
      covered.current = false;
      const list = pending.current.splice(0).filter(({ el }) => el.isConnected);
      list.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      list.forEach(({ el }, index) => play(el, index * 110));
    };
    window.addEventListener("nv-uncover", uncover);

    // The contents list marks where you are.
    const toc = document.querySelector<HTMLElement>(".on-this-page");
    let spy: IntersectionObserver | undefined;
    if (toc) {
      const dot = toc.querySelector<HTMLElement>(".toc-dot");
      spy = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            toc.querySelectorAll<HTMLAnchorElement>("a").forEach((link) => {
              const current = link.getAttribute("href") === `#${entry.target.id}`;
              link.classList.toggle("is-current", current);
              if (current && dot) {
                dot.style.opacity = "1";
                dot.style.translate = `0 ${link.offsetTop + link.offsetHeight / 2 - 3}px`;
              }
            });
          });
        },
        { rootMargin: "-30% 0px -60% 0px" }
      );
      toc.querySelectorAll<HTMLAnchorElement>("a").forEach((link) => {
        const section = document.getElementById((link.getAttribute("href") ?? "").slice(1));
        if (section) spy?.observe(section);
      });
    }
    return () => {
      observer.disconnect();
      spy?.disconnect();
      window.removeEventListener("nv-uncover", uncover);
      window.removeEventListener("scroll", atEnd);
      window.removeEventListener("resize", atEnd);
      made.forEach((list) => list.forEach((animation) => animation.finish?.()));
    };
  }, [path]);

  return (
    <>
      <canvas ref={canvas} aria-hidden="true" className="paper" />
      <div ref={cursor} aria-hidden="true" className="dot-cursor">
        {DOTS.map(({ colour }) => (
          <span key={colour} style={{ background: colour }} />
        ))}
      </div>
    </>
  );
}
