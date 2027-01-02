import {test} from "node:test";
import assert from "node:assert/strict";
import {freshSound,eventSound,scoreAt,privateFlipState,privateFlipChanged,matchOutcomeSound,powerSounds,privateFlipCue,deckEmptyResult,RESULT_SCORE_TICKS} from "../lib/game-feedback";
test("audio only plays the newest unseen public event and ignores old events on mount",()=>{
 const events=[{id:"a",kind:"draw"},{id:"b",kind:"match"}];
 assert.equal(freshSound(undefined,events),undefined);
 assert.equal(freshSound("b",events),undefined);
 assert.equal(freshSound("a",events),"match");
 assert.equal(eventSound("unknown"),undefined);
 for(const kind of ["discard","replace","match","miss","swap","knock","peek","king"])assert.equal(eventSound(kind),kind);
});
test("score animation finishes on exact authoritative values including negative scores",()=>{
 for(const n of [-2,-1,0,12,53]) {assert.equal(scoreAt(n,0),0===n?0:Math.trunc(n*0));assert.equal(scoreAt(n,1),n);assert.equal(scoreAt(n,2),n);}
 assert.equal(scoreAt(12,.5),10);
});

test("private card flip cues only on actual reveal and conceal, not selection or mount",()=>{
 const board={gameId:"g",phase:"memory",actor:null as string|null,deadline:6000,memoryStart:1000,memoryPreview:["AH","KS",null,null],players:[{id:"a",chosen:true,until:6000,cards:["?","?","?","?"]},{id:"b",chosen:true,until:0,cards:["?","?","?","?"]}]};
 const waiting=privateFlipState(board,"a",999);
 const revealed=privateFlipState(board,"a",1000);
 const hidden=privateFlipState(board,"a",6000);
 assert.equal(waiting.visible,undefined);
 assert.equal(revealed.visible,"memory");
 assert.equal(privateFlipChanged(waiting,revealed),true);
 assert.equal(privateFlipChanged(revealed,privateFlipState(board,"a",2000)),false);
 assert.equal(privateFlipChanged(revealed,hidden),true);
 assert.equal(privateFlipChanged(undefined,revealed),false);
 assert.equal(privateFlipChanged(revealed,{game:"next",visible:undefined}),false);
 const peek={...board,phase:"peek",actor:"a",players:[board.players[0],{...board.players[1],cards:["?","2H","?","?"]}]};
 assert.equal(privateFlipState(peek,"a",4000).visible,"peek");
 assert.equal(privateFlipState(peek,"b",4000).visible,undefined);
 assert.equal(privateFlipState(peek,"a",6000).visible,undefined);
 assert.equal(privateFlipState({...peek,phase:"results"},"a",4000).visible,undefined);
});

test("confirmed stock and main-pile draws have distinct sound cues",()=>{
 assert.equal(eventSound("draw","stock"),"draw");
 assert.equal(eventSound("draw","pile"),"pickup");
 assert.equal(eventSound("draw"),undefined);
 const stock={id:"b",kind:"draw",source:"stock"};
 const pile={id:"c",kind:"draw",source:"pile"};
 assert.equal(freshSound("a",[stock]),"draw");
 assert.equal(freshSound("b",[stock]),undefined);
 assert.equal(freshSound(undefined,[stock]),undefined);
 assert.equal(freshSound("b",[stock,pile]),"pickup");
 assert.equal(freshSound("c",[stock,pile]),undefined);
 assert.equal(freshSound("c",[pile,{...stock,id:"d"}]),"draw");
});

test("match results distinguish selected cards, not the comparison card",()=>{
 assert.equal(matchOutcomeSound({kind:"match",slots:[1]}),"match");
 assert.equal(matchOutcomeSound({kind:"match",slots:[1,3]}),"multiMatch");
 assert.equal(matchOutcomeSound({kind:"miss",slots:[1,3]}),"miss");
 assert.equal(matchOutcomeSound({kind:"draw"}),undefined);
});

test("power sounds require committed events and private eight reveals use slide instead of flip",()=>{
 assert.deepEqual(powerSounds({kind:"draw",powerRank:"8"}),[]);
 assert.deepEqual(powerSounds({kind:"peek",powerRank:"7"}),["powerAnnouncement"]);
 assert.deepEqual(powerSounds({kind:"swap"}),["powerAnnouncement","swap"]);
 assert.deepEqual(powerSounds({kind:"king"}),["powerAnnouncement","king"]);
 const board={gameId:"g",phase:"peek",actor:"a",deadline:3000,last:{kind:"peek",powerRank:"8",target:"b"},players:[{id:"a",chosen:true,until:0,cards:["?"]},{id:"b",chosen:true,until:0,cards:["AH"]}]};
 const hidden=privateFlipState(board,"a",3000), revealed=privateFlipState(board,"a",1000);
 assert.equal(privateFlipCue(hidden,revealed),"peekEight");
 assert.equal(privateFlipCue(revealed,hidden),"peekEight");
 assert.equal(privateFlipCue(undefined,revealed),undefined);
 assert.equal(privateFlipState(board,"b",1000).visible,undefined);
 const seven=privateFlipState({...board,last:{kind:"peek",powerRank:"7",target:"a"}},"a",1000);
 assert.equal(privateFlipCue(hidden,seven),"flip");
});

test("empty deck cue waits for scoring and follows the result reason",()=>{
 assert.equal(deckEmptyResult({phase:"held",stock:0,outcome:[]}),false);
 assert.equal(deckEmptyResult({phase:"results",stock:0,outcome:[{}]}),true);
 assert.equal(deckEmptyResult({phase:"results",stock:0,outcome:[{zero:true}]}),false);
 assert.equal(deckEmptyResult({phase:"results",stock:2,outcome:[{}]}),false);
 assert.deepEqual([...RESULT_SCORE_TICKS],[100,300,500]);
});
