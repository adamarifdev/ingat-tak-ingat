import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PartyLobby } from "../app/party-lobby";
import { act, join, lobby, view } from "../lib/engine";
import { defaults } from "../lib/cards";
const player = (id: string) => ({
  id,
  name: id,
  handle: id,
  ready: false,
  avatar: "",
});
const room = () => lobby(player("Adam"));
function render(
  r: ReturnType<typeof room>,
  id = "Adam",
  live = r.players.map((p) => p.id),
) {
  return renderToStaticMarkup(
    createElement(PartyLobby, {
      id,
      pending: false,
      send: async () => {},
      notify: () => {},
      inviteFriends: () => {},
      snap: {
        room: "example",
        board: view(r, id, 1000),
        version: 1,
        code: "0707",
        live,
        received: 1000,
        now: 1000,
      },
    }),
  );
}
test("a new party keeps leading zeroes, shows open seats and makes invitations the first action", () => {
  const html = render(room());
  assert.match(html, /Copy party code 0707/);
  assert.equal(html.match(/class="partyVacant"/g)?.length, 5);
  assert.match(html, /Invite friends/);
  assert.match(html, /Edit table rules/);
  assert.match(html, /5 games/);
  assert.match(html, /5 turns each/);
  assert.doesNotMatch(html, /to memorize| · |Start game/);
});
test("lobby actions and status follow the same readiness as the engine", () => {
  const r = room();
  join(r, player("Maya"));
  assert.match(render(r).replace(/<[^>]+>/g, ""), /Waiting for Maya/);
  const guest = render(r, "Maya");
  assert.match(guest, /I’m ready/);
  assert.match(guest, /View table rules/);
  assert.doesNotMatch(guest, /Close party|Edit table rules/);
  act(r, "Maya", { kind: "ready" }, 1100);
  assert.match(render(r), /Start game/);
  assert.match(render(r, "Maya"), /Cancel ready/);
  assert.match(render(r, "Adam", ["Adam"]), /Offline/);
});
test("new punishments pass host settings validation and existing custom lists survive rule changes", () => {
  const r = room();
  assert.equal(r.settings.dares[0], "Stand for the whole next set");
  act(r, "Adam", { kind: "settings", settings: defaults }, 1000);
  act(
    r,
    "Adam",
    {
      kind: "settings",
      settings: { ...r.settings, dares: ["Make tea next set"] },
    },
    1010,
  );
  act(
    r,
    "Adam",
    {
      kind: "settings",
      settings: { ...r.settings, games: 1, minimum: 0, max: 13 },
    },
    1020,
  );
  assert.deepEqual(r.settings.dares, ["Make tea next set"]);
  assert.equal(room().settings.dares.length, 4);
  const html = render(r);
  assert.match(html, /1 game</);
  assert.match(html, /Anytime/);
  assert.match(html, /Next players/);
});
