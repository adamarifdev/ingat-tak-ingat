import type { Cosmetics } from "./cosmetics";
import type { PerformanceStats } from "./activity";
export type PlayerCard = {
  fresh?: string[];
  collectionTest?: boolean;
  reveals?: string[];
  id: string;
  handle: string;
  name: string;
  avatar?: string;
  stats: PerformanceStats & {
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
