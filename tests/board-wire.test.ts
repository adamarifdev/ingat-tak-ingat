import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {gzipSync,brotliCompressSync} from "node:zlib";
import {lobby,join,act,tick,view,type Board} from "../lib/engine";
import {boardMeta,packBoard,unpackBoard,wireHeaders,type WireBase} from "../lib/board-wire";
const tag=(b:Board)=>createHash("sha256").update(JSON.stringify(boardMeta(b))).digest("base64url").slice(0,22);
const room="aa000000-0000-4000-8000-000000000001";
const player=(i:number)=>({id:"bb000000-0000-4000-8000-"+String(i).padStart(12,"0"),name:["Mada","Aiman","Faris","Mia","Sofia"][i]||"Player "+i,handle:"player"+i,avatar:i%2?"" : "cc000000-0000-4000-8000-000000000001/dd000000-0000-4000-8000-000000000001.webp",ready:true});
const round=()=>{const r=lobby(player(0));for(let i=1;i<5;i++)join(r,player(i));act(r,r.host,{kind:"start"},1000);for(const p of r.players)act(r,p.id,{kind:"remember",slots:[0,2]},1000);tick(r,8000);r.turn=0;return r;};
const canonical=(b:Board)=>JSON.parse(JSON.stringify({...b,log:[]}));
const base=(b:Board):WireBase=>({room,board:b,wireTag:tag(b)});
function advance(b:Board,prev?:WireBase){
 const headers=wireHeaders(prev);
 return packBoard(b,tag(b),headers["X-Game-Meta"],headers["X-Game-Events"]);
}
function decode(b:Board,prev?:WireBase){return unpackBoard(JSON.parse(JSON.stringify(advance(b,prev))),room,prev);}
test("compact snapshots preserve every filtered field for each viewer, including private draws and timed reveals",()=>{
 const r=round();const initial=r.players.map(p=>view(r,p.id,8000));
 act(r,r.players[0].id,{kind:"draw",source:"stock"},8001);
 for(const [i,p] of r.players.entries()){
  const b=view(r,p.id,8002);
  assert.deepEqual(canonical(decode(b)),canonical(b));
  assert.deepEqual(canonical(decode(b,base(initial[i]))),canonical(b));
  assert.equal(decode(b,base(initial[i])).held,i===0?r.held:"?");
 }
 const memory=lobby(player(0));join(memory,player(1));act(memory,memory.host,{kind:"start"},1000);
 const prior=view(memory,memory.host,1000);
 for(const p of memory.players)act(memory,p.id,{kind:"remember",slots:[0,2]},1000);
 const staged=view(memory,memory.host,1001),visible=view(memory,memory.host,3500),expired=view(memory,memory.host,8000);
 for(const b of [staged,visible,expired])assert.deepEqual(canonical(decode(b,base(prior))),canonical(b));
 assert.deepEqual(canonical(decode(expired,base(visible))),canonical(expired));
});
test("metadata reuse is exact, new or changed rosters/settings are sent in full",()=>{
 const r=round();const b=view(r,r.host,8000);const prior=base(b);
 assert.equal(advance(b,prior).meta,undefined);
 const changed={...b,settings:{...b.settings,seconds:10}};
 assert.ok(advance(changed,prior).meta);
 assert.deepEqual(canonical(decode(changed,prior)),canonical(changed));
 const renamed={...b,players:b.players.map((p,i)=>i===1?{...p,name:"Changed",back:"midnight"}:p)};
 assert.ok(advance(renamed,prior).meta);
 assert.deepEqual(canonical(decode(renamed,prior)),canonical(renamed));
 assert.throws(()=>unpackBoard(advance(b,prior),"other",prior));
 assert.throws(()=>unpackBoard(advance(b,prior),room,{...prior,wireTag:"wrong"}));
});
test("event suffix rebuilds the eight-event replay buffer, falls back after missed revisions or a new game",()=>{
 const r=round();const viewer=r.host;let previous=view(r,viewer,8000);
 const move=()=>{const id=r.players[r.turn].id;act(r,id,{kind:"draw",source:"stock"},8001);act(r,id,{kind:"discard"},8002);};
 move();previous=view(r,viewer,8003);const old=base(previous);
 move();const next=view(r,viewer,8004);const compact=advance(next,old);
 assert.equal(compact.after,previous.events.at(-1)?.id);
 assert.equal(compact.events.length,2);
 assert.deepEqual(canonical(decode(next,old)),canonical(next));
 assert.throws(()=>unpackBoard(compact,room,base({...previous,events:[]})));
 for(let i=0;i<5;i++)move();
 const late=view(r,viewer,8005);assert.equal(late.events.length,8);
 assert.equal(advance(late,old).after,undefined);
 assert.deepEqual(canonical(decode(late,old)),canonical(late));
 const newGame={...late,gameId:"another",events:[]};
 assert.equal(advance(newGame,base(late)).after,undefined);
 assert.deepEqual(canonical(decode(newGame,base(late))),canonical(newGame));
});
test("legacy snapshots keep one diagnostic line and retain game event buffer",()=>{
 const r=round();r.log=Array.from({length:80},(_,i)=>"old message "+i);
 assert.equal(view(r,r.host,8000).log.length,1);
 act(r,r.host,{kind:"draw",source:"stock"},8001);act(r,r.host,{kind:"discard"},8002);
 assert.equal(r.log.length,1);assert.equal(view(r,r.host,8003).events.length,2);
});
test("measure actual serialized response savings on a five-player match",()=>{
 const r=round();const viewer=r.host;let prev=view(r,viewer,8000);
 const logs:string[]=[];const metrics={oldRaw:0,newRaw:0,oldGzip:0,newGzip:0,oldBr:0,newBr:0,frames:0};
 for(let turn=0;turn<24;turn++){
  const id=r.players[r.turn].id;
  for(const kind of ["draw","discard"]){
   act(r,id,kind==="draw"?{kind,source:"stock"}:{kind},8100+turn*100);
   const b=view(r,viewer,8200+turn*100);
   if(kind==="discard")logs.unshift(r.log[0]);
   const envelope={room,version:metrics.frames+1,code:"1234",live:r.players.map(p=>p.id),now:1798880000000,serverElapsed:25};
   const old=JSON.stringify({...envelope,board:{...b,log:logs.slice(0,80)}}),packed=advance(b,base(prev));
   const current=JSON.stringify({...envelope,compactBoard:packed});
   assert.deepEqual(canonical(unpackBoard(JSON.parse(JSON.stringify(packed)),room,base(prev))),canonical(b));
   metrics.oldRaw+=Buffer.byteLength(old);metrics.newRaw+=Buffer.byteLength(current);
   metrics.oldGzip+=gzipSync(old).length;metrics.newGzip+=gzipSync(current).length;
   metrics.oldBr+=brotliCompressSync(old).length;metrics.newBr+=brotliCompressSync(current).length;
   metrics.frames++;prev=b;
  }
 }
 console.log("BOARD_WIRE_METRICS "+JSON.stringify(metrics));
 assert.ok(metrics.newRaw<metrics.oldRaw*.7);
 assert.ok(metrics.newGzip<metrics.oldGzip);
 assert.ok(metrics.newBr<metrics.oldBr);
});
