import {createClient} from "npm:@supabase/supabase-js@2.121.0";
import {resetPassword} from "./reset.js";
Deno.serve(req=>resetPassword(req,()=>{
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
 return createClient(Deno.env.get("SUPABASE_URL"),key,{auth:{persistSession:false,autoRefreshToken:false}});
}));
