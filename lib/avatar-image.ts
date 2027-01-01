import sharp from "sharp";
import {AVATAR_MAX_BYTES} from "./avatar-path";
// Decode a bounded single-frame WebP and re-encode on the trusted server.
// The browser never uploads the original gallery file or its metadata.
export async function sanitizeAvatar(input:unknown):Promise<Buffer>{
 if(typeof input!=="string"||input.length>Math.ceil(AVATAR_MAX_BYTES/3)*4||!/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test("data:image/webp;base64,"+input))throw Error("Invalid photo.");
 const data=Buffer.from(input,"base64");
 if(data.length>AVATAR_MAX_BYTES||data.length<16||data.toString("ascii",0,4)!=="RIFF"||data.toString("ascii",8,12)!=="WEBP")throw Error("Invalid photo.");
 const image=sharp(data,{limitInputPixels:256*256,failOn:"error"});
 const m=await image.metadata();
 if(m.format!=="webp"||m.width!==256||m.height!==256||(m.pages??1)!==1)throw Error("Use a square profile photo.");
 for(const quality of [82,70,55,40,25]){
   const out=await image.clone().webp({quality,effort:3}).toBuffer();
   if(out.length<=AVATAR_MAX_BYTES)return out;
 }
 throw Error("Photo is too detailed. Choose another.");
}
