import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CameraSwitch, Table, OverviewSeat, PowerHand, StockCard, TableOverview, PileStack } from "../app/table";
import { rankedPlayers, StandingsRows } from "../app/standings";
import { act, join, lobby, tick, view, type Room } from "../lib/engine";

function start() {
  const player = (id: string) => ({ id, name: id, handle: id, avatar: "", ready: true });
  const room = lobby(player("a"));
  join(room, player("b"));
  act(room, "a", { kind: "start" }, 1000);
  for (const p of room.players) {
    act(room, p.id, { kind: "remember", slots: [0, 1] }, 1000);
  }
  tick(room, 8000);
  room.turn = 0;
  return room;
}

function render(room: Room, id = "a", pending = false) {
  const snap = {
    room: "test", code: "1234", version: 1, board: view(room, id, 8000),
    live: ["a", "b"], now: 8000, received: Date.now(),
  };
  return renderToStaticMarkup(createElement(Table, {
    snap, id, pending, send: async () => {}, notify: () => {},
  }));
}

test("only the current player's first available draw gets the tap prompt", () => {
  const room = start();
  assert.match(render(room), /class="tapDeck"/);
  assert.doesNotMatch(render(room, "a", true), /tapDeck/);
  assert.doesNotMatch(render(room, "b"), /tapDeck/);
  room.stock.push("KH");
  act(room, "a", { kind: "draw", source: "stock" }, 8001);
  assert.doesNotMatch(render(room), /tapDeck/);
  act(room, "a", { kind: "power" }, 8002);
  assert.doesNotMatch(render(room), /tapDeck/);
  for (const id of ["a", "b"]) {
    if (id === "b") assert.match(render(room, id), /class="tapDeck"/);
    act(room, id, { kind: "draw", source: "stock" }, 8003);
    act(room, id, { kind: "discard" }, 8004);
  }
  assert.equal(room.players[0].turns, 1);
  assert.doesNotMatch(render(room), /tapDeck/);
});

test("personal stats are hidden while the labeled piles and motion anchor remain", () => {
  const html = render(start());
  assert.doesNotMatch(html, /rivalStrip|rivalChip/);
  assert.match(html, /class="handStats handMotionAnchor" data-card-anchor="player:a" aria-hidden="true"><\/div>/);
  assert.doesNotMatch(html, /You · 4 cards|0 turns · 0 pts/);
  const room=start();
  room.stock.push("3D");
  act(room,"a",{kind:"draw",source:"stock"},8001);
  act(room,"a",{kind:"discard"},8002);
  const next=render(room,"a");
  assert.match(next,/class="motionRivals" aria-hidden="true"/);
  assert.match(next,/class="motionRival rivalMotionAnchor"[^>]*data-card-anchor="player:b"><\/div>/);
  assert.doesNotMatch(next,/motionRivalName|motionRivalCards|b’s hand/);
  assert.match(html, /data-card-anchor="stock"[^>]*><span>Deck<\/span>.*class="card stockFace hiddenCard" aria-label="46 cards remaining"><span class="deckRemaining" aria-hidden="true">46<\/span>/);
  assert.match(html, /data-card-anchor="pile"[^>]*><span>Main pile<\/span><span class="pileStack" data-pile-count="0".*class="card empty"/);
});

for (const card of ["JH", "8S"]) {
  test(`${card} stays private until a confirmed power produces a notice`, () => {
    const room = start();
    room.stock.push(card);
    act(room, "a", { kind: "draw", source: "stock" }, 8001);
    const mine = render(room);
    assert.match(mine, /Your turn/);
    assert.match(mine, /powerDraw"[^>]*>.*class="card shown/);
    assert.doesNotMatch(mine, /You drew|actionNotice|Blind swap with another player|Peek at another player/);
    assert.doesNotMatch(render(room, "b"), /powerDraw|You drew|actionNotice|class="card shown/);

    for (const move of [{ kind: "discard" }, { kind: "replace", slots: [0] }]) {
      const unused = structuredClone(room);
      act(unused, "a", move, 8002);
      for (const id of ["a", "b"]) assert.doesNotMatch(render(unused, id), /You drew|used a Jack|used an 8/);
    }

    const jack = card === "JH";
    act(room, "a", { kind: "power", slots: jack ? [0] : [], other: "b", slot: 1 }, 8002);
    for (const id of ["a", "b"]) {
      assert.match(render(room, id), jack ? /class="actionNotice[^"]*">[^<]*used a Jack/ : /class="actionNotice[^"]*">[^<]*used an 8/);
    }
    if (!jack) tick(room, 11003);
    act(room, "b", { kind: "draw", source: "stock" }, 11004);
    assert.doesNotMatch(render(room, "b"), /class="actionNotice/);
  });
}

test("camera switch has two accessible segments and reflects animation state",()=>{
  for (const view of ["hand","opening","table","closing"] as const) {
    const html=renderToStaticMarkup(createElement(CameraSwitch,{view,host:true,onHand:()=>{},onTable:()=>{}}));
    const table=view==="opening"||view==="table";
    assert.match(html,/aria-label="Camera view"/);
    assert.match(html,new RegExp('data-camera-view="hand" aria-pressed="'+!table+'"'));
    assert.match(html,new RegExp('data-camera-view="table" aria-pressed="'+table+'"'));
    assert.equal((html.match(/disabled=""/g)||[]).length,view==="opening"||view==="closing"?2:0);
  }
  assert.equal((render(start()).match(/aria-label="Camera view"/g)||[]).length,1);
});

test("matched fifth slot disappears from hand markup while original indexes stay fixed",()=>{
 const room=start();
 room.players[0].cards=["3H",null,"7H","9H",null];
 const html=render(room);
 assert.match(html,/data-card-anchor="slot:a:3"/);
 assert.doesNotMatch(html,/data-card-anchor="slot:a:4"/);
});

// Guard the CSS contract as well as the overlap math: a future power or
// pagination tweak must not reintroduce card-count/phase-dependent sizing.
test("personal fan size has only viewport-level declarations, never held or wide-hand overrides",async()=>{
 const {readFile}=await import("node:fs/promises");
 const css=await readFile(new URL("../app/style.css",import.meta.url),"utf8");
 const values=[...css.matchAll(/--fan-card\s*:\s*([^;]+);/g)].map(m=>m[1]);
 assert.deepEqual(values,["min(13.2cqw,35dvh,190px)","min(13.2cqw,32dvh,185px)"]);
 assert.doesNotMatch(css,/hasHeldControls\s+\.myhand[^{}]*\{[^}]*container-type/);
 assert.match(css,/\.game\.fanGame:not\(\.memorizing\) \.controls\s*\{[^}]*height:var\(--action-lane\)[^}]*flex-wrap:nowrap/);
});


test("personal cards keep accessible slot identities but have no visible slot-number labels",()=>{
 const html=render(start());
 const hand=html.match(/<article class="myhand[^"]*">([\s\S]*?)<\/article>/)?.[1];
 assert.ok(hand);
 assert.equal((hand.match(/data-card-anchor="slot:a:/g)||[]).length,4);
 assert.match(hand,/aria-label="a slot 1 hidden"/);
 assert.doesNotMatch(hand,/<small>\d+<\/small>/);
});

test("each viewer sees the owner's chosen unnumbered back on table and power-target cards",()=>{
 const room=start();
 const backs={a:"midnight",b:"sapphire"};
 for(const viewer of ["a","b"]){
  const board=view(room,viewer,8000,backs);
  for(const player of board.players){
   const seat=renderToStaticMarkup(createElement(OverviewSeat,{p:player,self:player.id===viewer,online:true,active:false,knocked:false,x:0,y:300}));
   assert.match(seat,new RegExp('data-back="'+backs[player.id as keyof typeof backs]+'"'));
   assert.equal((seat.match(/class="overviewSlot"/g)||[]).length,4);
   assert.doesNotMatch(seat,/<span>\d+<\/span>/);
   const target=renderToStaticMarkup(createElement(PowerHand,{player,disabled:false,select:()=>{}}));
   assert.match(target,new RegExp('data-back="'+backs[player.id as keyof typeof backs]+'"'));
   assert.match(target,/aria-label="[^"]+ slot 4, hidden card"/);
   assert.doesNotMatch(target,/<span>\d+<\/span>/);
   assert.doesNotMatch(target,/classicFace|faceArtwork/);
  }
 }
});


test("the shared table labels the stock Deck and puts the count on the card itself",()=>{
 const room=start();
 const snap={room:"test",code:"1234",version:1,board:view(room,"a",8000),live:["a","b"],now:8000,received:Date.now()};
 const html=renderToStaticMarkup(createElement(TableOverview,{snap,id:"a",back:()=>{},transitioning:false,pending:false,actionLabel:""}));
 assert.match(html,/<div data-card-anchor="stock"><small>Deck<\/small><span class="pileStack stockCard" data-pile-count="46"[^>]*>.*<span class="card stockFace hiddenCard" aria-label="46 cards remaining"><span class="deckRemaining" aria-hidden="true">46<\/span>/);
 assert.match(html,/<div data-card-anchor="pile"><small>Main pile<\/small>/);
 assert.doesNotMatch(html,/Deck ·/);
 for(const count of [0,2,104]){
  const stock=renderToStaticMarkup(createElement(StockCard,{count}));
  assert.match(stock,new RegExp('aria-label="'+count+' cards remaining"'));
  assert.match(stock,new RegExp('class="deckRemaining" aria-hidden="true">'+count+'</span>'));
  assert.match(stock,count===0?/stockFace empty/:/stockFace hiddenCard/);
 }
});


test("held actions appear in Discard, Match, Replace order with distinct discard styling",()=>{
 const room=start();room.stock.push("3D");
 act(room,"a",{kind:"draw",source:"stock"},8001);
 const html=render(room);
 const discard=html.indexOf('class="btn discardAction"');
 const match=html.indexOf('Match ',discard);
 const replace=html.indexOf('Replace',match);
 assert.ok(discard>=0&&match>discard&&replace>match);
 assert.match(html,/<button class="btn discardAction"[^>]*>Discard<\/button>/);
});

test("deck counter cannot inherit anywhere wrapping and expands to fit its digits",async()=>{
 const {readFile}=await import("node:fs/promises");
 const css=await readFile(new URL("../app/style.css",import.meta.url),"utf8");
 const rule=css.match(/\.stockFace \.deckRemaining\s*\{([^}]+)\}/)?.[1];
 assert.ok(rule);
 for(const declaration of ["width:max-content","white-space:nowrap","overflow-wrap:normal","word-break:normal"])assert.ok(rule.includes(declaration));
});


test("both views show actual pile counts with a single decorative depth layer",()=>{
 const room=start();
 room.pile=["2D","3H","4S"];
 const board=view(room,"a",8000);
 assert.equal(board.pileCount,3);
 const snap={room:"test",code:"1234",version:1,board,live:["a","b"],now:8000,received:Date.now()};
 const overview=renderToStaticMarkup(createElement(TableOverview,{snap,id:"a",back:()=>{},transitioning:false,pending:false,actionLabel:""}));
 for(const html of [render(room),overview]){
   assert.equal((html.match(/class="pileDepth"/g)||[]).length,2);
   assert.match(html,/class="pileStack" data-pile-count="3"/);
   assert.match(html,/class="pileStack stockCard" data-pile-count="46"/);
 }
 // Hidden discard faces stay server-only; just the top and count are public.
 assert.equal(board.top,"4S");
 assert.equal("pile" in board,false);
 for(const count of [0,1,2,54,104]){
   const html=renderToStaticMarkup(createElement(PileStack,{count,children:createElement(StockCard,{count})}));
   assert.equal((html.match(/class="pileDepth"/g)||[]).length,1);
   assert.match(html,new RegExp('data-pile-count="'+count+'"'));
 }
});


test("turn heading has no decorative bullet and both stacks have visibly sized foreground edges",async()=>{
 const {readFile}=await import("node:fs/promises");
 const css=await readFile(new URL("../app/style.css",import.meta.url),"utf8");
 assert.match(css,/\.turnPanel h2\.turnMine::before\s*\{content:none;\}/);
 assert.match(css,/--pile-depth-room:clamp\(12px,5\.5dvh,30px\)/);
 assert.match(css,/\.overviewPiles \.pileStack \{--pile-depth-room:5\.2cqh;\}/);
 assert.match(css,/\.pileDepth\s*\{[^}]*z-index:0/);
 assert.match(css,/\.pileStack > \.card \{position:relative;z-index:1;\}/);
});

test("table view keeps the current seat free of statistics and the local name", () => {
  const room = start();
  const board = view(room, "a", 8000);
  const snap = { room: "test", code: "1234", version: 1, board, live: ["a"], now: 8000, received: 8000 };
  const self = board.players[0];
  self.name = "SecretLocalName";
  self.total = -2;
  self.turns = 1;
  self.cards = ["?", null, "?", "?", null, "?"];
  const html = renderToStaticMarkup(createElement(TableOverview, {
    snap, id: "a", back: () => {}, transitioning: false, pending: false, actionLabel: "",
    publicAction: { kind: "draw", source: "pile", actor: "b", publicCards: ["7H"] },
  }));
  assert.ok(html.includes("Game 1 of " + board.settings.games));
  assert.match(html, /class="overviewCount" aria-label="2 players"/);
  assert.match(html, /aria-label="You, current turn"/);
  assert.match(html, />Your turn</);
  assert.doesNotMatch(html, /SecretLocalName| pts| · |publicMoveNotice/);
  assert.doesNotMatch(html, /-2 points|completed turn|lucide-sigma|<small class="shortStats"/);
  assert.match(html, /data-card-anchor="slot:a:1" class="overviewSlot vacant"/);
  assert.match(html, /data-card-anchor="slot:a:5" class="overviewSlot"/);
  assert.match(html, /data-card-anchor="pile".*class="tableActivity".*b took .* from the main pile/);
});


test("main pile pickup offers only Replace and a single-card instruction",()=>{
 const room=start();room.pile.push("3D");
 act(room,"a",{kind:"draw",source:"pile"},8001);
 const html=render(room);
 assert.match(html,/Choose one card to replace/);
 assert.match(html,/data-tutorial-action="replace"/);
 assert.doesNotMatch(html,/data-tutorial-action="discard"|data-tutorial-action="match"|data-tutorial-action="power"/);
 assert.match(render(room,"b"),/3/);
});

test("standings rank only set totals, preserve seat order and share tied places", () => {
  const players = [7, -2, 4, 4].map((total, i) => ({
    id: String(i), name: "Name" + i, total, turns: 10 - i, cards: ["SECRET"],
  }));
  const rows = rankedPlayers(players);
  assert.deepEqual(rows.map(p => [p.id, p.rank]), [["1", 1], ["2", 2], ["3", 2], ["0", 3]]);
  assert.deepEqual(players.map(p => p.id), ["0", "1", "2", "3"]);
  assert.ok(rows.every(row => !("cards" in row)));
  const html = renderToStaticMarkup(createElement(StandingsRows, { players, id: "3" }));
  assert.match(html, /data-self="true"><td>2<\/td><th scope="row">You<\/th><td>4<\/td><td>7<\/td>/);
  assert.doesNotMatch(html, /SECRET|Name3/);
});

test("standings lists every player once through thirteen seats, with one shared ranking", () => {
  for (let count = 2; count <= 13; count++) {
    const players = Array.from({ length: count }, (_, i) => ({
      id: String(i), name: "Player" + i, turns: i, total: Math.floor(i / 2),
    }));
    const html = renderToStaticMarkup(createElement(StandingsRows, { players, id: "0" }));
    assert.equal(html.match(/scope="row"/g)?.length, count);
    assert.equal(html.match(/<table /g)?.length, count > 7 ? 2 : 1);
    assert.equal(html.match(/data-self="true"/g)?.length, 1);
    assert.ok(html.includes("<td>" + Math.ceil(count / 2) + "</td><th"));
  }
});

test("knock countdown respects the slowest seat, custom rules and King bonus draws", () => {
  const room = start();
  room.settings.minimum = 3;
  room.players[0].turns = 2;
  room.players[1].turns = 1;
  assert.match(render(room), /Knock in 2 rounds/);
  assert.match(render(room), /aria-label="Standings"/);
  room.players[1].turns = 2;
  assert.match(render(room), /Knock in 1 round</);
  room.players.forEach(p => p.turns = 3);
  assert.match(render(room), />Knock</);
  room.stock.push("KH");
  act(room, "a", { kind: "draw", source: "stock" }, 8001);
  act(room, "a", { kind: "power" }, 8002);
  assert.doesNotMatch(render(room), /data-tutorial-action="knock"|Knock in 0/);
});


test("in-game activity history is not rendered; action feedback and game history navigation remain", async () => {
  const room = start();
  room.stock.push("3D");
  act(room, "a", {kind:"draw", source:"stock"}, 8001);
  act(room, "a", {kind:"discard"}, 8002);
  assert.ok(view(room, "a", 8002).log.length > 0);
  const html = render(room);
  assert.doesNotMatch(html, /fanHistory|Activity history|Table history/);
  assert.match(html, /actionSpace/);
  const {readFile} = await import("node:fs/promises");
  const css = await readFile(new URL("../app/style.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /fanHistory|"history history history"/);
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.ok(page.includes('{(room || page || !displayMe?.handle) && <>'));
  const home = await readFile(new URL("../app/home.tsx", import.meta.url), "utf8");
  for (const label of ["Game history", "How to play", "Settings"]) assert.ok(home.includes('"'+label+'"'));
});


test("table draws stay separate from every player's fixed hand and preserve privacy", () => {
 const room = start();
 room.stock.push("3D");
 act(room,"a",{kind:"draw",source:"stock"},8001);
 for (const viewer of ["a","b"]) {
   const board=view(room,viewer,8001);
   const snap={room:"test",code:"1234",version:1,board,live:["a","b"],now:8001,received:8001};
   const html=renderToStaticMarkup(createElement(TableOverview,{snap,id:viewer,back:()=>{},transitioning:false,pending:false,actionLabel:""}));
   const draws=html.match(/<div class="overviewDraw overviewDrawVisible"[^>]*>[\s\S]*?<\/div>/g)||[];
   assert.equal(draws.length,1);
   assert.match(draws[0],/data-card-anchor="held"/);
   assert.match(draws[0],viewer==="a"?/Your draw/:/a’s draw/);
   assert.match(draws[0],viewer==="a"?/classicFace/:/hiddenCard/);
   if(viewer==="b")assert.doesNotMatch(draws[0],/classicFace|faceArtwork/);
   assert.equal((html.match(/class="overviewSlot"/g)||[]).length,8);
   assert.doesNotMatch(html,/seatDraw|data-card-anchor="held:/);
 }
 act(room,"a",{kind:"discard"},8002);
 const board=view(room,"b",8002);
 const html=renderToStaticMarkup(createElement(TableOverview,{snap:{room:"test",code:"1234",version:2,board,live:["a","b"],now:8002,received:8002},id:"b",back:()=>{},transitioning:false,pending:false,actionLabel:""}));
 assert.match(html,/class="overviewDraw" data-card-anchor="held"[^>]*aria-hidden="true"/);
 assert.equal((html.match(/class="overviewSlot"/g)||[]).length,8);
});
