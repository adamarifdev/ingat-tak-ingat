import { test } from "node:test";
import assert from "node:assert/strict";
import { validCosmetics, fanOverlap, defaultCosmetics } from "../lib/cosmetics";
test("cosmetics are gated by completed online games and wins", () => {
  assert.deepEqual(
    validCosmetics(
      { back: "royal", theme: "noir", title: "legend" },
      { games: 0, wins: 0 },
    ),
    defaultCosmetics,
  );
  assert.deepEqual(
    validCosmetics(
      { back: "royal", theme: "noir", title: "legend" },
      { games: 25, wins: 20 },
    ),
    { back: "royal", theme: "noir", title: "legend" },
  );
  assert.equal(
    validCosmetics({ back: "invalid" }, { games: 100, wins: 100 }).back,
    "classic",
  );
});
test("five cards overlap more, retaining the base card size", () => {
  assert.equal(fanOverlap(4), 0.08);
  assert.ok(Math.abs(fanOverlap(5) - .31) < 1e-9);
  for (const count of [4,5,6]) assert.ok(Math.abs(count-(count-1)*fanOverlap(count)-3.76)<1e-9);
  assert.ok(fanOverlap(6) > fanOverlap(5));
});

test("heritage and mascot unlocks respect different progression requirements", () => {
  assert.equal(
    validCosmetics(
      { back: "songket", theme: "nusantara" },
      { games: 14, wins: 10 },
    ).back,
    "classic",
  );
  assert.deepEqual(
    validCosmetics(
      { back: "songket", theme: "nusantara" },
      { games: 15, wins: 0 },
    ),
    { back: "songket", theme: "nusantara", title: "rookie" },
  );
  assert.equal(
    validCosmetics({ back: "kucing", theme: "kucing" }, { games: 40, wins: 19 })
      .back,
    "classic",
  );
  assert.deepEqual(
    validCosmetics(
      { back: "kucing", theme: "kucing" },
      { games: 40, wins: 20 },
    ),
    { back: "kucing", theme: "kucing", title: "rookie" },
  );
});

import { cardBacks, lists, milestone, unlockLabel } from "../lib/cosmetics";
import { existsSync } from "node:fs";
test("the first six designs stay in order and premium assets are local", () => {
  assert.deepEqual(
    cardBacks.slice(0, 6).map((i) => i.id),
    ["classic", "sapphire", "midnight", "royal", "songket", "kucing"],
  );
  assert.equal(cardBacks.length, 18);
  for (const i of cardBacks.slice(6))
    for (const prefix of ["", "mini-"])
      assert.ok(existsSync("public/collection/v2/" + prefix + i.id + ".webp"));
  for (const i of lists.theme.slice(6))
    assert.ok(existsSync("public/collection/v2/" + i.id + ".svg"));
});
test("previews and validated loadouts agree at every progression boundary", () => {
  for (const kind of ["back", "theme", "title"] as const) {
    const items = lists[kind];
    assert.equal(items.length, new Set(items.map((i) => i.id)).size);
    for (const item of items) {
      const p = { games: item.games || item.wins, wins: item.wins };
      const loadout = { ...defaultCosmetics, [kind]: item.id };
      assert.deepEqual(validCosmetics(loadout, p), loadout);
      if (!item.wins && !item.games) continue;
      if (item.wins) p.wins--;
      else p.games--;
      assert.deepEqual(validCosmetics(loadout, p), defaultCosmetics);
      const [current, total, unit] = milestone(item, p, false);
      assert.equal(current, total - 1);
      assert.equal(unlockLabel(item), total + " " + unit);
    }
  }
});


test("test collection access unlocks all catalog IDs without changing progress or accepting unknown IDs",()=>{
 const p={games:0,wins:0,collectionTest:true};
 for(const kind of ["back","theme","title"] as const)for(const item of lists[kind]){
   const loadout={...defaultCosmetics,[kind]:item.id};
   assert.deepEqual(validCosmetics(loadout,p),loadout);
 }
 assert.deepEqual(validCosmetics({back:"fake",theme:"fake",title:"fake"},p),defaultCosmetics);
 assert.deepEqual(validCosmetics({back:"memory",theme:"kingdom",title:"timeless"},{games:0,wins:0}),defaultCosmetics);
 assert.equal(p.games,0);assert.equal(p.wins,0);
});


test("Eternal Kucing unlocks at 100 wins before The Phantom at 150",()=>{
 const cat=cardBacks.find(i=>i.id==="eternal-cat")!,phantom=cardBacks.find(i=>i.id==="phantom")!;
 assert.equal(cat.wins,100);assert.equal(phantom.wins,150);
 assert.equal(cardBacks.indexOf(cat)+1,cardBacks.indexOf(phantom));
 for(const wins of [99,100,149,150]){
  const p={wins,games:wins};
  assert.equal(validCosmetics({back:cat.id},p).back,wins>=100?cat.id:"classic");
  assert.equal(validCosmetics({back:phantom.id},p).back,wins>=150?phantom.id:"classic");
 }
});
