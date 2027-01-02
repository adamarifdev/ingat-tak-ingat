import { randomInt } from "#game-random";
import { act, tick, view, type Room, type Board } from "./engine";
import { rank,value,type Card,type Play,type BotDifficulty } from "./cards";
type Memory=Record<string,Record<number,Card>>;
type Random=(max:number)=>number;
const levels={Easy:{recall:55,risk:25,unknown:4,knock:3},Medium:{recall:82,risk:10,unknown:5,knock:5},Hard:{recall:96,risk:3,unknown:6,knock:7},Expert:{recall:100,risk:0,unknown:6,knock:8}} as const;
const occupied=(cards:(Card|null)[])=>cards.flatMap((c,i)=>c?[i]:[]);
const pick=<T,>(items:T[],rng:Random)=>items[rng(items.length)];
function known(m:Memory,id:string,slot:number,c?:Card|null){
 const slots=m[id]??={};
 if(c&&c!=="?")slots[slot]=c;else delete slots[slot];
}
function recall(r:Room,id:string){return (r.botMemory??={})[id]??={};}
export function playWithBots(r:Room,id:string,move:Play,now:number,revision=0,rng:Random=randomInt){
 if(!r.players.some(p=>p.bot)){act(r,id,move,now,revision);return;}
 const old=r.gameId, priorPhase=r.phase, priorActor=r.players[r.turn]?.id;
 const previous=new Map(r.players.filter(p=>p.bot).map(p=>[p.id,view(r,p.id,now)]));
 act(r,id,move,now,revision);
 if(old!==r.gameId||!r.players.some(p=>p.bot))return;
 const e=r.last;
 if(!["draw","held"].includes(priorPhase)||priorActor!==id||!e||e.actor!==id||move.kind==="close")return;
 for(const bot of r.players.filter(p=>p.bot)){
  const m=recall(r,bot.id),before=previous.get(bot.id)!;
  if(e.kind==="replace"&&e.slots?.length)known(m,id,e.slots[0],before.held);
  if(e.kind==="match"||e.kind==="miss"){
    for(const slot of e.slots??[])known(m,id,slot);
    for(const slot of e.penaltySlots??[])known(m,id,slot);
  }
  if(e.kind==="swap"&&e.target&&e.index!==undefined&&e.slots?.length){
    const slot=e.slots[0],a=m[id]?.[slot],b=m[e.target]?.[e.index];
    known(m,id,slot,b);known(m,e.target,e.index,a);
  }
  if(e.kind==="peek"&&id===bot.id&&e.target&&e.index!==undefined){
    const visible=view(r,id,now).players.find(p=>p.id===e.target)?.cards[e.index];
    if(rng(100)<levels[bot.bot!].recall)known(m,e.target,e.index,visible);
  }
  if(id===bot.id&&move.kind!=="draw"&&bot.bot!=="Expert"){
    for(const slots of Object.values(m))for(const key of Object.keys(slots))
      if(rng(1000)>levels[bot.bot!].recall*10+35)delete slots[Number(key)];
  }
 }
}
export function tickWithBots(r:Room,now:number,rng:Random=randomInt){
 if(r.phase==="memory"&&r.memoryStart&&now>=r.deadline){
   for(const p of r.players.filter(p=>p.bot)){
     const shown=view(r,p.id,r.memoryStart).players.find(q=>q.id===p.id)!;
     const m=recall(r,p.id);
     for(const i of p.memory)if(rng(100)<levels[p.bot!].recall)known(m,p.id,i,shown.cards[i]);
   }
 }
 return tick(r,now);
}
// The policy sees only the filtered board, remembered observations and randomness.
export function chooseBotMove(b:Board,id:string,level:BotDifficulty,m:Memory,rng:Random=randomInt):Play{
 const own=b.players.find(p=>p.id===id)!, slots=occupied(own.cards), rule=levels[level];
 const memory=m[id]??{};
 const estimate=(i:number)=>memory[i]?value(memory[i]):rule.unknown;
 const sorted=[...slots].sort((a,z)=>estimate(z)-estimate(a));
 const worst=sorted[0];
 const matching=(card:Card)=>slots.filter(i=>memory[i]&&rank(memory[i])===rank(card));
 if(b.phase==="draw"){
   if(b.last?.kind!=="king"&&b.top){
     const hit=matching(b.top);
     if(hit.length)return {kind:"match",slots:level==="Easy"?hit.slice(0,1):hit};
     if(worst!==undefined&&value(b.top)+1<estimate(worst)&&(memory[worst]||level!=="Easy"))
       return {kind:"draw",source:"pile"};
   }
   const ownEstimate=slots.reduce((n,i)=>n+estimate(i),0);
   const rivals=b.players.filter(p=>p.id!==id).map(p=>occupied(p.cards).reduce((n,i)=>n+(m[p.id]?.[i]?value(m[p.id][i]):rule.unknown),0));
   const strategic=level==="Expert"&&rivals.length>0&&ownEstimate+3<=Math.min(...rivals)&&ownEstimate<=12;
   if(b.canKnock&&slots.length&&(ownEstimate<=rule.knock||strategic)&&rng(100)<(level==="Easy"?35:80))return {kind:"knock"};
   return {kind:"draw",source:"stock"};
 }
 if(b.phase!=="held"||!b.held||b.held==="?")throw Error("Bot has no legal turn");
 const card=b.held;
 if(!b.fromStock)return {kind:"replace",slots:[worst]};
 const hit=matching(card),unknown=slots.filter(i=>!memory[i]);
 if(hit.length)return {kind:"match",slots:level==="Easy"?hit.slice(0,1):hit};
 // Occasional risky guesses for weaker opponents.
 if(unknown.length&&rng(100)<rule.risk)return {kind:"match",slots:[pick(unknown,rng)]};
 const v=rank(card);
 if(worst!==undefined&&value(card)+1<estimate(worst))return {kind:"replace",slots:[worst]};
 if(v==="K"&&b.stock>0)return {kind:"power"};
 if(v==="7"&&unknown.length)return {kind:"power",slot:pick(unknown,rng)};
 const rivals=b.players.filter(p=>p.id!==id&&p.cards.some(Boolean));
 if(v==="8"&&rivals.length){
   const candidates=rivals.flatMap(p=>occupied(p.cards).filter(i=>!m[p.id]?.[i]).map(slot=>({other:p.id,slot})));
   if(candidates.length)return {kind:"power",...pick(candidates,rng)};
 }
 if(v==="J"&&worst!==undefined&&rivals.length){
   const options=rivals.flatMap(p=>occupied(p.cards).map(slot=>({other:p.id,slot,known:m[p.id]?.[slot]})));
   const promising=options.filter(o=>o.known&&value(o.known)<estimate(worst));
   const unknown=options.filter(o=>!o.known);
   const target=promising.length?promising.sort((a,z)=>value(a.known!)-value(z.known!))[0]:unknown.length&&estimate(worst)>=6?pick(unknown,rng):undefined;
   if(target)return {kind:"power",slots:[worst],other:target.other,slot:target.slot};
 }
 if(worst!==undefined&&value(card)<estimate(worst))return {kind:"replace",slots:[worst]};
 return {kind:"discard"};
}
function task(r:Room){
 if(r.phase==="memory"&&!r.memoryStart){
  const p=r.players.find(q=>q.bot&&!q.memory.length);
  if(p)return {id:p.id,kind:"memory",key:r.gameId+":memory:"+p.id,min:900,range:1701};
 }
 if(r.phase==="results"&&r.game<r.settings.games){
  const p=r.players.find(q=>q.bot&&!q.ready);
  if(p)return {id:p.id,kind:"ready",key:r.gameId+":ready:"+p.id,min:1200,range:2601};
 }
 if(r.phase==="draw"||r.phase==="held"){
  const p=r.players[r.turn];
  if(p?.bot)return {id:p.id,kind:r.phase,key:r.gameId+":"+r.phase+":"+p.id,min:r.phase==="draw"?1100:1300,range:r.phase==="draw"?2101:2301};
 }
}
export function scheduleBot(r:Room,now:number,rng:Random=randomInt){
 const t=task(r);
 if(!t){if(r.botTask){delete r.botTask;return true;}return false;}
 if(r.botTask?.key===t.key)return false;
 r.botTask={key:t.key,at:now+t.min+rng(t.range)};return true;
}
export function advanceBot(r:Room,now:number,revision:number,rng:Random=randomInt){
 const t=task(r);
 if(!t||r.botTask?.key!==t.key||now<r.botTask.at)return false;
 const p=r.players.find(q=>q.id===t.id)!;
 let move:Play;
 if(t.kind==="memory"){
   const slots=[0,1,2,3],i=slots.splice(rng(slots.length),1)[0];
   move={kind:"remember",slots:[i,pick(slots,rng)]};
 }else if(t.kind==="ready")move={kind:"roundReady",gameId:r.gameId,ready:true};
 else move=chooseBotMove(view(r,p.id,now),p.id,p.bot!,recall(r,p.id),rng);
 playWithBots(r,p.id,move,now,revision,rng);
 delete r.botTask;
 scheduleBot(r,now,rng);
 return true;
}
