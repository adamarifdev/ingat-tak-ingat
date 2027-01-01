import { useCallback, useLayoutEffect, useRef, useState } from "react";

type View = "hand" | "opening" | "table" | "closing";

export function useTableCamera(allowed: boolean, gameId: string, powerDraw?: string) {
  const scene = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>("hand");
  const [targetDraw, setTargetDraw] = useState<string>();
  const cancelAuto = useRef<(() => void) | undefined>(undefined);
  const targeting = !!targetDraw && targetDraw === powerDraw;
  const visible = allowed && view !== "hand" && (!targetDraw || targeting);

  function open() {
    cancelAuto.current?.();
    // Reopening the table resumes the same unspent Jack or 8.
    setTargetDraw(powerDraw);
    setView(current => current === "hand" ? "opening" : current);
  }

  // Give the player time to read the face after the face-down flight.
  // Only a new draw restarts the preview, never a score or presence update.
  useLayoutEffect(() => {
    if (targetDraw && targetDraw !== powerDraw) {
      setTargetDraw(undefined);
      setView("hand");
    }
    if (!powerDraw) return;
    const landscape = matchMedia("(orientation: landscape)");
    const flightMs = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function preview() {
      clearTimeout(timer);
      if (!document.hidden && landscape.matches) {
        timer = setTimeout(open, flightMs + 2000);
      }
    }
    document.addEventListener("visibilitychange", preview);
    landscape.addEventListener("change", preview);
    preview();
    cancelAuto.current = () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", preview);
      landscape.removeEventListener("change", preview);
      cancelAuto.current = undefined;
    };
    return cancelAuto.current;
  }, [powerDraw]);

  useLayoutEffect(() => {
    setView("hand");
  }, [allowed, gameId]);

  useLayoutEffect(() => {
    const root = scene.current;
    if (!root || !visible) return;
    if (view === "table") {
      root.querySelector<HTMLButtonElement>('[data-camera-view="table"]')?.focus({ preventScroll: true });
      return;
    }
    const opening = view === "opening";
    const finish = () => {
      setView(opening ? "table" : "hand");
      if (!opening) requestAnimationFrame(() =>
        root.querySelector<HTMLButtonElement>('[data-camera-view="hand"]')?.focus({ preventScroll: true })
      );
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !root.animate) {
      finish();
      return;
    }

    // Measure before starting any transforms. FitStage can scale the whole
    // scene, so convert viewport distances back into local CSS pixels.
    const bounds = root.getBoundingClientRect();
    const scale = bounds.width / root.offsetWidth;
    if (!scale) {
      finish();
      return;
    }
    const moves = Array.from(root.querySelectorAll<HTMLElement>(".myhand .slot")).flatMap(slot => {
      const index = slot.dataset.cardAnchor?.split(":").at(-1);
      const dest = root.querySelector<HTMLElement>(`.overviewSelf [data-slot="${index}"]`);
      const card = slot.querySelector<HTMLElement>(".card");
      if (!dest || !card || card.classList.contains("shown")) return [];
      const from = card.getBoundingClientRect(), to = dest.getBoundingClientRect();
      if (!to.width || !from.width) return [];
      const width = card.offsetWidth;
      const at = (rect: DOMRect) => {
        const x = (rect.left + rect.width / 2 - bounds.left) / scale - width / 2;
        const y = (rect.top + rect.height / 2 - bounds.top) / scale - card.offsetHeight / 2;
        return `translate3d(${x}px,${y}px,0)`;
      };
      // Only an empty outline or a back can enter the camera layer.
      const copy = card.cloneNode(true) as HTMLElement;
      copy.classList.remove("cardInFlight");
      copy.classList.add("cameraCard");
      copy.setAttribute("aria-hidden", "true");
      copy.style.fontSize = width + "px";
      return [{
        copy,
        start: at(from) + ` rotate(${slot.style.getPropertyValue("--fan-angle")}) scale(1)`,
        end: at(to) + ` rotate(0deg) scale(${to.width / (scale * width)})`,
      }];
    });

    const animations: Animation[] = [];
    function move(el: Element, frames: Keyframe[]) {
      animations.push(el.animate(frames, {
        duration: 400, easing: "cubic-bezier(.32,.05,.2,1)", fill: "both",
        direction: opening ? "normal" : "reverse",
      }));
    }
    const focus = root.querySelector(".powerHand");
    if (focus) move(focus, [
      { opacity: 0, transform: "translateY(-18%) scale(1.3)" },
      { opacity: 1, transform: "none" },
    ]);
    move(root.querySelector(".fanGame")!, [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateY(12%) scale(.62)" },
    ]);
    move(root.querySelector(".overviewSurface")!, [
      { opacity: 0, transform: "translateY(-32%) scale(1.95)" },
      { opacity: 1, transform: "none" },
    ]);
    root.querySelectorAll(".overviewSeat:not(.overviewSelf)").forEach(el => {
      move(el, [
        { opacity: 0, transform: "translate(var(--out-x),var(--out-y)) scale(1.22)" },
        { opacity: 1, transform: "none" },
      ]);
    });
    root.querySelectorAll(".overviewHeader,.overviewSelf .seatPlate,.overviewSelf .seatInfo").forEach(el =>
      move(el, [{ opacity: 0 }, { opacity: 1 }])
    );
    move(root.querySelector(".overviewSelf .seatSlots")!, [
      { opacity: 0 }, { opacity: 0, offset: .78 }, { opacity: 1 },
    ]);
    for (const { copy, start, end } of moves) {
      root.appendChild(copy);
      move(copy, [{ transform: start }, { transform: end }]);
      move(copy, [{ opacity: 1 }, { opacity: 1, offset: .85 }, { opacity: 0 }]);
    }
    animations[0].onfinish = finish;
    return () => {
      animations[0].onfinish = null;
      animations.forEach(animation => animation.cancel());
      moves.forEach(({ copy }) => copy.remove());
    };
  }, [visible, view]);

  return {
    scene, visible, view: visible ? view : ("hand" as const),
    open, targeting,
    cancelAuto: () => cancelAuto.current?.(),
    back: useCallback(() => setView("closing"), []),
  };
}
