"use client";
import {useEffect,useState,useRef,type CSSProperties} from "react";
import {seatedPlayers,tableLayout} from "../lib/table-overview";
import type {Board} from "../lib/engine";
export function DealIntro({board,id,done}:{board:Board;id:string;done:()=>void}){
 const players=seatedPlayers(board.players,id),{seats}=tableLayout(players.length);
 const [leaving,setLeaving]=useState(false);
 const complete=useRef(done);complete.current=done;
 useEffect(()=>{
   if(matchMedia("(prefers-reduced-motion: reduce)").matches){complete.current();return;}
   const finish=()=>complete.current();
   const zoom=setTimeout(()=>setLeaving(true),1850),end=setTimeout(finish,2250);
   const landscape=matchMedia("(orientation: landscape)");
   const skip=()=>{if(document.hidden||!landscape.matches)finish();};
   landscape.addEventListener("change",skip);
   document.addEventListener("visibilitychange",skip);
   return()=>{clearTimeout(zoom);clearTimeout(end);landscape.removeEventListener("change",skip);document.removeEventListener("visibilitychange",skip);};
 },[]);
 return <div className={"dealIntro"+(leaving?" dealLeaving":"")} role="status" aria-label="Dealing four cards to each player">
  <div className="dealHeading"><b>Round {board.game}</b><span>Dealing cards…</span><button className="ghost" onClick={done}>Skip</button></div>
  <div className="dealField"><div className="dealFelt"/><div className="dealStock">{[0,1,2].map(n=><span key={n} className="card hiddenCard" style={{"--shuffle":n} as CSSProperties}><b/></span>)}</div>
  {players.map((p,i)=><div key={p.id} className="dealSeat" style={{left:(50+seats[i].x/16)+"%",top:(50+seats[i].y/10)+"%"}}><b>{p.id===id?"You":p.name}</b></div>)}
  {Array.from({length:4},(_,round)=>players.map((p,i)=>{
   const step=round*players.length+i, delay=310+step*(1050/Math.max(1,players.length*4-1));
   return <span key={p.id+round} data-back={p.back} className="dealFlying card hiddenCard" style={{"--deal-x":(seats[i].x/16+(round-1.5)*1.35)+"cqw","--deal-y":(seats[i].y/10+4.5)+"cqh","--deal-delay":delay+"ms"} as CSSProperties}><b/></span>
  }))}
  </div>
 </div>
}
