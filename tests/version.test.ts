import { test } from "node:test";
import assert from "node:assert/strict";
import { matchInProgress, needsCurrentBuild, outdatedPlayers, recordBuild } from "../lib/game-version";
import { GET } from "../app/api/version/route";
test("release changes block new games but never ongoing moves", () => {
  for (const phase of ["memory", "draw", "held", "peek"]) assert.equal(matchInProgress(phase), true);
  for (const phase of [undefined, "lobby", "results", "closed"]) assert.equal(matchInProgress(phase), false);
  for (const kind of ["create", "join", "start", "next"]) assert.equal(needsCurrentBuild(kind), true);
  for (const kind of ["sync", "remember", "draw", "match", "power", "close", "leave"]) assert.equal(needsCurrentBuild(kind), false);
});
test("all seated players must report the same loaded release", () => {
  const p = [{id:"a",name:"Adam"},{id:"b",name:"Friend"}];
  let v = recordBuild(undefined, "a", "v2")!;
  assert.deepEqual(outdatedPlayers(p,v,"v2"),["Friend"]);
  v = recordBuild(v,"b","v1")!;
  assert.deepEqual(outdatedPlayers(p,v,"v2"),["Friend"]);
  v = recordBuild(v,"b","v2")!;
  assert.deepEqual(outdatedPlayers(p,v,"v2"),[]);
  assert.equal(recordBuild(v,"b","v2"),undefined);
  assert.equal(recordBuild(v,"b",null)?.b,"legacy");
});
test("version endpoint is never cached", async () => {
  const r = GET();
  assert.match(r.headers.get("cache-control")!, /no-store/);
  assert.equal(typeof (await r.json()).build,"string");
});
