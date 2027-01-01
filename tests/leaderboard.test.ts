import {test} from "node:test";
import assert from "node:assert/strict";
import {rankPlayers,podiumEntries,rankingScore,type RankedPlayer} from "../lib/leaderboard";
import {Leaderboard} from "../app/leaderboard";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
const player=(handle:string,wins:number|null,games:number|null=3,average:number|null=10):RankedPlayer=>({id:handle,handle,name:handle,avatar:"",wins,games,average});
const list=[player("winner",4),player("second",2),player("alsosecond",2),player("zero",0),player("new",null,null,null),player("test",99),player("test2",100)];
test("leaderboard ranks tied scores equally, filters both private accounts and avoids fake medals",()=>{
 const ranked=rankPlayers(list,"wins");assert.deepEqual(ranked.map(e=>[e.player.handle,e.rank]),[["winner",1],["alsosecond",2],["second",2],["zero",4],["new",null]]);
 assert.deepEqual(podiumEntries(ranked).map(e=>e.rank),[1,2,2]);
 assert.equal(podiumEntries(rankPlayers([player("zero",0),player("new",null,null)],"wins")).length,0);
 assert.equal(rankingScore(ranked.at(-1)!,"wins"),"—");
});
test("average ranks lower scores first, including negative totals; unplayed players are unranked",()=>{
 const ranked=rankPlayers([player("one",1,1,-2),player("two",1,1,0),player("new",null,null,null)],"average");
 assert.deepEqual(ranked.map(e=>e.rank),[1,2,null]);assert.equal(podiumEntries(ranked).length,2);
});
test("premium board renders avatars, top ranks, personal rank, pagination and empty state",()=>{
 const render=(players:RankedPlayer[])=>renderToStaticMarkup(createElement(Leaderboard,{players,user:"zero",category:"wins",onCategory:()=>{},back:()=>{},view:()=>{},refresh:()=>{},loading:false}));
 const html=render([...list,...Array.from({length:9},(_,i)=>player("extra"+i,0))]);
 assert.match(html,/Leading players/);assert.match(html,/Your rank/);assert.match(html,/Next page/);assert.match(html,/@winner/);
 assert.doesNotMatch(html,/@test2?\b/);
 assert.match(render([]),/No public players yet/);
});
