import {test} from "node:test";
import assert from "node:assert/strict";
import {turnCueKey,TURN_VIBRATION} from "../lib/turn-feedback";
test("a turn alert is stable during syncs and King redraws, but changes for new turns and rounds",()=>{
 const b={gameId:"g1",phase:"draw",actor:"a",players:[{id:"a",turns:0},{id:"b",turns:0}]};
 const first=turnCueKey(b,"a");
 assert.ok(first);
 assert.equal(turnCueKey({...b},"a"),first);
 assert.equal(turnCueKey({...b,phase:"held"},"a"),undefined);
 assert.equal(turnCueKey({...b,phase:"peek"},"a"),undefined);
 assert.equal(turnCueKey({...b,actor:"b"},"a"),undefined);
 assert.notEqual(turnCueKey({...b,players:[{id:"a",turns:1}]},"a"),first);
 assert.notEqual(turnCueKey({...b,gameId:"g2"},"a"),first);
 assert.equal(turnCueKey(b,"missing"),undefined);
 assert.deepEqual(TURN_VIBRATION,[70,50,110]);
});
