import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { act, join, lobby, tick } from "../lib/engine";
test("PostgreSQL authorization, RLS, parties, conflict detection, results and rate limits", async () => {
  const db = new PGlite();
  const cap = randomUUID();
  await db.exec(`create role service_role;create role anon;create role authenticated;
 create schema auth;
 create table auth.users(id uuid primary key,raw_app_meta_data jsonb,banned_until timestamptz,deleted_at timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid);
 create table auth.identities(user_id uuid,identity_data jsonb,provider text);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.id')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select current_setting('test.jwt')::jsonb$$;
 create publication supabase_realtime;`);
  await db.exec(readFileSync("supabase/001_game.sql", "utf8"));
  await db.exec(readFileSync("supabase/002_password.sql", "utf8"));
  await db.exec(readFileSync("supabase/003_social.sql", "utf8"));
  await db.exec(readFileSync("supabase/004_achievements_profiles.sql","utf8"));
  await db.exec(readFileSync("supabase/005_collection.sql","utf8"));
  await db.query(
    "insert into iti.guard values(sha256(convert_to($1,'UTF8')))",
    [cap],
  );
  const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];
  async function as(id: string, method = "password") {
    await db.exec(`reset role;insert into auth.users values('${id}','{"provider":"email","iti_handle":"${id === a ? "amy" : id === b ? "bob" : "carl"}"}') on conflict do nothing;
 insert into auth.sessions values('${id}','${id}') on conflict do nothing;
 set test.id='${id}';set test.jwt='{"session_id":"${id}","amr":[{"method":"${method}"}]}';set role authenticated;`);
  }
  const rpc = async (op: string, args: object = {}, key: string = cap) =>
    (
      await db.query<{ data: any }>("select public.iti_api($1,$2,$3) data", [
        key,
        op,
        JSON.stringify(args),
      ])
    ).rows[0].data;
  await as(a, "oauth");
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
  const A = await register(a, "amy");
  const r = lobby({ ...A, ready: false });
  const code = "0042",
    network = "local";
  const d = await rpc("create", { body: r, code, network });
  assert.equal(d.code, code);
  assert.equal(
    (await db.query("select * from public.iti_changes")).rows.length,
    1,
  );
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
  await as(b);
  assert.equal((await social("list")).invites[0].code,code);
  assert.equal(
    (await db.query("select * from public.iti_changes")).rows.length,
    0,
  );
  assert.equal((await rpc("read")).left, true);
  const j = await rpc("join", { code, network });
  assert.equal(j.room, d.room);
  join(r, { ...B, ready: false });
  const commit = (version: number, action = "play") =>
    rpc("commit", { room: d.room, code, body: r, version, action });
  assert.equal((await commit(1, "join")).version, 2);
  assert.equal((await commit(1, "join")).retry, true);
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
  await commit(3);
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
  const card = async(op:string,args:object,key:string=cap)=>(await db.query<{data:any}>("select public.iti_player_card($1,$2,$3) data",[key,op,JSON.stringify(args)])).rows[0].data;
  assert.deepEqual((await card("get",{handle:"amy"})).playerCard.badges.sort(),["first_win","ghost_hand","triple_match"]);
  assert.match((await card("save",{back:"royal",theme:"emerald",title:"rookie"})).error,/locked/);
  for(const [back,theme] of [["songket","emerald"],["kucing","emerald"],["classic","nusantara"],["classic","kucing"]])assert.match((await card("save",{back,theme,title:"rookie"})).error,/locked/);
  await card("save",{back:"sapphire",theme:"emerald",title:"sharp"});
  await as(b);
  const publicCard=(await card("get",{handle:"amy"})).playerCard;
  assert.equal(publicCard.appearance.back,"sapphire");assert.equal(publicCard.stats.wins,1);assert.equal(publicCard.history.length,1);assert.equal(publicCard.history[0].dare,undefined);
  await assert.rejects(card("get",{handle:"amy"},"wrong"),/access denied/);
  await assert.rejects(db.exec("select * from iti.appearance"),/permission denied/);
  await as(a);
  act(r, a, { kind: "next" }, 10000);
  await commit(6);
  act(r, a, { kind: "close" }, 10001);
  assert.equal((await commit(7)).left, true);
  await register(c, "carl");
  for (let i = 0; i < 8; i++)
    assert.match((await rpc("join", { code, network })).error, /unavailable/);
  assert.match((await rpc("join", { code, network })).error, /Too many/);
  await db.close();
});
