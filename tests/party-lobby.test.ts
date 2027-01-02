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
  assert.match(html, /Page 3 of 3/);
});

test("swipe dots follow the party limit, even when only the host is present", () => {
  const r = room();
  for (let max = 2; max <= 13; max++) {
    act(
      r,
      r.host,
      { kind: "settings", settings: { ...r.settings, max } },
      1000 + max,
    );
    const html = render(r);
    assert.doesNotMatch(html, /Previous players|Next players|Cosmetic pages/);
    if (max <= 6) assert.doesNotMatch(html, /Player pages|shelfDots/);
    else {
      const count = max <= 12 ? 2 : 3;
      assert.match(html, /aria-label="Player pages"/);
      assert.equal(html.match(/aria-label="Page \d of \d"/g)?.length, count);
      assert.match(html, /aria-label="Page 1 of [23]" aria-current="page"/);
      assert.match(html, /class="shelfGrid" inert/);
    }
    // The shared pager mounts only the current and adjacent pages.
    assert.equal(
      html.match(/class="partyVacant"/g)?.length,
      Math.min(max, 12) - 1,
    );
  }
});

test("joins and departures do not change the page count or hide open seats", () => {
  const r = room();
  r.settings.max = 7;
  for (let i = 2; i <= 7; i++) join(r, player("Guest" + i));
  assert.match(render(r), /Guest7/);
  act(r, r.host, { kind: "remove", other: "Guest7" }, 2000);
  const html = render(r);
  assert.match(html, /Page 2 of 2/);
  assert.equal(html.match(/class="partyVacant"/g)?.length, 1);
  act(
    r,
    r.host,
    { kind: "settings", settings: { ...r.settings, max: 6 } },
    3000,
  );
  assert.doesNotMatch(render(r), /Player pages|shelfDots/);
});

test("bot seats are visibly labelled and count as ready, without a human account",()=>{
 const r=room();act(r,r.host,{kind:"addBot",difficulty:"Hard",name:"Faris"},0);
 const html=render(r,r.host,[r.host]);assert.match(html,/Unranked/);assert.match(html,/Bot · Hard/);assert.match(html,/Start game/);
});
