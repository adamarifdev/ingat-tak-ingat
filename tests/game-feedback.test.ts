import {test} from "node:test";
import assert from "node:assert/strict";
import {freshSound,eventSound,scoreAt} from "../lib/game-feedback";
test("audio only plays the newest unseen public event and ignores old events on mount",()=>{
 const events=[{id:"a",kind:"draw"},{id:"b",kind:"match"}];
 assert.equal(freshSound(undefined,events),undefined);
 assert.equal(freshSound("b",events),undefined);
 assert.equal(freshSound("a",events),"match");
 assert.equal(eventSound("unknown"),undefined);
 for(const kind of ["draw","discard","replace","match","miss","swap","knock","peek","king"])assert.equal(eventSound(kind),kind);
});
test("score animation finishes on exact authoritative values including negative scores",()=>{
 for(const n of [-2,-1,0,12,53]) {assert.equal(scoreAt(n,0),0===n?0:Math.trunc(n*0));assert.equal(scoreAt(n,1),n);assert.equal(scoreAt(n,2),n);}
 assert.equal(scoreAt(12,.5),10);
});
