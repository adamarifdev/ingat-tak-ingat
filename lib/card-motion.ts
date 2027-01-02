import type {TableEvent} from "./engine";
import {isReceivedEight} from "./power-presentation";
export type Flight = {from:string;to:string;card:string;delay:number;duration:number;land?:boolean;reveal?:string;flipMs?:number;revealDelay?:number;hold?:number;departFlip?:string;waitVisible?:boolean;prominent?:boolean;arc?:number};
// Public actions are safe to replay from the event stream, even when a
// later snapshot has already advanced the turn.
export function publicTableAction(e:TableEvent){return e.kind==="swap"||(e.kind==="draw"&&e.source==="pile");}
export function waitingPublicMotion(events:TableEvent[],seen:ReadonlySet<string>,viewer:string){
 return events.some(e=>!!e.id&&!seen.has(e.id)&&e.actor!==viewer&&(publicTableAction(e)||isReceivedEight(e,viewer)));
}
export function needsPublicTable(event:TableEvent|undefined,viewer:string){
 return !!event&&event.actor!==viewer&&publicTableAction(event)&&!(event.kind==="swap"&&event.target===viewer);
}
export function nextMotionEvent(events:TableEvent[],shared:boolean,viewer?:string){
 return shared?(events.find(e=>publicTableAction(e)||!!viewer&&isReceivedEight(e,viewer))||events.at(-1)):events.at(-1);
}
// Let the player see the final landed card before the camera zooms out.
export const HAND_LANDING_PAUSE_MS=2000;
export const REPLACEMENT_FACE_HOLD_MS=1500;
export function postLandingPauseMs(event:TableEvent,viewer:string,view:string,elapsedAfterLanding=0){
 return view==="hand"&&event.actor===viewer&&(event.kind==="replace"||event.kind==="discard")?Math.max(0,HAND_LANDING_PAUSE_MS-elapsedAfterLanding):0;
}
export const handSlot=(player:string,i:number)=>"slot:"+player+":"+i;
// Explicit logical routes. No center-screen or invented hand positions.
export function motionFlights(e:TableEvent, held:string|null, isCurrentDraw:boolean,priorHeld?:string|null,privateHandReplacement=false):Flight[]{
 const out:Flight[]=[];
 const add=(from:string,to:string,card="?",delay=0,duration=460,land=true,reveal?:string)=>out.push({from,to,card,delay,duration,land,reveal});
 const cards=e.publicCards||[], slots=e.slots||[], own=(i:number)=>handSlot(e.actor,i);
 const heldFace=priorHeld&&priorHeld!=="?"?priorHeld:undefined;
 const discardHeld=(duration:number)=>{
   const face=cards[0]||"?";
   out.push({from:"held",to:"pile",card:heldFace===face?face:"?",departFlip:heldFace!==face&&face!=="?"?face:undefined,flipMs:220,delay:0,duration,land:true});
 };
 if(e.kind==="draw"){
   const open=e.source==="pile";
   if(open)out.push({from:"pile",to:"held",card:cards[0]||(isCurrentDraw?held:null)||"?",delay:0,duration:850,hold:160,land:true,prominent:true});
   else add("stock","held","?",0,500,true,isCurrentDraw&&held&&held!=="?"?held:undefined);
 }else if(e.kind==="replace"){
   if(slots.length!==1)return out;
   // The old card turns over at its original position and travels to the
   // discard pile. The replacement moves from the drawn card's actual place.
   out.push({from:own(slots[0]),to:"pile",card:"?",departFlip:cards[0],flipMs:220,delay:0,duration:470,land:true});
   out.push({from:"held",to:own(slots[0]),card:heldFace||"?",reveal:heldFace?"?":undefined,flipMs:180,revealDelay:privateHandReplacement&&heldFace?REPLACEMENT_FACE_HOLD_MS:0,delay:235,duration:480,land:true,waitVisible:true});
 }else if(e.kind==="match"||e.kind==="miss"){
   if(!slots.length)return out;
   if(e.direct){
     // No drawn card exists. Reveal each selected card at its actual
     // position, then land on the pile in selection order.
     const departure=600+Math.max(0,slots.length-1)*75;
     slots.forEach((i,j)=>out.push({from:own(i),to:own(i),card:"?",delay:0,duration:75*j+100,flipMs:320,reveal:cards[j],hold:departure-(75*j+100)-320,land:true}));
     slots.forEach((i,j)=>add(own(i),"pile",cards[j]||"?",departure+j*70,370));
     const penaltyStart=departure+Math.max(0,slots.length-1)*70+370;
     (e.penaltySlots||[]).forEach((i,j)=>add("stock",own(i),"?",penaltyStart+j*85,420));
     return out;
   }
   const compare="compare:"+own(slots[0]);
   const approach=380, flip=420, stagger=85, pause=180;
   const departure=approach+flip+Math.max(0,slots.length-1)*stagger+pause;
   // The drawn face approaches the chosen card; every selected back turns
   // into its public face before any of the cards are discarded.
   const concealed=priorHeld==="?"&&!!cards[0];
   out.push({from:"held",to:compare,card:concealed?"?":cards[0]||"?",reveal:concealed?cards[0]:undefined,flipMs:220,delay:0,duration:approach,hold:departure-approach-(concealed?220:0),land:false});
   slots.forEach((i,j)=>out.push({from:own(i),to:own(i),card:"?",delay:0,duration:approach+j*stagger,flipMs:flip,reveal:cards[j+1],hold:departure-approach-j*stagger-flip,land:true}));
   add(compare,"pile",cards[0]||"?",departure,370);
   slots.forEach((i,j)=>add(own(i),"pile",cards[j+1]||"?",departure+60+j*60,370));
   const penaltyStart=departure+60+Math.max(0,slots.length-1)*60+370;
   (e.penaltySlots||[]).forEach((i,j)=>add("stock",own(i),"?",penaltyStart+j*85,420));
 }else if(e.kind==="swap"&&e.target&&e.index!==undefined&&slots.length===1){
   discardHeld(390);
   // Same perpendicular bend relative to opposite directions gives the
   // two hidden cards separate lanes. Pause until the Jack lands.
   out.push({from:own(slots[0]),to:handSlot(e.target,e.index),card:"?",delay:620,duration:900,hold:180,land:true,waitVisible:true,prominent:true,arc:1});
   out.push({from:handSlot(e.target,e.index),to:own(slots[0]),card:"?",delay:620,duration:900,hold:180,land:true,waitVisible:true,prominent:true,arc:1});
 }else if(["discard","king","peek","power"].includes(e.kind)){
   discardHeld(470);
 }
 return out;
}
export function handFallback(key:string){
 if(!key.startsWith("slot:"))return undefined;
 const split=key.lastIndexOf(":");
 return split>5?"player:"+key.slice(5,split):undefined;
}
export type MotionPoint={x:number;y:number;width:number;height:number;angle:number};
export function flightTransform(from:MotionPoint,to:MotionPoint,progress:number,emphasis?:{minWidth:number;arc?:number}){
 const p=Math.max(0,Math.min(1,progress));
 // The endpoints are exact, including the destination card's fan angle.
 const dx=(to.x-from.x)*p,dy=(to.y-from.y)*p;
 const bend=p===0||p===1?0:Math.min(20,Math.hypot(to.x-from.x,to.y-from.y)*.065)*Math.sin(Math.PI*p);
 const distance=Math.hypot(to.x-from.x,to.y-from.y)||1;
 const wave=p===0||p===1?0:Math.sin(Math.PI*p);
 const lane=emphasis?.arc?Math.min(42,distance*.21)*wave*emphasis.arc:0;
 const x=dx-(to.y-from.y)/distance*lane,y=dy+(to.x-from.x)/distance*lane-(lane?0:bend);
 const width=from.width+(to.width-from.width)*p;
 const boost=emphasis?1+Math.max(0,emphasis.minWidth/width-1)*wave:1;
 const sx=(1+(to.width/from.width-1)*p)*boost,sy=(1+(to.height/from.height-1)*p)*boost;
 return "translate3d("+x+"px,"+y+"px,0) rotate("+(from.angle+(to.angle-from.angle)*p)+"deg) scale("+sx+","+sy+")";
}

// A single, bounded edge layer represents the thickness of a real pile.
export function pileDepth(count:number){
 const n=Math.max(0,count-1);
 return n/(n+20);
}

// A smooth, monotonic acceleration/deceleration curve with zero velocity at
// either endpoint. Sampling the curved route avoids a visible midpoint kink.
export function flightProgress(t:number){
 const p=Math.max(0,Math.min(1,t));
 return p*p*(3-2*p);
}
export function flightPath(from:MotionPoint,to:MotionPoint,emphasis?:{minWidth:number;arc?:number}){
 return Array.from({length:9},(_,i)=>({time:i/8,transform:flightTransform(from,to,flightProgress(i/8),emphasis)}));
}
