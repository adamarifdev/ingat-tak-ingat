"use client";
import { useLayoutEffect, useRef } from "react";
import { face, rank, red } from "../lib/cards";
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
    case "peek": return who + " used a " + (e.powerRank || "power") + " · private peek";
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
function flying(from: DOMRect, to: DOMRect, card: string, delay: number, duration = 460) {
  const node = document.createElement("div");
  node.className = "flyingCard " + (card === "?" ? "flyingBack" : red(card) ? "flyingRed" : "");
  node.setAttribute("aria-hidden", "true");
  node.textContent = card === "?" ? "♥" : rank(card) === "X" ? "★ Joker" : face(card);
  const w = Math.min(Math.max(from.width, 30), 110), h = w * 1.4;
  const x = from.left + from.width / 2 - w / 2, y = from.top + from.height / 2 - h / 2;
  const dx = to.left + to.width / 2 - w / 2 - x, dy = to.top + to.height / 2 - h / 2 - y;
  Object.assign(node.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px", fontSize: Math.max(13,w*.29) + "px" });
  document.body.appendChild(node);
  const scale = Math.max(.55, Math.min(1.5, to.width / w));
  const animation = node.animate([
    {transform:"translate(0,0) scale(1)", opacity:0},
    {transform:"translate(0,0) scale(1)", opacity:1, offset:.04},
    {transform:"translate("+dx*.5+"px,"+(dy*.5-18)+"px) rotate(-8deg) scale(1.08)", opacity:1, offset:.5},
    {transform:"translate("+dx+"px,"+dy+"px) scale("+scale+")",opacity:1,offset:.92},
    {transform:"translate("+dx+"px,"+dy+"px) scale("+scale+")",opacity:0},
  ], {duration, delay, easing:"ease-in-out", fill:"both"});
  animation.onfinish = animation.oncancel = () => node.remove();
  return animation;
}
export function useTableMotion(b: Board, id: string) {
  const seen = useRef(new Set<string>());
  const previous = useRef<Rects>(new Map());
  const game = useRef("");
  const active = useRef<Animation[]>([]);
  useLayoutEffect(() => {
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
    const center = new DOMRect(innerWidth/2-35,innerHeight/2-49,70,98);
    const get = (key:string, before=false) => (before ? old.get(key)||current.get(key) : current.get(key)||old.get(key)) || center;
    const slot = (player:string,i:number,before=false) => {
      const key="slot:"+player+":"+i;
      return (before ? old.get(key)||current.get(key) : current.get(key)||old.get(key)) || get("player:"+player,before);
    };
    let offset=0;
    for (const e of pending) {
      const play=(from:DOMRect,to:DOMRect,c="?",delay=0,duration=460)=>active.current.push(flying(from,to,c,offset+delay,duration));
      const stock=get("stock",true), pile=get("pile"), held=get("held"), hand=get("player:"+e.actor);
      const cards=e.publicCards || [], slots=e.slots || [];
      if(e.kind==="draw") {
        play(e.source==="pile"?get("pile",true):stock,held,cards[0]||"?",0,380);
        offset+=200;
      } else if(e.kind==="replace") {
        const pos=slots[0] ?? 0;
        play(slot(e.actor,pos,true),pile,cards[0]||"?");
        play(get("held",true),slot(e.actor,pos),"?",90);
        offset+=400;
      } else if(e.kind==="match" || e.kind==="miss") {
        play(get("held",true),pile,cards[0]||"?");
        slots.forEach((i,j)=>play(slot(e.actor,i,true),pile,cards[j+1]||"?",60+j*55));
        (e.penaltySlots||[]).forEach((i,j)=>play(stock,slot(e.actor,i),"?",470+j*95));
        offset+=e.kind==="miss"?750:420;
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
  }, [b.gameId,b.events,b.phase,id]);
  useLayoutEffect(()=>()=>{active.current.forEach(a=>a.cancel());},[]);
}
