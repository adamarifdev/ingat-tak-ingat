import { test } from "node:test";
import assert from "node:assert/strict";
import { unchangedSync, newerRevision, sameMembers } from "../lib/sync-policy";
test("only a sync for the exact room and revision can omit the snapshot", () => {
  const current = {room:"a",version:4};
  assert.equal(unchangedSync({kind:"sync",...current},current),true);
  assert.equal(unchangedSync({kind:"sync",room:"b",version:4},current),false);
  assert.equal(unchangedSync({kind:"sync",room:"a",version:3},current),false);
  assert.equal(unchangedSync({kind:"draw",...current},current),false);
  assert.equal(unchangedSync({kind:"sync"},current),false);
});
test("duplicate and older Realtime notifications do not trigger another read", () => {
  assert.equal(newerRevision(4,4),false);
  assert.equal(newerRevision(4,3),false);
  assert.equal(newerRevision(4,5),true);
  assert.equal(newerRevision(4,undefined),false);
  assert.equal(newerRevision(undefined,1),true);
});
test("presence changes update the table without a full board snapshot", () => {
  assert.equal(sameMembers(["a","b"],["b","a"]),true);
  assert.equal(sameMembers(["a","b"],["a"]),false);
  assert.equal(sameMembers(["a","b"],["a","c"]),false);
});
