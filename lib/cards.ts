export type Card = string;
export const suits: Record<string, string> = { H: "♥", D: "♦", C: "♣", S: "♠" };
export const rank = (card: Card) => card.slice(0, -1);
export const red = (card: Card) => /[HD]$/.test(card);
export const face = (card: Card) =>
  rank(card) === "X" ? "Joker" : rank(card) + suits[card.at(-1)!];
export const value = (c: Card) =>
  rank(c) === "X"
    ? -1
    : rank(c) === "A"
      ? 1
      : rank(c) === "Q" && red(c)
        ? 0
        : Number(rank(c)) || 10;
export const power: Record<string, string> = {
  "7": "Peek at your card",
  "8": "Peek at a rival’s card",
  J: "Swap blindly",
  K: "Draw again",
};
export type Settings = {
  max: number;
  /** Optional for rooms created before configurable decks. */
  decks?: number;
  jokers?: number;
  seconds: number;
  games: number;
  minimum: number;
  limit: number;
  dares: string[];
};
export const defaults: Settings = {
  max: 6,
  decks: 1,
  jokers: 2,
  seconds: 5,
  games: 5,
  minimum: 5,
  limit: 0,
  dares: [
    "Do your best cat impression",
    "Sing the chorus of a song",
    "Tell a terrible joke",
    "Speak like a robot for a minute",
  ],
};
export type Profile = {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  ready: boolean;
};
export type Play = {
  kind: string;
  slots?: number[];
  other?: string;
  slot?: number;
  source?: string;
  settings?: Settings;
};
