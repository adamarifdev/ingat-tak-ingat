import {test} from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {sanitizeAvatar} from "../lib/avatar-image";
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
test("server re-encodes only small square WebP photos",async()=>{
 const make=(w:number)=>sharp({create:{width:w,height:w,channels:3,background:"#00aa88"}}).webp().toBuffer();
 const good=await sanitizeAvatar((await make(256)).toString("base64"));assert.ok(good.length<=AVATAR_MAX_BYTES);
 const meta=await sharp(good).metadata();assert.equal(meta.width,256);assert.equal(meta.format,"webp");
 await assert.rejects(sanitizeAvatar((await make(32)).toString("base64")));
 await assert.rejects(sanitizeAvatar(Buffer.from("<svg/>").toString("base64")));
});
