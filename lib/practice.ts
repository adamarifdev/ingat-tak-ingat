import { randomInt } from "#game-random";
import { act, check, deck, join, lobby, shuffle, tick, view, type Room } from "./engine";
import { rank, value, type Play, type Profile } from "./cards";

export type PracticeOptions = { bots: number; memory: boolean; extraDeck: boolean; decks?: number; jokers?: number; games?: number };
export type Tester = Profile & { practiceBots: string[] };

export function newPractice(me: Tester, options: PracticeOptions, now: number) {
  const { practiceBots, ...player } = me;
  check(
    Number.isInteger(options.bots) &&
      options.bots >= 1 &&
      options.bots <= Math.min(12, practiceBots.length),
  );
  const r = lobby(player);
  r.settings.max = options.bots + 1;
  const games=options.games ?? 1;
  check(Number.isInteger(games)&&games>=1&&games<=100,"Choose 1–100 games per set.");
  r.settings.games = games;
  r.settings.decks = options.decks ?? (options.extraDeck ? 2 : 1);
  r.settings.jokers = options.jokers ?? (options.extraDeck ? 4 : 2);
  practiceBots.slice(0, options.bots).forEach((name, i) => {
    const id = "bot-" + (i + 1);
    join(r, { id, name, handle: id, avatar: "", ready: true });
  });
  act(r, me.id, { kind: "start" }, now);
  preparePracticeRound(r,options.memory,now);
  return r;
}
function preparePracticeRound(r:Room,memory:boolean,now:number){
  for (const bot of r.players.slice(1)) {
    act(r, bot.id, { kind: "remember", slots: [0, 1] }, now);
  }
  if (!memory) skipMemory(r);
}
// Advance the same local set using the normal engine, preserving totals and roster.
export function practiceVote(r:Room,id:string,move:Play,memory:boolean,now:number){
  check(r.phase==="results" && move.kind==="roundReady");
  act(r,id,move,now);
  if(r.gameId!==move.gameId)preparePracticeRound(r,memory,now);
}
export function nextBotVote(r:Room){
  if(r.phase==="results" && r.game<r.settings.games)
    return r.players.find(p=>p.id!==r.host && !p.ready)?.id;
}
export function canFinishPractice(r:Room){
  return r.phase==="draw"&&!r.held&&r.stock.length>0;
}

// Quick starts deliberately give the tester the first turn.
function skipMemory(r: Room) {
  check(r.phase === "memory");
  for (const p of r.players) p.until = 0;
  r.phase = "draw";
  r.turn = 0;
  r.deadline = 0;
}

export function nextDelay(r: Room, now: number): number | undefined {
  if (r.phase === "memory") {
    if (!r.players[0].until) return;
    return Math.max(0, r.players[0].until - now);
  }
  if (r.phase === "peek") return Math.max(0, r.deadline - now);
  if (!r.turn) return;
  if (r.phase === "draw") return 750;
  if (r.phase === "held") return 850;
}

// Bots only use their visible draw, occupied slot indices and public game state.
export function advancePractice(r: Room, now: number) {
  if (r.phase === "memory" || r.phase === "peek") {
    const memory = r.phase === "memory";
    if (tick(r, now) && memory) {
      r.turn = 0;
      r.log[0] = r.players[0].name + " starts.";
    }
    return;
  }
  check(r.turn > 0);
  const bot = r.players[r.turn];
  const board = view(r, bot.id, now);
  const move = (a: Play) => act(r, bot.id, a, now);
  if (board.phase === "draw") {
    if (board.canKnock && bot.turns >= 6) return move({ kind: "knock" });
    return move({ kind: "draw", source: "stock" });
  }
  check(board.phase === "held" && board.held);
  const card = board.held;
  const slots = board.players[r.turn].cards.flatMap((c, i) => (c ? [i] : []));
  const own = slots[bot.turns % slots.length];
  if (!board.fromStock) return move({ kind: "replace", slots: [own] });
  if (rank(card) === "K") return move({ kind: "power" });
  if (rank(card) === "J") {
    const rival = board.players[(r.turn + 1) % r.players.length];
    const slot = rival.cards.findIndex(Boolean);
    if (slot >= 0 && own !== undefined) return move({ kind: "power", slots: [own], other: rival.id, slot });
  }
  if (value(card) <= 4 && own !== undefined) return move({ kind: "replace", slots: [own] });
  move({ kind: "discard" });
}

// These forced scenarios deliberately choose the next actor, but only
// in local practice and before a draw, never during a mandatory bonus.
export function canForceRivalPower(r:Room,player:string,power:"8"|"J"){
 const bot=r.players.find(p=>p.id===player&&p.id!==r.host);
 const me=r.players.find(p=>p.id===r.host);
 return r.phase==="draw"&&!r.held&&!r.knocker&&r.last?.kind!=="king"&&!!bot&&!!me?.cards.some(Boolean)&&(power==="8"||bot.cards.some(Boolean));
}

export type PracticeTool =
  | { kind: "force"; card: string }
  | { kind: "penalty"; player: string }
  | { kind: "rivalPower"; player: string; power:"8"|"J" }
  | { kind: "unlock" | "skip" | "skipMemory" | "finishGame" };

// These commands are local only. They never enter the multiplayer move API.
export function usePracticeTool(r: Room, tool: PracticeTool, now: number) {
  switch (tool.kind) {
    case "finishGame": {
      // Local shortcut: move the remaining stock to the discard pile, then
      // score using a legal last draw/discard. No statistics or API writes.
      check(canFinishPractice(r),"Finish the current move first.");
      r.pile.push(...r.stock.splice(0,r.stock.length-1));
      const actor=r.players[r.turn].id;
      act(r,actor,{kind:"draw",source:"stock"},now);
      return act(r,actor,{kind:"discard"},now);
    }
    case "skipMemory":
      return skipMemory(r);
    case "force":
      check(r.phase === "draw" && r.turn === 0 && deck().includes(tool.card));
      // Inject a test card so any suit can be tried even if already dealt.
      r.stock.push(tool.card);
      return act(r, r.host, { kind: "draw", source: "stock" }, now);
    case "rivalPower": {
      check(canForceRivalPower(r,tool.player,tool.power),"Finish the current move before testing a rival power.");
      const botIndex=r.players.findIndex(p=>p.id===tool.player);
      const bot=r.players[botIndex],me=r.players.find(p=>p.id===r.host)!;
      const slots=(cards:(string|null)[])=>cards.flatMap((c,i)=>c?[i]:[]);
      // Choose occupied slots without using their values.
      const pick=(indices:number[])=>indices[randomInt(indices.length)];
      const target=pick(slots(me.cards));
      const own=tool.power==="J"?[pick(slots(bot.cards))]:[];
      r.turn=botIndex;
      r.stock.push(tool.power+"H");
      act(r,bot.id,{kind:"draw",source:"stock"},now);
      return act(r,bot.id,{kind:"power",other:me.id,slot:target,slots:own},now);
    }
    case "penalty": {
      const p = r.players.find((player) => player.id === tool.player);
      check(p && p.cards.length <= 52 && ["draw", "held"].includes(r.phase));
      p.cards.push(...shuffle(deck()).slice(0, 2));
      return;
    }
    case "unlock":
      check(!r.knocker);
      r.settings.minimum = 0;
      return;
    case "skip":
      check(r.turn > 0 && (r.phase === "draw" || r.phase === "held"));
      // Finish legal bot moves, including bonus King draws, without delays.
      while (r.turn && (r.phase === "draw" || r.phase === "held")) advancePractice(r, now);
  }
}
