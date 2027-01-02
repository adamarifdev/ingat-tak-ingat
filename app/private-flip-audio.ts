"use client";
import {useEffect, useRef} from "react";
import {privateFlipState, privateFlipCue, type PrivateFlipState, type GameSound} from "../lib/game-feedback";
export function usePrivateFlipSound(board: Parameters<typeof privateFlipState>[0], id: string, now: number, sound?: (kind:GameSound)=>void) {
  const {game, visible} = privateFlipState(board,id,now);
  const previous = useRef<PrivateFlipState | undefined>(undefined);
  const callback = useRef(sound);
  callback.current = sound;
  useEffect(() => {
    const current = {game, visible};
    const cue = privateFlipCue(previous.current,current);
    previous.current = current;
    if (cue && !document.hidden) callback.current?.(cue);
  },[game,visible]);
}
