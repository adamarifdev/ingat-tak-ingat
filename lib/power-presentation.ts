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
export const SWAP_TRAVEL_MS=900;
export function swapFrames(dx:number,dy:number,scaleX:number,scaleY:number,side:number):Keyframe[]{
 return [{transform:"translate3d(0,0,0) scale(1)"},
 {transform:`translate3d(${dx*.5+side*30}px,${dy*.5}px,0) rotate(${side*7}deg) scale(${(1+scaleX)/2},${(1+scaleY)/2})`,offset:.5},
 {transform:`translate3d(${dx}px,${dy}px,0) scale(${scaleX},${scaleY})`}];
}
