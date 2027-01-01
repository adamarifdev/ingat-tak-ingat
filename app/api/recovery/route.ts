import {createClient} from "@supabase/supabase-js";
import {completeReset} from "../../../lib/complete-reset";
import {digest,InvalidRequest,networkId,readJson} from "../../../lib/http-guard";
import {verified} from "../../../lib/verify-turnstile";
import {genericRecovery,normalizeEmail,recoveryConfigured,sendRecovery,tokenDigest,validRecoveryPassword} from "../../../lib/recovery-server";
export const preferredRegion="sin1";
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const unavailable=()=>reply({error:"Email recovery is temporarily unavailable."},503);
export async function POST(req:Request){
 try{
  const a=await readJson(req,4096);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,cap=process.env.GAME_CAPABILITY;
  if(!url||!key||!cap)return unavailable();
  const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
  const bearer=req.headers.get("authorization");
  const privateOp=a.action==="status"||a.action==="link";
  if(privateOp&&(!bearer||!/^Bearer [A-Za-z0-9._-]+$/.test(bearer)))return reply({error:"Sign in again."},401);
  const db=createClient(url,key,{auth,...(privateOp?{global:{headers:{Authorization:bearer!}}}:{})});
  if(a.action==="status"){
   const {data,error}=await db.rpc("iti_recovery",{cap,op:"status",args:{}});
   return error?reply({error:"Sign in again."},401):reply({masked:data?.masked??null,enabled:recoveryConfigured()});
  }
  if(!recoveryConfigured())return unavailable();
  if(!["link","request","verify","reset"].includes(a.action))return reply({error:"Invalid request."},400);
  const network=networkId(req,cap);
  if(!await verified(a.verification,"recovery"))return reply({error:"Complete verification and try again."},403);
  if(a.action==="link"||a.action==="request"){
   const email=normalizeEmail(a.email);
   if(!email)return reply({error:"Enter a valid email address."},400);
   if(a.action==="link"){
    if(!validRecoveryPassword(a.password))return reply({error:"Enter your current password."},400);
    const {data:{user},error}=await db.auth.getUser(bearer!.slice(7));
    if(error||!user||!user.email||!/^p[a-f0-9]{56}@players\.ingat\.invalid$/.test(user.email))return reply({error:"Sign in again."},401);
    const {error:sessionError}=await db.rpc("iti_recovery",{cap,op:"status",args:{}});
    if(sessionError)return reply({error:"Sign in again."},401);
    const other=createClient(url,key,{auth});
    const account=digest(cap,"login:"+user.app_metadata.iti_handle);
    const {data:budget,error:gateError}=await other.rpc("iti_auth_gate",{cap,op:"login",args:{network,account}});
    if(gateError||!budget||budget.retry)return reply({error:"Too many attempts. Try again later."},429);
    const {data:check,error:passwordError}=await other.auth.signInWithPassword({email:user.email,password:a.password});
    if(passwordError||check.user?.id!==user.id){
      await other.rpc("iti_auth_gate",{cap,op:"failure",args:{network,account}});
      return reply({error:"Incorrect current password."},403);
    }
    await other.auth.signOut({scope:"local"});
    if(!await sendRecovery(db,cap,network,email,"link",user.app_metadata.iti_handle))return unavailable();
   }else{
    // Identical response even if the address is unknown, limited or provider rejects it.
    try{await sendRecovery(db,cap,network,email,"request");}catch{}
   }
   return reply({message:genericRecovery});
  }
  if(typeof a.token!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(a.token))return reply({error:"Invalid or expired recovery link."},400);
  const hash=tokenDigest(a.token);
  if(a.action==="verify"){
   const {data,error}=await db.rpc("iti_recovery",{cap,op:"verify",args:{digest:hash,network}});
   return !error&&data?.verified?reply({message:"Recovery email verified. Return to the game."}):reply({error:"Invalid or expired recovery link."},400);
  }
  if(!validRecoveryPassword(a.password))return reply({error:"Use at least 8 characters and at most 72 bytes."},400);
  // No public privileged edge endpoint: this server-only client is created
  // only after origin, CAPTCHA, token format and password checks succeed.
  const admin=createClient(url,process.env.RECOVERY_SUPABASE_SERVICE_KEY!,{auth});
  const status=await completeReset(admin,cap,hash,network,a.password);
  return status===200?reply({message:"Password reset. Sign in with your username and new password."}):status===400?reply({error:"Invalid or expired recovery link. Request another."},400):unavailable();
 }catch(e){return e instanceof InvalidRequest?reply({error:e.message},e.status):unavailable();}
}
