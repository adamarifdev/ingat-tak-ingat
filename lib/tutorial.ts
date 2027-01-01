import { act, deck, join, lobby, tick, view, type Room } from "./engine";
import type { Play, Profile } from "./cards";

type Lesson = {
  success: string;
  note: string;
  cards: string[];
  rival: string[];
  draws: string[];
  pile?: string;
  memory?: boolean;
  knock?: boolean;
  goals: { move: Play }[];
};
const draw = { move: { kind: "draw", source: "stock" } };
const discard = { move: { kind: "discard" } };
const power = { move: { kind: "power" } };
const rivalPower = { move: { kind: "power", other: "tutorial-rival" } };
const cards = ["10C", "3D", "6H", "2S"],
  rival = ["9C", "4H", "6D", "10S"];
export const lessons: Lesson[] = [
  {
    success: "Your cards are hidden again",
    note: "Remember their positions. The slots stay fixed.",
    cards,
    rival,
    draws: ["AH"],
    memory: true,
    goals: [{ move: { kind: "remember" } }],
  },
  {
    success: "You saved 9 points!",
    note: "The Ace is worth 1. Lower scores win.",
    cards,
    rival,
    draws: ["AH"],
    goals: [draw, { move: { kind: "replace", slots: [0] } }],
  },
  {
    success: "Turn complete!",
    note: "Main pile cards can only replace one card. No matching, discarding or powers.",
    cards,
    rival,
    draws: ["AH"],
    pile: "KS",
    goals: [{ move: { kind: "draw", source: "pile" } }, {move:{kind:"replace",slots:[0]}}],
  },
  {
    success: "That’s a match!",
    note: "Three 5s removed. Suits don’t matter.",
    // Leave space beside the first 5 for the drawn card during comparison.
    cards: ["5H", "6H", "5S", "2S"],
    rival,
    draws: ["5C"],
    goals: [draw, { move: { kind: "match", slots: [0, 2] } }],
  },
  {
    success: "Wrong match = 2 penalty cards",
    note: "That was the demo. Both new cards are hidden.",
    cards,
    rival,
    draws: ["4S", "AS", "2D"],
    goals: [draw, { move: { kind: "match", slots: [0] } }],
  },
  {
    success: "Nice peek!",
    note: "Only you saw that card. Remember its slot.",
    cards,
    rival,
    draws: ["7H"],
    goals: [draw, power],
  },
  {
    success: "You peeked at Maya’s card",
    note: "Only you saw its value.",
    cards,
    rival,
    draws: ["8H"],
    goals: [draw, rivalPower],
  },
  {
    success: "Blind swap complete",
    note: "The cards traded places. Both stayed hidden.",
    cards,
    rival,
    draws: ["JH"],
    goals: [draw, rivalPower],
  },
  {
    success: "Turn complete",
    note: "Discarding the King gave you a second draw.",
    cards,
    rival,
    draws: ["KH", "9S"],
    goals: [draw, power, draw, discard],
  },
  {
    success: "Two Queens matched!",
    note: "No draw needed. Matching the main pile ends your turn.",
    cards: ["QH","3D","QS","2S"],
    rival,
    draws: [],
    pile: "QC",
    goals: [{move:{kind:"match",slots:[0,2]}}],
  },
  {
    success: "Wrong match = 2 penalty cards",
    note: "Both selected cards stay discarded. The new cards are hidden.",
    cards: ["QH","KD","6H","2S"],
    rival,
    draws: ["AS","2D"],
    pile: "QC",
    goals: [{move:{kind:"match",slots:[0,1]}}],
  },
  {
    success: "You win!",
    note: "Add up your cards. The lowest score wins.",
    cards: ["AH", "QD", "X1", "2S"],
    rival,
    draws: ["3H", "4D"],
    knock: true,
    goals: [{ move: { kind: "knock" } }],
  },
];

export type Selection = {
  own: number[];
  rival?: number;
  using?: boolean;
  focus?: boolean;
  table?: boolean;
};
type Target =
  | "own"
  | "stock"
  | "pile"
  | "held"
  | "maya"
  | "rival"
  | "button"
  | "watch"
  | "done";
export type Cue = {
  target: Target;
  title: string;
  hint?: string;
  button?: string;
  slot?: number;
};
const press = (title: string, button: string, hint?: string): Cue => ({
  target: "button",
  title,
  button,
  hint,
});
const pick = (title: string, hint?: string, slot?: number): Cue => ({
  target: "own",
  title,
  hint,
  slot,
});
export function guidance(
  i: number,
  goal: number,
  r: Room,
  s: Selection,
  now: number,
): Cue {
  const lesson = lessons[i],
    { own, rival, using, focus, table } = s;
  if (r.phase === "memory" && r.memoryStart) {
    return now < r.memoryStart
      ? {
          target: "watch",
          title: "Get ready",
          hint: "Your 2 cards will turn over.",
        }
      : {
          target: "watch",
          title: "Remember these cards",
          hint: "Keep their positions in mind.",
        };
  }
  if (r.phase === "peek")
    return {
      target: "watch",
      title: i === 6 ? "Remember Maya’s card" : "Remember your card",
      hint: "Only you can see it.",
    };
  if (r.knocker && r.phase !== "results")
    return {
      target: "watch",
      title: "Maya’s final turn",
      hint:
        r.phase === "draw"
          ? "Everyone else gets one last turn."
          : "Maya draws and discards.",
    };
  if (goal >= lesson.goals.length)
    return {
      target: "done",
      title: lesson.success,
      hint: lesson.note,
      button: "Continue",
    };
  if (i === 0) {
    if (!own.length)
      return pick("Tap any 2 cards", "You’ll see them for 5 seconds.");
    return own.length === 1
      ? pick("Choose 1 more card")
      : press("Press Ready", "Ready");
  }
  if(i===9){
    if(!own.length)return pick("Tap the first Queen","Match the Queen on the main pile without drawing.",0);
    if(own.length===1)return pick("Tap the other Queen","It’s in slot 3.",2);
    return press("Tap Match","Match","Both Queens go to the main pile.");
  }
  if(i===10){
    if(!own.length)return pick("Tap the Queen","Let’s practise a mixed-rank mistake.",0);
    if(own.length===1)return pick("Tap the King on purpose","It does not match the Queen.",1);
    return press("Try a wrong match","Match","Both cards go to the pile; you get 2 penalty cards.");
  }
  if (lesson.knock)
    return press("Tap Knock", "Knock", "By default, knock after 5 turns each.");
  if (r.phase === "draw") {
    if (i === 2)
      return {
        target: "pile",
        title: "Tap the Main pile",
        hint: "Take the King you can see.",
      };
    if (i === 8 && goal === 2)
      return {
        target: "stock",
        title: "Draw again!",
        hint: "It’s still your turn. Tap the Deck.",
      };
    return {
      target: "stock",
      title: "Tap the Deck",
      hint:
        i === 1
          ? "Draw a hidden card."
          : i === 4
            ? "Let’s try a wrong match on purpose."
            : undefined,
    };
  }
  if (i === 1) {
    if (!using)
      return {
        target: "held",
        title: "Tap your Ace",
        hint: "It’s worth 1 point. Aim low.",
      };
    return own.length
      ? press("Tap Replace", "Replace", "Swap the 10 for your Ace.")
      : pick("Choose the 10", "It’s in the first slot.", 0);
  }
  if (i === 2)
    return own.length
      ? press("Tap Replace", "Replace", "Replacing ends your turn.")
      : pick("Choose the first card", "A main pile card can only replace one of yours.", 0);
  if (i === 3) {
    if (!own.length) return pick("Tap the first 5", "Match the 5 you drew.", 0);
    if (own.length === 1)
      return pick("Tap the other 5", "Different suits still match.", 2);
    return press("Tap Match", "Match", "All three cards are 5s.");
  }
  if (i === 4)
    return own.length
      ? press(
          "Try a wrong match",
          "Match",
          "Practice only. Watch for 2 new cards.",
        )
      : pick(
          "Pick the 10 on purpose",
          "Your 4 won’t match. This is a demo.",
          0,
        );
  if (i === 5) {
    if (!using)
      return press(
        "Use your 7",
        "Peek own",
        "A 7 lets you check one of your cards.",
      );
    return own.length
      ? press("Confirm your peek", "Discard & peek")
      : pick("Choose a card to peek at");
  }
  if (i === 6 || i === 7) {
    if (table)
      return focus
        ? { target: "rival", title: "Choose one of Maya’s cards" }
        : { target: "maya", title: "Tap Maya’s hand" };
    if (rival === undefined)
      return press(
        i === 6 ? "Use your 8" : "Use your Jack",
        "Table",
        i === 6
          ? "Open the table to peek at a rival’s card."
          : "Open the table to swap cards blindly.",
      );
    if (i === 6)
      return press(
        "Confirm your peek",
        "Discard & peek",
        "You’ll see Maya’s card for 3 seconds.",
      );
    if (!own.length)
      return pick("Choose one of yours", "You’ll trade it for Maya’s card.");
    return press(
      "Confirm the swap",
      "Discard & swap",
      "Neither card will turn over.",
    );
  }
  return goal === 1
    ? press(
        "Discard your King",
        "Draw again",
        "A King from the Deck lets you draw again.",
      )
    : press("Discard the 9", "Discard", "This ends your turn.");
}
export function slotAllowed(cue: Cue, selected: number[], slot: number) {
  return (
    cue.target === "own" &&
    Number.isInteger(slot) &&
    slot >= 0 &&
    slot < 4 &&
    !selected.includes(slot) &&
    (cue.slot === undefined || cue.slot === slot)
  );
}
export function tutorialRoom(me: Profile, index: number, now: number) {
  const lesson = lessons[index];
  const r = lobby({ ...me, avatar: "", ready: true });
  r.settings.games = 1;
  r.settings.decks = 1;
  r.settings.jokers = 2;
  r.settings.minimum = 5;
  r.settings.seconds = 5;
  join(r, {
    id: "tutorial-rival",
    name: "Maya",
    handle: "maya",
    avatar: "",
    ready: true,
  });
  act(r, me.id, { kind: "start" }, now);
  r.players[0].cards = [...lesson.cards];
  r.players[1].cards = [...lesson.rival];
  r.pile = lesson.pile ? [lesson.pile] : [];
  const used = new Set([
    ...lesson.cards,
    ...lesson.rival,
    ...lesson.draws,
    ...r.pile,
  ]);
  r.stock = [
    ...deck().filter((c) => !used.has(c)),
    ...lesson.draws.slice().reverse(),
  ];
  if (lesson.memory)
    act(r, "tutorial-rival", { kind: "remember", slots: [0, 1] }, now);
  else {
    r.phase = "draw";
    r.memoryStart = undefined;
    r.deadline = 0;
    r.turn = 0;
  }
  if (lesson.knock) for (const p of r.players) p.turns = 5;
  return r;
}
export function tutorialMoveAllowed(index: number, goal: number, move: Play) {
  const expected = lessons[index]?.goals[goal]?.move;
  if (!expected || move.kind !== expected.kind) return false;
  const valid = (n: number | undefined) =>
    n !== undefined && Number.isInteger(n) && n >= 0 && n < 4;
  if (
    move.kind === "remember" &&
    (!move.slots ||
      move.slots.length !== 2 ||
      new Set(move.slots).size !== 2 ||
      !move.slots.every(valid))
  )
    return false;
  if (move.kind === "power" && index !== 8 && !valid(move.slot)) return false;
  if (
    move.kind === "power" &&
    index === 7 &&
    (move.slots?.length !== 1 || !valid(move.slots[0]))
  )
    return false;
  if (expected.source !== undefined && move.source !== expected.source)
    return false;
  if (expected.other !== undefined && move.other !== expected.other)
    return false;
  if (
    expected.slots &&
    (!move.slots ||
      move.slots.length !== expected.slots.length ||
      !expected.slots.every((s) => move.slots!.includes(s)))
  )
    return false;
  return true;
}
export function tutorialWait(r: Room) {
  if ((r.phase === "memory" && r.memoryStart) || r.phase === "peek")
    return r.deadline;
  return 0;
}
export function tutorialTick(r: Room, now: number) {
  const next = structuredClone(r);
  const memory = next.phase === "memory";
  tick(next, now);
  if (memory && next.phase === "draw") next.turn = 0;
  return next;
}
export function tutorialFinalTurn(r: Room, now: number) {
  const next = structuredClone(r);
  if (next.knocker && next.phase === "draw" && next.turn !== 0)
    act(
      next,
      next.players[next.turn].id,
      { kind: "draw", source: "stock" },
      now,
    );
  else if (next.knocker && next.phase === "held" && next.turn !== 0)
    act(next, next.players[next.turn].id, { kind: "discard" }, now);
  return next;
}
export const tutorialSnapshot = (room: Room, now: number) => ({
  board: view(room, room.host, now),
  room: "",
  version: 0,
  code: "",
  live: room.players.map((p) => p.id),
  now,
  received: now,
});
