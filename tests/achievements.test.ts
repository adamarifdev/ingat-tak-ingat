import {test} from "node:test";
import assert from "node:assert/strict";
import {act,join,lobby,tick} from "../lib/engine";
import {emptyFeats,trackKing,trackMatch} from "../lib/achievements";
test("achievement counters are server-side and reset between rounds",()=>{
 const p=(id:string)=>({id,name:id,handle:id,ready:true,avatar:""});
 const r=lobby(p("a"));join(r,p("b"));act(r,"a",{kind:"start"},1);
 for(const x of r.players)act(r,x.id,{kind:"remember",slots:[0,1]},1);
 tick(r,8000);r.turn=0;
 for(const card of ["KS","KH","KD"]){r.stock.push(card);act(r,"a",{kind:"draw",source:"stock"},8001);act(r,"a",{kind:"power"},8001);}
 assert.equal(r.players[0].feats?.kingChain,3);
 r.players[0].cards=["4H","4D","2S","3S"];r.stock.push("4C");
 act(r,"a",{kind:"draw",source:"stock"},8002);act(r,"a",{kind:"match",slots:[0,1]},8003);
 assert.equal(r.players[0].feats?.maxMatch,3);assert.equal(r.players[0].feats?.kingDraws,0);
 r.turn=0;r.stock.push("9D");act(r,"a",{kind:"draw",source:"stock"},8004);act(r,"a",{kind:"match",slots:[2]},8005);
 assert.equal(r.players[0].feats?.penalties,2);
 const f=emptyFeats();trackKing(f);trackMatch(f,3);assert.equal(f.kingChain,1);
});
