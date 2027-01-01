export async function resetPassword(req,client){
 const reply=status=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});
 if(req.method!=="POST"||req.headers.get("content-type")!=="application/json"||req.headers.has("content-encoding"))return reply(400);
 try{
  const reader=req.body?.getReader();if(!reader)return reply(400);
  const bytes=new Uint8Array(2048);let n=0;
  for(;;){const {done,value}=await reader.read();if(done)break;if(n+value.length>bytes.length){await reader.cancel();return reply(413);}bytes.set(value,n);n+=value.length;}
  const {cap,digest,network,password}=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,n)));
  if(typeof cap!=="string"||typeof digest!=="string"||!/^[a-f0-9]{64}$/.test(digest)||typeof network!=="string"||!/^[a-f0-9]{64}$/.test(network)||typeof password!=="string"||password.length<8||new TextEncoder().encode(password).length>72||password.includes("\0"))return reply(400);
  const db=client();
  const {data,error}=await db.rpc("iti_claim_reset",{cap,tok:digest,net:network});
  if(error||!data?.player||!data.receipt)return reply(400);
  const result=await db.auth.admin.updateUserById(data.player,{password});
  // Revoke refresh tokens and approved app sessions again after password update.
  const finished=await db.rpc("iti_finish_reset",{cap,who:data.player,ticket:data.receipt});
  return !result.error&&!finished.error&&finished.data===true?reply(200):reply(503);
 }catch{return reply(503);}
}
