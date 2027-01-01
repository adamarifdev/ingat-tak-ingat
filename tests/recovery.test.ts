import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeEmail,tokenDigest,validRecoveryPassword} from "../lib/recovery-server";
import {completeReset} from "../lib/complete-reset";
import type {SupabaseClient} from "@supabase/supabase-js";
test("recovery validation, hash and privileged reset only after a successful claim",async()=>{
 assert.equal(normalizeEmail(" A@Example.com "),"a@example.com");
 assert.equal(normalizeEmail("p@players.ingat.invalid"),"");
 assert.equal(tokenDigest("test").length,64);
 assert.ok(validRecoveryPassword("newpass123"));
 assert.equal(validRecoveryPassword("short"),false);
 let updated=0,finished=0,available=true;
 const client=()=>({rpc:async(op:string)=>op==="iti_claim_reset"?{data:available?{player:"player",receipt:"ticket"}:{}}:(finished++,{data:true}),auth:{admin:{updateUserById:async()=>{updated++;available=false;return {}}}}});
 const run=()=>completeReset(client() as unknown as SupabaseClient,"cap","a".repeat(64),"b".repeat(64),"newpass123");
 assert.equal(await run(),200);
 assert.equal(await run(),400);
 assert.equal(updated,1);assert.equal(finished,1);
});
