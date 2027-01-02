import {test} from "node:test";
import assert from "node:assert/strict";
import {act,lobby,join,view} from "../lib/engine";
import {advanceBot,scheduleBot,playWithBots,tickWithBots,chooseBotMove} from "../lib/party-bots";
import {outdatedPlayers} from "../lib/game-version";
const me={id:"human",handle:"human",name:"Human",avatar:"",ready:false};
const zero=()=>0;
test("host controls bots, bots cannot host, capacity is enforced",()=>{
 const r=lobby(me);r.settings.max=3;join(r,{...me,id:"guest"});
 assert.throws(()=>act(r,"guest",{kind:"addBot",difficulty:"Expert"},0));
 act(r,me.id,{kind:"addBot",difficulty:"Medium"},0);
 const bot=r.players[2];assert.equal(bot.bot,"Medium");assert.equal(bot.ready,true);
 assert.throws(()=>act(r,me.id,{kind:"addBot",difficulty:"Easy"},0));
 assert.throws(()=>act(r,me.id,{kind:"transfer",other:bot.id},0));
 act(r,me.id,{kind:"editBot",other:bot.id,difficulty:"Expert",name:"Mia"},0);
 assert.equal(bot.bot,"Expert");assert.equal(bot.name,"Mia");
 assert.deepEqual(outdatedPlayers(r.players,{human:"v",guest:"v"},"v"),[]);
 act(r,me.id,{kind:"remove",other:bot.id},0);assert.equal(r.players.length,2);
});
test("persisted deadlines, private memory, and unanimous next-game readiness",()=>{
 const r=lobby(me);r.settings.games=2;
 act(r,me.id,{kind:"addBot",difficulty:"Expert"},0);
 const bot=r.players[1];
 playWithBots(r,me.id,{kind:"start"},100);
 scheduleBot(r,100,zero);assert.equal(r.botTask?.at,1000);
 assert.equal(advanceBot(r,999,1,zero),false);
 assert.equal(advanceBot(r,1000,1,zero),true);
 playWithBots(r,me.id,{kind:"remember",slots:[0,1]},1100);
 tickWithBots(r,10000,zero);r.turn=1;
 assert.equal(Object.keys(r.botMemory![bot.id][bot.id]).length,2);
 const b=view(r,me.id,10000);
 assert.ok(!("botMemory" in b));assert.ok(!("botTask" in b));assert.ok(b.players[1].cards.every(c=>c==="?"));
 scheduleBot(r,10000,max=>max-1);assert.equal(r.botTask?.at,13200);
 assert.equal(advanceBot(r,13199,2,zero),false);
 assert.equal(advanceBot(r,13200,2,zero),true);
 // Isolate a new legal final turn.
 r.turn=0;r.phase="draw";r.held=null;r.open=false;r.stock=["2H"];
 playWithBots(r,me.id,{kind:"draw",source:"stock"},14000);
 playWithBots(r,me.id,{kind:"discard"},15000);
 scheduleBot(r,15000,zero);assert.equal(r.phase,"results");
 advanceBot(r,16200,3,zero);assert.equal(r.phase,"results");assert.equal(bot.ready,true);
 playWithBots(r,me.id,{kind:"roundReady",gameId:r.gameId,ready:true},17000);
 assert.equal(r.game,2);assert.equal(r.phase,"memory");assert.equal(r.botMemory,undefined);
});
test("expert decision depends on observed information, not hidden values or stock order",()=>{
 const r=lobby(me);act(r,me.id,{kind:"addBot",difficulty:"Expert"},0);
 const bot=r.players[1];act(r,me.id,{kind:"start"},0);
 r.phase="draw";r.turn=1;r.pile=["8H"];r.stock=["2C"];
 bot.cards=["8D","KH","5S","QC"];
 const m={[bot.id]:{0:"8D",1:"KH"}};
 const decision=chooseBotMove(view(r,bot.id,1000),bot.id,"Expert",m,zero);
 assert.deepEqual(decision,{kind:"match",slots:[0]});
 bot.cards=["2D","AH","JS","9C"];r.stock=["KS"];
 assert.deepEqual(chooseBotMove(view(r,bot.id,1000),bot.id,"Expert",m,zero),decision);
});

test("mixed difficulties complete repeated five-player sets without illegal actions or extra cards",()=>{
 let seed=931;
 const rng=(max:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%max;};
 for(let sample=0;sample<20;sample++){
   const r=lobby(me);r.settings.games=2;
   for(const difficulty of ["Easy","Medium","Hard","Expert"] as const)act(r,me.id,{kind:"addBot",difficulty},0);
   let now=100;playWithBots(r,me.id,{kind:"start"},now);
   let steps=0;
   while(steps++<2000){
     if(r.phase==="results"&&r.game===2)break;
     if(r.phase==="memory"&&!r.players[0].memory.length)
       playWithBots(r,me.id,{kind:"remember",slots:[0,1]},now,steps,rng);
     else if(r.phase==="memory"&&r.memoryStart||r.phase==="peek"){
       now=Math.max(now,r.deadline);tickWithBots(r,now,rng);
     }else if(r.phase==="results"&&!r.players[0].ready){
       playWithBots(r,me.id,{kind:"roundReady",gameId:r.gameId,ready:true},now,steps,rng);
     }else if((r.phase==="draw"||r.phase==="held")&&r.players[r.turn].id===me.id){
       playWithBots(r,me.id,r.phase==="draw"?{kind:"draw",source:"stock"}:{kind:"discard"},now,steps,rng);
     }else{
       scheduleBot(r,now,rng);assert.ok(r.botTask,"Missing bot task");
       now=Math.max(now,r.botTask.at);
       assert.equal(advanceBot(r,now,steps,rng),true);
     }
     assert.equal(r.stock.length+r.pile.length+r.players.reduce((n,p)=>n+p.cards.filter(Boolean).length,0)+Number(!!r.held),54);
     now+=20;
   }
   assert.ok(steps<2000);assert.equal(r.game,2);assert.equal(r.phase,"results");
 }
});
