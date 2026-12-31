import {test} from "node:test";
import assert from "node:assert/strict";
import {clockwiseRivals,hiddenSlots,seatPositions,RIVALS_PER_TABLE} from "../lib/table-overview";
test("table follows seating order relative to each player",()=>{
  const p=["a","b","c","d"].map(id=>({id}));
  assert.deepEqual(clockwiseRivals(p,"c").map(x=>x.id),["d","a","b"]);
  assert.deepEqual(clockwiseRivals(p,"a").map(x=>x.id),["b","c","d"]);
});
test("overview masks every occupied card including privately revealed cards, preserving holes and penalties",()=>{
  assert.deepEqual(hiddenSlots(["7H",null,"?","KS",null,"2D"]),["?",null,"?","?",null,"?"]);
});
test("each page has distinct seats and 2-4 player games have natural table positions",()=>{
  assert.deepEqual(seatPositions(1),["top"]);
  assert.deepEqual(seatPositions(2),["left","right"]);
  assert.deepEqual(seatPositions(3),["left","top","right"]);
  for(let n=0;n<=RIVALS_PER_TABLE;n++) assert.equal(new Set(seatPositions(n)).size,n);
  assert.equal(seatPositions(12).length,RIVALS_PER_TABLE);
});
