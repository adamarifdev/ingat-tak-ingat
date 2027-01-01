import { faceArtwork } from "../lib/card-art";
"use client";
import { useLayoutEffect, useRef } from "react";
import { face, rank, red, suits } from "../lib/cards";
import type { Board, TableEvent } from "../lib/engine";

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
type Rects = Map<string, DOMRect>;
function anchors(): Rects {
  const m: Rects = new Map();
  document.querySelectorAll<HTMLElement>("[data-card-anchor]").forEach(el => {
    const card = el.querySelector<HTMLElement>(".card") || el;
    const r = card.getBoundingClientRect();
    if (r.width && r.height) m.set(el.dataset.cardAnchor!, r);
  });
  return m;
}
function landingCard(key: string) {
  return [...document.querySelectorAll<HTMLElement>("[data-card-anchor]")].find(el => el.dataset.cardAnchor === key)?.querySelector<HTMLElement>(".card");
}
const landings = new WeakMap<HTMLElement,number>();
function hideLanding(key?:string) {
  const node = key ? landingCard(key) : undefined;
  if (!node) return () => {};
  landings.set(node,(landings.get(node)||0)+1);
  node.classList.add("cardInFlight");
  return () => {
    const remaining=(landings.get(node)||1)-1;
    if(remaining>0) landings.set(node,remaining);
    else {landings.delete(node);node.classList.remove("cardInFlight");}
  };
}
function flying(from: DOMRect, to: DOMRect, card: string, delay: number, duration = 480, landing?:string) {
  const node = document.createElement("div");
  const back=card==="?", joker=rank(card)==="X";
  node.className = "flyingCard " + (back ? "flyingBack" : joker ? "jokerFace" + (Number(card.slice(1)) % 2 === 0 ? " redJoker" : "") : red(card) ? "flyingRed" : "");
  node.setAttribute("aria-hidden", "true");
  const middle=document.createElement(back?"b":"span");
  if(joker) middle.className="jesterArt";
  else if(back) middle.textContent="♥";
  else {node.classList.add("classicFace");middle.className="faceArtwork";middle.style.backgroundImage=faceArtwork(card);}
  node.appendChild(middle);
  if(joker){
    for (const pos of ["first","last"]) {
      const corner=document.createElement("small");
      corner.className=pos+(joker?" jokerCorner":"");
      corner.textContent=joker?"JOKER":rank(card);
      node.appendChild(corner);
    }
  }
  const w = Math.min(Math.max(from.width, 24), 115), h = w * 1.4;
  const x = from.left + from.width / 2 - w / 2, y = from.top + from.height / 2 - h / 2;
  const dx = to.left + to.width / 2 - w / 2 - x, dy = to.top + to.height / 2 - h / 2 - y;
  Object.assign(node.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px", fontSize: w + "px" });
  document.body.appendChild(node);
  const release=hideLanding(landing);
  const scale = Math.max(.4, Math.min(2.5, to.width / w));
  const transform=(x:number,y:number,s:number)=>"translate3d("+x+"px,"+y+"px,0) scale("+s+")";
  const animation = node.animate([
    {transform:transform(0,0,1),opacity:0,offset:0},
    {transform:transform(0,0,1),opacity:1,offset:.025},
    {transform:transform(dx*.52,dy*.52-Math.min(28,Math.max(9,Math.hypot(dx,dy)*.12)),(1+scale)/2),opacity:1,offset:.52},
    {transform:transform(dx,dy,scale),opacity:1,offset:.96},
    {transform:transform(dx,dy,scale),opacity:0,offset:1},
  ], {duration: Math.round(duration * .65), delay: Math.round(delay * .5), easing:"cubic-bezier(.25,.65,.35,1)", fill:"both"});
  animation.onfinish = animation.oncancel = () => {node.remove();release();};
  return animation;
}
export function useTableMotion(b: Board, id: string, enabled = true) {
  const seen = useRef(new Set<string>());
  const previous = useRef<Rects>(new Map());
  const game = useRef("");
  const active = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    if (!enabled) {
      active.current.forEach(a => a.cancel());
      active.current = [];
      game.current = b.gameId;
      (b.events || []).forEach(e => { if(e.id) seen.current.add(e.id); });
      previous.current = new Map();
      return;
    }
    const current = anchors(), old = previous.current;
    const freshGame = game.current !== b.gameId;
    if (freshGame) {
      seen.current.clear();
      game.current = b.gameId;
      if (b.phase === "memory" && current.size && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const target = current.get("player:" + id);
        const stock = target ? new DOMRect(target.left + target.width/2, target.top - 70, 55,77) : undefined;
        if (stock) for (let i=0;i<4;i++) {
          const to=current.get("slot:"+id+":"+i);
          if(to) active.current.push(flying(stock,to,"?",i*75,370));
        }
      }
    }
    const events = b.events || [];
    const pending = events.filter(e => e.id && !seen.current.has(e.id));
    events.forEach(e => { if(e.id) seen.current.add(e.id); });
    if (seen.current.size > 500) seen.current = new Set(events.flatMap(e => e.id ? [e.id] : []));
    previous.current = current.size ? current : old;
    active.current = active.current.filter(a => a.playState !== "finished" && a.playState !== "idle");
    if (freshGame || matchMedia("(prefers-reduced-motion: reduce)").matches || !pending.length) return;
    active.current.forEach(a => a.cancel());
    active.current = [];
    const center = new DOMRect(innerWidth/2-35,innerHeight/2-49,70,98);
    const get = (key:string, before=false) => (before ? old.get(key)||current.get(key) : current.get(key)||old.get(key)) || center;
    const slot = (player:string,i:number,before=false) => {
      const key="slot:"+player+":"+i;
      return (before ? old.get(key)||current.get(key) : current.get(key)||old.get(key)) || get("player:"+player,before);
    };
    // Reconnects can deliver multiple historical actions at once; do not
    // replay a long queue over an already interactive current table.
    let offset=0;
    for (const e of pending.slice(-2)) {
      const play=(from:DOMRect,to:DOMRect,c="?",delay=0,duration=480,landing?:string)=>active.current.push(flying(from,to,c,offset+delay,duration,landing));
      const stock=get("stock",true), pile=get("pile"), held=get("held");
      const cards=e.publicCards || [], slots=e.slots || [];
      if(e.kind==="draw") {
        play(e.source==="pile"?get("pile",true):stock,held,cards[0]||"?",0,460,b.phase==="held" && b.actor===e.actor?"held":undefined);
        offset+=440;
      } else if(e.kind==="replace") {
        const pos=slots[0] ?? 0;
        play(slot(e.actor,pos,true),pile,cards[0]||"?");
        play(get("held",true),slot(e.actor,pos),"?",100,480,"slot:"+e.actor+":"+pos);
        offset+=540;
      } else if(e.kind==="match" || e.kind==="miss") {
        play(get("held",true),pile,cards[0]||"?");
        slots.forEach((i,j)=>play(slot(e.actor,i,true),pile,cards[j+1]||"?",60+j*55));
        (e.penaltySlots||[]).forEach((i,j)=>play(stock,slot(e.actor,i),"?",480+j*100,450,"slot:"+e.actor+":"+i));
        offset+=e.kind==="miss"?950:500;
      } else if(e.kind==="swap" && e.target && e.index!==undefined) {
        play(get("held",true),pile,cards[0]||"?");
        play(slot(e.actor,slots[0]??0,true),slot(e.target,e.index),"?",150);
        play(slot(e.target,e.index,true),slot(e.actor,slots[0]??0),"?",210);
        offset+=550;
      } else if(["discard","king","peek","power"].includes(e.kind)) {
        play(get("held",true),pile,cards[0]||"?");
        if(e.kind==="peek" && e.target && e.index!==undefined) {
          const at=slot(e.target,e.index);
          play(at,at,"?",160,300);
        }
        // A King grants a new draw; animate the actual next draw only when it occurs.
        offset+=400;
      }
    }
  }, [b.gameId,b.events?.at(-1)?.id,b.phase,id,enabled]);
  useLayoutEffect(()=>()=>{active.current.forEach(a=>a.cancel());},[]);
}
