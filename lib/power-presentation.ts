import type {Board,TableEvent} from "./engine";
export type PowerTarget={other:string;slot:number};
export type PeekIntent=PowerTarget&{gameId:string;drawKey:string};
export type SwapIntent=PowerTarget&{gameId:string;own:number;after?:string};
export function privateEight(b:Board,self:string,intent:PeekIntent|undefined,now:number){
 if(!intent||b.gameId!==intent.gameId||b.phase!=="peek"||b.actor!==self||now>=b.deadline||b.last?.kind!=="peek"||b.last.powerRank!=="8"||b.last.actor!==self||b.last.target!==intent.other||b.last.index!==intent.slot)return;
 const card=b.players.find(p=>p.id===intent.other)?.cards[intent.slot];
 if(card&&card!=="?")return {other:intent.other,slot:intent.slot,card};
}
export function sameEight(b:Board,self:string,intent:PeekIntent|undefined){
 return !!intent&&b.gameId===intent.gameId&&b.phase==="peek"&&b.actor===self&&b.last?.kind==="peek"&&b.last.powerRank==="8"&&b.last.actor===self&&b.last.target===intent.other&&b.last.index===intent.slot;
}
export function acknowledgedSwap(b:Board,self:string,intent:SwapIntent|undefined):TableEvent|undefined{
 if(!intent||intent.gameId!==b.gameId)return;
 const events=b.events||[];
 const previous=events.findIndex(e=>e.id===intent.after);
 // Without the prior draw event, do not replay older swaps from history.
 const candidates=previous>=0?events.slice(previous+1):b.last&&b.last.id!==intent.after?[b.last]:[];
 return candidates.find(e=>e.id&&e.kind==="swap"&&e.actor===self&&e.target===intent.other&&e.index===intent.slot&&e.slots?.length===1&&e.slots[0]===intent.own);
}
export const RECEIVED_PEEK_MS=3000;
export function isReceivedEight(event:TableEvent,viewer:string){
 return !!event.id&&event.kind==="peek"&&event.powerRank==="8"&&event.actor!==viewer&&event.target===viewer&&Number.isInteger(event.index)&&event.index!>=0;
}
export type ReceivedPeek={gameId:string;eventId:string;player:Board["players"][number];actorName:string;slot:number};
export function receivedPeekPresentation(board:Board,viewer:string,event:TableEvent):ReceivedPeek|undefined{
 if(!isReceivedEight(event,viewer))return;
 const player=board.players.find(p=>p.id===viewer),actor=board.players.find(p=>p.id===event.actor),slot=event.index!;
 if(!player?.cards[slot]||!actor)return;
 // This presentation cannot contain a face, even with a later results snapshot.
 return {gameId:board.gameId,eventId:event.id!,player:{...player,cards:player.cards.map(c=>c?"?":null)},actorName:actor.name,slot};
}
export type ReceivedSwap={gameId:string;eventId:string;me:Board["players"][number];rival:Board["players"][number];own:number;target:number};
// Only the recipient gets this presentation. Freeze the two hands with
// all faces masked, including when a swap immediately ends the game.
export function receivedSwapPresentation(board:Board,self:string,event:TableEvent):ReceivedSwap|undefined{
 if(event.kind!=="swap"||!event.id||event.target!==self||event.actor===self||event.slots?.length!==1||!Number.isInteger(event.index)||!Number.isInteger(event.slots[0]))return;
 const own=event.index!,target=event.slots[0];
 if(own<0||target<0)return;
 const me=board.players.find(p=>p.id===self),rival=board.players.find(p=>p.id===event.actor);
 if(!me?.cards[own]||!rival?.cards[target])return;
 const masked=(player:typeof me)=>({...player,cards:player.cards.map(c=>c?"?":null)});
 return {gameId:board.gameId,eventId:event.id,me:masked(me),rival:masked(rival),own,target};
}
// Both participants need time to identify the two original positions,
// follow the exchange, and memorize the new positions. No server delay.
export const SWAP_PREVIEW_MS=1200;
export const SWAP_TRAVEL_MS=1800;
export const SWAP_SETTLE_MS=1500;
export const SWAP_TOTAL_MS=SWAP_PREVIEW_MS+SWAP_TRAVEL_MS+SWAP_SETTLE_MS;
export function swapSlotSummary(own:number,rivalName:string,target:number){
 return "Your card "+(own+1)+" ↔ "+rivalName+"’s card "+(target+1);
}
export function swapFrames(dx:number,dy:number,scaleX:number,scaleY:number,side:number):Keyframe[]{
 return [{transform:"translate3d(0,0,0) scale(1)"},
 {transform:`translate3d(${dx*.5+side*30}px,${dy*.5}px,0) rotate(${side*7}deg) scale(${(1+scaleX)/2},${(1+scaleY)/2})`,offset:.5},
 {transform:`translate3d(${dx}px,${dy}px,0) scale(${scaleX},${scaleY})`}];
}
