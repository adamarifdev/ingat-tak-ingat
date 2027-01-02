import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DEAL_CAMERA,
  dealPlan,
  dealPlayback,
  dealFrames,
  dealDepthFrames,
  roundIntroPlan, RESHUFFLE_MS, SHUFFLE_PACKETS, shufflePacketFrames, shuffleSoundDelay, SHUFFLE_SOUND_MS,
} from "../lib/dealing";
import { act, join, lobby, view } from "../lib/engine";
import { newPractice } from "../lib/practice";
import { seatedPlayers } from "../lib/table-overview";
import { TableOverview } from "../app/table";

test("four fixed passes in server order from every local seat, including repeat games", () => {
  for (let count = 2; count <= 13; count++) {
    const players = Array.from({ length: count }, (_, i) => ({
      id: String(i),
    }));
    for (const viewer of players) {
      const seats = seatedPlayers(players, viewer.id);
      const first = seats.indexOf(players[0]);
      const plan = dealPlan(count, first, 1);
      assert.equal(plan.flights.length, 4 * count);
      for (const [step, f] of plan.flights.entries()) {
        assert.equal(seats[f.seat], players[step % count]);
        assert.equal(f.slot, Math.floor(step / count));
        assert.equal(f.endPass, (step + 1) % count === 0);
        if (step) {
          const gap = f.delay - plan.flights[step - 1].delay;
          assert.ok(gap >= 90 && gap <= 140 && gap < plan.travel);
        }
      }
      assert.ok(dealPlan(count, first, 2).end < plan.end);
    }
  }
});

test("the completed table holds for one second before the hand zoom in every game", () => {
  for (let count = 2; count <= 13; count++) {
    for (const game of [1, 2]) {
      const plan = dealPlan(count, 0, game);
      const settled = plan.flights.at(-1)!.delay + plan.duration;
      assert.equal(plan.end - settled, 1000);
      // The original six-second motion budget excludes the new still pause.
      assert.ok(settled + DEAL_CAMERA.duration <= 6000);
      const frames = dealDepthFrames(plan, 2);
      assert.ok(frames.at(-2)!.offset! * plan.end <= settled);
      assert.equal(frames.at(-2)!.transform, frames.at(-1)!.transform);
    }
  }
});

test("a rotated deal resumes without redealing landed slots or shortening the hold", () => {
  const plan = dealPlan(5, 0, 1);
  assert.deepEqual(dealPlayback(plan, 0).flights, plan.flights);
  const elapsed = plan.flights[4].delay + plan.duration;
  const rotated = dealPlayback(plan, elapsed);
  assert.equal(rotated.flights.length, 15);
  assert.equal(rotated.flights[0].slot, 1);
  assert.ok(rotated.flights[0].delay < 0);
  assert.equal(rotated.deckDelay, -elapsed);
  const hold = dealPlayback(plan, plan.end - 730);
  assert.deepEqual(hold.flights, []);
  assert.equal(hold.cameraDelay, 730);
  assert.equal(dealPlayback(plan, plan.end + 140).cameraDelay, -140);
});

test("the pile thins to its actual remaining size and every flight settles at the target", () => {
  for (const [count, stock] of [
    [2, 46],
    [13, 2],
    [13, 56],
    [13, 1],
  ]) {
    const plan = dealPlan(count, 0, 1);
    const frames = dealDepthFrames(plan, stock);
    const levels = frames.map((f) => Number(String(f.transform).slice(7, -1)));
    assert.equal(levels[0], 1);
    assert.equal(levels.at(-1), (stock - 1) / (stock + count * 4 - 1));
    assert.ok(levels.every((x, i) => x >= 0 && (!i || x <= levels[i - 1])));
    assert.ok(frames.every((f, i) => !i || f.offset! > frames[i - 1].offset!));
    for (const [x, y] of [
      [0, 125],
      [210, -88],
      [-340, 44],
    ]) {
      const cards = dealFrames(x, y, 2, plan.travel / plan.duration);
      assert.equal(cards[0].opacity, 0);
      assert.equal(
        cards[0].transform,
        `translate3d(${x}px,${y}px,0) rotate(0deg) scale(2)`,
      );
      assert.equal(
        cards.at(-1)?.transform,
        "translate3d(0px,0px,0) rotate(0deg) scale(1)",
      );
    }
  }
});

test("online and private memory starts show only cosmetic backs on the real table", () => {
  const profile = (id: string) => ({
    id,
    handle: id,
    name: id,
    avatar: "",
    ready: true,
  });
  const room = lobby(profile("a"));
  join(room, profile("b"));
  act(room, "a", { kind: "start" }, 1000);
  const practice = newPractice(
    { ...profile("a"), practiceBots: ["A", "B", "C", "D"] },
    { memory: true, bots: 4, extraDeck: false },
    1000,
  );
  for (const game of [room, practice]) {
    const id = game === room ? "b" : "a";
    const board = view(game, id, 1001, { a: "midnight", b: "eternal-cat" });
    assert.equal(board.phase, "memory");
    assert.equal(board.memoryStart, 0);
    assert.ok(board.players.every((p) => p.cards.every((c) => c === "?")));
    const snap = {
      board,
      room: "test",
      code: "1234",
      version: 1,
      now: 1001,
      received: 1001,
      live: board.players.map((p) => p.id),
    };
    const render = () =>
      renderToStaticMarkup(
        createElement(TableOverview, {
          snap,
          id,
          back: () => {},
          transitioning: false,
          pending: false,
          deal: {},
          actionLabel: "",
        }),
      );
    const html = render();
    assert.ok(html.includes('class="overviewSurface"'));
    assert.ok(html.includes('class="pileDepth"'));
    assert.ok(html.includes('data-back="midnight"'));
    if (game === room) assert.ok(html.includes('data-back="eternal-cat"'));
    assert.equal(
      html.match(/class="overviewSlot"/g)?.length,
      game.players.length * 4,
    );
    assert.equal(html.match(/>You</g)?.length, 1);
    assert.doesNotMatch(
      html,
      /classicFace|faceArtwork|chooseSeat|Your turn|Party 1234/,
    );
    assert.match(html, /Skip dealing/);
    for (const p of board.players) p.cards.fill("KH");
    assert.equal(render(), html);
  }
});

test("repeat games gather and shuffle before every deal, then retain the full one-second hold",()=>{
 for(let count=2;count<=13;count++){
  const first=roundIntroPlan(count,0,1);assert.deepEqual(first.flights,dealPlan(count,0,1).flights);assert.equal(first.shuffle,0);
  const repeat=roundIntroPlan(count,0,2),base=dealPlan(count,0,2);
  assert.equal(repeat.shuffle,RESHUFFLE_MS);assert.equal(repeat.flights.length,count*4);assert.equal(repeat.flights[0].delay,base.flights[0].delay+RESHUFFLE_MS);
  assert.equal(repeat.end-repeat.flights.at(-1)!.delay-repeat.duration,1000);
  const resume=dealPlayback(repeat,RESHUFFLE_MS/2);assert.equal(resume.flights.length,count*4);assert.ok(resume.flights[0].delay>0);
  assert.equal(dealPlayback(repeat,repeat.end-500).cameraDelay,500);
  assert.equal(dealDepthFrames(repeat,1).at(-1)!.transform,"scaleY(0)");
 }
 for(let i=0;i<SHUFFLE_PACKETS;i++){const f=shufflePacketFrames(i,40);assert.equal(f[0].opacity,1);assert.equal(f.at(-1)!.opacity,0);assert.equal(f.at(-1)!.transform,"translate3d(0px,0px,0) rotate(0deg)");}
});


test("shuffle audio is repeat-only, fits the animation and is never replayed after the cue",()=>{
  assert.equal(shuffleSoundDelay(roundIntroPlan(5,0,1).shuffle,0),undefined);
  const duration=roundIntroPlan(5,0,2).shuffle;
  assert.equal(shuffleSoundDelay(duration,0),SHUFFLE_SOUND_MS);
  assert.equal(shuffleSoundDelay(duration,250),260);
  assert.equal(shuffleSoundDelay(duration,510),0);
  assert.equal(shuffleSoundDelay(duration,511),undefined);
  assert.equal(shuffleSoundDelay(duration,duration),undefined);
  assert.ok(SHUFFLE_SOUND_MS+777<=duration);
});
