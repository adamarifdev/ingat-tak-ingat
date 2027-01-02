import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Settings, installHelp } from "../app/settings";
import { GAME_BUILD } from "../lib/game-version";

const noop = () => {};
function render(token?: string, verified?: boolean) {
  return renderToStaticMarkup(
    createElement(Settings, {
      token,
      verified,
      sound: true,
      buzz: false,
      toggleSound: noop,
      toggleBuzz: noop,
      onStatus: noop,
      logout: noop,
      back: noop,
    }),
  );
}

test("Settings shows two accessible preference switches and the current local build without mounting recovery", () => {
  const html = render("private-session");
  assert.equal(html.match(/role="switch"/g)?.length, 2);
  assert.match(html, /aria-checked="true"[^>]*>.*Sound effects/);
  assert.match(html, /aria-checked="false"[^>]*>.*Vibration/);
  assert.ok(html.includes(GAME_BUILD.slice(0, 8)));
  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(html, /internet connection/);
  assert.doesNotMatch(
    html,
    /private-session|recoveryForm|name="password"|How to play/,
  );
});

test("account actions require a session and status stays unknown until recovery has actually loaded", () => {
  assert.doesNotMatch(render(), /Account|Sign out|Recovery email/);
  const unknown = render("session");
  assert.match(unknown, /Recovery email/);
  assert.match(unknown, /Sign out/);
  assert.doesNotMatch(unknown, /Verified|Not set/);
  assert.match(render("session", true), /Verified/);
  assert.match(render("session", false), /Not set/);
});

test("installation guidance distinguishes mobile browsers, desktop Safari and desktop-mode iPads", () => {
  for (const agent of ["iPhone", "iPad", "Macintosh Safari"])
    assert.match(installHelp(agent, 5), /Add to Home Screen/);
  assert.match(
    installHelp("Android SamsungBrowser Chrome", 5),
    /Samsung Internet/,
  );
  assert.match(installHelp("Android Chrome", 5), /Install app/);
  assert.match(installHelp("Macintosh Safari", 0), /Dock/);
  assert.match(installHelp("Macintosh Chrome Safari", 0), /address bar/);
  assert.match(installHelp("Windows Chrome", 0), /address bar/);
});
