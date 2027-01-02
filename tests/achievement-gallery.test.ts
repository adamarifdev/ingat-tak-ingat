import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {readFileSync} from "node:fs";
import {AchievementGallery,AchievementDetailContent} from "../app/achievement-gallery";
import {achievements} from "../lib/achievements";
const idle=()=>{};
function render(earned:string[]|undefined,pending=false){
 return renderToStaticMarkup(createElement(AchievementGallery,{earned,pending,back:idle,refresh:idle}));
}
test("standalone trophy gallery shows the eight original medals without scrolling or duplicated identity",()=>{
 const html=render([]);
 assert.equal((html.match(/class="achievementMedalTile"/g)||[]).length,8);
 assert.equal((html.match(/data-unlocked="false"/g)||[]).length,8);
 assert.equal((html.match(/aria-haspopup="dialog"/g)||[]).length,8);
 assert.match(html,/0 of 21/);
 assert.match(html,/aria-valuenow="0"/);
 for(const item of achievements.slice(0,8))assert.ok(html.includes(item.name));
 assert.doesNotMatch(html,/playerCardHero|Rookie|class="pager"|achievementLine/);
});
test("progress only counts known unlocked medals, including mixed and completed galleries",()=>{
 const html=render(["first_win","first_win","unknown","veteran"]);
 assert.match(html,/2 of 21/);
 assert.match(html,/aria-valuenow="2"/);
 assert.equal((html.match(/data-unlocked="true"/g)||[]).length,2);
 assert.match(html,/aria-label="First Victory, unlocked"/);
 assert.match(html,/aria-label="Ghost Hand, locked"/);
 assert.match(render(achievements.map(a=>a.id)),/21 of 21/);
});
test("loading and failed fetch never masquerade as zero achievements",()=>{
 assert.match(render(undefined,true),/Loading achievements/);
 assert.match(render(undefined),/Retry/);
 assert.doesNotMatch(render(undefined),/0 of 21|achievementMedalTile/);
});
test("every detail uses original descriptions and exposes the correct status",()=>{
 for(const item of achievements)for(const unlocked of [true,false]){
   const html=renderToStaticMarkup(createElement(AchievementDetailContent,{item,unlocked,close:idle}));
   assert.ok(html.includes(item.name));
   assert.ok(html.includes(item.description));
   assert.match(html,unlocked?/> Unlocked</:/> Locked</);
   assert.match(html,/aria-label="Close achievement"/);
 }
});
test("gallery uses responsive grids and the original public profile remains separate",()=>{
 const css=readFileSync("app/achievement-gallery.css","utf8");
 const page=readFileSync("app/page.tsx","utf8");
 assert.match(css,/grid-template-columns: repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/grid-template-rows: repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(css,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(page,/page === "Achievements" \? \(\s*<AchievementGallery/);
 assert.match(page,/page === "Player profile" \? \(\s*panel\(profileCard\?\.handle===profileHandle \? <PlayerProfile/);
});
