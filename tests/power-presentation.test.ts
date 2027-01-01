import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {PowerHand,SwapStage,ReceivedPeekNotice} from "../app/table";
import {act,lobby,join,view,tick} from "../lib/engine";
import {privateEight,sameEight,acknowledgedSwap,receivedSwapPresentation,receivedPeekPresentation,RECEIVED_PEEK_MS,swapFrames,SWAP_TRAVEL_MS,SWAP_PREVIEW_MS,SWAP_SETTLE_MS,SWAP_TOTAL_MS,swapSlotSummary} from "../lib/power-presentation";
const profile=(id:string)=>({id,name:id,handle:id,avatar:"",ready:true});
function room(card:string){
 const r=lobby(profile("me"));join(r,profile("a"));join(r,profile("b"));
 act(r,"me",{kind:"start"},1000);r.phase="draw";r.turn=0;
 r.players[0].cards=["AH","2C","3D","4S"];
 r.players[1].cards=["5H","6C","7D","9S"];
 r.players[2].cards=["10H","KC","QS","AS"];
 r.stock=["2H",card];act(r,"me",{kind:"draw",source:"stock"},1100);return r;
}
test("eight reveals only chosen card, to acting player, before original deadline; repeated peeks and wrong target remain private",()=>{
 for(const [other,slot,expected] of [["a",3,"9S"],["b",1,"KC"]] as const){
   const r=room("8H"),intent={gameId:r.gameId,drawKey:"draw",other,slot};
   act(r,"me",{kind:"power",other,slot},1200);
   const own=view(r,"me",1300),spectator=view(r,"a",1300);
   assert.ok(sameEight(own,"me",intent));assert.deepEqual(privateEight(own,"me",intent,1300),{other,slot,card:expected});
   assert.equal(privateEight(own,"me",{...intent,slot:0},1300),undefined);
   assert.equal(privateEight(spectator,"a",intent,1300),undefined);
   assert.equal(privateEight(own,"me",intent,4200),undefined);
   assert.equal(own.players.flatMap(p=>p.cards).filter(c=>c&&c!=="?").length,1);
   tick(r,4201);assert.equal(sameEight(view(r,"me",4201),"me",intent),false);
 }
});
test("jack presentation acknowledges exact fresh swap and retains blind cards and original positions",()=>{
 for(const [other,slot,own] of [["a",3,0],["b",1,2]] as const){
   const r=room("JH"),their=r.players.find(p=>p.id===other)!;
   const a=r.players[0].cards[own],b=their.cards[slot];
   const intent={gameId:r.gameId,other,slot,own,after:r.last?.id};
   assert.equal(acknowledgedSwap(view(r,"me",1100),"me",intent),undefined);
   act(r,"me",{kind:"power",other,slot,slots:[own]},1200);
   assert.equal(r.players[0].cards[own],b);assert.equal(their.cards[slot],a);
   const board=view(r,"me",1200);assert.ok(acknowledgedSwap(board,"me",intent));
   assert.equal(acknowledgedSwap(board,"me",{...intent,own:(own+1)%4}),undefined);
   assert.equal(acknowledgedSwap(board,"me",{...intent,after:r.last?.id}),undefined);
   assert.ok(board.players.every(p=>p.cards.every(c=>c==="?"||c===null)));
 }
 const frames=swapFrames(50,-100,1,1,-1);
 assert.equal(frames[0].transform,"translate3d(0,0,0) scale(1)");
 assert.match(String(frames.at(-1)?.transform),/50px,-100px/);
 assert.notEqual(swapFrames(0,100,1,1,1)[1].transform,swapFrames(0,100,1,1,-1)[1].transform);
 assert.ok(SWAP_TRAVEL_MS>=800);
});

test("in-place peek uses one ordinary full-size card as the grid item, with no nested flip layers",()=>{
 for(const card of ["9S","X1","QH"]){
   const r=room("8H"),intent={gameId:r.gameId,drawKey:"draw",other:"a",slot:3};
   r.players[1].cards[3]=card;
   act(r,"me",{kind:"power",other:"a",slot:3},1200);
   const board=view(r,"me",1300),player=board.players.find(p=>p.id==="a")!;
   const reveal=privateEight(board,"me",intent,1300)!;
   const markup=renderToStaticMarkup(createElement(PowerHand,{player,select:()=>{},disabled:true,reveal,watching:true}));
   assert.equal((markup.match(/peekFaceCard/g)||[]).length,1);
   assert.equal((markup.match(/<button/g)||[]).length,3);
   assert.match(markup,/slot 4,/);
   assert.match(markup,/width:1em;height:1.4em;font-size:inherit;min-width:1em;min-height:1.4em/);
   assert.doesNotMatch(markup,/privatePeekFlip|privatePeekBack|privatePeekFace/);
   const expired=renderToStaticMarkup(createElement(PowerHand,{player,select:()=>{},disabled:true,reveal:privateEight(board,"me",intent,4200),watching:true}));
   assert.doesNotMatch(expired,/peekFaceCard|class="card shown/);
   assert.equal((expired.match(/<button/g)||[]).length,4);
 }
 const css=readFileSync("app/style.css","utf8");
 assert.match(css,/\.powerSlots > \.card\.peekFaceCard\{width:1em;height:1.4em;min-width:1em;min-height:1.4em/);
 // The same existing reveal animation is used for opening memorization
 // and rival peeks; no alternate flip layers or geometry changes.
 const shared=css.match(/\.shown\s*\{\s*animation:\s*([^;]+);/);
 assert.ok(shared);
 assert.equal(shared[1],"flip 0.32s ease-out");
 const peekRule=css.match(/\.powerSlots > \.card\.peekFaceCard\{([^}]+)\}/);
 assert.ok(peekRule);
 assert.ok(peekRule[1].includes("animation:"+shared[1]+";"));
 assert.match(css,/@keyframes flip\s*\{\s*from\s*\{\s*transform:\s*rotateY\(90deg\)/);
 assert.doesNotMatch(css,/peekFaceAppear/);
 assert.doesNotMatch(css,/privatePeekFlip|privatePeekBack|privatePeekFace/);
});

test("only the confirmed swap recipient gets the mirrored, locked two-hand presentation",()=>{
 for(const [target,slot,own] of [["a",3,0],["b",1,2]] as const){
   const r=room("JH");
   assert.equal(receivedSwapPresentation(view(r,target,1100),target,r.last!),undefined);
   act(r,"me",{kind:"power",other:target,slot,slots:[own]},1200);
   const b=view(r,target,1200),e=r.last!;
   const s=receivedSwapPresentation(b,target,e)!;
   assert.equal(s.me.id,target);assert.equal(s.rival.id,"me");
   assert.equal(s.own,slot);assert.equal(s.target,own);
   assert.equal(receivedSwapPresentation(view(r,"me",1200),"me",e),undefined);
   const observer=target==="a"?"b":"a";
   assert.equal(receivedSwapPresentation(view(r,observer,1200),observer,e),undefined);
   assert.equal(receivedSwapPresentation(b,target,{...e,index:99}),undefined);
   const markup=renderToStaticMarkup(createElement(SwapStage,{me:s.me,rival:s.rival,target:s.target,own:s.own,choose:()=>{},confirm:()=>{},change:()=>{},cancel:()=>{},locked:true,eventId:s.eventId,done:()=>{},receiving:true}));
   assert.match(markup,/me is swapping with you/);
   assert.equal((markup.match(/data-swap-selected="true"/g)||[]).length,2);
   assert.equal((markup.match(/<button[^>]+disabled=""/g)||[]).length,8);
   assert.doesNotMatch(markup,/Change target|Discard &amp; swap|Cancel|class="card shown/);
   // Final snapshots can legitimately reveal scores and faces; the swap
   // presentation must still never mount any face.
   const final={...b,phase:"results" as const,players:b.players.map(p=>({...p,cards:p.cards.map(c=>c?"QH":null)}))};
   const last=receivedSwapPresentation(final,target,e)!;
   assert.ok([last.me,last.rival].every(p=>p.cards.every(c=>c==="?"||c===null)));
   assert.match(markup,new RegExp("Your card "+(slot+1)+" ↔ me’s card "+(own+1)));
 }
});

test("both participants use a readable 4.5 second swap timeline with exact slot summary",()=>{
 assert.equal(SWAP_PREVIEW_MS,1200);
 assert.equal(SWAP_TRAVEL_MS,1800);
 assert.equal(SWAP_SETTLE_MS,1500);
 assert.equal(SWAP_TOTAL_MS,4500);
 assert.equal(swapSlotSummary(3,"Mia",0),"Your card 4 ↔ Mia’s card 1");
 const source=readFileSync("app/table.tsx","utf8");
 assert.match(source,/const pause=SWAP_PREVIEW_MS;/);
 assert.match(source,/setTimeout\(finish,SWAP_TOTAL_MS\)/);
 assert.match(source,/duration:SWAP_TRAVEL_MS,delay:pause/);
 assert.match(source,/data-landed=\{!!eventId&&landed\}/);
});

test("the target of an Eight sees only their own masked cards, exact slot and peeker name",()=>{
 for(const [target,slot] of [["a",3],["b",1]] as const){
   const r=room("8H");
   assert.equal(receivedPeekPresentation(view(r,target,1100),target,r.last!),undefined);
   act(r,"me",{kind:"power",other:target,slot},1200);
   const b=view(r,target,1300),e=r.last!;
   const notice=receivedPeekPresentation(b,target,e)!;
   assert.equal(notice.slot,slot);assert.equal(notice.actorName,"me");
   assert.ok(notice.player.cards.every(c=>c==="?"||c===null));
   const other=target==="a"?"b":"a";
   assert.equal(receivedPeekPresentation(view(r,other,1300),other,e),undefined);
   assert.equal(receivedPeekPresentation(view(r,"me",1300),"me",e),undefined);
   assert.equal(receivedPeekPresentation(b,target,{...e,powerRank:"7"}),undefined);
   const later={...b,phase:"results" as const,players:b.players.map(p=>({...p,cards:p.cards.map(c=>c?"6H":null)}))};
   const masked=receivedPeekPresentation(later,target,e)!;
   assert.ok(masked.player.cards.every(c=>c==="?"||c===null));
   const markup=renderToStaticMarkup(createElement(ReceivedPeekNotice,{peek:masked,done:()=>{}}));
   assert.match(markup,new RegExp("me is peeking at your card "+(slot+1)));
   assert.match(markup,/me is peeking at your card\./);
   assert.doesNotMatch(markup,/role="dialog"|<svg|class="card shown|faceArtwork|6H/);
   assert.equal(RECEIVED_PEEK_MS,3000);
 }
});

test("recipient peek uses the original fanned hand and starts its timer after camera return",()=>{
 const table=readFileSync("app/table.tsx","utf8"),css=readFileSync("app/style.css","utf8");
 assert.doesNotMatch(table,/ReceivedPeekStage|receivedPeekEye/);
 assert.match(table,/hand\(receivedPeek\?\.player\?\?me\)/);
 assert.match(table,/self&&receivedPeek \? c&&"\?"/);
 assert.match(table,/self&&receivedPeek\?receivedPeek.slot/);
 assert.match(table,/highlightingPeek&&receivedPeek\?<ReceivedPeekNotice/);
 assert.match(table,/if\(receivedPeek&&camera.view==="table"\)\{camera.cancelAuto\(\);camera.back\(\);\}/);
 assert.match(table,/data-received-peek=\{isPeeked\?"true":undefined\}/);
 assert.match(css,/\.slot\[data-received-peek="true"\]\{translate:0/);
 assert.match(css,/\.receivedPeekNotice\{[^}]+text-shadow:/);
 assert.doesNotMatch(css,/receivedPeekStage|receivedPeekEye|receivedPeekHand/);
});
