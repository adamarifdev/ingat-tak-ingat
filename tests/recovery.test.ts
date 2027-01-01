import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeEmail,tokenDigest,validRecoveryPassword} from "../lib/recovery-server";
import {resetPassword} from "../supabase/functions/reset-player-password/reset.js";
test("recovery validation, hash and privileged reset only after a successful claim",async()=>{
 assert.equal(normalizeEmail(" A@Example.com "),"a@example.com");
 assert.equal(normalizeEmail("p@players.ingat.invalid"),"");
 assert.equal(tokenDigest("test").length,64);
 assert.ok(validRecoveryPassword("newpass123"));
 assert.equal(validRecoveryPassword("short"),false);
 let updated=0,finished=0,available=true;
 const client=()=>({rpc:async(op:string)=>op==="iti_claim_reset"?{data:available?{player:"player",receipt:"ticket"}:{}}:(finished++,{data:true}),auth:{admin:{updateUserById:async()=>{updated++;available=false;return {}}}}});
 const req=()=>new Request("https://local.test",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({cap:"cap",digest:"a".repeat(64),network:"b".repeat(64),password:"newpass123"})});
 assert.equal((await resetPassword(req(),client)).status,200);
 assert.equal((await resetPassword(req(),client)).status,400);
 assert.equal(updated,1);assert.equal(finished,1);
});
