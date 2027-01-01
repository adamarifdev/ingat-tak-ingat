import type {TableEvent} from "./engine";
export type Flight = {from:string;to:string;card:string;delay:number;duration:number;land?:boolean;reveal?:string;flipMs?:number;hold?:number};
export const handSlot=(player:string,i:number)=>"slot:"+player+":"+i;
// Explicit logical routes. No center-screen or invented hand positions.
export function motionFlights(e:TableEvent, held:string|null, isCurrentDraw:boolean):Flight[]{
 const out:Flight[]=[];
 const add=(from:string,to:string,card="?",delay=0,duration=460,land=true,reveal?:string)=>out.push({from,to,card,delay,duration,land,reveal});
 const cards=e.publicCards||[], slots=e.slots||[], own=(i:number)=>handSlot(e.actor,i);
 if(e.kind==="draw"){
   const open=e.source==="pile";
   add(open?"pile":"stock","held",open?cards[0]||held||"?":"?",0,500,true,!open&&isCurrentDraw&&held&&held!=="?"?held:undefined);
 }else if(e.kind==="replace"){
   if(slots.length!==1)return out;
   add(own(slots[0]),"pile",cards[0]||"?",0,440);
   add("held",own(slots[0]),"?",160,470);
 }else if(e.kind==="match"||e.kind==="miss"){
   if(!slots.length)return out;
   const compare="compare:"+own(slots[0]);
   const approach=380, flip=420, stagger=85, pause=180;
   const departure=approach+flip+Math.max(0,slots.length-1)*stagger+pause;
   // The drawn face approaches the chosen card; every selected back turns
   // into its public face before any of the cards are discarded.
   out.push({from:"held",to:compare,card:cards[0]||"?",delay:0,duration:approach,hold:departure-approach,land:false});
   slots.forEach((i,j)=>out.push({from:own(i),to:own(i),card:"?",delay:0,duration:approach+j*stagger,flipMs:flip,reveal:cards[j+1],hold:departure-approach-j*stagger-flip,land:true}));
   add(compare,"pile",cards[0]||"?",departure,370);
   slots.forEach((i,j)=>add(own(i),"pile",cards[j+1]||"?",departure+60+j*60,370));
   const penaltyStart=departure+60+Math.max(0,slots.length-1)*60+370;
   (e.penaltySlots||[]).forEach((i,j)=>add("stock",own(i),"?",penaltyStart+j*85,420));
 }else if(e.kind==="swap"&&e.target&&e.index!==undefined&&slots.length===1){
   add("held","pile",cards[0]||"?",0,390);
   add(own(slots[0]),handSlot(e.target,e.index),"?",160,500);
   add(handSlot(e.target,e.index),own(slots[0]),"?",215,500);
 }else if(["discard","king","peek","power"].includes(e.kind)){
   add("held","pile",cards[0]||"?",0,440);
 }
 return out;
}
export function handFallback(key:string){
 if(!key.startsWith("slot:"))return undefined;
 const split=key.lastIndexOf(":");
 return split>5?"player:"+key.slice(5,split):undefined;
}
export type MotionPoint={x:number;y:number;width:number;height:number;angle:number};
export function flightTransform(from:MotionPoint,to:MotionPoint,progress:number){
 const p=Math.max(0,Math.min(1,progress));
 // The endpoints are exact, including the destination card's fan angle.
 const dx=(to.x-from.x)*p,dy=(to.y-from.y)*p;
 const bend=p===0||p===1?0:Math.min(20,Math.hypot(to.x-from.x,to.y-from.y)*.065)*Math.sin(Math.PI*p);
 const sx=1+(to.width/from.width-1)*p,sy=1+(to.height/from.height-1)*p;
 return "translate3d("+dx+"px,"+(dy-bend)+"px,0) rotate("+(from.angle+(to.angle-from.angle)*p)+"deg) scale("+sx+","+sy+")";
}
