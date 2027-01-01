import {createClient} from "@supabase/supabase-js";
import {InvalidRequest,readJson} from "../../../lib/http-guard";
import {AVATAR_BUCKET,AVATAR_MAX_BYTES,validAvatarPath} from "../../../lib/avatar-path";
import {sanitizeAvatar} from "../../../lib/avatar-image";
export const runtime="nodejs";
export const preferredRegion="sin1";
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(req:Request){
 let staged:string|undefined;
 try{
   const bearer=req.headers.get("authorization");
   if(!bearer||bearer.length>8192||!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(bearer))return reply({error:"Sign in again."},401);
   const a=await readJson(req,Math.ceil(AVATAR_MAX_BYTES/3)*4+512);
   if(!["upload","remove"].includes(a.action)||Object.keys(a).some(k=>!["action","image"].includes(k)))return reply({error:"Invalid photo request."},400);
   const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,cap=process.env.GAME_CAPABILITY,secret=process.env.RECOVERY_SUPABASE_SERVICE_KEY;
   if(!url||!key||!cap||!secret)return reply({error:"Photos are temporarily unavailable."},503);
   const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
   const db=createClient(url,key,{auth,global:{headers:{Authorization:bearer}}});
   const admin=createClient(url,secret,{auth});
   const store=admin.storage.from(AVATAR_BUCKET);
   async function cleanup(path:unknown,player:unknown){
     if(validAvatarPath(path)&&typeof player==="string"&&path.startsWith(player+"/")){
       try{const {error}=await store.remove([path]);if(error)console.warn("Avatar cleanup failed");}catch{console.warn("Avatar cleanup failed");}
     }
   }
   if(a.action==="upload"){
     // Authenticate and apply persistent per-account cooldown before decoding.
     const {data:claim,error}=await db.rpc("iti_avatar",{cap,op:"reserve"});
     if(error)return reply({error:"Sign in again or leave your party."},403);
     if(claim?.error)return reply({error:claim.error},claim.retry?429:400);
     const path=claim?.player+"/"+claim?.ticket+".webp";
     if(!validAvatarPath(path))return reply({error:"Could not prepare upload."},503);
     let bytes:Buffer;try{bytes=await sanitizeAvatar(a.image);}catch{return reply({error:"Choose a valid, smaller photo."},400);}
     staged=path;
     const {error:uploadError}=await store.upload(path,bytes,{contentType:"image/webp",cacheControl:"3600",upsert:false});
     if(uploadError){await cleanup(path,claim.player);return reply({error:"Could not upload photo. Try again."},503);}
     const {data:result,error:commitError}=await db.rpc("iti_avatar",{cap,op:"commit",ticket:claim.ticket});
     // Never delete a new image when the DB outcome is ambiguous; a subsequent
     // home read can reconcile the result. Definite rejection is safe to clean.
     if(commitError)return reply({error:"Could not confirm the photo. Reopen your profile."},503);
     if(result?.error||result?.avatar!==path){await cleanup(path,claim.player);return reply({error:result?.error||"Could not save photo."},400);}
     staged=undefined;
     await cleanup(result.previous,result.player);
     return reply({avatar:path});
   }
   const {data:result,error}=await db.rpc("iti_avatar",{cap,op:"remove"});
   if(error)return reply({error:"Sign in again or leave your party."},403);
   if(result?.error)return reply({error:result.error},400);
   if(result?.avatar!=="")return reply({error:"Could not remove photo."},503);
   await cleanup(result.previous,result.player);
   return reply({avatar:""});
 }catch(e){if(staged)console.warn("Avatar upload outcome unconfirmed");return e instanceof InvalidRequest?reply({error:e.message},e.status):reply({error:"Photos are temporarily unavailable."},503);}
}
