import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { HomeMenu, HomeProfile } from "../app/home";
import { Settings } from "../app/settings";
import { playerTitles } from "../lib/cosmetics";

const noop = () => {};
const menu = (props: Partial<ComponentProps<typeof HomeMenu>> = {}) =>
  renderToStaticMarkup(createElement(HomeMenu, {
    mode: "regular", pending: false, restarting: false, waiting: false,
    notifications: 0, open: noop, create: noop, ...props,
  }));

test("home keeps the party actions above six ordered destinations and Settings below", () => {
  const html = menu();
  const [before, nav, after] = html.split(/<nav[^>]*>|<\/nav>/);
  assert.match(before, /Create party.*Join party/);
  assert.doesNotMatch(html, /Private Test|My profile|Sign out|Climb the rankings|Collect your badges/);
  assert.deepEqual([...nav.matchAll(/<span>([^<]+)<\/span>/g)].map(m => m[1]), [
    "Leaderboard", "Achievements", "Friends", "Game history", "Collection", "How to play",
  ]);
  assert.match(after, /Settings/);
  assert.doesNotMatch(html, /homeUnread/);
  const requests = menu({notifications: 104});
  assert.match(requests, /Friends, 104 new requests or invitations/);
  assert.match(requests, />99\+<\/span>/);
  assert.match(menu({waiting: true}), /inert="" aria-busy="true"/);
});

test("one profile button includes the avatar, full handle and equipped title with its rarity", () => {
  const player = { id: "p", handle: "abcdefghijklmnopqrst", name: "Player", avatar: "", ready: false };
  for (const item of playerTitles) {
    const html = renderToStaticMarkup(createElement(HomeProfile, { player, title: item.id, open: noop }));
    assert.equal(html.match(/<button/g)?.length, 1);
    assert.ok(html.includes(`aria-label="My profile, @${player.handle}, ${item.name}"`));
    assert.ok(html.includes(`data-rarity="${item.rarity}"`));
    assert.ok(html.indexOf('class="avatar"') > 0);
    assert.match(html, /<strong>@abcdefghijklmnopqrst<\/strong>.*class="titleMark compact"/);
  }
});

test("only authorized practice modes show Private Test and only unranked testers keep party actions", () => {
  const unranked = menu({mode: "unranked"});
  const privateOnly = menu({mode: "private"});
  assert.match(unranked, /Private Test.*Create party.*Join party/);
  assert.match(privateOnly, /Private Test/);
  assert.doesNotMatch(privateOnly, /Create party|Join party/);
  for (const html of [unranked, privateOnly]) {
    assert.doesNotMatch(html, /Friends|Game history/);
    assert.match(html, /Leaderboard.*Achievements.*Collection.*How to play.*Settings/);
  }
  assert.match(menu({mode: "private", restarting: true}), /homePractice" disabled/);
  const page = readFileSync("app/page.tsx", "utf8");
  assert.match(page, /mode=\{!bots \? "regular" : onlineTest \? "unranked" : "private"\}/);
  assert.match(page, /const onlineTest = !!bots && me\?\.handle === "test"/);
});

test("Settings continues to offer sign out", () => {
  const html = renderToStaticMarkup(createElement(Settings, {
    token: "local-session", back: noop, onStatus: noop, sound: true, buzz: true,
    toggleSound: noop, toggleBuzz: noop, logout: noop,
  }));
  assert.match(html, /Sign out/);
});
