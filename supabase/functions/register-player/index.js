// Server-only registration. The Vercel capability is verified before any admin action.
import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
Deno.serve(async req=>{
 const reply=(status)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
 if(req.method!=='POST'||Number(req.headers.get('content-length'))>2048)return reply(400)
 try{
 const {cap,network,login,email,password}=await req.json()
 if(!/^[a-z0-9_]{3,20}$/.test(login)||!/^p[a-f0-9]{56}@players\.ingat\.invalid$/.test(email)||typeof password!=='string'||password.length<8||new TextEncoder().encode(password).length>72||typeof cap!=='string'||typeof network!=='string')return reply(400)
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default
 const db=createClient(Deno.env.get('SUPABASE_URL'),key,{auth:{persistSession:false,autoRefreshToken:false}})
 const {data,error}=await db.rpc('iti_account_gate',{cap,network,login,signup:true})
 if(error)return reply(403)
 if(data!==true)return reply(429)
 const result=await db.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{iti_handle:login}})
 if(!result.error)return reply(201)
 return reply(['email_exists','user_already_exists'].includes(result.error.code)?409:result.error.code==='weak_password'?422:502)
 }catch{return reply(500)}
})
