import { test } from "node:test";
import assert from "node:assert/strict";
import { randomInt as secureInt } from "node:crypto";
import { randomInt } from "#game-random";
import { withPracticeAccess } from "../lib/practice-access";
import { advancePractice, newPractice, nextDelay, usePracticeTool, canForceRivalPower, type Tester } from "../lib/practice";
import { act, view } from "../lib/engine";

const me = { id: "local", name: "Player", handle: "test", ready: true, avatar: "" };
const tester = withPracticeAccess({ me }).me as Tester;
const options = { bots: 4, memory: false, extraDeck: false };

test("practice roster is returned only to the verified permanent handle", () => {
  assert.equal(tester.practiceBots.length, 12);
  assert.equal((withPracticeAccess({me:{...me,handle:"test2"}}).me as Tester).practiceBots.length,12);
  for (const handle of ["mada", "other", "", "tester", "Test", "@test"]) {
    const friend = { ...me, handle, name: "test" };
    assert.deepEqual(withPracticeAccess({ me: friend }), { me: friend });
  }
  const unverified = { me: { ...me, id: "" } };
  assert.deepEqual(withPracticeAccess(unverified), unverified);
  assert.deepEqual(withPracticeAccess({}), {});
  assert.equal(randomInt, secureInt);
});

test("all 2–13 player tables support normal and extended deals, penalties and bot turns", () => {
  for (let bots = 1; bots <= 12; bots++) {
    for (const extraDeck of [false, true]) {
      const r = newPractice(tester, { ...options, bots, extraDeck }, 100);
      assert.equal(r.stock.length, (extraDeck ? 108 : 54) - (bots + 1) * 4);
      assert.equal(r.players.length, bots + 1);
      assert.equal(view(r, me.id, 100).actor, me.id);
      assert.equal(nextDelay(r, 100), undefined);
      const bot = r.players[bots];
      usePracticeTool(r, { kind: "penalty", player: bot.id }, 100);
      assert.deepEqual(view(r, me.id, 100).players[bots].cards, Array(6).fill("?"));
      act(r, me.id, { kind: "draw", source: "stock" }, 101);
      act(r, me.id, { kind: "discard" }, 102);
      assert.ok(nextDelay(r, 102));
      advancePractice(r, 103);
      assert.equal(view(r, me.id, 103).held, "?");
      usePracticeTool(r, { kind: "skip" }, 104);
      assert.ok(r.phase === "results" || (r.turn === 0 && r.phase === "draw"));
      assert.equal(r.phase, r.stock.length ? "draw" : "results");
    }
  }
});

test("test powers use normal engine rules, timed reveals and scoring", () => {
  const r = newPractice(tester, { ...options, memory: true }, 1);
  assert.equal(nextDelay(r, 2), undefined);
  act(r, me.id, { kind: "remember", slots: [0, 1] }, 5);
  assert.equal(nextDelay(r, 5), 7000);
  advancePractice(r, 7005);
  assert.equal(r.turn, 0);
  usePracticeTool(r, { kind: "force", card: "8D" }, 7006);
  assert.equal(view(r, me.id, 7006).held, "8D");
  const target = r.players[1];
  act(r, me.id, { kind: "power", other: target.id, slot: 0 }, 7007);
  assert.equal(view(r, me.id, 7007).players[1].cards[0], target.cards[0]);
  assert.equal(nextDelay(r, 7007), 3000);
  advancePractice(r, 10007);
  usePracticeTool(r, { kind: "skip" }, 10010);
  const before = target.cards[1];
  usePracticeTool(r, { kind: "force", card: "JH" }, 10020);
  act(r, me.id, { kind: "power", other: target.id, slot: 1, slots: [2] }, 10021);
  assert.equal(r.players[0].cards[2], before);
  usePracticeTool(r, { kind: "skip" }, 10030);
  usePracticeTool(r, { kind: "force", card: "KS" }, 10031);
  act(r, me.id, { kind: "power" }, 10032);
  assert.equal(r.turn, 0);
  usePracticeTool(r, { kind: "unlock" }, 10033);
  assert.equal(view(r, me.id, 10033).canKnock, false);
  act(r, me.id, { kind: "draw", source: "stock" }, 10040);
  act(r, me.id, { kind: "discard" }, 10041);
  usePracticeTool(r, { kind: "skip" }, 10050);
  act(r, me.id, { kind: "knock" }, 10060);
  usePracticeTool(r, { kind: "skip" }, 10070);
  assert.equal(r.phase, "results");
  assert.equal(r.outcome.length, 5);
});

test("forced local rival powers create genuine engine events against the tester, without revealing the face",()=>{
 for(const power of ["8","J"] as const){
   const r=newPractice(tester,options,100);
   const bot=r.players[2],player=r.players[0];
   player.cards=["AH",null,"6H","9S"];
   bot.cards=["2C","3D",null,"KC"];
   const before=[...player.cards],theirs=[...bot.cards];
   assert.ok(canForceRivalPower(r,bot.id,power));
   assert.equal(canForceRivalPower(r,r.host,power),false);
   assert.equal(canForceRivalPower(r,"missing",power),false);
   usePracticeTool(r,{kind:"rivalPower",player:bot.id,power},101);
   const e=r.last!;
   assert.equal(e.actor,bot.id);assert.equal(e.target,r.host);assert.equal(e.powerRank,power);
   assert.equal(r.events?.at(-2)?.kind,"draw");
   assert.equal(r.events?.at(-2)?.source,"stock");
   assert.ok(before[e.index!]);
   const myView=view(r,r.host,101);
   assert.ok(myView.players[0].cards.every(c=>c==="?"||c===null));
   if(power==="8"){
     assert.equal(e.kind,"peek");assert.equal(r.phase,"peek");
     assert.equal(view(r,bot.id,101).players[0].cards[e.index!],before[e.index!]);
     assert.equal(canForceRivalPower(r,bot.id,"8"),false);
     advancePractice(r,3101);
     assert.equal(r.phase,"draw");
   }else{
     assert.equal(e.kind,"swap");
     assert.equal(player.cards[e.index!],theirs[e.slots![0]]);
     assert.equal(bot.cards[e.slots![0]],before[e.index!]);
   }
 }
});
test("forced rival tools cannot interrupt a held card, memorization, final turns or King bonus",()=>{
 const r=newPractice(tester,options,100),bot=r.players[1];
 const tool={kind:"rivalPower",player:bot.id,power:"8"} as const;
 usePracticeTool(r,{kind:"force",card:"KH"},101);
 assert.equal(canForceRivalPower(r,bot.id,"8"),false);
 assert.throws(()=>usePracticeTool(r,tool,102));
 act(r,r.host,{kind:"power"},103);
 assert.equal(r.last?.kind,"king");
 assert.equal(canForceRivalPower(r,bot.id,"8"),false);
 assert.throws(()=>usePracticeTool(r,tool,104));
 const memory=newPractice(tester,{...options,memory:true},100);
 assert.equal(canForceRivalPower(memory,memory.players[1].id,"J"),false);
 const final=newPractice(tester,options,100);final.knocker=final.host;
 assert.equal(canForceRivalPower(final,final.players[1].id,"J"),false);
});
