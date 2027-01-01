import {createHash,randomBytes} from "node:crypto";
import type {SupabaseClient} from "@supabase/supabase-js";
import {digest} from "./http-guard";
export const RECOVERY_ORIGIN="https://ingat-tak-ingat.vercel.app";
export const genericRecovery="If this email can receive recovery messages, check its inbox.";
export function normalizeEmail(value:unknown){
 if(typeof value!=="string")return "";
 const s=value.trim().toLowerCase();
 return s.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(s)&&!s.endsWith(".invalid")?s:"";
}
export function tokenDigest(token:string){return createHash("sha256").update(token).digest("hex");}
export function validRecoveryPassword(value:unknown):value is string{return typeof value==="string"&&value.length>=8&&Buffer.byteLength(value)<=72&&!value.includes("\0");}
export function recoveryConfigured(){return !!(process.env.RESEND_API_KEY&&process.env.RECOVERY_FROM&&process.env.RECOVERY_SUPABASE_SERVICE_KEY&&process.env.TURNSTILE_SECRET_KEY&&process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);}
export async function sendRecovery(db:SupabaseClient,cap:string,network:string,email:string,kind:"link"|"request",username?:string){
 if(!recoveryConfigured())return false;
 const token=randomBytes(32).toString("base64url");
 const {data,error}=await db.rpc("iti_recovery",{cap,op:kind,args:{network,email,emailKey:digest(cap,"recovery-email:"+email),digest:tokenDigest(token)}});
 if(error)throw Error("Recovery unavailable");
 if(!data?.send)return true;
 const verify=kind==="link";
 const link=RECOVERY_ORIGIN+"/recover#"+(verify?"verify":"reset")+"."+token;
 const message=verify?"Confirm this address as the recovery email"+(username?" for @"+username:"")+" in Ingat Tak Ingat. Only confirm if you requested this.":"Set a new password for your Ingat Tak Ingat account.";
 try{
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:process.env.RECOVERY_FROM,to:[email],subject:verify?"Verify your Ingat Tak Ingat recovery email":"Reset your Ingat Tak Ingat password",text:message+"\n\n"+link+"\n\nThis link expires in 15 minutes. If you did not request it, ignore this email."}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  return response.ok;
 }catch{return false;}
}
