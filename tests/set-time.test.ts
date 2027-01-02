import {test} from "node:test";
import assert from "node:assert/strict";
import {act,join,lobby,tick,view} from "../lib/engine";
import {setElapsed,formatSetTime} from "../lib/set-time";
import {packBoard,unpackBoard,applyReadyState} from "../lib/board-wire";
const player=(id:string)=>({id,name:id,handle:id,avatar:"",ready:true});
test("set clock survives redeals, JSON persistence, compact wire, reconnect, and freezes on final scoring",()=>{
  let r=lobby(player("a"));
  join(r,player("b"));
  r.settings.games=2;
  act(r,"a",{kind:"start"},1000);
  assert.equal(r.setStartedAt,1000);
  function finishRound(base:number){
    for(const p of r.players)act(r,p.id,{kind:"remember",slots:[0,1]},base);
    tick(r,base+100000);
    r.stock=["3H"];
    act(r,r.players[r.turn].id,{kind:"draw",source:"stock"},base+101000);
    act(r,r.players[r.turn].id,{kind:"discard"},base+102000);
    assert.equal(r.phase,"results");
  }
  finishRound(2000);
  assert.equal(r.setFinishedAt,undefined);
  const first=view(r,"a",105000);
  assert.equal(setElapsed(first.setStartedAt,first.setFinishedAt,106000),105000);
  r=JSON.parse(JSON.stringify(r));
  const gameId=r.gameId;
  act(r,"a",{kind:"roundReady",gameId,ready:true},120000);
  act(r,"b",{kind:"roundReady",gameId,ready:true},125000);
  assert.equal(r.game,2);
  assert.equal(r.setStartedAt,1000);
  finishRound(126000);
  assert.equal(r.setFinishedAt,228000);
  const last=view(r,"b",230000);
  const board=unpackBoard(packBoard(last,"tag"),"room");
  assert.equal(board.setStartedAt,1000);
  assert.equal(board.setFinishedAt,228000);
  const ready=applyReadyState({room:"room",board},"room",[false,false]);
  assert.equal(setElapsed(ready.setStartedAt,ready.setFinishedAt,999999),227000);
  act(r,"a",{kind:"next"},250000);
  assert.equal(r.setStartedAt,undefined);
  assert.equal(r.setFinishedAt,undefined);
});
test("clock formatting and unknown legacy set times",()=>{
  assert.equal(setElapsed(undefined,undefined,123),undefined);
  assert.equal(setElapsed(200,undefined,100),0);
  assert.equal(formatSetTime(0),"00:00");
  assert.equal(formatSetTime(768000),"12:48");
  assert.equal(formatSetTime(3723000),"1:02:03");
});
