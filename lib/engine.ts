import { cardBacks, defaultCosmetics } from "./cosmetics";
import { emptyFeats, trackKing, trackMatch } from "./achievements";
import { randomInt, randomUUID } from "#game-random";
import {
  defaults,
  botDifficulties,
  face,
  power,
  rank,
  value,
  type Card,
  type Play,
  type Profile,
  type Settings,
} from "./cards";

export class Rule extends Error {}
export function check(
  ok: unknown,
  message = "That move is unavailable.",
): asserts ok {
  if (!ok) throw new Rule(message);
}
export function deck(decks = 1, jokers = 2) {
  check(Number.isInteger(decks) && decks >= 1 && decks <= 4 &&
    Number.isInteger(jokers) && jokers >= 0 && jokers <= 8,
    "Choose 1–4 decks and 0–8 Jokers.");
  const standard = ["H", "D", "C", "S"].flatMap(s =>
    "A 2 3 4 5 6 7 8 9 10 J Q K".split(" ").map(r => r + s));
  return [
    ...Array.from({length:decks}, () => standard).flat(),
    ...Array.from({length:jokers}, (_, i) => "X" + (i + 1)),
  ];
}
export function shuffle(cards: Card[]) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
type Player = Profile & {
  feats?: import("./achievements").RoundFeats;
  cards: (Card | null)[];
  memory: number[];
  until: number;
  turns: number;
  total: number;
  hits: number;
  misses: number;
};
function seat(p: Profile): Player {
  return {
    ...p,
    cards: [],
    memory: [],
    until: 0,
    turns: 0,
    total: 0,
    hits: 0,
    misses: 0,
  };
}
type Result = {
  id: string;
  score: number;
  total: number;
  place: number;
  setPlace: number;
  zero: boolean;
  knock: "failed" | "safe" | null;
  punished: boolean;
  hits: number;
  misses: number;
};
export type TableEvent = {
  kind: string;
  actor: string;
  target?: string;
  index?: number;
  slots?: number[];
  id?: string;
  source?: "stock" | "pile";
  publicCards?: Card[];
  penaltySlots?: number[];
  direct?: boolean; // Match the public main-pile rank without drawing.
  powerRank?: string;
};
export const MEMORY_COUNTDOWN_MS = 2000;
export type Room = {
  host: string;
  players: Player[];
  settings: Settings;
  phase: "lobby" | "memory" | "draw" | "held" | "peek" | "results" | "closed";
  stock: Card[];
  pile: Card[];
  turn: number;
  held: Card | null;
  open: boolean;
  knocker: string | null;
  deadline: number;
  // Undefined only for an in-progress round created before synchronized memory.
  memoryStart?: number;
  peek: { owner: string; index: number } | null;
  game: number;
  gameId: string;
  setId: string;
  // Wall-clock set duration, independent of account activity statistics.
  setStartedAt?: number;
  setFinishedAt?: number;
  log: string[];
  outcome: Result[];
  dare: string;
  last: TableEvent | null;
  events?: TableEvent[];
  // Last committed vote per seat, scoped to this completed game.
  resultVersion?: number;
  readyRevision?: Record<string, number>;
  clientBuilds?: Record<string, string>;
  botMemory?: Record<string,Record<string,Record<number,Card>>>;
  botTask?: {key:string;at:number};
};
export function lobby(me: Profile): Room {
  return {
    host: me.id,
    players: [seat(me)],
    settings: structuredClone(defaults),
    phase: "lobby",
    stock: [],
    pile: [],
    turn: 0,
    held: null,
    open: false,
    knocker: null,
    deadline: 0,
    peek: null,
    game: 0,
    gameId: "",
    setId: randomUUID(),
    setStartedAt: undefined,
    setFinishedAt: undefined,
    log: [],
    outcome: [],
    dare: "",
    last: null,
    events: [],
  };
}
function note(r: Room, msg: string) {
  // The legacy text history is no longer displayed. Keep only the latest
  // diagnostic message; animation replay has its own independent buffer.
  r.log = [msg];
}
// Events contain public information only. Hidden draws and penalties never carry card identities.
function record(r: Room) {
  if (!r.last) return;
  r.last.id = randomUUID();
  r.events = [...(r.events || []), structuredClone(r.last)].slice(-8);
}
function member(r: Room, id?: string) {
  const p = r.players.find((p) => p.id === id);
  check(p, "Player is not seated.");
  return p;
}
export function join(r: Room, p: Profile) {
  check(
    r.phase === "lobby" &&
      r.players.length < r.settings.max &&
      !r.players.some((x) => x.id === p.id),
    "Party unavailable.",
  );
  r.players.push(seat(p));
}
function start(r: Room, t: number) {
  const cards = deck(r.settings.decks ?? 1, r.settings.jokers ?? 2);
  check(cards.length > r.players.length * 4, "Not enough cards for everyone and a draw pile. Add a deck or Jokers.");
  r.stock = shuffle(cards);
  r.game++;
  if (r.game === 1) { r.setStartedAt = t; delete r.setFinishedAt; }
  r.gameId = randomUUID();
  delete r.botMemory;
  delete r.botTask;
  r.pile = [];
  delete r.readyRevision;
  delete r.resultVersion;
  r.phase = "memory";
  r.memoryStart = 0;
  r.deadline = 0;
  r.last = null;
  r.events = [];
  r.knocker = null;
  r.log = [];
  r.held = null;
  r.peek = null;
  r.dare = "";
  r.outcome = [];
  r.open = false;
  for (const p of r.players)
    Object.assign(p, {
      ready: false,
      cards: r.stock.splice(-4),
      turns: 0,
      memory: [],
      until: 0,
      feats: emptyFeats(),
      hits: 0,
      misses: 0,
    });
}
function begin(r: Room, t: number) {
  r.phase = "draw";
  r.deadline = 0;
}
function finish(r: Room, t: number, zero?: string) {
  const raw = r.players.map((p) => ({
    id: p.id,
    score:
      p.id === zero ? -2 : p.cards.reduce((s, c) => s + (c ? value(c) : 0), 0),
    hits: p.hits,
    misses: p.misses,
    zero: p.id === zero,
  }));
  const high = Math.max(...raw.map((p) => p.score));
  for (const p of r.players) p.total += raw.find((x) => x.id === p.id)!.score;
  r.outcome = raw
    .map<Result>((p) => {
      const total = member(r, p.id).total;
      const place = p.zero
        ? 1
        : 1 +
          Number(!!zero) +
          new Set(
            raw.filter((q) => !q.zero && q.score < p.score).map((q) => q.score),
          ).size;
      const setPlace =
        1 +
        new Set(r.players.filter((q) => q.total < total).map((q) => q.total))
          .size;
      const knock = r.knocker === p.id ? (place > 2 ? "failed" : "safe") : null;
      return {
        ...p,
        total,
        place,
        setPlace,
        knock,
        punished: p.score === high || knock === "failed",
      };
    })
    .sort((a, b) => a.place - b.place);
  r.dare = r.settings.dares[randomInt(r.settings.dares.length)];
  r.phase = "results";
  if (r.game === r.settings.games && r.setStartedAt !== undefined) r.setFinishedAt = Math.max(r.setStartedAt, t);
  r.readyRevision = {};
  for (const player of r.players) player.ready = false;
  r.deadline = 0;
}
function end(r: Room, t: number) {
  const p = r.players[r.turn];
  p.turns++;
  if(p.feats)p.feats.kingDraws=0;
  r.held = null;
  r.peek = null;
  r.open = false;
  if (r.last?.kind === "match" && p.cards.every((c) => !c))
    return finish(r, t, p.id);
  if (!r.stock.length) return finish(r, t);
  r.turn = (r.turn + 1) % r.players.length;
  if (r.players[r.turn].id === r.knocker) return finish(r, t);
  begin(r, t);
}
export function tick(r: Room, t: number) {
  if (
    r.phase === "memory" &&
    (r.memoryStart === undefined
      ? r.players.every((p) => p.until > 0 && p.until <= t)
      : r.memoryStart > 0 && t >= r.deadline)
  ) {
    r.turn = randomInt(r.players.length);
    begin(r, t);
    note(r, r.players[r.turn].name + " starts.");
    return true;
  }
  if (r.phase === "peek" && t >= r.deadline) {
    end(r, t);
    return true;
  }
  return false;
}
function cardAt(p: Player, i?: number) {
  check(
    Number.isInteger(i) && i !== undefined && i >= 0 && p.cards[i],
    "Pick an occupied slot.",
  );
  return p.cards[i]!;
}
// A bonus King draw must be taken before any new match. Matching directly
// never takes the existing public card out of the main pile.
export function canDirectMatch(r: Room) {
  return r.phase === "draw" && !r.held && !!r.pile.length && r.last?.kind !== "king";
}
function matchCards(r:Room,p:Player,slots:number[],reference:Card,drawn:boolean){
  check(slots.length>=1,"Select at least one card.");
  const picked=slots.map(i=>cardAt(p,i));
  const v=rank(reference),hit=picked.every(c=>rank(c)===v);
  for(const i of slots)p.cards[i]=null;
  if(drawn)r.pile.push(reference);
  r.pile.push(...picked);
  r.last={actor:p.id,kind:hit?"match":"miss",slots:[...slots],publicCards:drawn?[reference,...picked]:picked,...(!drawn?{direct:true}:{})};
  if(hit){
    const count=picked.length+Number(drawn);
    p.hits++;
    trackMatch(p.feats??=emptyFeats(),count);
    note(r,p.name+" matched "+count+(count===1?" card":" cards")+" ("+(v==="X"?"Jokers":v)+").");
  }else{
    p.misses++;
    const count=Math.min(2,r.stock.length);
    (p.feats??=emptyFeats()).penalties+=count;
    const vacated=[...slots].sort((a,b)=>a-b),penaltySlots:number[]=[];
    for(let i=0;i<count;i++){
      const slot=vacated[i]??p.cards.length;
      p.cards[slot]=r.stock.pop()!;
      penaltySlots.push(slot);
    }
    r.last.penaltySlots=penaltySlots;
    note(r,p.name+" failed the match — "+count+" penalty "+(count===1?"card":"cards")+".");
  }
}
function canKnock(r: Room) {
  return (
    r.phase === "draw" &&
    !r.knocker &&
    r.players.every((p) => p.turns >= r.settings.minimum) &&
    r.last?.kind !== "king"
  );
}
function settings(s?: Settings): Settings {
  check(
    s &&
      Number.isInteger(s.max) &&
      s.max >= 2 &&
      s.max <= 13 &&
      [5, 10].includes(s.seconds) &&
      Number.isInteger(s.games) &&
      s.games >= 1 &&
      s.games <= 100 &&
      Number.isInteger(s.minimum) &&
      s.minimum >= 0 &&
      s.minimum <= 100 &&
      s.limit === 0,
    "Check party settings.",
  );
  // Preserve defaults for older lobby snapshots and validate independently.
  const decks = s.decks === undefined ? 1 : s.decks;
  const jokers = s.jokers === undefined ? 2 : s.jokers;
  deck(decks,jokers);
  check(
    Array.isArray(s.dares) &&
      s.dares.length &&
      s.dares.length <= 30 &&
      s.dares.every(
        (x) =>
          typeof x === "string" &&
          x.trim() &&
          x.length <= 100 &&
          !/\b(choke|kill|hurt|alcohol|drink|cut|punch|slap|nude|drugs|burn|hit|jump|weapon|daredevil)\b/i.test(
            x,
          ),
      ),
    "Choose 1–30 safe, lighthearted punishments.",
  );
  return {
    max: s.max,
    decks,
    jokers,
    seconds: s.seconds,
    games: s.games,
    minimum: s.minimum,
    limit: s.limit,
    dares: s.dares.map((x) => x.trim()),
  };
}
// Mutate only the server's uncommitted working copy. An exception aborts the entire action.
export function act(r: Room, id: string, a: Play, t: number, revision = 0) {
  const p = member(r, id),
    host = id === r.host,
    k = a.kind;
  // Explicit host closure is available in every phase; unfinished games are not scored.
  if (k === "close") {
    check(host, "Only the host can close the party.");
    r.phase = "closed";
    return;
  }
  if (r.phase === "lobby") {
    if (k === "ready") {
      p.ready = !p.ready;
      return;
    }
    if ((k === "leave" && !host) || (k === "remove" && host)) {
      const exit = k === "leave" ? id : member(r, a.other).id;
      check(exit !== r.host);
      r.players = r.players.filter((p) => p.id !== exit);
      return;
    }
    check(host, "Only the host can do that.");
    if (k === "transfer") {
      const target=member(r,a.other);
      check(!target.bot,"A bot cannot host a party.");
      r.host = target.id;
      return;
    }
    if(k==="addBot"||k==="editBot"){
      check(a.difficulty&&botDifficulties.includes(a.difficulty),"Choose a bot difficulty.");
      const names=["Amir","Sofia","Faris","Mia","Aiman","Hana","Riz","Nina","Alya","Danish","Zara","Adam"];
      const name=a.name?.trim() || (k==="editBot"?member(r,a.other).name:names.find(n=>!r.players.some(q=>q.name===n)) || "Bot");
      check(typeof name==="string"&&name.length>=1&&name.length<=20&&!/[\p{Cc}\p{Cf}]/u.test(name),"Choose a valid bot name.");
      if(k==="addBot"){
        const botId=randomUUID();
        join(r,{id:botId,handle:"bot_"+botId.slice(0,8),name,avatar:"",ready:true,bot:a.difficulty});
      }else{
        const target=member(r,a.other);check(target.bot,"Only bots can be edited.");
        target.bot=a.difficulty;target.name=name;target.ready=true;
      }
      for(const q of r.players)q.ready=!!q.bot;
      return;
    }
    if (k === "settings") {
      const s = settings(a.settings);
      check(s.max >= r.players.length);
      r.settings = s;
      for (const q of r.players) q.ready = !!q.bot;
      return;
    }
    check(
      k === "start" &&
        r.players.length >= 2 &&
        r.players.every((q) => q.id === id || q.ready),
      "Wait for at least one friend and everyone to be ready.",
    );
    return start(r, t);
  }
  if (r.phase === "results") {
    if (r.game < r.settings.games) {
      check(k === "roundReady" && a.gameId === r.gameId && typeof a.ready === "boolean",
        "Everyone must ready up for the next game.");
      // Older rooms can still contain the lobby flags. Only explicit votes count.
      if (!r.readyRevision) {
        r.readyRevision = {};
        for (const q of r.players) q.ready = false;
      }
      p.ready = a.ready;
      r.readyRevision[id] = revision;
      if (r.players.every(q => q.ready)) start(r, t);
      return;
    }
    check(host && k === "next");
    const fresh = lobby(p);
    fresh.settings = r.settings;
    fresh.clientBuilds = r.clientBuilds;
    fresh.players = r.players.map((q) =>
      seat({
        id: q.id,
        name: q.name,
        avatar: q.avatar,
        handle: q.handle,
        ready: !!q.bot,
        ...(q.bot?{bot:q.bot}:{}),
      }),
    );
    Object.assign(r, fresh);
    return;
  }
  const slots = a.slots ?? [];
  check(Array.isArray(slots) && new Set(slots).size === slots.length);
  if (r.phase === "memory") {
    check(
      k === "remember" && !p.until && !p.memory.length && slots.length === 2,
      "Choose two cards and ready up once.",
    );
    slots.forEach((i) => cardAt(p, i));
    p.memory = [...slots];
    if (r.memoryStart === undefined) {
      // Finish legacy rounds without changing their individual reveal behavior.
      p.until = t + r.settings.seconds * 1000;
    } else if (r.players.every(q => q.memory.length === 2)) {
      r.memoryStart = t + MEMORY_COUNTDOWN_MS;
      r.deadline = r.memoryStart + r.settings.seconds * 1000;
      for (const q of r.players) q.until = r.deadline;
    }
    return;
  }
  check(r.players[r.turn]?.id === id, "Wait for your turn.");
  const msg = (s: string) => note(r, p.name + " " + s);
  if (r.phase === "draw") {
    if(k==="match"){
      check(canDirectMatch(r),"Match the main pile before drawing a card.");
      matchCards(r,p,slots,r.pile.at(-1)!,false);
      record(r);
      return end(r,t);
    }
    if (k === "knock") {
      check(canKnock(r), "Knocking is locked.");
      r.knocker = id;
      r.last = { actor: id, kind: k };
      msg("knocked — final turns.");
      record(r);
      return end(r, t);
    }
    check(k === "draw" && (a.source === "stock" || a.source === "pile"));
    const open = a.source === "pile",
      cards = open ? r.pile : r.stock;
    check(cards.length, "That pile is empty.");
    r.held = cards.pop()!;
    if(!open&&rank(r.held)==="K")trackKing(p.feats ??= emptyFeats());
    r.open = open;
    r.phase = "held";
    r.last = { actor: id, kind: k, source: open ? "pile" : "stock", ...(open ? {publicCards: [r.held]} : {}) };
    if (open) msg("picked up " + face(r.held) + ".");
    record(r);
    return;
  }
  check(r.phase === "held" && r.held);
  check(!r.open || k === "replace", "A card from the main pile can only replace one of your cards.");
  const c = r.held,
    v = rank(c),
    fromStock = !r.open;
  r.last = { actor: id, kind: k };
  r.held = null;
  r.open = false;
  if (k === "replace") {
    check(slots.length === 1);
    const old = cardAt(p, slots[0]);
    p.cards[slots[0]] = c;
    r.pile.push(old);
    r.last.slots = slots;
    r.last.publicCards = [old];
    msg("replaced card " + (slots[0] + 1) + ".");
  } else if (k === "match") {
    matchCards(r,p,slots,c,true);
  } else if (k === "discard" || k === "power") {
    r.pile.push(c);
    r.last.publicCards = [c];
    if (k === "discard") msg("discarded " + face(c) + ".");
    if (k === "power") {
      check(
        fromStock && Object.hasOwn(power, v),
        "Powers require a hidden draw.",
      );
      r.last.powerRank = v;
      if (v === "K") {
        r.last.kind = "king";
        msg("used a King — draw again.");
        record(r);
        if (!r.stock.length) return end(r, t);
        r.phase = "draw";
        return;
      }
      const target = v === "7" ? p : member(r, a.other);
      check((v === "7") === (target.id === id));
      const their = cardAt(target, a.slot);
      if (v === "J") {
        check(slots.length === 1);
        const own = cardAt(p, slots[0]);
        target.cards[a.slot!] = own;
        p.cards[slots[0]] = their;
        r.last = {
          actor: id,
          kind: "swap",
          target: target.id,
          index: a.slot,
          slots,
          publicCards: [c],
          powerRank: v,
        };
        msg("used a Jack — swapped with " + target.name + ".");
      } else {
        r.phase = "peek";
        r.peek = { owner: target.id, index: a.slot! };
        r.deadline = t + 3000;
        r.last.kind = "peek";
        r.last.target = target.id;
        r.last.index = a.slot;
        msg(v === "7" ? "used a 7 — viewed own card." : "used an 8 — viewed a rival’s card.");
        record(r);
        return;
      }
    }
  } else throw new Rule("Unknown action.");
  record(r);
  end(r, t);
}
export function view(r: Room, id: string, t: number, backs?: Record<string,string>) {
  const me = member(r, id);
  const sharedMemory = r.phase === "memory" && r.memoryStart !== undefined;
  const actor = r.players[r.turn]?.id,
    active = ["draw", "held", "peek"].includes(r.phase);
  return {
    gameId: r.gameId,
    phase: r.phase,
    memoryStart: sharedMemory ? r.memoryStart : undefined,
    memorySelected: sharedMemory ? [...me.memory] : undefined,
    // Stage only this player's two chosen cards after everyone locks in.
    // The client displays them at the common start, never another hand.
    memoryPreview: sharedMemory && r.memoryStart! > 0 && t < r.deadline
      ? me.cards.map((c,i)=>me.memory.includes(i) ? c : null)
      : undefined,
    players: r.players.map((p) => ({
      id: p.id,
      handle: p.handle,
      name: p.name,
      avatar: p.avatar,
      ...(p.bot?{bot:p.bot}:{}),
      // Local practice has no wardrobe snapshot. Only the tester inherits
      // their own device's equipped back. Other missing seats use Classic.
      back: !backs && p.id === id ? undefined
        : cardBacks.find(item => item.id === backs?.[p.id])?.id ?? defaultCosmetics.back,
      ready: r.phase === "results" && !r.readyRevision ? false : p.ready,
      turns: p.turns,
      total: p.total,
      chosen: sharedMemory ? p.memory.length === 2 : !!p.until,
      until: id === p.id ? p.until : 0,
      cards: p.cards.map((c, i) => {
        if (!c) return null;
        if (
          r.phase === "results" ||
          (r.phase === "memory" &&
            p.id === id &&
            t < p.until &&
            (!sharedMemory || (r.memoryStart! > 0 && t >= r.memoryStart!)) &&
            p.memory.includes(i)) ||
          (r.phase === "peek" &&
            actor === id &&
            r.peek?.owner === p.id &&
            r.peek.index === i &&
            t < r.deadline)
        )
          return c;
        return "?";
      }),
    })),
    host: r.host,
    ...(r.botTask?{botAt:r.botTask.at}:{}),
    stock: r.stock.length,
    pileCount: r.pile.length,
    top: r.pile.at(-1) ?? null,
    held: r.held ? (r.open || actor === id ? r.held : "?") : null,
    fromStock: !!r.held && !r.open,
    settings: r.settings,
    actor: active ? actor : null,
    game: r.game,
    ...(r.setStartedAt !== undefined ? {setStartedAt: r.setStartedAt} : {}),
    ...(r.setFinishedAt !== undefined ? {setFinishedAt: r.setFinishedAt} : {}),
    knocker: r.knocker,
    canKnock: actor === id && canKnock(r),
    finalTurns:
      r.knocker && active
        ? (r.players.findIndex((p) => p.id === r.knocker) -
            r.turn +
            r.players.length) %
          r.players.length
        : 0,
    deadline:
      r.phase === "memory" && r.memoryStart === undefined && r.players.every((p) => p.until)
        ? Math.max(...r.players.map((p) => p.until))
        : r.deadline,
    dare: r.dare,
    outcome: r.outcome,
    log: r.log.slice(0,1),
    last: r.last,
    events: r.events || [],
  };
}
export type Board = ReturnType<typeof view>;
