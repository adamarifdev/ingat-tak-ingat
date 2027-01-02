import {createClient} from "@supabase/supabase-js";
import {readJson} from "../../../lib/http-guard";
import {validReactionRequest} from "../../../lib/reactions";
export const runtime="nodejs";
export const preferredRegion="sin1";
const reply=(ok:boolean,status=200)=>Response.json({ok},{status,headers:{"Cache-Control":"private, no-store","Vary":"Authorization"}});
export async function POST(req:Request){
 try{
  const auth=req.headers.get("authorization");
  if(!auth||auth.length>8192||!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth))return reply(false,401);
  const a=await readJson(req,512);
  if(!validReactionRequest(a))return reply(false,400);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,cap=process.env.GAME_CAPABILITY;
  if(!url||!key||!cap)return reply(false,503);
  const sb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{headers:{Authorization:auth}}});
  const {data,error}=await sb.rpc("iti_react",{cap,room_id:a.room,game_id:a.game,kind:a.kind,request_id:a.id});
  if(error)return reply(false,error.code==="42501"?403:503);
  return reply(data?.ok===true);
 }catch{return reply(false,400);}
}
