"use client";
import {useEffect,useRef} from "react";
import {memoryAudioState,memoryAudioCue,type MemoryAudioState,type GameSound} from "../lib/game-feedback";
export function useMemoryAudio(board:Parameters<typeof memoryAudioState>[0],id:string,now:number,sound?:(kind:GameSound)=>void){
 const {game,phase,until,second}=memoryAudioState(board,id,now);
 const prior=useRef<MemoryAudioState|undefined>(undefined),callback=useRef(sound);callback.current=sound;
 useEffect(()=>{const current={game,phase,until,second};const cue=memoryAudioCue(prior.current,current);prior.current=current;if(cue&&!document.hidden)callback.current?.(cue);},[game,phase,until,second]);
}
