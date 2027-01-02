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
 assert.match(css,/:root\[data-theme\]:not\(\[data-theme="emerald"\]\)\s*\{\s*--ui-surface: color-mix\(in srgb, var\(--felt-dark\)/);
 for(const selector of [".menu .links.featuredMenu button",".menu .links.featuredMenu .featureTile",".powerHand",".swapStage"])assert.ok(css.includes(':root[data-theme]:not([data-theme="emerald"]) '+selector));
});
test("native chrome and the portrait felt begin with exactly the same theme colour",()=>{
 assert.doesNotMatch(css,/:root:not\(\[data-theme="emerald"\]\)\[data-theme\] \.decor/);
 assert.match(css,/:root\[data-theme\]:not\(\[data-theme="emerald"\]\) \.decor \{\s*background:\s*linear-gradient\(to bottom,var\(--felt-mid\)/);
 assert.match(page,/useLayoutEffect\(\(\)=>\{\s*const root=document.documentElement;\s*root.dataset.back=cosmetics.back;\s*root.dataset.theme=cosmetics.theme;/);
 assert.match(page,/getPropertyValue\("--felt-mid"\)/);
 assert.match(page,/querySelectorAll\('meta\[name="theme-color"\]'\)/);
});
test("opponent focus retains the full table rail, animates only the hand and disables background interactions",()=>{
 assert.doesNotMatch(css,/\.tableSeats\.zoomed\s*\{[^}]*transform/);
 assert.match(css,/\.tableSeats\.zoomed > \.overviewSurface \{ opacity: \.62; \}/);
 assert.match(css,/\.tableSeats\.zoomed > \.overviewSeat \{ opacity: \.32; \}/);
 assert.match(table,/className=\{"tableSeats" \+ \(focused && !returning \? " zoomed" : ""\)\} inert=\{!!focused\}/);
 assert.match(css,/\.handZoom \{\s*position: absolute; inset: 8% 9%; font-size: min\(84cqh, 54cqw\)/);
 assert.match(css,/\.handZoom,\.handZoom\.zoomBack \{animation:none;\}/);
});
