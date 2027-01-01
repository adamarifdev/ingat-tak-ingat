import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {GameHistory} from "../app/game-history";
import {placement,historyDate,historyPage,type Past} from "../lib/game-history";
const game:Past={game:"g1",ended:"2026-12-31T12:00:00Z",place:2,n:1,total:8,score:8,punished:false,dare:"",last_game:false,set_place:0};
test("history format preserves placements, local date and all score values",()=>{
 assert.deepEqual([1,2,3,4,11,12,13,21].map(placement),["1st","2nd","3rd","4th","11th","12th","13th","21st"]);
 assert.match(historyDate(game.ended),/Dec 2026|Jan 2027/);
 assert.equal(historyDate("bad"),"Date unavailable");
 const render=(games:Past[],pending=false)=>renderToStaticMarkup(createElement(GameHistory,{games,pending,hasMore:false,back:()=>{},refresh:()=>{},loadMore:()=>{}}));
 const html=render([game]);
 assert.match(html,/2nd place/);assert.match(html,/Set total <b>8/);assert.match(html,/>8<\/strong>/);assert.match(html,/Game 1/);
 const result=render([{...game,place:1,score:-2,total:0,last_game:true,set_place:2,punished:true,dare:"Stand for the next set"}]);
 assert.match(result,/Victory/);assert.match(result,/>-2<\/strong>/);assert.match(result,/Set: 2nd/);assert.match(result,/Stand for the next set/);
 assert.match(render([]),/No games yet/);assert.match(render([],true),/Loading games/);
});
test("history pages stay bounded and preserve server order",()=>{
 const games=Array.from({length:8},(_,i)=>({...game,game:"g"+i}));
 assert.deepEqual(historyPage(games,0).visible.map(g=>g.game),["g0","g1","g2"]);
 assert.deepEqual(historyPage(games,99).visible.map(g=>g.game),["g6","g7"]);
 assert.equal(historyPage([],1).count,1);
 const html=renderToStaticMarkup(createElement(GameHistory,{games,pending:false,hasMore:false,back:()=>{},refresh:()=>{},loadMore:()=>{}}));
 assert.match(html,/Next history page/);assert.equal((html.match(/class="recordEntry"/g)||[]).length,3);
});
