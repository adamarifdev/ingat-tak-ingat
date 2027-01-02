import { useLayoutEffect, useRef, type ReactNode } from "react";

// Move actual revealed slots to one point. A pile travels as a single
// packet and unusually large hands collapse behind their first six cards.
export function Gather({
  children,
  done,
}: {
  children: ReactNode;
  done: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const finish = useRef(done);
  finish.current = done;
  useLayoutEffect(() => {
    const el = root.current!;
    const stop = () => finish.current();
    if (
      document.hidden ||
      !el.offsetWidth ||
      !el.animate ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      stop();
      return;
    }
    const box = el.getBoundingClientRect();
    const scale = box.width / el.offsetWidth;
    const ring = el.querySelector(".seatRing")!.getBoundingClientRect();
    const x = ring.left + ring.width / 2,
      y = ring.top + ring.height / 2;
    const size = Math.min(ring.width * 0.08, ring.height * 0.17);
    const flights = Array.from(
      el.querySelectorAll<HTMLElement>(".overviewSeat,.overviewPiles"),
    ).flatMap((group) =>
      Array.from(
        group.querySelectorAll<HTMLElement>(
          ".overviewSlot:not(.vacant),.pileStack:not([data-pile-count='0']) .card",
        ),
      ).map((card, i) => ({ card, i, r: card.getBoundingClientRect() })),
    );
    const animations: Animation[] = [];
    for (const { card, i, r } of flights) {
      if (i >= 6) {
        card.style.visibility = "hidden";
        continue;
      }
      if (!r.width) continue;
      const dx = (x - r.left - r.width / 2) / scale,
        dy = (y - r.top - r.height / 2) / scale;
      const pose = (t: number, angle: number) => {
        const zoom = 1 + (size / r.width - 1) * t;
        return `translate3d(${dx * t}px,${dy * t}px,0) scale(${zoom}) rotateY(${angle}deg)`;
      };
      const timing = {
        delay: 240 + 36 * i,
        duration: 610,
        fill: "forwards" as const,
        easing: "cubic-bezier(.35,0,.19,1)",
      };
      const face = card.querySelector(".finalFace,.faceArtwork");
      const frames = [
        { transform: pose(0, 0), offset: 0 },
        { transform: pose(1, 0), offset: 1 },
      ];
      if (face) {
        // Switch surfaces edge-on. Both sides use the actual card footprint.
        frames.splice(1, 0, { transform: pose(0.38, 90), offset: 0.38 });
        animations.push(
          face.animate(
            [
              { opacity: 1 },
              { opacity: 1, offset: 0.379 },
              { opacity: 0, offset: 0.38 },
              { opacity: 0 },
            ],
            timing,
          ),
        );
      }
      animations.push(card.animate(frames, timing));
    }
    const timer = setTimeout(stop, 1090);
    window.addEventListener("resize", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", stop);
      document.removeEventListener("visibilitychange", stop);
      for (const a of animations) a.cancel();
    };
  }, []);
  return (
    <div className="gatherCards" ref={root}>
      {children}
    </div>
  );
}
