"use client";
import { faceArtwork } from "../lib/card-art";
import { useLayoutEffect, useRef, useState } from "react";
import { face, rank } from "../lib/cards";
import type { Board, TableEvent } from "../lib/engine";
import {matchOutcomeSound,type GameSound} from "../lib/game-feedback";
import {receivedSwapPresentation,receivedPeekPresentation,isReceivedEight,type ReceivedSwap,type ReceivedPeek} from "../lib/power-presentation";
import { motionFlights, handFallback, flightTransform, pileDepth, publicTableAction, waitingPublicMotion, needsPublicTable, nextMotionEvent, postLandingPauseMs, type MotionPoint } from "../lib/card-motion";

export function eventLabel(e: TableEvent, players: Board["players"], id: string, view: "hand" | "table" = "hand") {
  const self = e.actor === id;
  const who = self ? "You" : players.find(p => p.id === e.actor)?.name || "Player";
  const target = players.find(p => p.id === e.target)?.name || "a rival";
  const card = e.publicCards?.[0];
  if (view === "table") {
    // Keep the shared announcement brief, especially during final turns.
    switch (e.kind) {
      case "draw": return e.source === "pile" ? who + " took " + (card ? face(card) : "a card") + " from the main pile" : "";
      case "miss": {
        const count = e.penaltySlots?.length ?? 2;
        return who + " missed and drew " + count + (count === 1 ? " penalty card" : " penalty cards");
      }
      case "swap": return who + " swapped with " + (e.target === id ? "you" : target) + " using a Jack";
      case "peek": return who + (e.powerRank ? " peeked with " + (e.powerRank === "8" ? "an 8" : "a 7") : " peeked");
      case "king": return who + " used a King to draw again";
      case "knock": return who + " knocked";
    }
  }
  switch (e.kind) {
    case "draw": return e.source==="pile"?who+(self?" picked up ":" picked up ")+(card?face(card):"a card")+" from the main pile":"";
    case "discard": return who + " discarded" + (card ? " " + face(card) : " a card");
    case "replace": return who + " replaced card " + ((e.slots?.[0] ?? 0) + 1);
    case "match": {const count=(e.slots?.length||0)+(e.direct?0:1);return who+" matched "+count+(count===1?" card!":" cards!");}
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
   const node=key.startsWith("player:")?el:el.querySelector<HTMLElement>(".card")||el;
   const r=node.getBoundingClientRect();
   if(!r.width||!r.height||getComputedStyle(el).display==="none")return;
   const exact=key!=="held" ? !key.startsWith("player:") : true;
   // A player marker is a named endpoint, not a giant card-sized rectangle.
   const width=exact?(overview?r.width:node.offsetWidth*scale):Math.min(40,r.width);
   const height=exact?(overview?r.height:node.offsetHeight*scale):width*1.4;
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
 node.className="flightFace "+(back?"flyingBack":"classicFace"+(joker?" jokerFace"+(Number(card.slice(1))%2===0?" redJoker":""):""));
 const middle=document.createElement(back?"b":"span");
 if(!back){middle.className="faceArtwork";middle.style.backgroundImage=faceArtwork(card);}
 node.appendChild(middle);
 return node;
}
function flying(from:Anchor,to:Anchor,card:string,delay:number,duration:number,land:boolean,reveal?:string,flipMs=150,hold=0,departFlip?:string,landing?:Anchor,underlay=false,waitVisible=false,prominent=false,arc?:number,revealDelay=0){
 const node=document.createElement("div");node.className="flyingCard routedFlight";node.setAttribute("aria-hidden","true");
 // Flights are portalled to body, outside the destination seat's CSS scope.
 if(card==="?"||reveal==="?"){
   const seat=(card==="?"?from.node:to.node).closest<HTMLElement>("[data-back]:not(html)")||to.node.closest<HTMLElement>("[data-back]:not(html)");
   if(seat?.dataset.back)node.dataset.back=seat.dataset.back;
 }
 const inner=document.createElement("div");inner.className="flightInner";
 inner.appendChild(art(card));
 const flipped=departFlip||reveal;
 if(flipped){const front=art(flipped);front.classList.add("flightReveal");inner.appendChild(front);}
 if(underlay)node.style.zIndex="89";
 node.appendChild(inner);
 Object.assign(node.style,{left:from.x-from.width/2+"px",top:from.y-from.height/2+"px",width:from.width+"px",height:from.height+"px",fontSize:from.width+"px"});
 document.body.appendChild(node);
 const release=hideLanding(land?(landing||to):undefined);
 const waiting=waitVisible?delay:0;
 const pre=waiting+(departFlip?flipMs:0);
 const total=pre+duration+(reveal?revealDelay+flipMs:0)+hold;
 const emphasis=prominent?{minWidth:Math.min(76,window.innerHeight*.20),arc}:undefined;
 const frames:Keyframe[]=[{transform:flightTransform(from,to,0,emphasis),opacity:1,offset:0}];
 if(pre)frames.push({transform:flightTransform(from,to,0),opacity:1,offset:pre/total});
 const start=frames[frames.length-1];
 start.easing="cubic-bezier(.45,0,.72,.65)";
 frames.push({transform:flightTransform(from,to,.5,emphasis),opacity:1,offset:(pre+duration*.5)/total,easing:"cubic-bezier(.28,.35,.55,1)"});
 frames.push({transform:flightTransform(from,to,1),opacity:1,offset:(pre+duration)/total});
 if(total>pre+duration)frames.push({transform:flightTransform(from,to,1),opacity:1,offset:1});
 // The base opacity hides delayed flights until departure. Forward fill
 // preserves the exact last frame until the real destination is restored.
 node.style.opacity="0";
 const animation=node.animate(frames,{duration:total,delay:waitVisible?0:delay,easing:"linear",fill:"forwards"});
 // The back turns into the authorized face only at landing.
 let flip:Animation|undefined;
 if(flipped)flip=inner.animate([{transform:"rotateY(0deg)"},{transform:"rotateY(180deg)"}],{duration:flipMs,delay:delay+(departFlip?0:duration+revealDelay),fill:"forwards",easing:"cubic-bezier(.42,0,.25,1)"});
 let settled=false;
 const cleanup=()=>{if(settled)return;settled=true;flip?.cancel();node.remove();release();};
 animation.onfinish=animation.oncancel=cleanup;
 return animation;
}
export function useTableMotion(b:Board,id:string,scene:React.RefObject<HTMLDivElement|null>,view:"hand"|"opening"|"table"|"closing",enabled=true,handledEvent?:string,sharedPresentation=false,soundEffect?:(kind:GameSound)=>void){
 const soundRef=useRef(soundEffect);soundRef.current=soundEffect;
 const seen=useRef(new Set<string>()),previous=useRef<Anchors>(new Map()),game=useRef(""),mode=useRef(view);
 const active=useRef<Animation[]>([]);
 const landingPause=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const previousBoard=useRef(b);
 const [cycle,setCycle]=useState(0);
 const [busy,setBusy]=useState(false);
 const [publicAction,setPublicAction]=useState<TableEvent>();
 const [receivedSwap,setReceivedSwap]=useState<ReceivedSwap>();
 const [receivedPeek,setReceivedPeek]=useState<ReceivedPeek>();
 const peeking=receivedPeek?.gameId===b.gameId?receivedPeek:undefined;
 const finishReceivedPeek=()=>{setReceivedPeek(undefined);setBusy(false);setCycle(n=>n+1);};
 const receiving=receivedSwap?.gameId===b.gameId?receivedSwap:undefined;
 const finishReceivedSwap=()=>{setReceivedSwap(undefined);setBusy(false);setCycle(n=>n+1);};
 const queuedPublic=sharedPresentation&&game.current===b.gameId&&waitingPublicMotion(b.events||[],seen.current,id);
 const nextPublic=(b.events||[]).find(e=>e.id&&!seen.current.has(e.id)&&(publicTableAction(e)||isReceivedEight(e,id)));
 const wantsTable=queuedPublic&&view!=="table"&&!busy&&!receiving&&!peeking&&needsPublicTable(nextPublic,id);
 const generation=useRef(0);
 function stop(){generation.current++;clearTimeout(landingPause.current);landingPause.current=undefined;active.current.forEach(a=>a.cancel());active.current=[];}
 function capture(){if(scene.current&&(view==="hand"||view==="table"))previous.current=readAnchors(scene.current,view==="table");}
 useLayoutEffect(()=>{
   const events=b.events||[],freshGame=game.current!==b.gameId,changedMode=mode.current!==view;
   if(freshGame){seen.current.clear();game.current=b.gameId;events.forEach(e=>{if(e.id)seen.current.add(e.id);});}
   mode.current=view;
   // The dedicated recipient animation owns presentation until it settles.
   // Other incoming public events remain queued rather than interrupting it.
   if((receiving||peeking)&&!document.hidden&&!freshGame)return;
   if(receivedPeek&&!peeking)setReceivedPeek(undefined);
   if(receivedSwap&&!receiving)setReceivedSwap(undefined);
   const pending=events.filter(e=>e.id&&!seen.current.has(e.id));
   // Keep the settled hand visible for a beat, even if a rival move arrives.
   // Cancel this local pause on a game/view change, resize or backgrounding.
   if(landingPause.current!==undefined&&!freshGame&&!changedMode&&!document.hidden&&enabled)return;
   // During a camera transition, defer new events to the settled view.
   if(view==="opening"||view==="closing"){stop();setBusy(false);previous.current=new Map();return;}
   // Don't interrupt a visible movement just because the next snapshot arrived.
   if(active.current.length&&pending.length&&!freshGame&&!changedMode)return;

   const root=scene.current;
   const finalPublic=sharedPresentation&&b.phase==="results"&&pending.some(e=>e.actor!==id&&(publicTableAction(e)||isReceivedEight(e,id)));
   const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
   const reducedPeek=sharedPresentation&&reduced?pending.find(e=>isReceivedEight(e,id)):undefined;
   if(!enabled||!root||(!["draw","held","peek"].includes(b.phase)&&!finalPublic)||document.hidden||(reduced&&!reducedPeek)){
     if(active.current.length&&b.phase==="results"&&!freshGame&&!document.hidden)return;
     if(!freshGame && enabled && !document.hidden){
       const kind=pending.at(-1)?.kind;
       if(kind==="discard"||kind==="replace")soundRef.current?.(kind);
       const event=pending.at(-1), result=matchOutcomeSound(event);
       if(result){soundRef.current?.(result);if(event?.kind==="miss"&&event.penaltySlots?.length)soundRef.current?.("penalty");}
     }
     events.forEach(e=>{if(e.id)seen.current.add(e.id);});
     stop();setBusy(false);setPublicAction(undefined);setReceivedSwap(undefined);setReceivedPeek(undefined);previous.current=new Map();previousBoard.current=b;if(queuedPublic)setCycle(n=>n+1);return;
   }
   // Don't consume a public spectator event in the personal hand view.
   // Wait for the camera to settle, then measure the real table slots.
   if(sharedPresentation&&view==="hand"&&!reducedPeek&&needsPublicTable(pending.find(e=>publicTableAction(e)||isReceivedEight(e,id)),id))return;
   const prior=previousBoard.current;previousBoard.current=b;
   const current=readAnchors(root,view==="table"),old=changedMode||!previous.current.size?current:previous.current;
   previous.current=current;
   if(freshGame){stop();setBusy(false);return;}
   if(changedMode&&!pending.length){stop();setBusy(false);return;}
   if(!pending.length)return;
   // Preserve important public actions in order when snapshots coalesce.
   // Ordinary moves can still collapse to the newest available snapshot.
   stop();setBusy(false);
   const e=reducedPeek||nextMotionEvent(pending,sharedPresentation,id)!;
   const consumed=pending.indexOf(e);
   pending.slice(0,consumed+1).forEach(event=>{if(event.id)seen.current.add(event.id);});
   if(seen.current.size>500){const ids=new Set(events.map(event=>event.id));seen.current=new Set([...seen.current].filter(key=>ids.has(key)));}
   const more=consumed<pending.length-1;
   if(e.id===handledEvent){setPublicAction(undefined);if(more)setCycle(n=>n+1);return;}
   if(sharedPresentation){
     const peek=receivedPeekPresentation(b,id,e)||(prior.gameId===b.gameId?receivedPeekPresentation(prior,id,e):undefined);
     if(peek){setPublicAction(undefined);setReceivedPeek(peek);setBusy(true);return;}
     const stage=receivedSwapPresentation(b,id,e)||(prior.gameId===b.gameId?receivedSwapPresentation(prior,id,e):undefined);
     if(stage){setPublicAction(undefined);setReceivedSwap(stage);setBusy(true);return;}
   }
   setPublicAction(publicTableAction(e)?e:undefined);
   const lookup=(key:string,source:boolean)=>{
     if(key.startsWith("compare:")){
       const slotKey=key.slice(8), anchor=old.get(slotKey)||current.get(slotKey);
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
   const priorHeld=prior.gameId===b.gameId&&prior.actor===e.actor?prior.held:undefined;
   const privateReplacement=e.kind==="replace"&&e.actor===id&&view==="hand";
   const moves=motionFlights(e,b.held,b.phase==="held"&&b.actor===e.actor,priorHeld,privateReplacement);
   let elapsedAfterLanding=0;
   // Keep the previous public discard visible beneath incoming flights.
   // A hidden stock draw never supplies a face to spectators.
   const pile=current.get("pile");
   const arrival=(m:typeof moves[number])=>m.delay+m.duration+((m.departFlip||m.reveal)?m.flipMs||150:0)+(m.hold||0)+(m.revealDelay||0);
   const arrivals=moves.filter(m=>m.to==="pile").sort((a,b)=>arrival(a)-arrival(b));
   if(pile&&arrivals.length){
     const first=arrival(arrivals[0]);
     if(prior.top)active.current.push(flying(pile,pile,prior.top,0,first,false,undefined,150,0,undefined,undefined,true));
     // A multi-card match builds the pile in the same order as the engine.
     for(let i=0;i<arrivals.length-1;i++){
       const move=arrivals[i],face=move.departFlip||move.reveal||move.card;
       const duration=arrival(arrivals[i+1])-arrival(move);
       if(duration>0&&face!=="?")active.current.push(flying(pile,pile,face,arrival(move),duration,false,undefined,150,0,undefined,undefined,true));
     }
   }
   // Change physical thickness when cards actually leave or arrive,
   // rather than at the instant the authoritative snapshot is received.
   // The final underlying style is already correct even on reconnect.
   if(!changedMode){
     const animateDepth=(key:string,before:number,after:number,times:number[])=>{
       const edge=current.get(key)?.node.closest(".pileStack")?.querySelector<HTMLElement>(".pileDepth");
       const start=pileDepth(before),end=pileDepth(after);
       if(!edge||start===end||!times.length)return;
       const first=Math.min(...times),last=Math.max(...times);
       active.current.push(edge.animate([
         {transform:"scaleY("+start+")"},
         {transform:"scaleY("+end+")"}
       ],{delay:first,duration:last-first+180,easing:"ease-out",fill:"backwards"}));
     };
     animateDepth("stock",prior.stock,b.stock,moves.filter(m=>m.from==="stock").map(m=>m.delay));
     animateDepth("pile",prior.pileCount??(prior.top?1:0),b.pileCount??(b.top?1:0),
       arrivals.length?arrivals.map(arrival):moves.filter(m=>m.from==="pile").map(m=>m.delay));
   }
   let discardFlight=false, replacementFlight=false;
   let outcomeFlight:Animation|undefined, penaltyFlights=0;
   const outcome=matchOutcomeSound(e);
   for(const move of moves){
     const from=lookup(move.from,true),to=lookup(move.to,false);
     if(!from||!to)continue;
     if(move.from===move.to&&!to.exact)continue;
     if(Math.hypot(from.x-to.x,from.y-to.y)<1&&!move.reveal)continue;
     // For a stationary flip, use the settled slot, not an old fan offset.
     // A removed fifth card may no longer exist in the new layout. Reveal
     // at its pre-action rectangle, not at a neighboring surviving slot.
     const end=move.from===move.to?from:to;
     const flight=flying(from,end,move.card,move.delay,move.duration,!!move.land,move.reveal,move.flipMs,move.hold,move.departFlip,to,false,move.waitVisible,move.prominent,move.arc,move.revealDelay);
     active.current.push(flight);
     if(e.kind==="discard" && move.to==="pile" && !discardFlight){
       discardFlight=true;
       void flight.finished.then(()=>{if(!document.hidden)soundRef.current?.("discard");},()=>{});
     }
     if(e.kind==="replace" && move.from==="held" && move.to.startsWith("slot:") && !replacementFlight){
       replacementFlight=true;
       // Start the sliding recording as the incoming card starts moving.
       // A delayed flight can be cancelled by a resize or camera change.
       const timer=window.setTimeout(()=>{if(!document.hidden && flight.playState!=="idle")soundRef.current?.("replace");},move.delay);
       void flight.finished.then(()=>window.clearTimeout(timer),()=>window.clearTimeout(timer));
     }
     if(outcome&&move.to==="pile")outcomeFlight=flight;
     if(e.kind==="miss"&&move.from==="stock"&&move.to.startsWith("slot:")){
       penaltyFlights++;
       void flight.finished.then(()=>{if(!document.hidden)soundRef.current?.("penalty");},()=>{});
     }
     // Only count a real private replacement flight. Its face stays visible
     // for 1.5s after landing, then the flip consumes part of the 2s beat.
     if(privateReplacement&&move.from==="held"&&move.reveal==="?"&&move.revealDelay)elapsedAfterLanding=move.revealDelay+(move.flipMs||150);
   }
   if(e.kind==="discard"&&!discardFlight&&!document.hidden)soundRef.current?.("discard");
   if(e.kind==="replace"&&!replacementFlight&&!document.hidden)soundRef.current?.("replace");
   if(outcome){
     const result=()=>{if(!document.hidden){soundRef.current?.(outcome);if(e.kind==="miss"&&!penaltyFlights&&e.penaltySlots?.length)soundRef.current?.("penalty");}};
     if(outcomeFlight)void outcomeFlight.finished.then(result,()=>{});else result();
   }
   // If a temporary slot disappears or penalties expand a seat, glide
   // surviving cards to their new rectangles instead of snapping the layout.
   if(view==="table"&&!changedMode){
     const involved=new Set(moves.flatMap(m=>[m.from,m.to]));
     for(const [key,now] of current){
       if(!key.startsWith("slot:")||involved.has(key))continue;
       const before=old.get(key);
       if(!before||!now.exact||!now.node.isConnected)continue;
       const dx=before.x-now.x,dy=before.y-now.y;
       const sx=before.width/now.width,sy=before.height/now.height;
       if(Math.hypot(dx,dy)<1&&Math.abs(sx-1)<.02&&Math.abs(sy-1)<.02)continue;
       // The parent FitStage can scale the screen; convert viewport px to local px.
       const scale=now.width/now.node.offsetWidth||1;
       active.current.push(now.node.animate([
         {transform:"translate3d("+dx/scale+"px,"+dy/scale+"px,0) scale("+sx+","+sy+")"},
         {transform:"none"}
       ],{duration:370,easing:"cubic-bezier(.22,.61,.36,1)"}));
     }
   }
   // A private peek is visible to spectators as a pulse, never a face.
   if(e.kind==="peek"&&e.actor!==id&&e.target&&e.index!==undefined){
     const slot=lookup("slot:"+e.target+":"+e.index,false);
     if(slot?.exact)active.current.push(slot.node.animate([
       {filter:"brightness(1)",outline:"0 solid transparent"},
       {filter:"brightness(1.35)",outline:"2px solid #f4d18a"},
       {filter:"brightness(1)",outline:"0 solid transparent"}
     ],{duration:660,delay:550,easing:"ease-in-out"}));
   }
   if(active.current.length){
     const ticket=++generation.current;
     setBusy(true);
     void Promise.allSettled(active.current.map(a=>a.finished)).then(()=>{
       if(generation.current!==ticket)return;
       active.current=[];
       const finish=()=>{
         if(generation.current!==ticket)return;
         landingPause.current=undefined;
         setBusy(false);setPublicAction(undefined);setCycle(n=>n+1);
       };
       const pause=postLandingPauseMs(e,id,view,elapsedAfterLanding);
       // The existing flights have finished and their real landing slots
       // are restored. Keep busy true only for the local presentation beat,
       // so neither automatic camera path interrupts the settled hand.
       if(pause&&!document.hidden)landingPause.current=setTimeout(finish,pause);
       else finish();
     });
   }else{setPublicAction(undefined);if(more)setCycle(n=>n+1);}
 },[b.gameId,b.events?.at(-1)?.id,b.phase,id,view,enabled,scene,cycle,handledEvent,sharedPresentation,receiving,peeking]);
 useLayoutEffect(()=>{
   function cancel(){stop();setBusy(false);setPublicAction(undefined);setReceivedSwap(undefined);setReceivedPeek(undefined);capture();setCycle(n=>n+1);}
   // SwapStage handles resize itself, retaining its slot summary and timer.
   // Do not dismiss the recipient view on a harmless viewport adjustment.
   function resize(){if(!receiving&&!peeking)cancel();}
   function visibility(){if((!receiving&&!peeking)||document.hidden)cancel();}
   window.addEventListener("resize",resize);document.addEventListener("visibilitychange",visibility);
   return()=>{window.removeEventListener("resize",resize);document.removeEventListener("visibilitychange",visibility);};
 },[view,receiving,peeking]);
 useLayoutEffect(()=>()=>{stop();},[]);
 // Keep the table mounted even when the final swap immediately scores the game.
 return {busy:busy||queuedPublic||!!receiving||!!peeking,capture,wantsTable,publicAction,receivedSwap:receiving,finishReceivedSwap,receivedPeek:peeking,finishReceivedPeek};
}
