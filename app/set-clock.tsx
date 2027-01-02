import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import type { Snapshot } from "./page";
import { setElapsed, formatSetTime } from "../lib/set-time";

// Only this tiny component ticks; the card table and network do not.
export function SetClock({snap,label=false,average=false}:{snap:Snapshot;label?:boolean;average?:boolean}){
  const {board,now,received}=snap;
  const start=board.setStartedAt, end=board.setFinishedAt;
  const [localNow,setLocalNow]=useState(()=>Date.now());
  useEffect(()=>{
    if(start===undefined||end!==undefined)return;
    const update=()=>setLocalNow(Date.now());
    update();
    const timer=window.setInterval(update,1000);
    document.addEventListener("visibilitychange",update);
    return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",update);};
  },[start,end]);
  const elapsed=setElapsed(start,end,now+Math.max(0,localNow-received));
  if(elapsed===undefined||board.phase==="lobby"||board.phase==="closed")return null;
  return <span title={average?"Set duration and average per game, including breaks":"Set time"} aria-label={"Set time "+formatSetTime(elapsed)} style={{display:"inline-flex",alignItems:"center",gap:4,whiteSpace:"nowrap",fontVariantNumeric:"tabular-nums",fontSize:"0.85em",fontWeight:600,opacity:.9}}>
    <Clock aria-hidden="true" size="1em" style={{flexShrink:0}}/>{label?"Set time ":""}{formatSetTime(elapsed)}{average&&end!==undefined&&board.settings.games>1?<> · Avg. {formatSetTime(elapsed/board.settings.games)}</>:null}
  </span>;
}
