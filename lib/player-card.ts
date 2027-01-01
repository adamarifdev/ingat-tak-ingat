import type { Cosmetics } from "./cosmetics";
export type PlayerCard = {
  fresh?: string[];
  collectionTest?: boolean;
  reveals?: string[];
  id: string;
  handle: string;
  name: string;
  avatar?: string;
  stats: {
    games: number;
    wins: number;
    winRate: number;
    longest: number;
    hits: number;
    zeros: number;
  };
  appearance: Cosmetics;
  appearanceSaved: boolean;
  badges: string[];
  history: {
    game: string;
    ended: string;
    n: number;
    score: number;
    place: number;
    total: number;
  }[];
};
