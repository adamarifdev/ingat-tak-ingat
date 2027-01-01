"use client";
import { faceArtwork } from "../lib/card-art";
import { useLayoutEffect, useRef, useState } from "react";
import { face, rank } from "../lib/cards";
import type { Board, TableEvent } from "../lib/engine";
import { motionFlights, handFallback, flightTransform, type MotionPoint } from "../lib/card-motion";

export function eventLabel(e: TableEvent, players: Board["players"], id: string) {
  const self = e.actor === id;
  const who = self ? "You" : players.find(p => p.id === e.actor)?.name || "Player";
  const target = players.find(p => p.id === e.target)?.name || "a rival";
  const card = e.publicCards?.[0];
  switch (e.kind) {
    case "draw": return "";
    case "discard": return who + " discarded" + (card ? " " + face(card) : " a card");
    case "replace": return who + " replaced card " + ((e.slots?.[0] ?? 0) + 1);
    case "match": return who + " matched " + ((e.slots?.length || 0) + 1) + " cards!";
    case "miss": return who + " failed the match · +" + (e.penaltySlots?.length ?? 2) + " penalty cards";
    case "swap": return who + " used a Jack · swapped with " + (e.target === id ? "you" : target);
    case "peek": return who + " used " + (e.powerRank === "8" ? "an 8" : "a " + (e.powerRank || "power")) + " · private peek";
    case "king": return who + " used a King · " + (self ? "draw again" : "another draw");
    case "knock": return who + " knocked · final turns";
    default: return "";
  }
}
type Anchor = MotionPoint & {node:HTMLElement; exact:boolean};
type Anchors=Map<string,Anchor>;
function readAnchors(root:HTMLElement, overview:boolean):Anchors {
 const m:Anchors=new Map();
 const scope=root.querySelector<HTMLElement>(overview?".tableOverview":".fanGame");
 if(!scope)return m;
 const fit=root.closest<HTMLElement>(".fitContent");
 const scale=fit&&fit.offsetWidth?fit.getBoundingClientRect().width/fit.offsetWidth:1;
 if(!scale)return m;
 scope.querySelectorAll<HTMLElement>("[data-card-anchor]").forEach(el=>{
   const key=el.dataset.cardAnchor!;
   const node=el.querySelector<HTMLElement>(".card")||el;
   const r=node.getBoundingClientRect();
   if(!r.width||!r.height||getComputedStyle(el).display==="none")return;
   const exact=key!=="held" ? !key.startsWith("player:") : true;
   // A player marker is a named endpoint, not a giant card-sized rectangle.
   const width=exact?node.offsetWidth*scale:Math.min(40,r.width);
   const height=exact?node.offsetHeight*scale:width*1.4;
   if(!width||!height)return;
   const slot=el.closest<HTMLElement>(".slot");
   const angle=slot?Number.parseFloat(slot.style.getPropertyValue("--fan-angle"))||0:0;
   m.set(key,{x:r.left+r.width/2,y:r.top+r.height/2,width,height,angle,node,exact});
 });
 return m;
}
const landings=new WeakMap<HTMLElement,number>();
function hideLanding(a:Anchor|undefined){
 if(!a?.exact)return ()=>{};
 const n=a.node;
 landings.set(n,(landings.get(n)||0)+1);n.classList.add("cardInFlight");
 return ()=>{
   const count=(landings.get(n)||1)-1;
   if(count>0)landings.set(n,count);
   else {landings.delete(n);n.classList.remove("cardInFlight");}
 };
}
function art(card:string){
 const node=document.createElement("div");
 const back=card==="?",joker=rank(card)==="X";
 node.className="flightFace "+(back?"flyingBack":joker?"jokerFace"+(Number(card.slice(1))%2===0?" redJoker":""):"classicFace");
 const middle=document.createElement(back?"b":"span");
 if(joker)middle.className="jesterArt";
 else if(!back){middle.className="faceArtwork";middle.style.backgroundImage=faceArtwork(card);}
 node.appendChild(middle);
 if(joker)for(const pos of ["first","last"]){const corner=document.createElement("small");corner.className=pos+" jokerCorner";corner.textContent="JOKER";node.appendChild(corner);}
 return node;
}
function flying(from:Anchor,to:Anchor,card:string,delay:number,duration:number,land:boolean,reveal?:string,flipMs=150,hold=0){
 const node=document.createElement("div");node.className="flyingCard routedFlight";node.setAttribute("aria-hidden","true");
 // Flights are portalled to body, outside the destination seat's CSS scope.
 if(card==="?"){
   const seat=to.node.closest<HTMLElement>("[data-back]:not(html)");
   if(seat?.dataset.back)node.dataset.back=seat.dataset.back;
 }
 const inner=document.createElement("div");inner.className="flightInner";
 inner.appendChild(art(card));
 if(reveal){const front=art(reveal);front.classList.add("flightReveal");inner.appendChild(front);}
 node.appendChild(inner);
 Object.assign(node.style,{left:from.x-from.width/2+"px",top:from.y-from.height/2+"px",width:from.width+"px",height:from.height+"px",fontSize:from.width+"px"});
 document.body.appendChild(node);
 const release=hideLanding(land?to:undefined);
 const total=duration+(reveal?flipMs:0)+hold;
 const frames=[0,.5,1].map(p=>({transform:flightTransform(from,to,p),opacity:1,offset:p*duration/total}));
 if(total>duration)frames.push({transform:flightTransform(from,to,1),opacity:1,offset:1});
 // The base opacity hides delayed flights until departure. Forward fill
 // preserves the exact last frame until the real destination is restored.
 node.style.opacity="0";
 const animation=node.animate(frames,{duration:total,delay,easing:"cubic-bezier(.25,.1,.25,1)",fill:"forwards"});
 // The back turns into the authorized face only at landing.
 let flip:Animation|undefined;
 if(reveal)flip=inner.animate([{transform:"rotateY(0deg)"},{transform:"rotateY(180deg)"}],{duration:flipMs,delay:delay+duration,fill:"forwards",easing:"cubic-bezier(.42,0,.25,1)"});
 let settled=false;
 const cleanup=()=>{if(settled)return;settled=true;flip?.cancel();node.remove();release();};
 animation.onfinish=animation.oncancel=cleanup;
 return animation;
}
export function useTableMotion(b:Board,id:string,scene:React.RefObject<HTMLDivElement|null>,view:"hand"|"opening"|"table"|"closing",enabled=true){
 const seen=useRef(new Set<string>()),previous=useRef<Anchors>(new Map()),game=useRef(""),mode=useRef(view);
 const active=useRef<Animation[]>([]);
 const [busy,setBusy]=useState(false);
 const generation=useRef(0);
 function stop(){generation.current++;active.current.forEach(a=>a.cancel());active.current=[];}
 function capture(){if(scene.current&&(view==="hand"||view==="table"))previous.current=readAnchors(scene.current,view==="table");}
 useLayoutEffect(()=>{
   const events=b.events||[],freshGame=game.current!==b.gameId,changedMode=mode.current!==view;
   if(freshGame){seen.current.clear();game.current=b.gameId;events.forEach(e=>{if(e.id)seen.current.add(e.id);});}
   mode.current=view;
   const pending=events.filter(e=>e.id&&!seen.current.has(e.id));
   // During a camera transition, defer new events to the settled view.
   if(view==="opening"||view==="closing"){stop();setBusy(false);previous.current=new Map();return;}
   events.forEach(e=>{if(e.id)seen.current.add(e.id);});
   if(seen.current.size>500)seen.current=new Set(events.flatMap(e=>e.id?[e.id]:[]));
   const root=scene.current;
   if(!enabled||!root||!["draw","held","peek"].includes(b.phase)||document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches){
     stop();setBusy(false);previous.current=new Map();return;
   }
   const current=readAnchors(root,view==="table"),old=changedMode||!previous.current.size?current:previous.current;
   previous.current=current;
   if(freshGame){stop();setBusy(false);return;}
   if(changedMode&&!pending.length){stop();setBusy(false);return;}
   if(!pending.length)return;
   // Only the newest event has a corresponding final snapshot. Do not play
   // stale flights into positions that no longer exist after a reconnect.
   stop();setBusy(false);
   const e=pending.at(-1)!;
   const lookup=(key:string,source:boolean)=>{
     if(key.startsWith("compare:")){
       const slotKey=key.slice(8), anchor=current.get(slotKey)||old.get(slotKey);
       if(!anchor)return;
       // Keep both faces readable, including the outermost seat.
       const gap=anchor.width*1.15, right=anchor.x+gap+anchor.width/2<window.innerWidth-8;
       return {...anchor,x:anchor.x+(right?gap:-gap),y:Math.max(anchor.height/2+8,anchor.y-anchor.height*.28),angle:0,exact:false};
     }
     const first=source?old:current,second=source?current:old;
     const exact=first.get(key)||((source||key.startsWith("slot:"))?second.get(key):undefined);
     if(exact)return exact;
     const fallback=handFallback(key);
     return fallback?current.get(fallback)||(source?old.get(fallback):undefined):undefined;
   };
   for(const move of motionFlights(e,b.held,b.phase==="held"&&b.actor===e.actor)){
     const from=lookup(move.from,true),to=lookup(move.to,false);
     if(!from||!to)continue;
     if(move.from===move.to&&!to.exact)continue;
     if(Math.hypot(from.x-to.x,from.y-to.y)<1&&!move.reveal)continue;
     // For a stationary flip, use the settled slot, not an old fan offset.
     const start=move.from===move.to?to:from;
     active.current.push(flying(start,to,move.card,move.delay,move.duration,!!move.land,move.reveal,move.flipMs,move.hold));
   }
   // A private peek is visible to spectators as a pulse, never a face.
   if(e.kind==="peek"&&e.actor!==id&&e.target&&e.index!==undefined){
     const slot=lookup("slot:"+e.target+":"+e.index,false);
     if(slot?.exact)active.current.push(slot.node.animate([
       {filter:"brightness(1)",outline:"0 solid transparent"},
       {filter:"brightness(1.35)",outline:"2px solid #f4d18a"},
       {filter:"brightness(1)",outline:"0 solid transparent"}
     ],{duration:660,delay:440,easing:"ease-in-out"}));
   }
   if(active.current.length){
     const ticket=++generation.current;
     setBusy(true);
     void Promise.allSettled(active.current.map(a=>a.finished)).then(()=>{
       if(generation.current===ticket){active.current=[];setBusy(false);}
     });
   }
 },[b.gameId,b.events?.at(-1)?.id,b.phase,id,view,enabled,scene]);
 useLayoutEffect(()=>{
   function cancel(){stop();setBusy(false);capture();}
   window.addEventListener("resize",cancel);document.addEventListener("visibilitychange",cancel);
   return()=>{window.removeEventListener("resize",cancel);document.removeEventListener("visibilitychange",cancel);};
 },[view]);
 useLayoutEffect(()=>()=>{stop();},[]);
 return {busy,capture};
}
