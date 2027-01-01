import {test} from "node:test";
import assert from "node:assert/strict";
import {deck} from "../lib/engine";
import {faceArtwork,pipPositions} from "../lib/card-art";
test("standard card artwork is local and has the correct pip count",()=>{
 for(const c of deck(1,0)) {
  const art=faceArtwork(c);
  assert.ok(art.startsWith('url("data:image/svg+xml,'));
  assert.ok(decodeURIComponent(art).includes('viewBox="0 0 100 140"'));
  const rank=c.slice(0,-1);
  if(Number(rank))assert.equal(pipPositions(rank).length,Number(rank));
 }
 assert.equal(pipPositions("A").length,1);
 assert.equal(faceArtwork("X1"),"");
 assert.equal(faceArtwork("<script>"),"");
});
