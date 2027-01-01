import {test} from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {sanitizeAvatar} from "../lib/avatar-image";
import {exportAvatar} from "../lib/avatar-export";
import {avatarUrl,validAvatarPath,AVATAR_MAX_BYTES} from "../lib/avatar-path";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {Avatar} from "../app/avatar";
const path="12345678-1234-1234-1234-123456789abc/abcdef01-1234-1234-1234-123456789abc.webp";
test("avatar source is restricted to the game's bucket and default initials are restored",()=>{
 assert.ok(validAvatarPath(path));assert.match(avatarUrl(path),/player-avatars/);
 for(const value of ["","https://example.com/x.webp","../"+path,"data:image/svg+xml,foo"])assert.equal(avatarUrl(value),"");
 assert.match(renderToStaticMarkup(createElement(Avatar,{p:{name:"Adam",avatar:""}})),/>AD<\/span>/);
 assert.match(renderToStaticMarkup(createElement(Avatar,{p:{name:"Adam",avatar:path},localOnly:true})),/player-avatars/);
});
test("server re-encodes bounded square JPEG and WebP photos to WebP",async()=>{
 const make=(w:number)=>sharp({create:{width:w,height:w,channels:3,background:"#00aa88"}}).webp().toBuffer();
 const good=await sanitizeAvatar((await make(256)).toString("base64"));assert.ok(good.length<=AVATAR_MAX_BYTES);
 const meta=await sharp(good).metadata();assert.equal(meta.width,256);assert.equal(meta.format,"webp");
 await assert.rejects(sanitizeAvatar((await make(32)).toString("base64")));
 await assert.rejects(sanitizeAvatar(Buffer.from("<svg/>").toString("base64")));
});

test("Safari canvas falls back to JPEG rather than rejecting the photo",async()=>{
 const jpeg=await sharp({create:{width:256,height:256,channels:3,background:"#00aa88"}}).jpeg().toBuffer();
 const calls:string[]=[];
 const result=exportAvatar({toDataURL:(type)=>{calls.push(type||"");return type==="image/webp"?"data:image/png;base64,AAAA":"data:image/jpeg;base64,"+jpeg.toString("base64");}});
 assert.deepEqual(calls,["image/webp","image/jpeg"]);
 const out=await sanitizeAvatar(result);
 assert.ok(out.length<=AVATAR_MAX_BYTES);
 assert.equal((await sharp(out).metadata()).format,"webp");
 const png=await sharp(jpeg).png().toBuffer();
 await assert.rejects(sanitizeAvatar(png.toString("base64")));
 const large=await sharp({create:{width:257,height:257,channels:3,background:"#00aa88"}}).jpeg().toBuffer();
 await assert.rejects(sanitizeAvatar(large.toString("base64")));
});
test("avatar export prefers WebP when supported and handles throwing encoders",()=>{
 assert.equal(exportAvatar({toDataURL:(type)=>"data:"+type+";base64,AAAA"}),"AAAA");
 assert.equal(exportAvatar({toDataURL:(type)=>{if(type==="image/webp")throw Error("unsupported");return "data:image/jpeg;base64,AAAA";}}),"AAAA");
 assert.throws(()=>exportAvatar({toDataURL:()=>"data:image/png;base64,AAAA"}));
});
