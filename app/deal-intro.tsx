"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  DEAL_CAMERA,
  dealDepthFrames,
  dealFrames,
  roundIntroPlan,
  shufflePacketFrames,
  SHUFFLE_PACKETS,
  shuffleSoundDelay,
  dealPlayback,
} from "../lib/dealing";
import type { GameSound } from "../lib/game-feedback";
import { animateTableCamera } from "./table-camera";

type Props = {
  count: number;
  firstSeat: number;
  game: number;
  stock: number;
  done: () => void;
  soundEffect?: (kind: GameSound) => void;
  children: ReactNode;
  shuffleCard?: ReactNode;
  gathered?: boolean;
};

// The surrounding TableOverview owns the seats. Only the face-down backs
// move. No card identifiers or private values are needed to run the deal.
export function DealIntro({
  count,
  firstSeat,
  game,
  stock,
  done,
  soundEffect,
  children,
  shuffleCard,
  gathered,
}: Props) {
  const centre = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ done, soundEffect });
  callbacks.current = { done, soundEffect };

  useLayoutEffect(() => {
    const root = centre.current?.closest<HTMLElement>(".matchScene");
    const card = centre.current?.querySelector<HTMLElement>(".card");
    const edge = centre.current?.querySelector<HTMLElement>(".pileDepth");
    const landscape = matchMedia("(orientation: landscape)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const finish = () => callbacks.current.done();
    if (
      !root ||
      !card ||
      !edge ||
      !card.animate ||
      reduced.matches ||
      document.hidden
    ) {
      finish();
      return;
    }

    const plan = roundIntroPlan(count, firstSeat, game);
    let elapsed = 0;
    const played = new Set<string>();
    let stop: (() => void) | undefined;
    let width = 0,
      height = 0;
    const layout = () => {
      // Landscape can be reported before iOS finishes resizing the stage.
      // Wait for a visible table and ignore duplicate resize notifications.
      const w = root.offsetWidth,
        h = root.offsetHeight;
      if (stop && landscape.matches && w === width && h === height) return;
      stop?.();
      stop = undefined;
      if (!landscape.matches || !w || !h || !card.offsetWidth) return;
      width = w;
      height = h;
      // Read the resting rectangles once, before applying any transform.
      const scale = root.getBoundingClientRect().width / root.offsetWidth;
      const from = card.getBoundingClientRect();
      const seats = Array.from(
        root.querySelectorAll(".dealIntro .overviewSeat"),
        (seat) =>
          Array.from(
            seat.querySelectorAll<HTMLElement>(".overviewSlot"),
            (node) => ({ node, rect: node.getBoundingClientRect() }),
          ),
      );
      if (
        !from.width ||
        !Number.isFinite(scale) ||
        !scale ||
        seats.length !== count ||
        seats.some(
          (row) => row.length !== 4 || row.some((slot) => !slot.rect.width),
        )
      ) {
        finish();
        return;
      }
      const playback = dealPlayback(plan, elapsed);
      const shuffleAnimations:Animation[]=[];
      if(plan.shuffle&&elapsed<plan.shuffle){
        const packets=centre.current?.querySelectorAll<HTMLElement>(".reshufflePacket")??[];
        packets.forEach((node,i)=>shuffleAnimations.push(node.animate(shufflePacketFrames(i,card.offsetWidth,gathered),{duration:plan.shuffle,delay:-elapsed,fill:"both",easing:"cubic-bezier(.32,.04,.3,1)"})));
        const stack=centre.current?.querySelector<HTMLElement>(".pileStack");
        if(stack)shuffleAnimations.push(stack.animate([{opacity:0,offset:0},{opacity:0,offset:.85},{opacity:1,offset:1}],{duration:plan.shuffle,delay:-elapsed,fill:"both"}));
        const label=centre.current?.querySelector<HTMLElement>(".reshuffleLabel");
        if(label)shuffleAnimations.push(label.animate([{opacity:1,offset:0},{opacity:1,offset:.88},{opacity:0,offset:1}],{duration:plan.shuffle,delay:-elapsed,fill:"both"}));
      }
      // Queue the handoff on the same animation timeline as the deal. Measure
      // the four seats before the flights transform them back to the deck.
      const stopCamera = animateTableCamera(root, false, finish, {
        ...DEAL_CAMERA,
        delay: playback.cameraDelay,
      });
      const soundTimers: number[] = [];
      // A single local cue for the split/interleave, not the gathering phase.
      const shuffleDelay = shuffleSoundDelay(plan.shuffle, elapsed);
      if (shuffleDelay !== undefined && !played.has("shuffle")) {
        soundTimers.push(window.setTimeout(() => {
          if (played.has("shuffle") || document.hidden || !landscape.matches) return;
          played.add("shuffle");
          callbacks.current.soundEffect?.("shuffle");
        }, shuffleDelay));
      }
      const flights = playback.flights.map(({ seat, slot, delay }) => {
        const { node, rect } = seats[seat][slot];
        const x = (from.x - rect.x + (from.width - rect.width) / 2) / scale;
        const y = (from.y - rect.y + (from.height - rect.height) / 2) / scale;
        const flight = node.animate(
          dealFrames(
            x,
            y,
            from.width / rect.width,
            plan.travel / plan.duration,
          ),
          {
            duration: plan.duration,
            delay,
            fill: "backwards",
          },
        );
        // Start the sample just before landing; never replay elapsed sounds after rotation.
        const key = `${seat}:${slot}`;
        const soundDelay = delay + plan.travel - 22;
        if (soundDelay >= 0 && !played.has(key)) {
          soundTimers.push(window.setTimeout(() => {
            if (played.has(key) || document.hidden || !landscape.matches) return;
            played.add(key);
            callbacks.current.soundEffect?.("deal");
          }, soundDelay));
        }
        return flight;
      });
      const deck = edge.animate(dealDepthFrames(plan, stock), {
        duration: plan.end,
        delay: playback.deckDelay,
        // Keep the clock running through the handoff for a resize mid-zoom.
        endDelay: DEAL_CAMERA.duration,
        fill: "both",
      });
      deck.oncancel = finish;

      stop = () => {
        elapsed += Number(deck.currentTime ?? 0);
        stopCamera?.();
        for (const timer of soundTimers) window.clearTimeout(timer);
        for (const animation of [...shuffleAnimations, ...flights, deck]) {
          animation.onfinish = null;
          animation.oncancel = null;
          animation.cancel();
        }
      };
    };

    const observer = new ResizeObserver(layout);
    observer.observe(root);
    observer.observe(card);
    landscape.addEventListener("change", layout);
    reduced.addEventListener("change", finish);
    document.addEventListener("visibilitychange", finish);
    window.addEventListener("pagehide", finish);
    layout();
    return () => {
      observer.disconnect();
      landscape.removeEventListener("change", layout);
      reduced.removeEventListener("change", finish);
      document.removeEventListener("visibilitychange", finish);
      window.removeEventListener("pagehide", finish);
      stop?.();
    };
  }, [count, firstSeat, game, stock]);
  return (
    <div ref={centre} className="overviewCenter dealStock" aria-hidden="true">
      {children}
      {game>1&&shuffleCard&&<div className="reshufflePackets" aria-hidden="true">
        {Array.from({length:SHUFFLE_PACKETS},(_,i)=><span key={i} className="reshufflePacket">{shuffleCard}</span>)}
        <span className="reshuffleLabel">Shuffling cards…</span>
      </div>}
    </div>
  );
}
