import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { lists,defaultCosmetics } from "../lib/cosmetics";
import { act, join, lobby, tick } from "../lib/engine";
test("PostgreSQL authorization, RLS, parties, conflict detection, results and rate limits", async () => {
  const db = new PGlite();
  const cap = randomUUID();
  await db.exec(`create role service_role;create role anon;create role authenticated;
 create schema auth;
 create table auth.users(id uuid primary key,raw_app_meta_data jsonb,banned_until timestamptz,deleted_at timestamptz,email text);
 create table auth.sessions(id uuid primary key,user_id uuid);
 create table auth.identities(user_id uuid,identity_data jsonb,provider text);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.id')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select current_setting('test.jwt')::jsonb$$;
 create publication supabase_realtime;
 create schema realtime;
 create table realtime.messages(extension text, topic text, payload jsonb);
 alter table realtime.messages enable row level security;
 grant usage on schema realtime to authenticated;
 grant select,insert on realtime.messages to authenticated;
 create function realtime.topic() returns text language sql as $$select current_setting('test.topic',true)$$;
 create function realtime.send(payload jsonb,event text,topic text,private boolean) returns void language sql as $$insert into realtime.messages values('broadcast',topic,payload)$$;`);
  await db.exec(readFileSync("supabase/001_game.sql", "utf8"));
  await db.exec(readFileSync("supabase/002_password.sql", "utf8"));
  await db.exec(readFileSync("supabase/003_social.sql", "utf8"));
  await db.exec(readFileSync("supabase/004_achievements_profiles.sql","utf8"));
  await db.exec(readFileSync("supabase/005_collection.sql","utf8"));
  await db.exec(readFileSync("supabase/006_collection_v2.sql","utf8"));
  await db.exec(readFileSync("supabase/007_table_backs.sql","utf8"));
  await db.query(
    "insert into iti.guard values(sha256(convert_to($1,'UTF8')))",
    [cap],
  );
  const [a, b, c, tester] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  for(const id of [a,b,c,tester]) await db.exec(`insert into auth.users values('${id}','{"provider":"email","iti_handle":"${id === a ? "amy" : id === b ? "bob" : id === c ? "carl" : "test"}"}') on conflict do nothing;
 insert into auth.sessions values('${id}','${id}') on conflict do nothing;
`);
  for(const file of ["008_account_security","009_game_access","010_private_tester","011_party_cleanup","013_recovery","014_friend_request_limits","015_tutorial","016_avatars","018_private_test2","019_test_collection","020_swap_mythic_unlocks","021_unranked_test_multiplayer","022_fix_unranked_profile_alias","023_unranked_bot_parties","024_in_game_reactions","025_activity_records","026_friend_last_online"])await db.exec(readFileSync("supabase/"+file+".sql","utf8"));
  async function as(id: string, method = "password") {
    await db.exec(`reset role; set test.id='${id}';set test.jwt='{"session_id":"${id}","amr":[{"method":"${method}"}]}';set role authenticated;`);
  }
  const rpc = async (op: string, args: object = {}, key: string = cap) =>
    (
      await db.query<{ data: any }>("select public.iti_api($1,$2,$3) data", [
        key,
        op,
        JSON.stringify(args),
      ])
    ).rows[0].data;
  const tableRpc = async (op: string, args: object = {}, key: string = cap) =>
    (await db.query<{data:any}>("select public.iti_table_api($1,$2,$3) data",
      [key, op, JSON.stringify(args)])).rows[0].data;
  await as(a, "oauth");
  await assert.rejects(tableRpc("read"), /access denied/);
  await assert.rejects(rpc("home"), /access denied/);
  await as(a);
  await assert.rejects(rpc("home", {}, "wrong"), /access denied/);
  await assert.rejects(db.exec("select * from iti.rooms"), /permission denied/);
  await assert.rejects(
    db.exec("insert into public.iti_changes values(gen_random_uuid(),1)"),
    /permission denied/,
  );
  async function register(id: string, name: string) {
    await as(id);
    await rpc("home");
    return (await rpc("profile", { handle: name, name })).me;
  }
  const social = async (op:string,args:object={},key:string=cap)=>(await db.query<{data:any}>("select public.iti_social($1,$2,$3) data",[key,op,JSON.stringify(args)])).rows[0].data;
  const card = async(op:string,args:object,key:string=cap)=>(await db.query<{data:any}>("select public.iti_player_card($1,$2,$3) data",[key,op,JSON.stringify(args)])).rows[0].data;
  const A = await register(a, "amy");
  assert.equal((await rpc("home")).tutorialEligible,true);
  const r = lobby({ ...A, ready: false });
  const code = "0042",
    network = "local";
  const d = await rpc("create", { body: r, code, network });
  assert.equal(d.code, code);
  assert.equal(
    (await db.query("select * from public.iti_changes")).rows.length,
    1,
  );
  // @test retains private Collection and bot access and may create online parties.
  const hidden = await register(tester, "test");
  assert.equal((await rpc("home")).tutorialEligible,true);
  assert.equal((await rpc("tutorial",{status:"skipped"})).tutorialSaved,true);
  assert.equal((await rpc("home")).tutorialEligible,false);
  assert.equal((await rpc("tutorial",{status:"completed"})).tutorialSaved,true);
  assert.equal((await rpc("home")).tutorialEligible,false);
  assert.equal((await card("get",{handle:"test"})).playerCard.id,tester);
  assert.equal((await card("look",{})).wardrobe.id,tester);
  const testLook=(await card("look",{})).wardrobe;
  assert.equal(testLook.collectionTest,true);
  assert.equal(testLook.games,0);assert.equal(testLook.wins,0);
  const rare={back:"memory",theme:"kingdom",title:"timeless"};
  assert.deepEqual((await card("save",rare)).appearance,rare);
  assert.match((await card("save",{...rare,back:"invalid"})).error,/locked/);
  const testCard=(await card("get",{handle:"test"})).playerCard;
  assert.equal(testCard.collectionTest,true);
  assert.deepEqual(testCard.appearance,rare);
  assert.equal(testCard.stats.wins,0);assert.equal(testCard.stats.games,0);
  assert.deepEqual(testCard.badges,[]);
  await as(a);
  assert.equal((await card("look",{})).wardrobe.collectionTest,false);
  assert.match((await card("save",{...rare,collectionTest:true})).error,/locked/);
  await as(tester);
  assert.deepEqual(await social("list"),{friends:[],invites:[]});
  for (const op of ["request","accept","invite","remove"])
    assert.ok((await social(op,{handle:"amy"})).error);
  const testLobby=lobby({...hidden,ready:false});
  const testParty=await rpc("create",{body:testLobby,network,code:"0033"});
  assert.equal(testParty.code,"0033");
  act(testLobby,tester,{kind:"close"},1000);
  assert.equal((await tableRpc("commit",{room:testParty.room,version:1,action:"close",body:testLobby})).left,true);
  assert.equal((await rpc("join",{code,network})).room,d.room);
  assert.match((await rpc("join",{code,network,invitedRoom:d.room})).error,/expired/);
  assert.deepEqual(await tableRpc("read"),{left:true});
  assert.equal((await db.query("select * from public.iti_changes")).rows.length,0);
  assert.deepEqual((await rpc("history",{offset:0})).history,[]);
  for(const id of [tester,a]){
    await as(id);
    const leaderboard=(await rpc("stats")).stats;
    assert.deepEqual(leaderboard.map((row:{id:string})=>row.id),[a]);
  }
  for(const op of ["request","accept","invite","remove"])
    assert.equal((await social(op,{handle:"test"})).error,"Player not found.");
  assert.deepEqual(await card("get",{handle:"test"}),await card("get",{handle:"missing"}));
  assert.deepEqual(await social("list"),{friends:[],invites:[]});
  // Old friend or invitation data is never exposed, even if a row predated the rule.
  await db.exec(`reset role;
    insert into iti.friendships(low,high,sender,accepted) values(least('${a}'::uuid,'${tester}'::uuid),greatest('${a}'::uuid,'${tester}'::uuid),'${tester}',true);
    set role authenticated;`);
  assert.deepEqual(await social("list"),{friends:[],invites:[]});
  const B = await register(b, "bob");
  assert.match(
    (await rpc("profile", { name: "bob", handle: "amy" })).error,
    /permanent/,
  );
  assert.equal(B.handle, "bob");
  await assert.rejects(social("list",{},"wrong"),/access denied/);
  await assert.rejects(db.exec("select * from iti.friendships"),/permission denied/);
  assert.equal((await social("request",{handle:"amy"})).friends[0].status,"sent");
  await as(a);
  assert.equal((await social("list")).friends[0].status,"incoming");
  assert.equal((await social("accept",{handle:"bob"})).friends[0].status,"friend");
  await social("invite",{handle:"bob"});
  assert.ok((await social("invite",{handle:"bob"})).retry);
  assert.ok((await social("request",{handle:"amy"})).error);
  assert.ok((await rpc("profile",{handle:"amy",name:"Bob"})).error);
  await as(b);
  assert.equal((await social("list")).invites[0].code,code);
  assert.equal(
    (await db.query("select * from public.iti_changes")).rows.length,
    0,
  );
  assert.equal((await rpc("read")).left, true);
  assert.match((await rpc("join",{code,network,invitedRoom:randomUUID()})).error,/expired/);
  const j = await rpc("join", { code, network,invitedRoom:d.room });
  assert.equal(j.room, d.room);
  join(r, { ...B, ready: false });
  const commit = (version: number, action = "play") =>
    tableRpc("commit", { room: d.room, code, body: r, version, action,invitedRoom:action==="join"?d.room:undefined });
  assert.equal((await commit(1, "join")).version, 2);
  assert.match((await commit(1,"join")).error,/expired/);
  assert.equal(
    (await db.query("select * from public.iti_changes")).rows.length,
    1,
  );
  act(r, b, { kind: "ready" }, 1);
  await commit(2);
  await as(a);
  r.settings.games = 1;
  act(r, a, { kind: "start" }, 1);
  for (const id of [a, b]) act(r, id, { kind: "remember", slots: [0, 1] }, 1);
  tick(r, 8000);
  r.turn = 0;
  r.players[0].cards = ["4D","4H"];
  r.stock.push("4S");
  // Fixtures stand in for two different saved profiles. No cosmetic keys
  // from the incoming move or unseated accounts may appear on the board.
  await db.exec(`reset role;
    insert into iti.appearance(player,back,theme,title) values
      ('${a}','midnight','plum','master'),('${b}','sapphire','ocean','sharp');
    set role authenticated;`);
  const started = await commit(3);
  const backs = {[a]:"midnight",[b]:"sapphire"};
  assert.deepEqual(started.backs, backs);
  assert.equal(started.body.players[0].back, undefined);
  assert.equal((await tableRpc("read",{knownRoom:d.room,knownVersion:started.version})).backs,undefined);
  await assert.rejects(tableRpc("read",{},"wrong"),/access denied/);
  await as(b);
  assert.deepEqual((await tableRpc("read",{backs:{[a]:"memory"}})).backs, backs);
  await as(c);
  assert.equal((await tableRpc("read",{room:d.room})).backs,undefined);
  await as(a);
  await db.exec(`reset role; delete from iti.appearance where player in ('${a}','${b}'); set role authenticated;`);
  assert.deepEqual((await tableRpc("read")).backs,{});
  act(r, a, { kind: "draw", source: "stock" }, 7000);
  await commit(4);
  act(r, a, { kind: "match", slots: [0,1] }, 9000);
  assert.equal((await commit(5)).version, 6);
  assert.equal((await commit(5)).retry, true);
  const stats = (await rpc("stats")).stats.find(
    (x: { id: string }) => x.id === a,
  );
  assert.deepEqual(
    [
      stats.games,
      stats.wins,
      stats.setWins,
      stats.current,
      stats.longest,
      stats.hits,
      stats.lowest,
    ],
    [1, 1, 1, 1, 1, 1, -2],
  );
  assert.equal((await rpc("history", { offset: 0 })).history.length, 1);
  assert.deepEqual((await card("get",{handle:"amy"})).playerCard.badges.sort(),["first_win","ghost_hand","lightning","speed_demon","triple_match","untouchable"]);
  const first = (await card("get",{handle:"amy",result:r.gameId})).playerCard;
  assert.deepEqual(first.reveals.sort(),["back:sapphire","badges:first_win","badges:ghost_hand","badges:lightning","badges:speed_demon","badges:triple_match","badges:untouchable","title:sharp"]);
  assert.equal(first.stats.bestMatch,3);
  assert.equal(first.stats.fastestWinPlayers,2);
  assert.ok(first.stats.fastestWin>=0&&first.stats.fastestWin<180);
  assert.deepEqual((await card("get",{handle:"amy",result:r.gameId})).playerCard.reveals,[]);
  await card("inspect",{item:"back:sapphire"});
  const next=(await card("get",{handle:"amy"})).playerCard;
  assert.ok(!next.fresh.includes("back:sapphire") && next.fresh.includes("title:sharp"));
  assert.match((await card("save",{back:"royal",theme:"emerald",title:"rookie"})).error,/locked/);
  for(const [back,theme] of [["songket","emerald"],["kucing","emerald"],["classic","nusantara"],["classic","kucing"]])assert.match((await card("save",{back,theme,title:"rookie"})).error,/locked/);
  assert.equal((await card("look",{back:"memory",theme:"emerald",title:"rookie"})).wardrobe.selected,null);
  const legacy={back:"sapphire",theme:"emerald",title:"sharp"};
  assert.deepEqual((await card("look",legacy)).wardrobe.selected,legacy);
  assert.deepEqual((await card("look",defaultCosmetics)).wardrobe.selected,legacy);
  await card("save",{back:"sapphire",theme:"emerald",title:"sharp"});
  assert.equal((await card("look",{})).wardrobe.selected.back,"sapphire");
  await as(b);
  const publicCard=(await card("get",{handle:"amy"})).playerCard;
  assert.deepEqual(publicCard.fresh,[]);
  assert.equal(publicCard.appearance.back,"sapphire");assert.equal(publicCard.stats.wins,1);assert.equal(publicCard.history.length,1);assert.equal(publicCard.history[0].dare,undefined);
  await assert.rejects(card("get",{handle:"amy"},"wrong"),/access denied/);
  await assert.rejects(db.exec("select * from iti.appearance"),/permission denied/);
  await as(a);
  act(r, a, { kind: "next" }, 10000);
  await commit(6);
  act(r, a, { kind: "close" }, 10001);
  assert.equal((await commit(7)).left, true);
  await register(c, "carl");
  // Multiple outgoing requests do not require acceptance. Repeated requests
  // to one recipient must not exhaust the distinct-recipient budget.
  const firstRequest=await social("request",{handle:"amy"});
  assert.equal(firstRequest.friends.find((f:any)=>f.handle==="amy").status,"sent");
  for(let i=0;i<7;i++){
    const repeated=await social("request",{handle:"amy"});
    assert.match(repeated.error,/recently requested this player/);
    assert.ok(repeated.retry>0);
  }
  const secondRequest=await social("request",{handle:"bob"});
  assert.equal(secondRequest.friends.filter((f:any)=>f.status==="sent").length,2);
  await db.exec("reset role");
  const distinct=await db.query<{n:number}>("select cardinality(hits) n from iti.budgets where k=$1",["request"+c]);
  assert.equal(distinct.rows[0].n,2);
  await as(c);

  for (let i = 0; i < 5; i++)
    assert.match((await rpc("join", { code, network })).error, /unavailable/);
  assert.match((await rpc("join", { code, network })).error, /Too many/);
  // Synthetic online ledger in isolated PostgreSQL. Check both sides of every
  // milestone through the same authenticated RPC the game calls.
  await assert.rejects(db.exec("select * from iti.cosmetic_receipts"),/permission denied/);
  await assert.rejects(db.exec("select * from iti.cosmetic_rules"),/permission denied/);
  await db.exec("reset role");
  const rules=(await db.query("select * from iti.cosmetic_rules")).rows;
  const kinds=["back","theme","title"] as const;
  assert.equal(rules.length,kinds.reduce((n,k)=>n+lists[k].length,0));
  for (const kind of kinds) for (const item of lists[kind]){
    const {wins,games,id}=item;
    assert.deepEqual(rules.find((row:any)=>row.kind===kind&&row.id===id),{kind,id,wins,games});
    const threshold=wins||games;
    if(!threshold)continue;
    await db.exec(`reset role; delete from iti.ledger where player='${c}';
      delete from iti.limits where key='player-card-${c}';
      insert into iti.ledger(game,player,series,n,last_game,score,place,total,set_place,zero,hits,misses,punished,dare)
      select gen_random_uuid(),'${c}',gen_random_uuid(),1,true,5,${wins?1:2},5,1,false,0,0,false,''
      from generate_series(1,${threshold-1}); set role authenticated;`);
    const desired={...defaultCosmetics,[kind]:id};
    assert.match((await card("save",{...desired,wins:9999,games:9999})).error,/locked/);
    await db.exec(`reset role; insert into iti.ledger(game,player,series,n,last_game,score,place,total,set_place,zero,hits,misses,punished,dare)
      values(gen_random_uuid(),'${c}',gen_random_uuid(),1,true,5,${wins?1:2},5,1,false,0,0,false,'');
      set role authenticated;`);
    assert.deepEqual((await card("save",desired)).appearance,desired);
    assert.deepEqual((await card("look",{})).wardrobe.selected,desired);
  }
  await db.exec("reset role");
  assert.ok((await db.query("select 1 from iti.security_events where event='rapid_wins'")).rows.length);
  const sid=randomUUID();
  await db.exec(`insert into auth.sessions values('${sid}','${a}');
    set test.id='${a}';set test.jwt='{"session_id":"${sid}","amr":[{"method":"password"}]}';set role authenticated;`);
  await assert.rejects(rpc("home"),/access denied/);
  await assert.rejects(tableRpc("read"),/access denied/);
  await assert.rejects(social("list"),/access denied/);
  await assert.rejects(card("get",{handle:"amy"}),/access denied/);
  await assert.rejects(db.exec("select * from iti.approved_sessions"),/permission denied/);
  const gate=async(op:string,args:object={},key:string=cap)=>(await db.query<{r:any}>("select public.iti_auth_gate($1,$2,$3) r",[key,op,JSON.stringify({network:"b".repeat(64),account:"a".repeat(64),...args})])).rows[0].r;
  await assert.rejects(gate("approve",{login:"amy"},"bad"),/access denied/);
  assert.ok((await gate("approve",{login:"amy"})).approved);
  assert.equal((await rpc("home")).me.handle,"amy");
  await db.exec("reset role;set role anon");
  await assert.rejects(db.exec("select public.iti_account_gate('x','x','x',true)"),/permission denied/);
  await assert.rejects(gate("register",{},"wrong"),/access denied/);
  assert.equal((await gate("login")).challenge,false);
  for(let i=1;i<=6;i++){
    const f=await gate("failure");
    if(i<3)continue;
    assert.equal(f.retry,[3,10,30,60][i-3]);
    assert.ok((await gate("login")).retry);
    await db.exec("reset role;update iti.budgets set expires=now() where k like 'cool%';set role anon");
    assert.ok((await gate("login")).challenge);
  }
  for(let i=1;i<=20;i++){
    assert.ok((await gate("register")).allowed);
    if(i===10||i===20)assert.ok((await gate("register")).retry>(i===10?3590:86390));
    if(i%10%3===0 && i%10!==0)assert.ok((await gate("register")).retry>=59);
    await db.exec("reset role;update iti.budgets set hits='{}' where k like 'reg-m%' and cardinality(hits)=3;set role anon");
    if(i===10)await db.exec("reset role;update iti.budgets set hits='{}' where k like 'reg-h%' or k like 'reg-m%';set role anon");
  }
  for(let i=1;i<=81;i++){
    const r=await gate("register",{network:i.toString(16).padStart(64,"0")});
    if(i<=80)assert.ok(r.allowed);else assert.ok(r.retry);
  }
  const email="p"+"f".repeat(56)+"@players.ingat.invalid", proof="9".repeat(64);
  const claim={proof,signup:true,email,login:"newplayer"};
  const {ticket}=await gate("claim",claim);
  assert.ok(ticket);
  assert.equal((await gate("claim",claim)).ticket,null);
  const redeem=async(login:string)=>(await db.query<{ok:boolean}>("select public.iti_redeem($1,$2,$3,$4) ok",[cap,ticket,login,email])).rows[0].ok;
  await assert.rejects(redeem("newplayer"),/permission denied/);
  await db.exec("reset role");
  const signup=()=>db.query("insert into auth.users(id,email) values(gen_random_uuid(),$1)",[email]);
  await assert.rejects(signup(),/registration unavailable/);
  await db.exec("set role service_role");
  assert.equal(await redeem("other"),false);
  assert.equal(await redeem("newplayer"),true);
  assert.equal(await redeem("newplayer"),false);
  await db.exec("reset role");
  await signup();
  await assert.rejects(signup(),/registration unavailable/);
  // Inactivity cleanup uses real server presence and never writes history.
  await db.exec("reset role");
  const ledgerBefore=(await db.query("select count(*) n from iti.ledger")).rows[0];
  for(const [i,phase,age,seated] of [[1,"lobby",31,true],[2,"draw",121,true],[3,"results",16,true],[4,"lobby",6,false],[5,"draw",1,true],[6,"lobby",29,true],[7,"results",14,true],[8,"draw",119,true],[9,"lobby",4,false]] as const){
    const code="8"+String(i).padStart(3,"0");
    const room=(await db.query<{id:string}>("insert into iti.rooms(code,body,touched) values($1,$2,now()-make_interval(mins=>$3)) returning id",[code,JSON.stringify({phase}),age])).rows[0].id;
    await db.query("insert into public.iti_changes values($1,1)",[room]);
    if(seated){const player=randomUUID();
      await db.exec("alter table auth.users disable trigger iti_authorize_signup");
      await db.query("insert into auth.users(id) values($1)",[player]);
      await db.exec("alter table auth.users enable trigger iti_authorize_signup");
      await db.query("insert into iti.profiles(id,handle) values($1,$2)",[player,"cleanup"+i]);
      await db.query("insert into iti.seats(player,room,seen) values($1,$2,now()-make_interval(mins=>$3))",[player,room,age]);
    }
  }
  assert.equal((await db.query<{n:number}>("select iti.cleanup_parties() n")).rows[0].n,4);
  assert.deepEqual((await db.query("select code from iti.rooms order by code")).rows.map((x:any)=>x.code),["8005","8006","8007","8008","8009"]);
  assert.deepEqual((await db.query("select count(*) n from iti.ledger")).rows[0],ledgerBefore);
  assert.equal((await db.query<{n:number}>("select count(*)::int n from public.iti_changes")).rows[0].n,5);
  // Recovery tokens are private, expire and are single use; no ledger or account ID changes.
  const recovery=async(op:string,args:object={})=>(await db.query<{r:any}>("select public.iti_recovery($1,$2,$3) r",[cap,op,JSON.stringify({network:"1".repeat(64),emailKey:"2".repeat(64),email:"amy@example.com",digest:"3".repeat(64),...args})])).rows[0].r;
  await as(a);
  await assert.rejects(db.exec("select * from iti.recovery_emails"),/permission denied/);
  await assert.rejects(db.query("select public.iti_claim_reset($1,$2,$3)",[cap,"3".repeat(64),"1".repeat(64)]),/permission denied/);
  assert.equal((await recovery("status")).masked,null);
  assert.ok((await recovery("link")).send);
  assert.equal((await recovery("status")).masked,null);
  assert.deepEqual(await recovery("request",{digest:"4".repeat(64),emailKey:"5".repeat(64)}),{});
  await db.exec("reset role;set role anon");
  assert.ok((await recovery("verify")).verified);
  assert.deepEqual(await recovery("verify"),{});
  assert.ok((await recovery("request",{digest:"4".repeat(64),emailKey:"6".repeat(64)})).send);
  await db.exec("reset role;update iti.recovery_tokens set expires=now()-interval '1 minute';set role service_role");
  const claimReset=async(digest:string)=>(await db.query<{r:any}>("select public.iti_claim_reset($1,$2,$3) r",[cap,digest,"1".repeat(64)])).rows[0].r;
  assert.deepEqual(await claimReset("4".repeat(64)),{});
  await db.exec("reset role;set role anon");
  assert.ok((await recovery("request",{digest:"7".repeat(64),emailKey:"8".repeat(64)})).send);
  await db.exec("reset role;set role service_role");
  const claimed=await claimReset("7".repeat(64));
  assert.equal(claimed.player,a);
  assert.deepEqual(await claimReset("7".repeat(64)),{});
  assert.ok((await db.query<{ok:boolean}>("select public.iti_finish_reset($1,$2,$3) ok",[cap,a,claimed.receipt])).rows[0].ok);
  await db.exec("reset role");
  assert.equal((await db.query("select * from auth.sessions where user_id=$1",[a])).rows.length,0);
  assert.equal((await db.query("select * from iti.approved_sessions where player=$1",[a])).rows.length,0);
  // Tutorial status is account-private and cannot modify progression.
  await as(b);
  assert.equal((await rpc("home")).tutorialEligible,false);
  await assert.rejects(db.exec("select * from iti.tutorial_progress"),/permission denied/);
  await as(c);
  assert.equal((await rpc("tutorial",{status:"invalid"})).error,"Invalid tutorial status.");
  assert.equal((await rpc("tutorial",{status:"skipped"})).tutorialSaved,true);
  assert.equal((await rpc("home")).tutorialEligible,false);
  assert.equal((await rpc("tutorial",{status:"completed"})).tutorialSaved,true);
  await db.exec("reset role");
  assert.equal((await db.query<{status:string}>("select status from iti.tutorial_progress where player=$1",[c])).rows[0].status,"completed");
  await as(b);
  await assert.rejects(db.exec("select * from iti.avatar_pending"),/permission denied/);
  const photo=async(op:string,ticket?:string)=>(await db.query<{r:any}>("select public.iti_avatar($1,$2,$3) r",[cap,op,ticket??null])).rows[0].r;
  const upload=await photo("reserve");assert.equal(upload.player,b);assert.ok(upload.ticket);
  assert.ok((await photo("reserve")).retry);
  assert.ok((await photo("commit",randomUUID())).error);
  const saved=await photo("commit",upload.ticket);
  assert.equal(saved.avatar,b+"/"+upload.ticket+".webp");
  assert.equal((await rpc("home")).me.avatar,saved.avatar);
  assert.equal((await card("get",{handle:"bob"})).playerCard.avatar,saved.avatar);
  assert.ok((await photo("commit",upload.ticket)).error);
  assert.equal((await photo("remove")).avatar,"");
  assert.equal((await rpc("home")).me.avatar,"");
  // Second private tester retains its own profile but cannot appear or join publicly.
  const tester2=randomUUID();
  await db.exec("reset role;alter table auth.users disable trigger iti_authorize_signup");
  await db.query("insert into auth.users(id,raw_app_meta_data) values($1,$2)",[tester2,JSON.stringify({provider:"email",iti_handle:"test2"})]);
  await db.query("insert into auth.sessions values($1,$1)",[tester2]);
  await db.query("insert into iti.approved_sessions(sid,player) values($1,$1)",[tester2]);
  await db.exec("alter table auth.users enable trigger iti_authorize_signup");
  const hidden2=await register(tester2,"test2");
  assert.equal((await card("get",{handle:"test2"})).playerCard.id,tester2);
  assert.equal((await card("look",{})).wardrobe.id,tester2);
  assert.deepEqual(await social("list"),{friends:[],invites:[]});
  assert.match((await rpc("create",{body:lobby({...hidden2,ready:false}),network,code:"0033"})).error,/Private Test/);
  assert.match((await rpc("join",{code,network})).error,/Private Test/);
  assert.deepEqual(await card("get",{handle:"test"}),await card("get",{handle:"missing"}));
  await db.exec("reset role");
  await db.query("insert into iti.friendships(low,high,sender,accepted) values(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid),$1,true)",[tester2,b]);
  await as(b);
  assert.ok(!(await rpc("stats")).stats.some((x:any)=>["test","test2"].includes(x.handle)));
  assert.deepEqual(await card("get",{handle:"test2"}),await card("get",{handle:"missing"}));
  assert.equal((await social("request",{handle:"test2"})).error,"Player not found.");
  assert.ok(!(await social("list")).friends.some((x:any)=>x.handle==="test2"));
  // Run an actual two-game set with @test joining a regular host. Both
  // possible winners leave every player's ledger unchanged.
  await db.exec("reset role; delete from iti.limits; delete from iti.budgets");
  const beforeTest=(await db.query("select * from iti.ledger order by game,player")).rows;
  await as(b);
  const training=lobby({...B,ready:false});
  training.settings.games=2;
  const trainingParty=await rpc("create",{body:training,code:"0034",network:"training"});
  assert.equal(trainingParty.code,"0034");
  let version=trainingParty.version;
  const trainCommit=async(action="play")=>{
    const response=await tableRpc("commit",{room:trainingParty.room,code:"0034",version,action,body:training});
    assert.equal(response.version,version+1);version=response.version;return response;
  };
  await as(tester);
  assert.equal((await rpc("join",{code:"0034",network:"training"})).room,trainingParty.room);
  join(training,{...hidden,ready:false});
  await trainCommit("join");
  act(training,tester,{kind:"ready"},2000);
  await trainCommit();
  await as(b);
  for(let game=1;game<=2;game++){
    if(game===1)act(training,b,{kind:"start"},2000);
    else for(const p of training.players)act(training,p.id,{kind:"roundReady",gameId:training.gameId,ready:true},2000);
    for(const p of training.players)act(training,p.id,{kind:"remember",slots:[0,1]},2000);
    tick(training,10000);
    training.turn=0;
    training.players[0].cards=[game===1?"AH":"KH"];
    training.players[1].cards=[game===1?"KH":"AH"];
    training.stock=["3D"];
    await trainCommit();
    act(training,b,{kind:"draw",source:"stock"},10001);
    await trainCommit();
    act(training,b,{kind:"discard"},10002);
    assert.equal(training.phase,"results");
    assert.equal(training.outcome.find(p=>p.place===1)?.id,game===1?b:tester);
    await trainCommit();
  }
  await db.exec("reset role");
  assert.deepEqual((await db.query("select * from iti.ledger order by game,player")).rows,beforeTest);
  await as(tester);
  assert.deepEqual((await rpc("history",{offset:0})).history,[]);
  // Bot participants never create real accounts or ranked ledger entries.
  await db.exec("reset role;delete from iti.rooms where id='"+trainingParty.room+"';delete from iti.limits;delete from iti.budgets");
  await as(b);
  const botRoom=lobby({...B,ready:false});
  botRoom.settings.games=1;
  const party=await rpc("create",{body:botRoom,code:"0035",network:"bots"});
  let bv=party.version;
  const commitBot=async(action:string)=>{const x=await tableRpc("commit",{room:party.room,code:"0035",version:bv,action,body:botRoom});assert.equal(x.version,bv+1);bv=x.version;};
  act(botRoom,b,{kind:"addBot",difficulty:"Expert"},100);
  const bot=botRoom.players[1];
  await commitBot("addBot");
  act(botRoom,b,{kind:"start"},200);
  for(const p of botRoom.players)act(botRoom,p.id,{kind:"remember",slots:[0,1]},300);
  tick(botRoom,10000);botRoom.turn=0;botRoom.stock=["3D"];
  await commitBot("start");
  act(botRoom,b,{kind:"draw",source:"stock"},10001);await commitBot("draw");
  act(botRoom,b,{kind:"discard"},10002);await commitBot("discard");
  assert.equal(botRoom.phase,"results");
  await db.exec("reset role");
  assert.deepEqual((await db.query("select * from iti.ledger order by game,player")).rows,beforeTest);
  assert.equal((await db.query("select * from iti.profiles where id=$1",[bot.id])).rows.length,0);
  assert.equal((await db.query("select * from iti.seats where player=$1",[bot.id])).rows.length,0);
  // Verify the database transport against the isolated Realtime stub. The
  // final bot-assisted game above is still seated and in an eligible phase.
  await as(b);
  const reaction=async(room:string,game:string,kind:string,id:string=randomUUID(),key:string=cap)=>
    (await db.query<{data:any}>("select public.iti_react($1,$2,$3,$4,$5) data",[key,room,game,kind,id])).rows[0].data;
  const event=randomUUID(),topic="iti-react:"+party.room+":"+botRoom.gameId;
  await db.exec("set test.topic='"+topic+"'");
  const beforeRevision=(await tableRpc("read")).version;
  await assert.rejects(reaction(party.room,botRoom.gameId,"text"),/invalid reaction/);
  await assert.rejects(reaction(party.room,botRoom.gameId,"l",event,"wrong"),/access denied/);
  await assert.rejects(reaction(party.room,randomUUID(),"l"),/access denied/);
  assert.deepEqual(await reaction(party.room,botRoom.gameId,"l",event),{ok:true});
  assert.deepEqual(await reaction(party.room,botRoom.gameId,"n"),{ok:false});
  assert.equal((await tableRpc("read")).version,beforeRevision);
  const delivered=(await db.query<{payload:any}>("select payload from realtime.messages")).rows;
  assert.equal(delivered.length,1);assert.equal(delivered[0].payload.u,b);
  assert.equal(delivered[0].payload.i,event);assert.equal(delivered[0].payload.g,botRoom.gameId);
  assert.equal(delivered[0].payload.k,"l");
  await assert.rejects(db.exec("insert into realtime.messages values('broadcast','"+topic+"','{}')"),/row-level security/);
  await as(c);await db.exec("set test.topic='"+topic+"'");
  assert.equal((await db.query("select payload from realtime.messages")).rows.length,0);
  await assert.rejects(reaction(party.room,botRoom.gameId,"l"),/access denied/);
  await db.exec("reset role;update iti.reaction_gate set sent_at=clock_timestamp()-interval '3 seconds'");
  await as(b);assert.deepEqual(await reaction(party.room,botRoom.gameId,"l",event),{ok:false});
  assert.deepEqual(await reaction(party.room,botRoom.gameId,"a"),{ok:true});
  // Activity is server elapsed time, not a client supplied duration.
  const token=randomUUID();
  await rpc("activity",{activityToken:token});
  await db.exec("reset role;update iti.activity set seen=clock_timestamp()-interval '10 seconds' where player='"+b+"'");
  await as(b);await rpc("activity",{activityToken:token});
  await db.exec("reset role");
  let activityRow=(await db.query<{session_ms:number;play_ms:number}>("select session_ms,play_ms from iti.activity where player=$1",[b])).rows[0];
  assert.ok(Number(activityRow.session_ms)>=10000);assert.equal(Number(activityRow.play_ms),0); // results do not count
  await db.exec("update iti.activity set seen=clock_timestamp()-interval '2 hours' where player='"+b+"'");
  await as(b);await rpc("activity",{activityToken:token});
  await db.exec("reset role");
  activityRow=(await db.query<{session_ms:number;play_ms:number}>("select session_ms,play_ms from iti.activity where player=$1",[b])).rows[0];
  assert.equal(Number(activityRow.session_ms),0);assert.equal(Number(activityRow.play_ms),0);
  // Accepted friends can see last observed activity; pending requests cannot.
  await db.query("insert into iti.friendships(low,high,sender,accepted) values(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid),$1,true) on conflict(low,high) do update set accepted=true",[a,b]);
  await db.query("update iti.activity set seen=clock_timestamp()-interval '2 hours' where player=$1",[b]);
  await db.query("update iti.social_seen set seen=clock_timestamp()-interval '3 hours' where player=$1",[b]);
  await as(a);
  let friend=(await social("list")).friends.find((f:any)=>f.id===b);
  assert.ok(friend.lastOnlineAt>0);assert.ok(Date.now()-friend.lastOnlineAt>=7199000);
  assert.ok(Date.now()-friend.lastOnlineAt<7210000);assert.notEqual(friend.online,true);
  await assert.rejects(db.exec("select * from iti.activity"),/permission denied/);
  await db.exec("reset role");
  await db.query("update iti.activity set seen=clock_timestamp() where player=$1",[b]);
  await as(a);friend=(await social("list")).friends.find((f:any)=>f.id===b);
  assert.equal(friend.online,true);assert.ok(Date.now()-friend.lastOnlineAt<10000);
  await db.exec("reset role");
  await db.query("update iti.friendships set accepted=false where low=least($1::uuid,$2::uuid) and high=greatest($1::uuid,$2::uuid)",[a,b]);
  await as(a);friend=(await social("list")).friends.find((f:any)=>f.id===b);
  assert.equal(friend.lastOnlineAt,undefined);assert.equal(friend.online,undefined);
  await db.close();
});
