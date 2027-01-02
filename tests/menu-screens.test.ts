import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("menu destinations share a scoped layout while My Profile and Settings retain theirs",()=>{
 const page=readFileSync("app/page.tsx","utf8");
 const css=readFileSync("app/menu-screens.css","utf8");
 assert.match(page,/const menuSubpage = \["Global leaderboard","Achievements","Game history","Friends","Collection","How to play","Player profile"\]/);
 assert.ok(page.includes('page==="My profile"||page==="Settings"?"showMyProfile"'));
 assert.ok(page.includes('!testing && !tutoring && !menuSubpage'));
 assert.ok(page.includes('menuSubpage?" menuDetail":""'));
 assert.match(css,/main\.menuSubpage \{/);
 assert.match(css,/\.menuSubpage :is\(\.menuDetail \.heading,\.rankingHeader,\.recordHeader,\.collectionHeading\) h2/);
 assert.match(css,/font: 700 clamp\(23px,3\.5cqh,28px\)\/1\.12 Georgia,serif/);
 assert.ok(!css.includes(".myProfile"));
});
test("achievements use four items per standalone page without changing public profile paging",()=>{
 const source=readFileSync("app/player-card.tsx","utf8");
 assert.ok(source.includes("perPage={onlyBadges ? 4 : 2}"));
});
