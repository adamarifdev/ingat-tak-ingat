import {test} from "node:test";
import assert from "node:assert/strict";
import {lastOnlineLabel} from "../lib/social";
test("offline friend labels use recorded timestamps, not invented presence",()=>{
 const now=1800000000000;
 for(const [age,label] of [[0,"just now"],[59,"just now"],[60,"1m ago"],[300,"5m ago"],[10800,"3h ago"],[172800,"2d ago"],[604800,"1w ago"],[31536000,"1y ago"]] as const)
   assert.equal(lastOnlineLabel(now-age*1000,now),"Last online "+label);
 assert.equal(lastOnlineLabel(null,now),"Last online unavailable");
 assert.equal(lastOnlineLabel(undefined,now),"Last online unavailable");
 assert.equal(lastOnlineLabel(now+1000,now),"Last online just now");
});
