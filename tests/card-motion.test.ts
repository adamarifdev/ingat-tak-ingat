import {test} from "node:test";
import assert from "node:assert/strict";
import {motionFlights,handFallback,flightTransform,flightProgress,flightPath,publicTableAction,waitingPublicMotion,needsPublicTable,nextMotionEvent,postLandingPauseMs,HAND_LANDING_PAUSE_MS,REPLACEMENT_FACE_HOLD_MS} from "../lib/card-motion";
test("stock draw goes directly to the draw slot and reveals only its authorized face",()=>{
 const [draw]=motionFlights({kind:"draw",actor:"a",source:"stock"},"3D",true);
 assert.deepEqual([draw.from,draw.to,draw.card,draw.reveal],["stock","held","?","3D"]);
 assert.equal(motionFlights({kind:"draw",actor:"a",source:"stock"},"?",true)[0].reveal,undefined);
 assert.equal(motionFlights({kind:"draw",actor:"a",source:"pile",publicCards:["7H"]},"7H",true)[0].from,"pile");
});
test("replace, match, penalties and Jack swaps retain their real origins and destinations",()=>{
 const pairs=(f:ReturnType<typeof motionFlights>)=>f.map(x=>[x.from,x.to]);
 assert.deepEqual(pairs(motionFlights({kind:"replace",actor:"a",slots:[2]},null,false)),[["slot:a:2","pile"],["held","slot:a:2"]]);
 const miss=motionFlights({kind:"miss",actor:"a",slots:[1],penaltySlots:[1,4]},null,false);
 assert.deepEqual(pairs(miss),[["held","compare:slot:a:1"],["slot:a:1","slot:a:1"],["compare:slot:a:1","pile"],["slot:a:1","pile"],["stock","slot:a:1"],["stock","slot:a:4"]]);
 assert.ok(miss[4].delay>=miss[3].duration+miss[3].delay);
 assert.deepEqual(pairs(motionFlights({kind:"swap",actor:"a",target:"b",index:3,slots:[0]},null,false)),[["held","pile"],["slot:a:0","slot:b:3"],["slot:b:3","slot:a:0"]]);
 assert.equal(handFallback("held"),undefined);assert.equal(handFallback("slot:abc:4"),"player:abc");
});
test("flight ends exactly at destination center, angle and size",()=>{
 const a={x:800,y:250,width:60,height:84,angle:0},b={x:80,y:130,width:90,height:126,angle:-10};
 assert.equal(flightTransform(a,b,0),"translate3d(0px,0px,0) rotate(0deg) scale(1,1)");
 const end=flightTransform(a,b,1);
 assert.equal(end,"translate3d(-720px,-120px,0) rotate(-10deg) scale(1.5,1.5)");
});

test("match compares the public cards, flips them at their seats, then discards and deals penalties",()=>{
 const moves=motionFlights({kind:"miss",actor:"a",slots:[0,2],publicCards:["3D","3H","7S"],penaltySlots:[0,2]},null,false);
 const [approach,first,second,discard]=moves;
 assert.equal(approach.to,"compare:slot:a:0");
 assert.equal(approach.card,"3D");
 assert.deepEqual([first.card,first.reveal,second.card,second.reveal],["?","3H","?","7S"]);
 assert.equal(first.flipMs,420);
 assert.ok(discard.delay>=second.duration+(second.flipMs||0)+(second.hold||0));
 assert.ok(moves.filter(x=>x.from==="stock").every(x=>x.card==="?"&&!x.reveal));
});

test("replacement exposes only the discarded card and moves the known draw face down to its exact slot",()=>{
 const e={kind:"replace",actor:"a",slots:[3],publicCards:["9H"]};
 const [old,incoming]=motionFlights(e,null,false,"7S");
 assert.deepEqual([old.from,old.to,old.card,old.departFlip],["slot:a:3","pile","?","9H"]);
 assert.deepEqual([incoming.from,incoming.to,incoming.card,incoming.reveal],["held","slot:a:3","7S","?"]);
 assert.ok(incoming.delay>=(old.flipMs||0));
 assert.equal(motionFlights(e,null,false,"?")[1].card,"?");
 assert.equal(motionFlights(e,null,false,"?")[1].reveal,undefined);
 const [discard]=motionFlights({kind:"discard",actor:"a",publicCards:["KH"]},null,false,"?");
 assert.deepEqual([discard.from,discard.to,discard.card,discard.departFlip],["held","pile","?","KH"]);
});


test("pile thickness is zero for empty and single cards, and grows monotonically with count",async()=>{
 const {pileDepth}=await import("../lib/card-motion");
 assert.equal(pileDepth(0),0);assert.equal(pileDepth(1),0);
 for(let count=2;count<=216;count++){
   assert.ok(pileDepth(count)>pileDepth(count-1));
   assert.ok(pileDepth(count)<1);
 }
});

test("direct matches never animate a nonexistent drawn card and deal hidden penalties after discards",()=>{
 const moves=motionFlights({kind:"miss",actor:"a",direct:true,slots:[2,0,1],publicCards:["QS","QH","KD"],penaltySlots:[0,1]},null,false);
 assert.ok(moves.every(m=>m.from!=="held"&&m.to!=="held"&&!m.from.startsWith("compare:")));
 assert.deepEqual(moves.filter(m=>m.to==="pile").map(m=>m.card),["QS","QH","KD"]);
 const arrivals=moves.filter(m=>m.to==="pile");const penalties=moves.filter(m=>m.from==="stock");
 assert.equal(penalties.length,2);assert.ok(penalties[0].delay>=arrivals.at(-1)!.delay+arrivals.at(-1)!.duration);
 assert.ok(penalties.every(m=>m.card==="?"&&!m.reveal));assert.deepEqual(moves.slice(0,3).map(m=>m.reveal),["QS","QH","KD"]);
});

test("public pile draws carry the public face and use a clearly visible flight, including batched events",()=>{
 const event={kind:"draw",actor:"a",source:"pile" as const,publicCards:["QH"],id:"1"};
 const [move]=motionFlights(event,"KS",false);
 assert.equal(move.card,"QH");assert.equal(move.from,"pile");assert.equal(move.to,"held");
 assert.ok(move.prominent&&move.duration>=800);assert.equal(move.reveal,undefined);
 assert.equal(motionFlights({...event,publicCards:[]}, "KS",false)[0].card,"?");
 assert.equal(publicTableAction(event),true);
 const hidden={kind:"draw",actor:"a",source:"stock" as const,id:"2"};
 assert.equal(publicTableAction(hidden),false);
 const swap={kind:"swap",actor:"b",target:"a",index:3,slots:[0],id:"3"};
 assert.equal(nextMotionEvent([hidden,event,swap],true)?.id,"1");
 assert.equal(nextMotionEvent([hidden,swap],true)?.id,"3");
 assert.equal(nextMotionEvent([event,hidden],false)?.id,"2");
});
test("shared blind swap uses two simultaneous, enlarged opposite lanes with precise endpoints",()=>{
 const [,a,b]=motionFlights({kind:"swap",actor:"a",target:"b",index:3,slots:[0],publicCards:["JH"]},null,false);
 assert.equal(a.card,"?");assert.equal(b.card,"?");assert.equal(a.reveal,undefined);assert.equal(b.reveal,undefined);
 assert.equal(a.delay,b.delay);assert.equal(a.duration,900);assert.ok(a.prominent&&b.prominent);
 const start={x:30,y:100,width:20,height:28,angle:0},end={x:230,y:100,width:20,height:28,angle:0};
 const opts={minWidth:70,arc:1};
 assert.match(flightTransform(start,end,.5,opts),/translate3d\(100px,42px,0\).*scale\(3.5,3.5\)/);
 assert.match(flightTransform(end,start,.5,opts),/translate3d\(-100px,-42px,0\)/);
 assert.equal(flightTransform(start,end,1,opts),flightTransform(start,end,1));
});

test("unseen spectator actions keep the table mounted until played, even on a final snapshot",()=>{
 const swap={kind:"swap",actor:"a",target:"b",index:0,slots:[1],id:"last-swap"};
 assert.ok(waitingPublicMotion([swap],new Set(),"b"));
 assert.ok(waitingPublicMotion([swap],new Set(),"c"));
 assert.equal(waitingPublicMotion([swap],new Set(),"a"),false);
 assert.equal(waitingPublicMotion([swap],new Set(["last-swap"]),"b"),false);
 assert.equal(waitingPublicMotion([{kind:"draw",actor:"a",source:"stock",id:"stock"}],new Set(),"b"),false);
});

test("recipient stays on dedicated swap view while spectators route to the table",()=>{
 const swap={kind:"swap",actor:"a",target:"b",index:2,slots:[1],id:"s"};
 assert.equal(needsPublicTable(swap,"a"),false);
 assert.equal(needsPublicTable(swap,"b"),false);
 assert.equal(needsPublicTable(swap,"c"),true);
 assert.equal(needsPublicTable({kind:"draw",source:"pile",actor:"a"},"b"),true);
 assert.equal(needsPublicTable({kind:"draw",source:"stock",actor:"a"},"b"),false);
});

test("targeted Eight notifications are queued even when a later event arrives, without forcing table view",()=>{
 const peek={kind:"peek",powerRank:"8",actor:"a",target:"b",index:3,id:"p"};
 const later={kind:"draw",actor:"c",source:"stock" as const,id:"later"};
 assert.equal(waitingPublicMotion([peek,later],new Set(),"b"),true);
 assert.equal(waitingPublicMotion([peek,later],new Set(),"c"),false);
 assert.equal(waitingPublicMotion([peek],new Set(["p"]),"b"),false);
 assert.equal(nextMotionEvent([peek,later],true,"b")?.id,"p");
 assert.equal(nextMotionEvent([peek,later],true,"c")?.id,"later");
 assert.equal(needsPublicTable(peek,"b"),false);
});

test("only the acting player's replace and discard get a two-second settled hand pause",()=>{
 assert.equal(HAND_LANDING_PAUSE_MS,2000);
 for(const kind of ["replace","discard"]){
   const e={kind,actor:"a"};
   assert.equal(postLandingPauseMs(e,"a","hand"),2000);
   assert.equal(postLandingPauseMs(e,"b","hand"),0);
   for(const view of ["table","opening","closing"])assert.equal(postLandingPauseMs(e,"a",view),0);
 }
 for(const kind of ["draw","king","peek","swap","match","miss","knock"])
   assert.equal(postLandingPauseMs({kind,actor:"a"},"a","hand"),0);
});

test("private replacement stays face-up for 1.5 seconds after landing, flips, then zooms at 2 seconds total",()=>{
 const e={kind:"replace",actor:"a",slots:[2],publicCards:["9H"]};
 const [outgoing,incoming]=motionFlights(e,null,false,"3D",true);
 assert.equal(incoming.card,"3D");
 assert.equal(incoming.reveal,"?");
 assert.equal(incoming.revealDelay,1500);
 assert.equal(REPLACEMENT_FACE_HOLD_MS,1500);
 assert.equal(incoming.duration,480);
 assert.equal(outgoing.duration,470);
 const flip=incoming.flipMs!;
 const remaining=postLandingPauseMs(e,"a","hand",incoming.revealDelay!+flip);
 assert.equal(remaining,320);
 assert.equal(incoming.revealDelay!+flip+remaining,2000);
 // Never add a private face hold to the public table animation or an
 // unknown card. No additional reveal can be inferred from a hidden draw.
 const spectator=motionFlights(e,null,false,"?",false)[1];
 assert.equal(spectator.card,"?");assert.equal(spectator.reveal,undefined);assert.equal(spectator.revealDelay,0);
 assert.equal(motionFlights(e,null,false,"3D")[1].revealDelay,0);
 assert.equal(motionFlights(e,null,false,"?",true)[1].revealDelay,0);
 assert.equal(postLandingPauseMs(e,"b","hand",1680),0);
});

test("flight path accelerates and settles continuously, including opposed swap lanes",()=>{
 const a={x:10,y:20,width:40,height:56,angle:-8},b={x:210,y:80,width:60,height:84,angle:5};
 const path=flightPath(a,b,{minWidth:70,arc:1});
 assert.equal(path.length,9);
 assert.equal(path[0].transform,flightTransform(a,b,0));
 assert.equal(path.at(-1)!.transform,flightTransform(a,b,1));
 assert.equal(flightProgress(0),0);assert.equal(flightProgress(1),1);
 assert.ok(flightProgress(.125)<.125);
 assert.ok(flightProgress(.875)>.875);
 for(let i=1;i<path.length;i++)assert.ok(path[i].time>path[i-1].time);
 assert.ok(path.every(p=>!p.transform.includes("NaN")));
});
