import {test} from "node:test";
import assert from "node:assert/strict";
import {timePlayed,recordRows} from "../lib/activity";
test("elapsed time preserves cumulative hours and missing records",()=>{
 assert.equal(timePlayed(45),"45s");assert.equal(timePlayed(300),"5m 0s");assert.equal(timePlayed(18000),"5h 0m");assert.equal(timePlayed(462600),"128h 30m");assert.equal(timePlayed(null),"—");
 assert.equal(recordRows({fastestWin:154,fastestWinPlayers:5})[2][1],"2m 34s · 5 players");
});
