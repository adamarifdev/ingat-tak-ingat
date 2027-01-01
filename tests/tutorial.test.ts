import { test } from "node:test";
import assert from "node:assert/strict";
import { act, view } from "../lib/engine";
import {
  guidance,
  slotAllowed,
  lessons,
  tutorialRoom,
  tutorialMoveAllowed,
  tutorialWait,
  tutorialTick,
  tutorialFinalTurn,
  tutorialSnapshot,
} from "../lib/tutorial";
const me = {
  id: "learner",
  name: "You",
  handle: "learner",
  avatar: "",
  ready: true,
};
test("each lesson is playable through the real engine and never creates an online party", () => {
  for (let i = 0; i < lessons.length; i++) {
    let r = tutorialRoom(me, i, 1000);
    assert.equal(tutorialSnapshot(r, 1000).room, "");
    const all = [...r.stock, ...r.pile, ...r.players.flatMap((p) => p.cards)];
    assert.equal(all.length, 54);
    assert.equal(new Set(all).size, 54);
    for (let j = 0; j < lessons[i].goals.length; j++) {
      const goal = lessons[i].goals[j].move;
      const move = {
        ...goal,
        ...(goal.kind === "remember" ? { slots: [0, 1] } : {}),
        ...(goal.kind === "power" && i !== 8 ? { slots: [0], slot: 0 } : {}),
      };
      assert.ok(tutorialMoveAllowed(i, j, move));
      assert.equal(tutorialMoveAllowed(i, j, { kind: "close" }), false);
      act(r, me.id, move, 1000 + j * 10);
      if (tutorialWait(r)) r = tutorialTick(r, tutorialWait(r) + 1);
    }
    if (i === 3) {
      assert.deepEqual(r.players[0].cards, [null, "6H", null, "2S"]);
      assert.equal(r.players[0].hits, 1);
    }
    if (i === 4) {
      assert.equal(r.players[0].misses, 1);
      assert.equal(r.players[0].cards.filter(Boolean).length, 5);
    }
    if (i === 7) assert.equal(r.players[0].cards[0], "9C");
    if (i === 8) assert.equal(r.players[0].turns, 1);
    if (i === 9) {
      assert.equal(r.players[0].hits,1);assert.deepEqual(r.pile,["QC","QH","QS"]);assert.equal(r.players[0].turns,1);
    }
    if(i===10){assert.equal(r.players[0].misses,1);assert.deepEqual(r.pile,["QC","QH","KD"]);assert.deepEqual(r.last?.penaltySlots,[0,1]);}
    if (i === 11) {
      r = tutorialFinalTurn(r, 2000);
      r = tutorialFinalTurn(r, 3000);
      assert.equal(r.phase, "results");
      assert.equal(r.outcome[0].id, me.id);
    }
  }
});

test("Ready requires two different slots and the five-second reveal never exposes a third", () => {
  const r = tutorialRoom(me, 0, 1000);
  const cue = (own: number[], now = 1000) => guidance(0, 0, r, { own }, now);
  assert.equal(cue([]).title, "Tap any 2 cards");
  assert.equal(cue([2]).title, "Choose 1 more card");
  assert.equal(slotAllowed(cue([2]), [2], 2), false);
  assert.equal(cue([2, 0]).button, "Ready");
  assert.equal(
    tutorialMoveAllowed(0, 0, { kind: "remember", slots: [2, 2] }),
    false,
  );
  act(r, me.id, { kind: "remember", slots: [2, 0] }, 1200);
  const start = r.memoryStart!;
  const hand = (t: number) => tutorialSnapshot(r, t).board.players[0].cards;
  assert.equal(tutorialWait(r) - start, 5000);
  assert.equal(cue([2, 0], start - 1).target, "watch");
  assert.deepEqual(hand(start - 1), ["?", "?", "?", "?"]);
  assert.equal(cue([2, 0], start).title, "Remember these cards");
  for (const t of [start, start + 4999])
    assert.deepEqual(hand(t), ["10C", "?", "6H", "?"]);
  assert.deepEqual(hand(start + 5000), ["?", "?", "?", "?"]);
  assert.equal(
    guidance(0, 1, tutorialTick(r, r.deadline), { own: [] }, r.deadline).target,
    "done",
  );
});

test("only the scripted slots can replace, match, or demonstrate a penalty", () => {
  for (const i of [1, 2, 3, 4]) {
    const r = tutorialRoom(me, i, 1000);
    act(r, me.id, lessons[i].goals[0].move, 1100);
    if (i === 1)
      assert.equal(guidance(i, 1, r, { own: [] }, 1100).target, "held");
    const selected: number[] = [];
    const step = () => guidance(i, 1, r, { own: selected, using: true }, 1100);
    for (const wanted of lessons[i].goals[1].move.slots!) {
      assert.deepEqual(
        [0, 1, 2, 3].filter((j) => slotAllowed(step(), selected, j)),
        [wanted],
      );
      assert.equal(slotAllowed(step(), selected, 3), false);
      assert.equal(r.players[0].misses, 0);
      selected.push(wanted);
    }
    assert.equal(step().button, i === 1 || i === 2 ? "Replace" : "Match");
    const move = lessons[i].goals[1].move;
    assert.equal(tutorialMoveAllowed(i, 1, { ...move, slots: [3] }), false);
    act(r, me.id, move, 1200);
    if (i === 1) assert.equal(r.players[0].cards[0], "AH");
    if (i === 2) {assert.equal(r.players[0].cards[0],"KS");assert.equal(r.players[0].turns,1);assert.equal(r.turn,1);}
    if (i === 4) {
      assert.deepEqual(r.last?.penaltySlots, [0, 4]);
      assert.deepEqual(
        tutorialSnapshot(r, 1300).board.players[0].cards,
        Array(5).fill("?"),
      );
    }
  }
});

test("peeks are private, last three seconds and can be restarted before confirmation", () => {
  for (const i of [5, 6]) {
    const r = tutorialRoom(me, i, 1000);
    act(r, me.id, lessons[i].goals[0].move, 1100);
    const button = () => guidance(i, 1, r, { own: [] }, 1100).button;
    assert.equal(button(), i === 5 ? "Peek own" : "Table");
    assert.equal(
      guidance(i, 1, r, { own: [], using: true, table: i === 6 }, 1100).target,
      i === 5 ? "own" : "maya",
    );
    assert.equal(button(), i === 5 ? "Peek own" : "Table");
    const target = i === 5 ? 0 : 1;
    const move = lessons[i].goals[1].move;
    assert.equal(tutorialMoveAllowed(i, 1, move), false);
    act(r, me.id, { ...move, slot: 3 }, 1200);
    assert.equal(tutorialWait(r), 4200);
    assert.equal(guidance(i, 2, r, { own: [] }, 4199).target, "watch");
    assert.deepEqual(tutorialSnapshot(r, 4199).board.players[target].cards, [
      "?",
      "?",
      "?",
      r.players[target].cards[3],
    ]);
    assert.ok(
      view(r, r.players[1].id, 4199).players.every((p) =>
        p.cards.every((c) => c === "?"),
      ),
    );
    assert.ok(
      tutorialSnapshot(r, 4200).board.players.every((p) =>
        p.cards.every((c) => c === "?"),
      ),
    );
    assert.equal(
      guidance(i, 2, tutorialTick(r, 4200), { own: [] }, 4200).target,
      "done",
    );
  }
});

test("Jack walks through the two camera targets before a blind exchange", () => {
  const r = tutorialRoom(me, 7, 1000);
  act(r, me.id, lessons[7].goals[0].move, 1100);
  assert.equal(
    guidance(7, 1, r, { own: [], table: true }, 1100).target,
    "maya",
  );
  assert.equal(
    guidance(7, 1, r, { own: [], table: true, focus: true }, 1100).target,
    "rival",
  );
  assert.equal(guidance(7, 1, r, { own: [], rival: 0 }, 1100).target, "own");
  assert.equal(
    guidance(7, 1, r, { own: [3], rival: 0 }, 1100).button,
    "Discard & swap",
  );
  const move = { ...lessons[7].goals[1].move, slot: 0 };
  assert.equal(tutorialMoveAllowed(7, 1, move), false);
  act(r, me.id, { ...move, slots: [3] }, 1200);
  assert.equal(r.players[0].cards[3], "9C");
  assert.equal(r.players[1].cards[0], "2S");
  assert.ok(
    tutorialSnapshot(r, 1200).board.players.every((p) =>
      p.cards.every((c) => c === "?"),
    ),
  );
});

test("a King from Main has no bonus, but the hidden King keeps the turn", () => {
  for (const i of [2, 8]) {
    const r = tutorialRoom(me, i, 1000);
    act(r, me.id, lessons[i].goals[0].move, 1100);
    assert.equal(tutorialMoveAllowed(i, 1, { kind: "power" }), i === 8);
    act(r, me.id, lessons[i].goals[1].move, 1200);
    assert.equal(r.turn, i === 8 ? 0 : 1);
    assert.equal(
      guidance(i, 2, r, { own: [] }, 1200).target,
      i === 8 ? "stock" : "done",
    );
  }
});

test("the scoring cue waits for the last opponent discard", () => {
  const r = tutorialRoom(me, 11, 1000);
  assert.ok(r.players.every((p) => p.turns === 5));
  act(r, me.id, { kind: "knock" }, 1100);
  const held = tutorialFinalTurn(r, 1200);
  for (const room of [r, held])
    assert.equal(guidance(11, 1, room, { own: [] }, 1200).target, "watch");
  const end = tutorialFinalTurn(held, 1300);
  assert.deepEqual(
    end.outcome.map((x) => x.score),
    [2, 29],
  );
  assert.equal(guidance(11, 1, end, { own: [] }, 1300).target, "done");
});

test("direct match tutorial guides both the correct match and mixed-rank penalty without a draw",()=>{
 for(const i of [9,10]){
   const r=tutorialRoom(me,i,1000),selected:number[]=[];
   for(const slot of lessons[i].goals[0].move.slots!){
     const cue=guidance(i,0,r,{own:selected},1000);
     assert.equal(cue.target,"own");assert.ok(slotAllowed(cue,selected,slot));selected.push(slot);
   }
   assert.equal(guidance(i,0,r,{own:selected},1000).button,"Match");
   assert.equal(tutorialMoveAllowed(i,0,{kind:"draw",source:"stock"}),false);
   act(r,me.id,{kind:"match",slots:selected},1001);
   assert.equal(guidance(i,1,r,{own:[]},1001).target,"done");
 }
});
