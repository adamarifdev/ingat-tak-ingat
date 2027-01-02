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
 assert.ok(decodeURIComponent(faceArtwork("X1")).includes('data-jester="true"'));
 assert.equal(faceArtwork("<script>"),"");
});

 test("every face shares jumbo two-way indices, suit colours and local art",()=>{
 for(const card of deck(1,2)){
  const svg=decodeURIComponent(faceArtwork(card));
  assert.equal((svg.match(/data-card-index="true"/g)||[]).length,2);
  assert.match(svg,/rotate\(180 50 70\)/);
  const r=card.slice(0,-1);
  if(r!=="X"){
   assert.match(svg,new RegExp('font-size="'+(r==="10"?22:28)+'">'+r+'</text>'));
   if(Number(r))assert.equal((svg.match(/data-pip="true"/g)||[]).length,Number(r));
  }else assert.match(svg,/data-jester="true"/);
  assert.ok(svg.includes(/H$|D$|^X2$/.test(card)?"#a52435":"#202b2c"));
  assert.equal(faceArtwork(card),faceArtwork(card));
 }
 assert.equal(faceArtwork("X9"),"");
 assert.equal(faceArtwork("XH"),"");
 });
