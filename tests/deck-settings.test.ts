import {test} from "node:test";
import assert from "node:assert/strict";
import {act,deck,join,lobby} from "../lib/engine";
import {rank,value} from "../lib/cards";
const player=(id:string)=>({id,name:id,handle:id,avatar:"",ready:true});
test("deck and Joker counts are independent",()=>{
 assert.equal(deck().length,54);
 const cards=deck(2,2);
 assert.equal(cards.length,106);
 assert.equal(cards.filter(c=>rank(c)==="X").length,2);
 assert.equal(cards.filter(c=>c==="AS").length,2);
 assert.ok(cards.filter(c=>rank(c)==="X").every(c=>value(c)===-1));
 assert.equal(deck(2,0).length,104);
 assert.equal(deck(4,8).length,216);
 for(const [d,j] of [[0,2],[5,2],[1,-1],[1,9],[1,1.5]])assert.throws(()=>deck(d,j));
});
test("host deck settings persist and start with exactly the chosen cards",()=>{
 const r=lobby(player("a"));join(r,player("b"));
 act(r,"a",{kind:"settings",settings:{...r.settings,decks:2,jokers:2}},1000);
 assert.equal(r.settings.decks,2);
 assert.equal(r.players[1].ready,false);
 act(r,"b",{kind:"ready"},1000);
 act(r,"a",{kind:"start"},1000);
 assert.equal(r.stock.length,98);
 const all=[...r.stock,...r.players.flatMap(p=>p.cards)];
 assert.equal(all.filter(c=>c && rank(c)==="X").length,2);
});
test("insufficient deck is rejected before dealing, old settings remain compatible",()=>{
 const r=lobby(player("a"));r.settings.max=13;r.settings.jokers=0;
 for(let i=1;i<13;i++)join(r,player("p"+i));
 assert.throws(()=>act(r,"a",{kind:"start"},1000),/Not enough cards/);
 assert.equal(r.phase,"lobby");
 delete r.settings.decks;delete r.settings.jokers;
 act(r,"a",{kind:"start"},1000);
 assert.equal(r.stock.length,2);
});
