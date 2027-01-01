import type {SupabaseClient} from "@supabase/supabase-js";
import {validRecoveryPassword} from "./recovery-server";
// Only call from the protected server route. The SQL claim consumes a valid,
// unexpired token exactly once, and revokes old app/refresh sessions.
export async function completeReset(db:SupabaseClient,cap:string,hash:string,network:string,password:string):Promise<number>{
 if(!validRecoveryPassword(password)||!/^[a-f0-9]{64}$/.test(hash)||!/^[a-f0-9]{64}$/.test(network))return 400;
 try{
  const {data,error}=await db.rpc("iti_claim_reset",{cap,tok:hash,net:network});
  if(error||!data?.player||!data.receipt)return 400;
  const result=await db.auth.admin.updateUserById(data.player,{password});
  const finished=await db.rpc("iti_finish_reset",{cap,who:data.player,ticket:data.receipt});
  return !result.error&&!finished.error&&finished.data===true?200:503;
 }catch{return 503;}
}
