"use client";
import { useRef, type ReactNode, type PointerEvent } from "react";

type Drag = {
  id: number;
  x: number;
  last: number;
  time: number;
  velocity: number;
  moving: boolean;
};
export function CollectionPager({
  page,
  count,
  go,
  render,
  label = "Cosmetic pages",
}: {
  label?: string;
  page: number;
  count: number;
  go: (p: number) => void;
  render: (p: number) => ReactNode;
}) {
  const drag = useRef<Drag | null>(null),
    block = useRef(false),
    track = useRef<HTMLDivElement>(null);
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    block.current = false;
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      last: e.clientX,
      time: e.timeStamp,
      velocity: 0,
      moving: false,
    };
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !track.current) return;
    const delta = e.clientX - d.x;
    if (!d.moving && Math.abs(delta) < 7) return;
    if (!d.moving) {
      e.currentTarget.setPointerCapture(d.id);
      d.moving = block.current = true;
      track.current.style.transition = "none";
    }
    const dt = e.timeStamp - d.time;
    if (dt > 0) {
      d.velocity = (e.clientX - d.last) / dt;
      d.last = e.clientX;
      d.time = e.timeStamp;
    }
    const edge = (page === 0 && delta > 0) || (page === count - 1 && delta < 0);
    const width = e.currentTarget.getBoundingClientRect().width;
    track.current.style.setProperty(
      "--drag",
      100 * Math.max(-1, Math.min(1, delta / width)) * (edge ? 0.2 : 1) + "%",
    );
  }
  function end(e: PointerEvent<HTMLDivElement>, cancel = false) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moving || !track.current) return;
    track.current.style.removeProperty("transition");
    track.current.style.removeProperty("--drag");
    const dx = e.clientX - d.x,
      velocity = e.timeStamp - d.time < 90 ? d.velocity : 0;
    if (
      !cancel &&
      Math.abs(dx) > 10 &&
      Math.abs(dx + velocity * 155) >
        e.currentTarget.getBoundingClientRect().width * 0.22
    )
      go(page - Math.sign(dx + velocity * 155));
  }
  return (
    <div
      className="shelf"
      role="group"
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        e.currentTarget.focus({ preventScroll: true });
        go(page + (e.key === "ArrowRight" ? 1 : -1));
      }}
    >
      <div
        className="shelfClip"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => end(e)}
        onPointerCancel={(e) => end(e, true)}
        onLostPointerCapture={(e) => {
          if (e.target === e.currentTarget) end(e, true);
        }}
        onPointerLeave={(e) => {
          if (!drag.current?.moving) drag.current = null;
        }}
        onClickCapture={(e) => {
          if (block.current && e.detail) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <div
          className="shelfTrack"
          ref={track}
          style={{
            transform:
              "translate3d(calc(" + -page * 100 + "% + var(--drag, 0%)),0,0)",
          }}
        >
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className="shelfGrid" inert={i !== page}>
              {Math.abs(page - i) <= 1 && render(i)}
            </div>
          ))}
        </div>
      </div>
      <div className="shelfDots">
        {count > 1 &&
          Array.from({ length: count }, (_, i) => (
            <button
              key={i}
              aria-label={`Page ${i + 1} of ${count}`}
              aria-current={page === i ? "page" : undefined}
              onClick={() => go(i)}
            >
              <span />
            </button>
          ))}
      </div>
    </div>
  );
}
