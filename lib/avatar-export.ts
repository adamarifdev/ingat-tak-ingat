import {AVATAR_MAX_BYTES} from "./avatar-path";
// Safari can decode WebP but may return PNG when asked to encode it.
// Check the actual MIME prefix, not the requested format. JPEG is supported
// by Safari canvas; the server always converts the cropped input to WebP.
export function exportAvatar(canvas:Pick<HTMLCanvasElement,"toDataURL">):string{
 for(const mime of ["image/webp","image/jpeg"]){
   const prefix="data:"+mime+";base64,";
   for(const quality of [.84,.7,.55,.4,.25,.15,.08,.01]){
     let result:string;
     try{result=canvas.toDataURL(mime,quality);}catch{break;}
     if(!result.startsWith(prefix))break;
     const b64=result.slice(prefix.length);
     const bytes=Math.floor(b64.length*3/4)-(b64.endsWith("==")?2:b64.endsWith("=")?1:0);
     if(bytes>0&&bytes<=AVATAR_MAX_BYTES)return b64;
   }
 }
 throw Error("Could not compress this photo. Try another image.");
}
