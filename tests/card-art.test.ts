import {test} from "node:test";
import assert from "node:assert/strict";
import {deck} from "../lib/engine";
import {faceArtwork,pipPositions,PIP_SCALE} from "../lib/card-art";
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
   assert.match(svg,new RegExp('font-size="28"[^>]*>'+r+'</text>'));
   if(Number(r))assert.equal((svg.match(/data-pip="true"/g)||[]).length,Number(r));
  }else assert.match(svg,/data-jester="true"/);
  assert.ok(svg.includes(/H$|D$|^X2$/.test(card)?"#a52435":"#202b2c"));
  assert.equal(faceArtwork(card),faceArtwork(card));
 }
 assert.equal(faceArtwork("X9"),"");
 assert.equal(faceArtwork("XH"),"");
 });

test("number pips leave protected index gutters and never overlap, including the densest ranks",()=>{
 const maxHalfWidth=12*PIP_SCALE,maxHalfHeight=11*PIP_SCALE;
 for(let n=2;n<=10;n++){
  const points=pipPositions(String(n));
  assert.equal(points.length,n);
  for(const [x,y] of points){
   assert.ok(x-maxHalfWidth>27 && x+maxHalfWidth<73);
   assert.ok(y-maxHalfHeight>10 && y+maxHalfHeight<130);
  }
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
   const [x,y]=points[i],[xx,yy]=points[j];
   assert.ok(Math.abs(x-xx)>2*maxHalfWidth||Math.abs(y-yy)>2*maxHalfHeight,`overlap at rank ${n}`);
  }
 }
});
test("all double-ended ranks have one index size, including tens and all supported jokers",()=>{
 for(const c of deck(1,8)){
  const svg=decodeURIComponent(faceArtwork(c));
  const indexGroups=svg.match(/<g data-card-index="true"[^>]*>[\s\S]*?<\/g>/g)||[];
  assert.equal(indexGroups.length,2);
  assert.equal(indexGroups[0],indexGroups[1]);
  assert.match(indexGroups[0],/font-size="28"/);
  if(c.startsWith("10")||c.startsWith("X"))assert.match(indexGroups[0],/textLength="24" lengthAdjust="spacingAndGlyphs"/);
  if(c.startsWith("X"))assert.match(svg,/data-jester="true"/);
 }
});
