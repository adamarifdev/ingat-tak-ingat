"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

// Long lists have explicit pages; no page needs an overflowing scroll container.
export function Paged({items, perPage = 1, label, focusIndex}: {items: ReactNode[]; perPage?: number; label: string; focusIndex?: number}) {
  const [page, setPage] = useState(0);
  const count = Math.max(1, Math.ceil(items.length / perPage));
  const current = Math.min(page, count - 1);
  useEffect(() => { if (page !== current) setPage(current); }, [page, current]);
  useEffect(() => { if (focusIndex !== undefined && focusIndex >= 0) setPage(Math.floor(focusIndex / perPage)); }, [focusIndex, perPage]);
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
export function FitStage({children, screenKey}: {children: ReactNode; screenKey: string}) {
  const stage = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const a = stage.current, b = content.current;
    if (!a || !b) return;
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const touch = window.matchMedia("(pointer: coarse)");
    let frame = 0;
    let settleTimers: ReturnType<typeof setTimeout>[] = [];
    let baseline = viewport?.height || window.innerHeight;
    let wasKeyboard = false;
    let focusPending = false;
    let lastWidth = window.innerWidth;
    const editable = () => {
      const target = document.activeElement;
      return target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement &&
          !target.readOnly && !target.disabled &&
          !["checkbox", "radio", "button", "submit", "range", "file", "color"].includes(target.type));
    };
    let lastScale: number | undefined;
    const applyScale = (scale: number) => {
      if (lastScale === scale) return;
      lastScale = scale;
      b.style.setProperty("--screen-fit", String(scale));
    };
    const fit = () => {
      if (root.classList.contains("keyboardEditing")) {
        applyScale(1);
        return;
      }
      const w = a.clientWidth, h = a.clientHeight;
      if (!w || !h || !b.offsetHeight) return;
      const scale = Math.min(1, Math.max(1, h - 8) / b.offsetHeight, w / Math.max(w, b.scrollWidth));
      applyScale(scale);
    };
    const resize = () => {
      const height = viewport?.height || window.innerHeight;
      if (Math.abs(window.innerWidth - lastWidth) > 80) {
        baseline = height;
        lastWidth = window.innerWidth;
        wasKeyboard = false;
      }
      const focused = editable();
      if (!focused) {
        baseline = Math.max(height, window.innerHeight);
        wasKeyboard = false;
        focusPending = false;
      }
      const keyboard = Math.max(baseline, window.innerHeight) - height > 110;
      if (keyboard && focused) {
        wasKeyboard = true;
        focusPending = false;
      }
      const editing = touch.matches && focused && (keyboard || focusPending || !wasKeyboard);
      root.classList.toggle("keyboardEditing", editing);
      // Visual viewport offsets are useful for the keyboard, but iOS can retain
      // stale landscape offsets after rotation. Use the CSS viewport otherwise.
      if (editing) {
        root.style.setProperty("--visible-height", height + "px");
        root.style.setProperty("--visible-top", (viewport?.offsetTop || 0) + "px");
      } else {
        root.style.removeProperty("--visible-height");
        root.style.removeProperty("--visible-top");
        if (!focused && (window.scrollX || window.scrollY)) window.scrollTo(0, 0);
      }
      fit();
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(resize);
    };
    // iOS reports viewport dimensions in several stages during rotation and
    // orientation unlock. Re-measure after layout settles, without polling.
    const settle = () => {
      settleTimers.forEach(clearTimeout);
      schedule();
      settleTimers = [80, 250, 500].map(delay => setTimeout(schedule, delay));
    };
    const onFocus = () => {
      if (editable()) {
        focusPending = true;
        wasKeyboard = false;
      }
      resize();
      schedule();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(a); observer.observe(b);
    resize();
    settle();
    window.addEventListener("orientationchange", settle);
    screen.orientation?.addEventListener("change", settle);
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", schedule);
    return () => {
      cancelAnimationFrame(frame);
      settleTimers.forEach(clearTimeout);
      window.removeEventListener("orientationchange", settle);
      screen.orientation?.removeEventListener("change", settle);
      observer.disconnect();
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", schedule);
      root.classList.remove("keyboardEditing");
      root.style.removeProperty("--visible-height");
      root.style.removeProperty("--visible-top");
    };
  }, [screenKey]);
  return <div className="stage fitStage" ref={stage}><div className="fitContent" ref={content}>{children}</div></div>;
}
