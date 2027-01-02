import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {deck} from "../lib/engine";
import {faceArtwork} from "../lib/card-art";
import {standardFaces,blackJoker} from "../lib/card-face-assets";
const svg=(c:string)=>decodeURIComponent(faceArtwork(c));
test("all approved faces are local, with identical 5:7 canvas and accurate pip counts",()=>{
 assert.equal(Object.keys(standardFaces).length,52);
 for(const c of deck(1,2)){
  const art=faceArtwork(c),s=svg(c),r=c.slice(0,-1);
  assert.ok(art.startsWith('url("data:image/svg+xml,'));
  assert.match(s,/viewBox="-120 -168 240 336"/);
  assert.match(s,/fill="#f9f6ed"/);
  assert.doesNotMatch(s,/<script\b|<image\b|<foreignObject\b|https?:\/\/(?!www\.w3\.org)/i);
  if(Number(r)||r==="A")assert.equal((s.match(/data-pip="true"/g)||[]).length,r==="A"?1:Number(r));
  assert.ok(s.includes(/H$|D$|^X2$/.test(c)?"#a12432":"#202421"));
  assert.equal(faceArtwork(c),faceArtwork(c));
 }
});
test("all standard ranks retain mirrored vector indices, consistent sizes and distinct court artwork",()=>{
 for(const [card,s] of Object.entries(standardFaces)){
  const rank=card.slice(0,-1).replace("10","T"),suit=card.at(-1),vid="V"+suit+rank,sid="S"+suit+rank;
  const index='<use xlink:href="#'+vid+'" x="-116" y="-156" width="48" height="48"';
  const mini='<use xlink:href="#'+sid+'" x="-108" y="-107" width="32" height="32"';
  assert.equal(s.split(index).length-1,2);
  assert.equal(s.split(mini).length-1,2);
  assert.match(s,/transform="rotate\(180\)"/);
  if(/^[JQK]/.test(card))assert.match(s,/transform="scale\(\.86\)"/);
 }
 assert.equal(new Set(Object.entries(standardFaces).filter(([k])=>/^[JQK]/.test(k)).map(([,v])=>v)).size,12);
});
test("numbered faces preserve the approved pip grid and reserve corner index space",()=>{
 for(const [card,s] of Object.entries(standardFaces)){
  const n=Number(card.slice(0,-1));if(!n)continue;
  const p=[...s.matchAll(/<use xlink:href="[^"]+" x="(-?[\d.]+)" y="(-?[\d.]+)" width="60" height="60"[^>]*data-pip="true"\/>/g)];
  assert.equal(p.length,n);
  for(const [,x,y] of p){assert.ok([-72,-30,12].includes(Number(x)));assert.ok(Number(y)>=-141&&Number(y)<=81);}
  assert.equal(new Set(p.map(([,x,y])=>x+","+y)).size,n);
 }
});
test("extra Jokers reuse the exact approved art and hidden or invalid identities never render a front",()=>{
 for(let i=1;i<=8;i++)assert.equal(faceArtwork("X"+i),faceArtwork(i%2?"X1":"X2"));
 assert.equal(svg("X1").slice('url("data:image/svg+xml,'.length,-2),blackJoker); // CSS URL contains only the locally approved SVG.
 assert.equal(blackJoker.replaceAll("#202421","#a12432"),svg("X2").slice('url("data:image/svg+xml,'.length,-2));
 for(const bad of ["?","","X0","X9","XH","<script>","toString","__proto__","14H"])assert.equal(faceArtwork(bad),"");
});
test("static and moving cards share one renderer and guide uses the actual Card component",()=>{
 for(const path of ["app/table.tsx","app/table-motion.ts"]){const s=readFileSync(path,"utf8");assert.match(s,/import \{ faceArtwork \} from "\.\.\/lib\/card-art"/);assert.match(s,/faceArtwork\(/);}
 assert.match(readFileSync("app/quick-guide.tsx","utf8"),/<Card c=\{card\}\/>/);
});
