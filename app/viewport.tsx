"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

// Long lists have explicit pages; no page needs an overflowing scroll container.
export function Paged({items, perPage = 1, label}: {items: ReactNode[]; perPage?: number; label: string}) {
  const [page, setPage] = useState(0);
  const count = Math.max(1, Math.ceil(items.length / perPage));
  const current = Math.min(page, count - 1);
  useEffect(() => { if (page !== current) setPage(current); }, [page, current]);
  return <div className="paged">
    <div className="pagedItems">{items.slice(current * perPage, (current + 1) * perPage)}</div>
    {count > 1 && <div className="pager" aria-label={label}>
      <button type="button" className="round" aria-label={"Previous " + label} disabled={current === 0} onClick={() => setPage(current - 1)}><ArrowLeft /></button>
      <small>{label} · {current + 1}/{count}</small>
      <button type="button" className="round" aria-label={"Next " + label} disabled={current === count - 1} onClick={() => setPage(current + 1)}><ArrowRight /></button>
    </div>}
  </div>;
}

// Fit the active screen to the actual available viewport, including short landscape screens.
export function FitStage({children}: {children: ReactNode}) {
  const stage = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const a = stage.current, b = content.current;
    if (!a || !b) return;
    const fit = () => {
      const w = a.clientWidth, h = a.clientHeight;
      if (!w || !h || !b.offsetHeight) return;
      const scale = Math.min(1, Math.max(1, h - 8) / b.offsetHeight, w / Math.max(w, b.scrollWidth));
      b.style.setProperty("--screen-fit", String(scale));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(a); observer.observe(b);
    const viewport = window.visualViewport;
    const resize = () => {
      document.documentElement.style.setProperty("--visible-height", (viewport?.height || window.innerHeight) + "px");
      fit();
    };
    resize();
    viewport?.addEventListener("resize", resize);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      viewport?.removeEventListener("resize", resize);
      window.removeEventListener("resize", resize);
      document.documentElement.style.removeProperty("--visible-height");
    };
  }, []);
  return <div className="stage fitStage" ref={stage}><div className="fitContent" ref={content}>{children}</div></div>;
}
