import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Table } from "../app/table";
import { act, join, lobby, tick, view, type Room } from "../lib/engine";

function start() {
  const player = (id: string) => ({ id, name: id, handle: id, avatar: "", ready: true });
  const room = lobby(player("a"));
  join(room, player("b"));
  act(room, "a", { kind: "start" }, 1000);
  for (const p of room.players) {
    act(room, p.id, { kind: "remember", slots: [0, 1] }, 1000);
  }
  tick(room, 6000);
  room.turn = 0;
  return room;
}

function render(room: Room, id = "a", pending = false) {
  const snap = {
    room: "test", code: "1234", version: 1, board: view(room, id, 6000),
    live: ["a", "b"], now: 6000, received: Date.now(),
  };
  return renderToStaticMarkup(createElement(Table, {
    snap, id, pending, send: async () => {}, notify: () => {},
  }));
}

test("only the current player's first available draw gets the tap prompt", () => {
  const room = start();
  assert.match(render(room), /class="tapDeck"/);
  assert.doesNotMatch(render(room, "a", true), /tapDeck/);
  assert.doesNotMatch(render(room, "b"), /tapDeck/);
  room.stock.push("KH");
  act(room, "a", { kind: "draw", source: "stock" }, 6001);
  assert.doesNotMatch(render(room), /tapDeck/);
  act(room, "a", { kind: "power" }, 6002);
  assert.doesNotMatch(render(room), /tapDeck/);
  for (const id of ["a", "b"]) {
    if (id === "b") assert.match(render(room, id), /class="tapDeck"/);
    act(room, id, { kind: "draw", source: "stock" }, 6003);
    act(room, id, { kind: "discard" }, 6004);
  }
  assert.equal(room.players[0].turns, 1);
  assert.doesNotMatch(render(room), /tapDeck/);
});

test("personal stats are separate from the labeled draw piles", () => {
  const html = render(start());
  assert.doesNotMatch(html, /rivalStrip|rivalChip/);
  assert.match(html, /class="handStats".*0 turns · 0 pts/);
  assert.match(html, /data-card-anchor="stock"[^>]*><span>Deck · 46<\/span>.*class="card hiddenCard"/);
  assert.match(html, /data-card-anchor="pile"[^>]*><span>Main pile<\/span><span class="card empty"/);
});
