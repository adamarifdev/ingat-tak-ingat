import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MyProfile, ProfileStatistics } from "../app/my-profile";

const me = { id: "a", handle: "adam", name: "Adam", avatar: "", ready: true };
const idle = () => {};
function render(props: Partial<ComponentProps<typeof MyProfile>> = {}) {
  return renderToStaticMarkup(
    createElement(MyProfile, {
      me,
      initialName: me.name,
      token: "private-token",
      email: "internal@players.ingat.invalid",
      pending: false,
      saved: false,
      working: false,
      preview: false,
      loadStats: idle,
      exit: idle,
      photo: idle,
      view: idle,
      save: idle,
      passwordInput: null,
      changePassword: idle,
      logout: idle,
      ...props,
    }),
  );
}

test("profile has two linked tabs, a single portrait and no pagination or internal identifiers", () => {
  const html = render();
  assert.equal(html.match(/role="tab"/g)?.length, 2);
  assert.equal(html.match(/role="tabpanel"/g)?.length, 2);
  for (const name of ["Profile", "Account"]) {
    assert.ok(html.includes('aria-controls="panel-' + name + '"'));
    assert.ok(html.includes('aria-labelledby="tab-' + name + '"'));
  }
  for (const text of [
    "Edit profile picture",
    "View public profile",
    "Save profile",
    "Player statistics",
    "Change password",
    "Recovery email",
    "Sign out",
  ])
    assert.ok(html.includes(text), text);
  assert.equal(html.match(/class="avatar"/g)?.length, 1);
  assert.doesNotMatch(
    html,
    /players\.ingat\.invalid|private-token|Previous page|Next page|name="password"/,
  );
  assert.match(render({ email: "a@example.org" }), /a@example.org/);
});

test("permanent login and trimmed display name keep save disabled until an actual edit", () => {
  for (const initialName of ["Adam", " Adam ", "   ", ""]) {
    const html = render({ initialName });
    assert.match(html, /<input[^>]*readOnly=""[^>]*name="handle"/i);
    assert.match(html, /<button[^>]*disabled=""[^>]*>Save profile/);
  }
  assert.match(
    render({ initialName: "Different" }),
    /<button aria-live="polite" class="btn">Save profile/,
  );
  assert.match(
    render({ initialName: "Different", pending: true }),
    /<button[^>]*disabled=""[^>]*>Save profile/,
  );
  assert.match(render({ saved: true }), /Profile saved\./);
});

test("private testers keep preview and do not acquire online statistics or unavailable editor actions", () => {
  const html = render({
    preview: true,
    loadStats: undefined,
    photo: undefined,
  });
  assert.match(html, /Preview my profile/);
  assert.doesNotMatch(html, /Player statistics|Edit profile picture/);
});

test("all eighteen statistics retain percentages and unplayed score semantics", () => {
  const html = renderToStaticMarkup(
    createElement(ProfileStatistics, {
      stats: {
        winRate: 50,
        knockRate: 25,
        setRate: 100,
        matchRate: 66.7,
        lowest: -1,
        average: 0,
      },
    }),
  );
  assert.equal(html.match(/<dt>/g)?.length, 18);
  for (const v of ["50%", "25%", "100%", "66.7%", "-1", "0"])
    assert.ok(html.includes("<dd>" + v + "</dd>"));
  const empty = renderToStaticMarkup(
    createElement(ProfileStatistics, { stats: null }),
  );
  assert.equal(empty.match(/<dd>—<\/dd>/g)?.length, 2);
  assert.equal(empty.match(/<dd>0%<\/dd>/g)?.length, 4);
});
