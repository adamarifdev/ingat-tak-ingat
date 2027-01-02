"use client";
import {useEffect, useRef} from "react";
import {privateFlipState, privateFlipChanged, type PrivateFlipState, type GameSound} from "../lib/game-feedback";
export function usePrivateFlipSound(board: Parameters<typeof privateFlipState>[0], id: string, now: number, sound?: (kind:GameSound)=>void) {
  const {game, visible} = privateFlipState(board,id,now);
  const previous = useRef<PrivateFlipState | undefined>(undefined);
  const callback = useRef(sound);
  callback.current = sound;
  useEffect(() => {
    const current = {game, visible};
    const changed = privateFlipChanged(previous.current,current);
    previous.current = current;
    if (changed && !document.hidden) callback.current?.("flip");
  },[game,visible]);
}
