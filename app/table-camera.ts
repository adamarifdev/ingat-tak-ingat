import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { CLOSE_CAMERA_MS, CLOSE_CAMERA_EASE, CLOSE_HAND_REVEAL, SEAT_REVEAL, cameraLayers, closingCardFrames, openingCardFrames } from "../lib/camera-transition";

type View = "hand" | "opening" | "table" | "closing";

export function useTableCamera(allowed: boolean, gameId: string, powerDraw?: string, ending=false) {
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
    return animateTableCamera(root, opening, finish, opening && ending ? {duration:600,easing:"cubic-bezier(.32,.05,.2,1)",delay:0} : undefined);
  }, [visible, view]);

  return {
    scene, visible, view: visible ? view : ("hand" as const),
    open, targeting,
    settle: () => setView("table"),
    cancelAuto: () => cancelAuto.current?.(),
    back: useCallback(() => setView("closing"), []),
  };
}

// The opening deal uses the same slot-to-fan handoff as Table → Hand.
export function animateTableCamera(
  root: HTMLElement,
  opening: boolean,
  finish: () => void,
  camera?: { duration: number; easing: string; delay: number },
) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !root.animate) {
    finish();
    return;
  }

  // Measure before starting any transforms. FitStage can scale the whole
  // scene, so convert viewport distances back into local CSS pixels.
  const bounds = root.getBoundingClientRect();
  const scale = bounds.width / root.offsetWidth;
  if (!Number.isFinite(scale) || !scale) {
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
    // The camera layer sits outside the hand; retain the owner’s skin.
    const back=card.closest<HTMLElement>("[data-back]")?.dataset.back;
    if(back)copy.dataset.back=back;
    copy.setAttribute("aria-hidden", "true");
    copy.style.fontSize = width + "px";
    copy.style.willChange = "transform, opacity";
    copy.style.transformOrigin = "center";
    return [{
      copy,
      start: at(from) + ` rotate(${slot.style.getPropertyValue("--fan-angle")}) scale(1)`,
      end: at(to) + ` rotate(0deg) scale(${to.width / (scale * width)})`,
    }];
  });

  const animations: Animation[] = [];
  const timing: KeyframeAnimationOptions = {
    duration: camera?.duration ?? CLOSE_CAMERA_MS,
    easing: camera?.easing ?? (opening ? "cubic-bezier(.32,.05,.2,1)" : CLOSE_CAMERA_EASE),
    delay: camera?.delay ?? 0,
    fill: camera ? "forwards" : "both",
  };
  function move(el: Element | null, frames: Keyframe[]) {
    if (el) animations.push(el.animate(frames, timing));
  }

  const layers = cameraLayers(opening);
  move(root.querySelector(".fanGame"), layers.hand);
  move(root.querySelector(".overviewSurface"), layers.felt);
  root.querySelectorAll(
    ".overviewHeader,.overviewCenter,.overviewSeat:not(.overviewSelf)," +
    ".overviewSelf .seatPlate,.overviewSelf .seatInfo,.overviewSelf .seatDraw,.handZoom"
  ).forEach(el => move(el, layers.table));

  move(root.querySelector(".overviewSelf .seatSlots"), opening ? SEAT_REVEAL : [
    { opacity: 1, offset: 0 }, { opacity: 0, offset: .12 }, { opacity: 0, offset: 1 },
  ]);
  if (!opening) {
    root.querySelectorAll(".myhand .slot").forEach(el => move(el, CLOSE_HAND_REVEAL));
  }

  // Use a single transform/opacity timeline per copy and finish the
  // journey before handing off to the stationary cards underneath.
  const batch = document.createDocumentFragment();
  for (const { copy, start, end } of moves) {
    // While the deal is running, only the original slot backs are visible.
    if (camera) copy.style.opacity = "0";
    copy.style.transform = opening ? start : end;
    batch.appendChild(copy);
  }
  root.appendChild(batch);
  for (const { copy, start, end } of moves) {
    move(copy, opening ? openingCardFrames(start, end) : closingCardFrames(end, start));
  }

  const lead = animations[0];
  if (!lead) { finish(); return; }
  lead.onfinish = finish;
  if (camera) lead.oncancel = finish;
  return () => {
    lead.onfinish = null;
    lead.oncancel = null;
    animations.forEach(animation => animation.cancel());
    moves.forEach(({ copy }) => copy.remove());
  };
}
