import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import sharp from "sharp";
const file="mascot-vintage-6f6bed43.webp";
test("approved mascot is a small transparent WebP, preserving the exact verified asset",async()=>{
 const bytes=readFileSync(join("public",file));
 assert.ok(bytes.length<50000);
 assert.equal(createHash("sha256").update(bytes).digest("hex"),"68cd58ba1a2efa35bc50e2d5a9570a0757dac07f5e6b9175c3a7ec4ce60b8722");
 const metadata=await sharp(bytes).metadata();
 assert.equal(metadata.format,"webp");assert.equal(metadata.width,406);assert.equal(metadata.height,448);assert.equal(metadata.hasAlpha,true);
 const {data,info}=await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 for(const [x,y] of [[0,0],[info.width-1,0],[0,info.height-1],[info.width-1,info.height-1]])assert.equal(data[(y*info.width+x)*4+3],0);
 // Solid fur and card ink are opaque; the central bow/card gap is transparent.
 for(const [x,y] of [[203,100],[200,160],[170,300]])assert.ok(data[(y*info.width+x)*4+3]>240);
});
test("all mascot screens share one versioned local asset and retain their layout footprint",()=>{
 const page=readFileSync("app/page.tsx","utf8")+readFileSync("app/home.tsx","utf8"),welcome=readFileSync("app/tutorial-welcome.tsx","utf8");
 assert.equal(page.split('src="/'+file+'"').length-1,3);
 assert.equal(welcome.split('src="/'+file+'"').length-1,1);
 const scan=(dir:string)=>{for(const entry of readdirSync(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.isDirectory())scan(path);else if(/\.(tsx?|css)$/.test(path))assert.ok(!readFileSync(path,"utf8").includes("/kucing.svg"),path+" still uses old mascot");}};
 scan("app");
 const css=readFileSync("app/style.css","utf8");
 assert.match(css,/\.mascotArt\s*\{[^}]*aspect-ratio:520 \/ 330;[^}]*object-fit:contain/);
 const config=readFileSync("next.config.mjs","utf8");assert.ok(config.includes('source: "/'+file+'"'));assert.match(config,/public, max-age=31536000, immutable/);
});
