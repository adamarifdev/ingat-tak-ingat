import { test } from "node:test";
import assert from "node:assert/strict";
import { act, deck, join, lobby, tick, view, type Room } from "../lib/engine";
import { value, type Play } from "../lib/cards";
import { POST } from "../app/api/game/route";
const player = (id: string) => ({
  id,
  name: id,
  handle: id,
  avatar: "",
  ready: true,
});
const move = (r: Room, a: Play, id = r.players[r.turn].id) =>
  act(r, id, a, 1000);
function game(n = 3, ready = true) {
  const r = lobby(player("a"));
  for (const id of "bcdef".slice(0, n - 1)) join(r, player(id));
  move(r, { kind: "start" });
  if (ready) {
    for (const p of r.players)
      move(r, { kind: "remember", slots: [0, 2] }, p.id);
    tick(r, 8000);
    r.turn = 0;
  }
  return r;
}
function draw(r: Room, c: string, open = false) {
  if (open) r.pile.push(c);
  else r.stock.push(c);
  move(r, { kind: "draw", source: open ? "pile" : "stock" });
}
test("All 54 cards, values, unique deal and no initial discard", () => {
  const r = game();
  assert.deepEqual(
    [...r.stock, ...r.players.flatMap((p) => p.cards)].sort(),
    deck().sort(),
  );
  assert.equal(new Set(deck()).size, 54);
  assert.equal(r.pile.length, 0);
  assert.deepEqual(
    ["AS", "QH", "QD", "QS", "QC", "JC", "KH", "10D", "X1", "X2", "7H"].map(
      value,
    ),
    [1, 0, 0, 10, 10, 10, 10, 10, -1, -1, 7],
  );
});
test("Ready-up locks two cards and starts one private shared reveal", () => {
  const r = game(2, false);
  assert.throws(() => move(r, {kind:"remember",slots:[0,0]}));
  move(r,{kind:"remember",slots:[2,3]});
  const waiting = view(r,"a",1001);
  assert.equal(waiting.players[0].chosen,true);
  assert.equal(waiting.players[1].chosen,false);
  assert.deepEqual(waiting.players[0].cards,Array(4).fill("?"));
  assert.equal(waiting.memoryPreview,undefined);
  assert.deepEqual(waiting.memorySelected,[2,3]);
  assert.throws(()=>move(r,{kind:"remember",slots:[0,1]}));
  assert.equal(tick(r,9000000),false);
  const restored:Room=JSON.parse(JSON.stringify(r));
  act(restored,"b",{kind:"remember",slots:[0,1]},9000001);
  const start=9002001,end=9007001;
  assert.equal(restored.memoryStart,start);
  assert.equal(restored.deadline,end);
  for(const id of ["a","b"]) {
    const self=restored.players.findIndex(p=>p.id===id),other=1-self;
    const before=view(restored,id,start-1);
    assert.deepEqual(before.players[self].cards,Array(4).fill("?"));
    assert.equal(before.players[other].until,0);
    assert.deepEqual(before.memoryPreview,restored.players[self].cards.map((c,i)=>restored.players[self].memory.includes(i)?c:null));
    const reveal=view(restored,id,start);
    assert.equal(reveal.players[self].until,end);
    assert.equal(reveal.players[self].cards.filter(c=>c!=="?").length,2);
    assert.deepEqual(reveal.players[other].cards,Array(4).fill("?"));
    const expired=view(restored,id,end);
    assert.deepEqual(expired.players[self].cards,Array(4).fill("?"));
    assert.equal(expired.memoryPreview,undefined);
  }
  assert.equal(tick(restored,end-1),false);
  assert.equal(tick(restored,end),true);
  assert.equal(tick(restored,end+1),false);
});
test("legacy memory already underway retains individual expiry",()=>{
  const r=game(2,false);
  delete r.memoryStart;
  move(r,{kind:"remember",slots:[0,1]},"a");
  assert.equal(view(r,"a",1001).players[0].cards.filter(c=>c!=="?").length,2);
  act(r,"b",{kind:"remember",slots:[2,3]},2000);
  assert.equal(tick(r,6999),false);
  assert.equal(tick(r,7000),true);
});
test("ten-second synchronized reveal uses configured duration",()=>{
  const r=game(2,false);
  r.settings.seconds=10;
  move(r,{kind:"remember",slots:[0,1]},"a");
  move(r,{kind:"remember",slots:[2,3]},"b");
  assert.equal(r.deadline-r.memoryStart!,10000);
  assert.equal(tick(r,r.deadline-1),false);
  assert.equal(tick(r,r.deadline),true);
});
test("Hidden draw is private and cannot be repeated or made out of turn", () => {
  const r = game();
  assert.throws(() => move(r, { kind: "draw", source: "stock" }, "b"));
  assert.throws(() => view(r, "intruder", 1));
  draw(r, "4S");
  const other = view(r, "b", 1001);
  assert.equal(other.held, "?");
  assert.equal(view(r, "a", 1).held, "4S");
  assert.equal(typeof other.stock, "number");
  assert.ok(!JSON.stringify(other).includes("4S"));
  assert.throws(() => move(r, { kind: "draw", source: "pile" }));
  assert.throws(() => move(r, { kind: "knock" }));
  assert.throws(() => move(structuredClone(r), { kind: "match", slots: [30] }));
  assert.throws(() => move(structuredClone(r), { kind: "power" }));
});
test("Main pile draws are public and allow exactly one replacement, ending the turn", () => {
  for (const c of ["3H","7H","8D","JS","KS","QH","X1"]) {
    const r = game();
    r.players[0].cards=["3S","9D",null,"2H"];
    r.pile=["6S"];
    const stock=r.stock.length;
    draw(r, c, true);
    assert.equal(view(r, "b", 1001).held, c);
    assert.equal(view(r,"a",1001).fromStock,false);
    assert.equal(r.players[0].turns,0);
    for(const action of [{kind:"discard"},{kind:"match",slots:[0]},{kind:"match",slots:[0,1]},{kind:"power",slots:[1],other:"b",slot:1},{kind:"draw",source:"stock"},{kind:"knock"}] as Play[]){
      const snapshot=structuredClone(r);
      assert.throws(()=>move(r,action));
      assert.deepEqual(r,snapshot);
    }
    assert.throws(()=>move(structuredClone(r),{kind:"replace",slots:[0,1]}));
    assert.throws(()=>move(structuredClone(r),{kind:"replace",slots:[2]}));
    move(r,{kind:"replace",slots:[1]});
    assert.deepEqual(r.players[0].cards,["3S",c,null,"2H"]);
    assert.deepEqual(r.pile,["6S","9D"]);
    assert.equal(r.stock.length,stock);
    assert.equal(r.turn,1);
    assert.equal(r.phase,"draw");
    assert.equal(r.held,null);
    assert.equal(r.players[0].turns,1);
    assert.equal(r.players[0].feats?.kingChain??0,0);
    assert.throws(()=>move(r,{kind:"discard"},"a"));
    assert.throws(()=>move(r,{kind:"match",slots:[0]},"a"));
  }
});
test("Replaced King has no power. Fixed slots never compact", () => {
  const r = game();
  r.players[0].cards = ["3D", "KH", null, "9D"];
  draw(r, "4S");
  move(r, { kind: "replace", slots: [1] });
  assert.deepEqual(r.players[0].cards, ["3D", "4S", null, "9D"]);
  assert.equal(r.pile.at(-1), "KH");
  assert.equal(r.turn, 1);
});
test("All ranks match including Joker and mixed Queens, without powers", () => {
  for (const v of [
    "A",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
    "9",
    "10",
    "J",
    "Q",
    "K",
    "X",
  ]) {
    const r = game();
    r.players[0].cards = [v + "S", "3D", v + "C", "5H"];
    if (v === "X") r.players[0].cards = ["X1", "3D", "8S", "5H"];
    draw(r, v === "X" ? "X2" : v + "H");
    move(r, { kind: "match", slots: v === "X" ? [0] : [2, 0] });
    assert.equal(r.players[0].cards[0], null);
    assert.equal(r.turn, 1);
    assert.equal(r.players[0].hits, 1);
    assert.equal(r.pile.at(-1), v === "X" ? "X1" : v + "S");
  }
});
test("Mixed multi-card mistake refills failed slots without moving untouched cards", () => {
  const r = game();
  r.players[0].cards = ["4S", "9S", "4D", "2H"];
  r.stock.push("7D", "KC");
  draw(r, "4H");
  move(r, { kind: "match", slots: [1, 2, 0] });
  assert.deepEqual(r.players[0].cards, ["KC", "7D", null, "2H"]);
  assert.deepEqual(view(r, "a", 2000).players[0].cards, [
    "?",
    "?",
    null,
    "?",
  ]);
  assert.deepEqual(r.pile, ["4H", "9S", "4D", "4S"]);
  assert.equal(r.turn, 1);
  assert.equal(r.players[0].misses, 1);
});
test("7 and 8 reveal one correct target to the actor only and expire", () => {
  for (const v of ["7D", "8D"]) {
    const r = game(),
      idx = v === "7D" ? 0 : 1;
    draw(r, v);
    move(r, { kind: "power", other: r.players[idx].id, slot: 2 });
    assert.equal(
      view(r, "a", 2000).players[idx].cards[2],
      r.players[idx].cards[2],
    );
    for (const id of ["b", "c"])
      assert.equal(view(r, id, 2000).players[idx].cards[2], "?");
    assert.equal(view(r, "a", 4000).players[idx].cards[2], "?");
    assert.equal(tick(r, 3999), false);
    assert.equal(tick(r, 4000), true);
    assert.equal(r.turn, 1);
  }
});
test("Jack swaps in place, both sides blind", () => {
  const r = game();
  const x = r.players[0].cards[2],
    y = r.players[1].cards[0];
  draw(r, "JS");
  move(r, { kind: "power", slots: [2], other: "b", slot: 0 });
  assert.equal(r.players[0].cards[2], y);
  assert.equal(r.players[1].cards[0], x);
  for (const id of ["a", "b", "c"])
    assert.ok(
      view(r, id, 2).players.every((q) => q.cards.every((c) => c === "?")),
    );
});
test("Chained Kings count as one turn. No knock after using a King", () => {
  const r = game();
  r.players.forEach((p) => (p.turns = 5));
  for (const c of ["KH", "KS"]) {
    draw(r, c);
    move(r, { kind: "power" });
    assert.equal(r.turn, 0);
    assert.throws(() => move(r, { kind: "knock" }));
  }
  draw(r, "4C");
  move(r, { kind: "discard" });
  assert.equal(r.players[0].turns, 6);
  assert.equal(r.turn, 1);
});
test("Every seat must qualify. One final turn per rival and dense places, tied highest punished together", () => {
  const r = game(5);
  r.players.forEach((p, i) => {
    p.turns = i === 4 ? 4 : 5;
    p.cards = [["5C", "2H", "2D", "9H", "9D"][i]];
  });
  assert.throws(() => move(r, { kind: "knock" }));
  r.players[4].turns++;
  move(r, { kind: "knock" });
  assert.throws(() => move(r, { kind: "knock" }));
  for (let i = 1; i < 5; i++) {
    assert.equal(r.turn, i);
    assert.equal(view(r, "a", 1).finalTurns, 5 - i);
    draw(r, "6D");
    move(r, { kind: "discard" });
  }
  assert.equal(r.phase, "results");
  assert.deepEqual(
    r.outcome.map((p) => p.place),
    [1, 1, 2, 3, 3],
  );
  assert.equal(r.outcome[2].knock, "safe");
  assert.deepEqual(
    r.outcome.filter((p) => p.punished).map((p) => p.id),
    ["d", "e"],
  );
});
test("Failed knocker receives punishment once even when highest", () => {
  for (const score of ["5H", "9H"]) {
    const r = game(4);
    r.players.forEach((p, i) => {
      p.turns = 5;
      p.cards = [[score, "2H", "3D", "8S"][i]];
    });
    move(r, { kind: "knock" });
    for (let i = 0; i < 3; i++) {
      draw(r, "AC");
      move(r, { kind: "discard" });
    }
    assert.equal(r.outcome.find((p) => p.id === "a")?.knock, "failed");
    assert.equal(
      r.outcome.filter((q) => q.punished).length,
      score === "5H" ? 2 : 1,
    );
  }
});
test("Zero ends final rotation immediately. Next game resets everything except totals", () => {
  const r = game();
  r.players.forEach((p) => (p.turns = 5));
  move(r, { kind: "knock" });
  r.players[1].cards = [null, "QH"];
  draw(r, "QS");
  move(r, { kind: "match", slots: [1] });
  assert.equal(r.phase, "results");
  assert.equal(r.outcome[0].score, -2);
  assert.equal(r.outcome[0].zero, true);
  const old = r.gameId;
  assert.throws(()=>move(r, { kind: "next" }, "a"));
  for(const p of r.players)move(r,{kind:"roundReady",gameId:old,ready:true},p.id);
  assert.notEqual(r.gameId, old);
  assert.equal(r.game, 2);
  assert.equal(r.players[1].total, -2);
  assert.ok(
    r.players.every((p) => !p.until && !p.turns && p.cards.length === 4),
  );
  assert.equal(r.knocker, null);
});
test("Final hidden draw finishes its action. Insufficient penalties consume exactly what remains", () => {
  for (const left of [0, 1, 2]) {
    const r = game();
    r.stock = ["3H", "2C"].slice(0, left);
    r.players[0].cards = ["9D"];
    draw(r, "7S");
    assert.equal(r.phase, "held");
    move(r, { kind: "match", slots: [0] });
    assert.equal(r.phase, "results");
    assert.equal(r.players[0].cards.length, Math.max(1, left));
    assert.ok(!r.outcome.some((q) => q.zero));
  }
  const r = game();
  r.stock = [];
  draw(r, "KS");
  move(r, { kind: "power" });
  assert.equal(r.phase, "results");
});
test("Lobby ownership, settings, removal and closure", () => {
  const r = lobby(player("a"));
  join(r, player("b"));
  join(r, player("c"));
  assert.throws(() => move(r, { kind: "close" }, "c"));
  move(r, { kind: "settings", settings: { ...r.settings, seconds: 10 } });
  assert.ok(r.players.every((p) => !p.ready));
  move(r, { kind: "transfer", other: "b" });
  move(r, { kind: "remove", other: "c" }, "b");
  move(r, { kind: "leave" }, "a");
  move(r, { kind: "close" }, "b");
  assert.throws(() => join(r, player("d")));
});
test("Host can close an unfinished game without scoring; guests cannot", () => {
  const r = game();
  const guest = r.players.find((p) => p.id !== r.host)!;
  assert.throws(() => move(r, { kind: "close" }, guest.id));
  move(r, { kind: "close" }, r.host);
  assert.equal(r.phase, "closed");
  assert.equal(r.outcome.length, 0);
});
test("API rejects unauthenticated requests", async () => {
  const res = await POST(
    new Request("https://example.org/api/game", { method: "POST" }),
  );
  assert.equal(res.status, 401);
  assert.match(res.headers.get("cache-control")!, /no-store/);
});

test("Failed slot four refills slot four then adds slot five; penalty identities stay private", () => {
  const r = game();
  r.players[0].cards = ["AH", "2H", "3H", "9H"];
  r.stock.push("QC", "JD");
  draw(r, "4S");
  assert.equal(view(r, "b", 1001).events.at(-1)?.publicCards, undefined);
  move(r, {kind:"match", slots:[3]});
  assert.deepEqual(r.players[0].cards, ["AH", "2H", "3H", "JD", "QC"]);
  const b = view(r, "b", 1001);
  assert.deepEqual(b.last?.penaltySlots, [3,4]);
  assert.deepEqual(b.last?.publicCards, ["4S","9H"]);
  assert.ok(!JSON.stringify(b.events).includes("JD"));
  assert.ok(!JSON.stringify(b.events).includes("QC"));
  assert.deepEqual(b.players[0].cards, Array(5).fill("?"));
});
test("Penalty refills selected slot, not an unrelated empty slot", () => {
  const r = game();
  r.players[0].cards = [null, "2H", "3H", "9H"];
  draw(r, "4S");
  move(r, {kind:"match", slots:[3]});
  assert.equal(r.players[0].cards[0], null);
  assert.deepEqual(r.last?.penaltySlots, [3,4]);
});

test("table backs follow seat owners across viewers without exposing faces or themes", () => {
  const r = game(5);
  const backs = { a: "midnight", b: "sapphire", c: "dragon", d: "unknown" };
  for (const viewer of r.players) {
    const board = view(r, viewer.id, 9000, backs);
    assert.deepEqual(board.players.map(p=>p.back), ["midnight","sapphire","dragon","classic","classic"]);
    for (const p of board.players) {
      assert.ok(p.cards.every(c => c === "?"));
      assert.ok(!("theme" in p));
    }
  }
  assert.equal(view(r,"a",9000).players[0].back, undefined);
  assert.equal(view(r,"a",9000).players[1].back, "classic");
});

test("direct matching uses the existing pile rank and discards only selected cards in order",()=>{
 const r=game();r.pile=["QC"];r.players[0].cards=["QH","4D","QS","2S"];
 const stock=r.stock.length;
 move(r,{kind:"match",slots:[2,0]});
 assert.deepEqual(r.pile,["QC","QS","QH"]);assert.equal(r.stock.length,stock);
 assert.deepEqual(r.players[0].cards,[null,"4D",null,"2S"]);assert.equal(r.players[0].turns,1);assert.equal(r.turn,1);
 assert.equal(r.held,null);assert.equal(r.last?.kind,"match");assert.equal(r.last?.direct,true);assert.equal(r.players[0].hits,1);
 assert.deepEqual(r.last?.publicCards,["QS","QH"]);
});
test("mixed direct match discards every selected card and deals just two unknown penalties",()=>{
 const r=game();r.pile=["QC"];r.players[0].cards=["QH","KD","QS","2S"];
 r.stock=["3H","4S","5C"];
 move(r,{kind:"match",slots:[2,0,1]});
 assert.deepEqual(r.pile,["QC","QS","QH","KD"]);
 assert.deepEqual(r.players[0].cards,["5C","4S",null,"2S"]);
 assert.equal(r.players[0].misses,1);assert.equal(r.players[0].turns,1);assert.equal(r.turn,1);
 assert.deepEqual(r.last?.penaltySlots,[0,1]);assert.deepEqual(r.last?.publicCards,["QS","QH","KD"]);
 const b=view(r,"b",1001);assert.deepEqual(b.players[0].cards,["?","?",null,"?"]);
 assert.ok(!JSON.stringify(b.events).includes("5C"));assert.ok(!JSON.stringify(b.events).includes("4S"));
});
test("direct match is unavailable on empty piles, out of turn, in bonus King draws and with invalid slots",()=>{
 const r=game();
 assert.throws(()=>move(r,{kind:"match",slots:[0]}));
 r.pile=["7H"];r.players[0].cards=["7D",null,"8H","2S"];
 for(const slots of [[],[0,0],[1],[9],[-1]]){const before=JSON.stringify(r);assert.throws(()=>move(r,{kind:"match",slots}));assert.equal(JSON.stringify(r),before);}
 assert.throws(()=>move(r,{kind:"match",slots:[0]},"b"));
 r.last={kind:"king",actor:"a"};assert.throws(()=>move(r,{kind:"match",slots:[0]}));
 r.last=null;move(r,{kind:"match",slots:[0]});assert.equal(r.phase,"draw");assert.equal(r.turn,1);assert.equal(view(r,"b",1001).last?.powerRank,undefined);
});
test("direct matches support Jokers, empty-hand wins, and penalties with an exhausted deck",()=>{
 const r=game();r.pile=["X1"];r.players[0].cards=[null,"X2",null,null];
 move(r,{kind:"match",slots:[1]});assert.equal(r.phase,"results");assert.equal(r.outcome[0].score,-2);
 const m=game();m.pile=["QC"];m.players[0].cards=["KD","3S",null,null];m.stock=["AS"];
 move(m,{kind:"match",slots:[0]});assert.equal(m.phase,"results");assert.deepEqual(m.last?.penaltySlots,[0]);assert.equal(m.players[0].cards[0],"AS");assert.equal(m.pile.at(-1),"KD");
});
