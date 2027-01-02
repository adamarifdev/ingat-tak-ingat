import { test } from "node:test";
import assert from "node:assert/strict";
import { unchangedSync, newerRevision, sameMembers, syncCursor, recoveryDelay, resumeNeeded } from "../lib/sync-policy";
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

test("recovery without a compact base explicitly requests a full snapshot at the same revision",()=>{
 const current={room:"a",version:8};
 assert.equal(unchangedSync({kind:"sync",...syncCursor(current)},current),true);
 assert.equal(unchangedSync({kind:"sync",...syncCursor(current,true)},current),false);
 assert.equal(JSON.stringify(syncCursor(current,true)),'{"room":"a"}');
});
test("foreground recovery backs off and is capped, while lifecycle bursts are coalesced",()=>{
 assert.deepEqual([0,1,2,3,4,5,20].map(recoveryDelay),[400,800,1600,3200,6400,8000,8000]);
 assert.equal(resumeNeeded("online",1000,1100),false);
 assert.equal(resumeNeeded("online",1000,1750),true);
 assert.equal(resumeNeeded("offline",1000,1100),true);
 assert.equal(resumeNeeded("recovering",1000,1100),true);
});

import {readFileSync} from "node:fs";
test("channel handshake always reconciles missed changes; stale deadlines and hidden timers cannot request a board",()=>{
 const page=readFileSync("app/page.tsx","utf8");
 assert.match(page,/if \(connected && !document.hidden && navigator.onLine\) void sync\(\)/);
 assert.match(page,/request\("sync", syncCursor\(current,forceFullWire.current\)\)/);
 assert.equal((page.match(/ref.current\?\.room===snap.room&&ref.current.version===snap.version/g)||[]).length,2);
 assert.match(page,/connectionState\(navigator.onLine\?"online":"offline"\)/);
});
