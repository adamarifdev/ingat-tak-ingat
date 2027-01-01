import sharp from "sharp";
import {AVATAR_MAX_BYTES} from "./avatar-path";
// Only accept bounded, single-frame JPEG or WebP crops. Decode and re-encode
// on the server, stripping metadata. Stored objects remain 256px WebP.
export async function sanitizeAvatar(input:unknown):Promise<Buffer>{
 if(typeof input!=="string"||input.length>Math.ceil(AVATAR_MAX_BYTES/3)*4||! /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(input))throw Error("Invalid photo.");
 const data=Buffer.from(input,"base64");
 if(data.length>AVATAR_MAX_BYTES||data.length<16)throw Error("Invalid photo.");
 const webp=data.toString("ascii",0,4)==="RIFF"&&data.toString("ascii",8,12)==="WEBP";
 const jpeg=data[0]===255&&data[1]===216&&data[2]===255;
 if(!webp&&!jpeg)throw Error("Invalid photo.");
 const image=sharp(data,{limitInputPixels:256*256,failOn:"error"});
 const m=await image.metadata();
 if(m.format!==(webp?"webp":"jpeg")||m.width!==256||m.height!==256||(m.pages??1)!==1)throw Error("Use a square profile photo.");
 for(const quality of [82,70,55,40,25,15,8]){
   const out=await image.clone().webp({quality,effort:3}).toBuffer();
   if(out.length<=AVATAR_MAX_BYTES)return out;
 }
 throw Error("Photo is too detailed. Choose another.");
}
