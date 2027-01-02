import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { act, lobby, join, tick, view, type Room } from "../lib/engine";
import { applyReadyState, wireHeaders } from "../lib/board-wire";
import { GAME_BUILD } from "../lib/game-version";
import { POST } from "../app/api/game/route";
import { Results, winners } from "../app/results";
import { TableOverview, FinalHand } from "../app/table";

const room = "aaaaaaaa-bbbb-4444-8888-aaaaaaaaaaaa";
function game(n = 5) {
  const profile = (i: number) => ({
    id: "11111111-2222-4333-8444-" + String(i).padStart(12, "0"),
    name: "Seat " + i,
    handle: "seat" + i,
    avatar: "",
    ready: true,
  });
  const r = lobby(profile(0));
  r.settings.max = 13;
  for (let i = 1; i < n; i++) join(r, profile(i));
  act(r, r.host, { kind: "start" }, 1);
  for (const p of r.players)
    act(r, p.id, { kind: "remember", slots: [0, 1] }, 1);
  tick(r, 9000);
  r.turn = 0;
  r.clientBuilds = Object.fromEntries(r.players.map((p) => [p.id, GAME_BUILD]));
  return r;
}
function finish(r: Room) {
  r.stock = ["9S"];
  act(r, r.host, { kind: "draw", source: "stock" }, 9100);
  assert.equal(r.phase, "held");
  assert.equal(view(r, r.players[1].id, 9101).held, "?");
  for (const p of view(r, r.host, 9101).players)
    assert.ok(p.cards.every((c) => c === null || c === "?"));
  act(r, r.host, { kind: "discard" }, 9200);
  assert.equal(r.phase, "results");
}
test("last hidden draw stays private through the last move; inspection is read-only, with gaps, penalty slots and tied negative scores", () => {
  const r = game();
  r.players[0].cards = ["X1", null, "QD", null];
  r.players[1].cards = ["X2", null, null, null];
  r.players[2].cards = [null, "4C", "JD", null, "3H", "7D"];
  finish(r);
  const id = r.host,
    b = view(r, id, 9310);
  const snap = {
    room,
    code: "1234",
    board: b,
    live: [id],
    version: 4,
    received: 9300,
    now: 9300,
  };
  const props = {
    snap,
    id,
    back: () => {},
    pending: false,
    transitioning: false,
    actionLabel: "",
  };
  const original = structuredClone(b);
  assert.equal(winners(b, id), "You and Seat 1 win!");
  assert.deepEqual(
    b.outcome.slice(0, 2).map((q) => [q.score, q.place]),
    [
      [-1, 1],
      [-1, 1],
    ],
  );
  const render = (phase: "waiting" | "review") =>
    renderToStaticMarkup(
      createElement(TableOverview, {
        ...props,
        final: {
          phase,
          inspect: phase === "review",
          header: null,
          winner: winners(b, id),
        },
      }),
    );
  assert.doesNotMatch(render("waiting"), /finalFace|seatPoints|Inspect Seat/);
  const table = render("review");
  assert.equal(
    table.match(/class="finalFace"/g)?.length,
    b.players.flatMap((p) => p.cards).filter(Boolean).length,
  );
  assert.equal(table.match(/class="seatPoints"/g)?.length, 5);
  assert.match(table, /Inspect Seat 2/);
  assert.doesNotMatch(table, /chooseSeat|Your turn|Tap a hand/);
  const zoom = renderToStaticMarkup(
    createElement(FinalHand, {
      p: b.players[2],
      score: b.outcome.find((q) => q.id === r.players[2].id)!.score,
    }),
  );
  assert.match(zoom, /data-slot="0"><span class="card empty"/);
  assert.match(zoom, /data-slot="5"><span[^>]*aria-label="7♦"/);
  assert.match(zoom, /24 pts/);
  assert.doesNotMatch(zoom, /<button/);
  for (let i = 0; i < 3; i++) {
    const html = renderToStaticMarkup(
      createElement(Results, {
        b,
        id,
        send: async () => {},
        pending: false,
        test: false,
        inspect: () => {},
      }),
    );
    assert.equal(html.match(/<li /g)?.length, 5);
    assert.match(html, /View table/);
    assert.match(html, /Ready up/);
    assert.match(html, /Set standings/);
    assert.doesNotMatch(html, /Next game|Back to lobby/);
    assert.equal(render("review"), table);
  }
  assert.deepEqual(b, original);
});
test("cleared hands, knock completion and final set never infer a winner or advance past the set", () => {
  const r = game(2);
  r.settings.games = 1;
  r.players[0].cards = [null, "4S", null, null];
  r.pile = ["4D"];
  act(r, r.host, { kind: "match", slots: [1] }, 10000);
  assert.equal(r.outcome[0].zero, true);
  const b = view(r, r.host, 10000);
  assert.equal(winners(b, r.host), "You win!");
  assert.equal(b.outcome[0].score, -2);
  const zoom = renderToStaticMarkup(
    createElement(FinalHand, { p: b.players[0], score: b.outcome[0].score }),
  );
  assert.match(zoom, /All cards cleared/);
  assert.doesNotMatch(zoom, /classicFace/);
  const html = renderToStaticMarkup(
    createElement(Results, {
      b,
      id: r.host,
      send: async () => {},
      pending: false,
      test: true,
      inspect: () => {},
    }),
  );
  assert.doesNotMatch(html, /Ready up|Set standings/);
  assert.match(html, /New test/);
  assert.match(html, /Exit test/);
  assert.throws(() =>
    act(
      r,
      r.host,
      { kind: "roundReady", gameId: r.gameId, ready: true },
      11000,
    ),
  );
  act(r, r.host, { kind: "next" }, 12000);
  assert.equal(r.phase, "lobby");
  const k = game(2);
  for (const p of k.players) p.turns = 5;
  act(k, k.host, { kind: "knock" }, 10001);
  assert.equal(k.phase, "draw");
  act(k, k.players[1].id, { kind: "draw", source: "stock" }, 10002);
  act(k, k.players[1].id, { kind: "discard" }, 10003);
  assert.equal(k.phase, "results");
  assert.ok(k.stock.length);
});
test("votes are individual, survive reconnects, never exclude absent humans and reset every game", () => {
  const r = game();
  finish(r);
  const gameId = r.gameId;
  const vote = (id: string, ready: boolean) =>
    act(r, id, { kind: "roundReady", gameId, ready }, 9500);
  assert.ok(r.players.every((p) => !p.ready));
  for (const p of r.players.slice(1)) vote(p.id, true);
  assert.equal(r.phase, "results");
  assert.throws(() => act(r, r.host, { kind: "next" }, 9200));
  assert.throws(() => vote("intruder", true));
  assert.throws(() =>
    act(r, r.host, { kind: "remove", other: r.players[1].id }, 9200),
  );
  assert.throws(() => act(r, r.players[1].id, { kind: "leave" }, 9200));
  const closed = structuredClone(r);
  act(closed, r.host, { kind: "close" }, 9200);
  assert.equal(closed.phase, "closed");
  vote(r.players[1].id, false);
  vote(r.host, true);
  vote(r.host, true);
  assert.equal(r.game, 1);
  const restored = view(structuredClone(r), r.host, 9510);
  assert.deepEqual(
    restored.players.map((p) => p.ready),
    [true, false, true, true, true],
  );
  const totals = r.players.map((p) => p.total);
  vote(r.players[1].id, true);
  assert.equal(r.game, 2);
  assert.notEqual(r.gameId, gameId);
  assert.equal(r.phase, "memory");
  assert.deepEqual(
    r.players.map((p) => p.total),
    totals,
  );
  assert.ok(r.players.every((p) => !p.ready && p.cards.length === 4));
  assert.throws(() => vote(r.host, true));
  for (const p of r.players)
    act(r, p.id, { kind: "remember", slots: [0, 1] }, 10200);
  tick(r, 18000);
  r.turn = 0;
  finish(r);
  assert.ok(r.players.every((p) => !p.ready));
  assert.throws(() => vote(r.host, true));
  delete r.readyRevision;
  for (const p of r.players) p.ready = true;
  assert.ok(view(r, r.host, 18000).players.every((p) => !p.ready));
  act(r, r.host, { kind: "roundReady", gameId: r.gameId, ready: true }, 18000);
  assert.equal(r.phase, "results");
  assert.equal(r.players.filter((p) => p.ready).length, 1);
});

test("real route rebases simultaneous votes on a versioned room once, returns only flags and rejects delayed/forged votes", async (t) => {
  let body = game(6),
    version = 9,
    starts = 0,
    retries = 0;
  finish(body);
  body.resultVersion = 9;
  const gameId = body.gameId;
  const before = view(body, body.host, 9600);
  const ids = body.players.map((p) => p.id);
  const original = global.fetch;
  const env = { ...process.env };
  t.after(() => {
    global.fetch = original;
    process.env = env;
  });
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "https://example.invalid",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local",
    GAME_CAPABILITY: "local",
  });
  global.fetch = async (_url, init) => {
    const { op, args } = JSON.parse(String(init!.body));
    const actor = new Headers(init!.headers)
      .get("authorization")!
      .split(".")[1];
    if (op === "commit") {
      if (args.version !== version) {
        retries++;
        return Response.json({ retry: true });
      }
      if (body.phase === "results" && args.body.phase === "memory") starts++;
      body = args.body;
      version++;
    } else assert.equal(op, "read");
    return Response.json({
      body,
      version,
      room,
      actor,
      code: "1234",
      live: [actor],
    });
  };
  const send = (
    actor: string,
    extra: Record<string, unknown>,
    headers: Record<string, string> = {},
  ) =>
    POST(
      new Request("https://game.invalid/api/game", {
        method: "POST",
        headers: {
          authorization: "Bearer local." + actor + ".local",
          "content-type": "application/json",
          "x-game-build": GAME_BUILD,
          ...headers,
        },
        body: JSON.stringify({
          kind: "roundReady",
          room,
          version: 9,
          gameId,
          ready: true,
          ...extra,
        }),
      }),
    );
  const sync = await (
    await send(
      ids[0],
      { kind: "sync", ready: undefined, version: 1 },
      wireHeaders(),
    )
  ).json();
  const base = { room, board: before, wireTag: sync.compactBoard.tag };
  const headers = wireHeaders(base);
  assert.equal(headers["X-Game-Result"], gameId);
  for (const args of [
    { version: 8 },
    { gameId: room },
    { other: ids[1] },
    { ready: 1 },
    { room: gameId },
    { version: 12 },
    { kind: "next", ready: undefined },
  ]) {
    assert.equal((await send(ids[0], args)).status, 400);
  }
  assert.equal((await send(room, {})).status, 400);
  const delta = await (await send(ids[0], {}, headers)).json();
  assert.ok(delta.readyState && !delta.board && !delta.compactBoard);
  const rehydrated = applyReadyState(base, room, delta.readyState);
  assert.equal(rehydrated.players[0].ready, true);
  assert.equal(rehydrated.outcome, before.outcome);
  assert.throws(() => applyReadyState(base, "another", delta.readyState));
  assert.equal((await send(ids[0], {})).status, 200);
  assert.equal(version, 10);
  assert.equal((await send(ids[0], { version, ready: false })).status, 200);
  assert.equal((await send(ids[0], {})).status, 400);
  const responses = await Promise.all(
    ids.map((id) => send(id, { version }, headers)),
  );
  assert.deepEqual(
    responses.map((x) => x.status),
    ids.map(() => 200),
  );
  assert.ok(retries > 0);
  assert.equal(starts, 1);
  assert.equal(body.game, 2);
  assert.equal((await send(ids[0], { version })).status, 400);
  assert.equal(starts, 1);
  assert.equal(body.phase, "memory");
});
