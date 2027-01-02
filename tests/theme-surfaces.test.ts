import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {tableThemes} from "../lib/cosmetics";
const css=readFileSync("app/style.css","utf8");
const materials=readFileSync("app/materials.css","utf8");
const page=readFileSync("app/page.tsx","utf8");
const table=readFileSync("app/table.tsx","utf8");
test("all equipped themes have felt tokens and alternate UI surfaces derive from them",()=>{
 for(const {id} of tableThemes)assert.ok((css+materials).includes('[data-theme="'+id+'"]'),id);
 // The default :root rule must not override the equipped Velvet Room palette.
 assert.ok(css.lastIndexOf('[data-theme="plum"]{--felt-light:') > css.indexOf('--felt-light:#315c45'));
 assert.match(css,/:root\[data-theme\]:not\(\[data-theme="emerald"\]\)\s*\{\s*--ui-surface: color-mix\(in srgb, var\(--felt-dark\)/);
 const home=readFileSync("app/home.css","utf8");
 assert.match(home,/\.homeBrowse nav button\s*\{[^}]*background: color-mix\(in srgb, var\(--felt-dark\) \d+%, transparent\)/);
 for(const selector of [".powerHand",".swapStage"])assert.ok(css.includes(':root[data-theme]:not([data-theme="emerald"]) '+selector));
});
test("native chrome and the portrait felt begin with exactly the same theme colour",()=>{
 assert.doesNotMatch(css,/:root:not\(\[data-theme="emerald"\]\)\[data-theme\] \.decor/);
 assert.match(css,/:root\[data-theme\]:not\(\[data-theme="emerald"\]\) \.decor \{\s*background:\s*linear-gradient\(to bottom,var\(--felt-mid\)/);
 assert.match(page,/useLayoutEffect\(\(\)=>\{\s*const root=document.documentElement;\s*root.dataset.back=cosmetics.back;\s*root.dataset.theme=cosmetics.theme;/);
 assert.match(page,/getPropertyValue\("--felt-mid"\)/);
 assert.match(page,/querySelectorAll\('meta\[name="theme-color"\]'\)/);
});
test("opponent focus retains the full table rail, animates only the hand and disables background interactions",()=>{
 assert.match(css,/\.tableSeats\.zoomed \{transform:translate\(var\(--focus-x\),var\(--focus-y\)\) scale\(var\(--focus-scale\)\);\}/);
 assert.match(css,/\.tableSeats\.zoomed > \.overviewSurface \{ opacity: \.92; \}/);
 assert.match(css,/\.tableSeats\.zoomed > \.overviewSeat, \.tableSeats\.zoomed \.overviewCenter \{ opacity: \.08; \}/);
 assert.match(table,/className=\{"tableSeats" \+ \(focused && !returning \? " zoomed" : ""\)\} inert=\{!!focused\}/);
 assert.match(css,/\.handZoom \{\s*position: absolute; inset: 11% 8%; font-size: min\(75cqh, 48cqw\)/);
 assert.match(css,/\.handZoom,\.handZoom\.zoomBack \{animation:none;\}/);
});

import {overviewLayout,seatFocusCamera} from "../lib/table-overview";
test("camera pan retains all four rail extremities for every supported seat",()=>{
 for(let n=2;n<=13;n++)for(const seat of overviewLayout(n).seats){
  const c=seatFocusCamera(seat);
  assert.ok(Math.abs(c.x)+c.scale*50<=49.00001);
  assert.ok(Math.abs(c.y)+c.scale*50<=49.00001);
  if(seat.x)assert.ok(c.x*seat.x<0);
  if(seat.y)assert.ok(c.y*seat.y<0);
 }
 assert.match(css,/\.handZoom \.powerHand \{\s*background:transparent; border:0; border-radius:0; box-shadow:none;/);
});
test("equipping a theme replaces the native sampling edge outside main and repaints body",()=>{
 assert.match(page,/<div key=\{cosmetics.theme\} id="nativeStatusEdge" className="statusEdge" aria-hidden="true" \/>\s*<main/);
 assert.match(page,/document\.body\.style\.backgroundColor=color/);
 assert.match(page,/if\(edge\)edge\.style\.backgroundColor=color/);
 assert.match(css,/height:max\(18px,env\(safe-area-inset-top\)\)/);
});
test("only the signed-in home header hides the in-app brand icon",()=>{
 assert.match(page,/const homeHeader=!page&&!room&&!!displayMe\?\.handle;/);
 assert.match(page,/\{!homeHeader&&<img src="\/icon.svg"/);
});

test("Collection stays transparent across equipped themes, including heading and active filters",()=>{
 const menus=readFileSync("app/menu-screens.css","utf8");
 assert.doesNotMatch(css,/\.collection:not\(\.menuDetail\)/);
 assert.doesNotMatch(css,/:root\[data-theme\][^{\n]*\.collectionHeading/);
 assert.doesNotMatch(css,/:root\[data-theme\][^{\n]*\.collectionTools/);
 assert.match(menus,/\.menuSubpage :is\(\.menuDetail\.panel,\.rankingScreen,\.recordScreen,\.collection\) \{[^}]*background: transparent;/);
 assert.match(menus,/\.menuSubpage :is\(\.menuDetail \.heading,\.rankingHeader,\.recordHeader,\.collectionHeading\) \{[^}]*background: transparent;/);
 assert.match(menus,/\.menuSubpage \.inspect \{background:transparent;/);
 assert.match(menus,/\.menuSubpage \.collectionTools button\[aria-pressed="true"\] \{background:#d8e6d115;/);
 assert.match(css,/:root\[data-theme\]:not\(\[data-theme="emerald"\]\) \.itemState:not\(:empty\) \{\s*background-color: var\(--ui-surface/);
});
