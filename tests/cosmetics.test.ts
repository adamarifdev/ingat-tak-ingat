import {test} from "node:test";
import assert from "node:assert/strict";
import {validCosmetics,fanOverlap,defaultCosmetics} from "../lib/cosmetics";
test("cosmetics are gated by completed online games and wins",()=>{
 assert.deepEqual(validCosmetics({back:"royal",theme:"noir",title:"legend"},{games:0,wins:0}),defaultCosmetics);
 assert.deepEqual(validCosmetics({back:"royal",theme:"noir",title:"legend"},{games:25,wins:20}),{back:"royal",theme:"noir",title:"legend"});
 assert.equal(validCosmetics({back:"invalid"},{games:100,wins:100}).back,"classic");
});
test("five cards overlap more, retaining the base card size",()=>{
 assert.equal(fanOverlap(4),.08);assert.equal(fanOverlap(5),.24);assert.ok(fanOverlap(6)>fanOverlap(5));
});
