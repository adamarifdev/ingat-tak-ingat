import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {CLOSE_CAMERA_MS,CLOSE_CAMERA_EASE,CLOSE_HAND_REVEAL,closingCardFrames} from "../lib/camera-transition";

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
      // The camera layer sits outside the hand; retain the owner’s skin.
      const back=card.closest<HTMLElement>("[data-back]")?.dataset.back;
      if(back)copy.dataset.back=back;
      copy.setAttribute("aria-hidden", "true");
      copy.style.fontSize = width + "px";
      if (!opening) {
        copy.style.willChange = "transform, opacity";
        copy.style.transformOrigin = "center";
      }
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
    if (!opening) {
      // Prepare every layer before starting. One animation per flying card
      // avoids competing opacity/transform animations on Safari. No per-frame
      // React state updates or measurements.
      function closeMove(el: Element | null, frames: Keyframe[], easing=CLOSE_CAMERA_EASE) {
        if (!el) return;
        animations.push(el.animate(frames, {duration:CLOSE_CAMERA_MS,easing,fill:"both"}));
      }
      closeMove(root.querySelector(".fanGame"), [
        {opacity:0,transform:"translate3d(0,12%,0) scale(.62)",offset:0},
        {opacity:1,transform:"translate3d(0,0,0) scale(1)",offset:.82},
        {opacity:1,transform:"translate3d(0,0,0) scale(1)",offset:1},
      ]);
      closeMove(root.querySelector(".overviewSurface"), [
        {opacity:1,transform:"translate3d(0,0,0) scale(1)"},
        {opacity:0,transform:"translate3d(0,-32%,0) scale(1.95)"},
      ]);
      root.querySelectorAll(".overviewSeat:not(.overviewSelf)").forEach(el=>closeMove(el,[
        {opacity:1,transform:"translate3d(0,0,0) scale(1)"},
        {opacity:0,transform:"translate3d(var(--out-x),var(--out-y),0) scale(1.22)",offset:.75},
        {opacity:0,transform:"translate3d(var(--out-x),var(--out-y),0) scale(1.22)",offset:1},
      ]));
      root.querySelectorAll(".overviewHeader,.overviewSelf .seatPlate,.overviewSelf .seatInfo").forEach(el=>
        closeMove(el,[{opacity:1},{opacity:0,offset:.65},{opacity:0,offset:1}]));
      closeMove(root.querySelector(".overviewSelf .seatSlots"),[
        {opacity:1,offset:0},{opacity:0,offset:.12},{opacity:0,offset:1},
      ]);
      closeMove(root.querySelector(".handZoom"),[
        {opacity:1,transform:"scale(1)"},{opacity:0,transform:"scale(.96)",offset:.5},{opacity:0,offset:1},
      ]);
      // Keep the real slots mounted. At the end of the flight they crossfade
      // with the already-aligned copies, preserving their equipped artwork.
      root.querySelectorAll(".myhand .slot").forEach(el=>closeMove(el,CLOSE_HAND_REVEAL));
      const batch=document.createDocumentFragment();
      for(const {copy,start,end} of moves){
        copy.style.transform=end;
        copy.style.opacity="1";
        batch.appendChild(copy);
      }
      root.appendChild(batch);
      for(const {copy,start,end} of moves)closeMove(copy,closingCardFrames(end,start));
      // All animations have the same duration. Keep their final frames until
      // React commits the new view, so the hand never flashes hidden.
      const lead=animations[0];
      if(!lead){finish();return;}
      lead.onfinish=finish;
      return()=>{
        lead.onfinish=null;
        animations.forEach(animation=>animation.cancel());
        moves.forEach(({copy})=>copy.remove());
      };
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
