import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {GuideContent,QuickGuide,guideTopics} from "../app/quick-guide";
import {readFileSync} from "node:fs";
const render=(topic:(typeof guideTopics)[number])=>renderToStaticMarkup(createElement(GuideContent,{topic}));
test("four accessible rule topics and optional tutorial replace the six-page text guide",()=>{
 const html=renderToStaticMarkup(createElement(QuickGuide,{tutorial:()=>{}}));
 assert.equal((html.match(/aria-pressed=/g)||[]).length,4);
 assert.match(html,/Try the interactive tutorial/);
 assert.match(html,/Remember two/);
 assert.doesNotMatch(html,/Wrong match\?|Four special cards|class="pager"/);
 assert.doesNotMatch(renderToStaticMarkup(createElement(QuickGuide,{})),/Try the interactive tutorial/);
});
test("basics and matching preserve hidden draws, replacement only, rank matching and penalty rules",()=>{
 const basics=render("Basics"),matching=render("Matching");
 assert.match(basics,/5 or 10 seconds/);
 assert.match(basics,/only to replace one of your own/);
 assert.match(basics,/Replacing ends your turn/);
 assert.match(matching,/Before drawing/);
 assert.match(matching,/After drawing/);
 assert.match(matching,/two hidden penalty cards/);
 assert.match(matching,/Refill failed slots first/);
 assert.match(matching,/No powers activate/);
});
test("all four powers and scoring exceptions remain in the reference",()=>{
 const powers=render("Powers"),scoring=render("Scoring");
 for(const text of ["Peek at one of your own cards","Peek at one opponent’s card","Blindly swap","Draw again","must draw again","No powers from matches"])assert.ok(powers.includes(text),text);
 for(const text of ["−2 points","Red Queen","Joker","black Q","Ties share a place","usually five","one last turn","failed knockers","No extra set punishment"])assert.ok(scoring.includes(text),text);
 assert.match(scoring,/<dd>-1<\/dd>/);
 assert.match(scoring,/<dd>0<\/dd>/);
});
test("only How to play swaps to the new local component; tutorial entry restrictions remain",()=>{
 const page=readFileSync("app/page.tsx","utf8");
 assert.match(page,/page === "How to play" \? \(\s*panel\(<QuickGuide tutorial=\{me&&membershipKnown&&!snap&&!activeRoom/);
 assert.doesNotMatch(page,/function Guide\(\)/);
 const source=readFileSync("app/quick-guide.tsx","utf8");
 assert.doesNotMatch(source,/fetch\(|supabase|<img|https?:/i);
});

 test("guide reuses actual card faces, backs and a valid Joker with native proportions",()=>{
 const scoring=render("Scoring"),basics=render("Basics"),matching=render("Matching"),powers=render("Powers");
 assert.match(scoring,/class="card shown classicFace jokerFace"/);
 assert.match(scoring,/matrix\(0\.893773/);
 assert.match(scoring,/aria-label="Joker, minus one point"/);
 for(const html of [scoring,basics,matching,powers])assert.match(html,/class="faceArtwork"/);
 assert.match(basics,/class="card hiddenCard"/);
 assert.doesNotMatch(scoring,/class="guideMiniCard"[^>]*><span>Joker<\/span>/);
 const source=readFileSync("app/quick-guide.tsx","utf8");
 assert.match(source,/import \{Card\} from "\.\/table"/);
 assert.match(source,/<Card c=\{card\}\/>/);
 assert.match(source,/\["X1","Joker"\]/);
 const css=readFileSync("app/quick-guide.css","utf8");
 assert.match(css,/font-size:var\(--guide-card-width\);width:1em;height:1\.4em/);
 assert.doesNotMatch(css,/\.jokerCorner/);
 });
