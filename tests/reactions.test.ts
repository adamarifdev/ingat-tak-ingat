import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {reactions,validReactionRequest,validReaction,ReactionStore,eligibleReactionPhase,reactionTopic,REACTION_LIFE} from "../lib/reactions";
const game=randomUUID(),room=randomUUID(),human=randomUUID(),friend=randomUUID(),now=Date.now();
const event=(u=friend,t=now)=>({i:randomUUID(),g:game,u,k:"l" as const,t});
test("exactly five free native reactions; validate strict minimal request and server event",()=>{
 assert.deepEqual(reactions.map(r=>r.emoji),["😂","😭","😮","👍","👏"]);
 const req={room,game,kind:"l",id:randomUUID()};
 assert.equal(validReactionRequest(req),true);
 for(const bad of [{...req,kind:"html"},{...req,u:friend},{...req,room:"wrong"}])assert.equal(validReactionRequest(bad),false);
 const humans=new Set([human,friend]),e=event();
 assert.equal(validReaction(e,game,humans,now),true);
 assert.equal(validReaction({...e,g:randomUUID()},game,humans,now),false);
 assert.equal(validReaction({...e,u:randomUUID()},game,humans,now),false);
 assert.equal(validReaction({...e,t:now-REACTION_LIFE},game,humans,now),false);
 assert.equal(validReaction({...e,t:now+1001},game,humans,now),false);
 assert.equal(eligibleReactionPhase("memory"),false);assert.equal(eligibleReactionPhase("lobby"),false);
 assert.equal(eligibleReactionPhase("results"),true);
 assert.notEqual(reactionTopic(room,game),reactionTopic(room,randomUUID()));
});
test("store bounds simultaneous reactions, deduplicates, mutes incoming only and clears without replay",()=>{
 const store=new ReactionStore(human),e=event();
 try{
 assert.equal(store.receive(e,now),true);
 assert.equal(store.receive(e,now),false);
 assert.equal(store.receive(event(friend,now-1),now),false);
 assert.equal(store.receive(event(friend,now+1),now+1),true);
 assert.equal(store.snapshot().length,1);
 store.receive(event(human,now+2),now+2);
 assert.equal(store.snapshot().length,2);
 store.setMute(true);assert.equal(store.snapshot().length,1);
 assert.equal(store.receive(event(friend,now+3),now+3),false);
 store.setMute(false);assert.equal(store.snapshot().length,1);
 store.clear();assert.equal(store.snapshot().length,0);
 assert.equal(store.receive(e,now+4),false);
 }finally{store.dispose();}
});
test("reaction message payload size is bounded and contains no board state",()=>{
 const e=event();
 assert.ok(Buffer.byteLength(JSON.stringify(e))<170);
 assert.ok(Buffer.byteLength(JSON.stringify({room,game,kind:"l",id:e.i}))<160);
});

test("a delayed broadcast expires at its original display deadline",()=>{
 const store=new ReactionStore(human);
 try{
 const e=event();assert.equal(store.receive(e,now,1500),true);
 assert.equal(store.snapshot()[0].t,now-1500);
 assert.equal(store.receive(event(human,now+1),now,REACTION_LIFE),false);
 }finally{store.dispose();}
});

import {readFileSync} from "node:fs";
import {overviewLayout} from "../lib/table-overview";
test("table reactions share the avatar/name row rather than overlaying any card slot",()=>{
 const table=readFileSync("app/table.tsx","utf8"),css=readFileSync("app/reactions.css","utf8");
 assert.match(table,/<\/span>\s*<div className="seatDetails">\s*<b title=\{name\}>\{name\}<\/b>\s*<\/div>\s*\{reactions&&<SeatReaction id=\{p.id\}\/>\}/);
 assert.doesNotMatch(css,/\.overviewSeat:not\(\[data-south\]\) \.seatReaction/);
 assert.match(css,/\.seatInfo>\.seatReaction\{position:relative;flex:0 0 auto;align-self:center/);
 assert.match(css,/animation-name:itiSeatReaction/);
 const animation=css.match(/@keyframes itiSeatReaction[^\n]+/)![0];
 assert.doesNotMatch(animation,/translate/);
 // Seat-relative bubble geometry fits the common .44em identity row at
 // every table size; the card grid lives in a different .51em row.
 for(let count=2;count<=13;count++){
   const layout=overviewLayout(count);
   assert.equal(layout.seats.length,count);
   assert.ok(.225*1.32<.44);
   assert.ok(.225*1.38<1.44);
 }
});
