import { achievements } from "./achievements";

export type Cosmetics = { back: string; theme: string; title: string };
export type Progress = {
  games: number;
  wins: number;
  collectionTest?: boolean;
  longest?: number;
  bestMatch?: number;
  bestChain?: number;
  penaltyWin?: number;
  playSeconds?: number;
};
export type Category = keyof Cosmetics | "badges";
export type Rarity =
  "Common" | "Uncommon" | "Rare" | "Epic" | "Legendary" | "Mythic";
export type CosmeticItem = {
  id: string;
  name: string;
  set: string;
  wins: number;
  games: number;
  rarity: Rarity;
  description?: string;
};
export const defaultCosmetics: Cosmetics = {
  back: "classic",
  theme: "emerald",
  title: "rookie",
};
function item(
  id: string,
  name: string,
  set: string,
  rarity: Rarity,
  wins = 0,
  games = 0,
): CosmeticItem {
  return { id, name, set, rarity, wins, games };
}
export const cardBacks = [
  item("classic", "Classic Red", "Classic", "Common"),
  item("sapphire", "Sapphire Tide", "Ocean", "Uncommon", 1),
  item("midnight", "Midnight", "Celestial", "Rare", 3),
  item("royal", "Royal Court", "Royal", "Epic", 10),
  item("songket", "Songket", "Heritage", "Epic", 0, 15),
  item("kucing", "Kucing Club", "Kucing", "Legendary", 20),
  item("atlas", "Celestial Atlas", "Celestial", "Epic", 0, 50),
  item("dragon", "Golden Dragon", "Dragon", "Legendary", 35),
  item("sakura", "Sakura", "Sakura", "Legendary", 0, 100),
  item("malayan", "Malayan Heritage", "Heritage", "Legendary", 50),
  item("eternal-cat", "Eternal Kucing", "Kucing", "Mythic", 100),
  item("phantom", "The Phantom", "Phantom", "Mythic", 150),
  item("jade", "Jade Dynasty", "Dynasty", "Legendary", 0, 200),
  item("phoenix", "Crimson Phoenix", "Phoenix", "Mythic", 125),
  item("alchemist", "The Alchemist", "Alchemy", "Legendary", 0, 250),
  item("arctic", "Arctic Glass", "Frost", "Mythic", 175),
  item("grandmaster", "The Grandmaster", "Grandmaster", "Mythic", 250),
  item("memory", "Eternal Memory", "Memory", "Mythic", 500),
];
export const tableThemes = [
  item("emerald", "The Original", "Classic", "Common"),
  item("ocean", "Indigo Room", "Ocean", "Uncommon", 0, 3),
  item("plum", "Velvet Room", "Velvet", "Rare", 0, 10),
  item("noir", "Royal Lounge", "Royal", "Epic", 0, 25),
  item("nusantara", "Nusantara", "Heritage", "Epic", 0, 15),
  item("kucing", "Kucing Corner", "Kucing", "Legendary", 0, 40),
  item("observatory", "Celestial Observatory", "Celestial", "Epic", 0, 75),
  item("palace", "Dragon Palace", "Dragon", "Legendary", 45),
  item("garden", "Sakura Garden", "Sakura", "Legendary", 0, 125),
  item("istana", "Istana", "Heritage", "Legendary", 65),
  item("lounge", "Phantom Lounge", "Phantom", "Mythic", 110),
  item("kingdom", "Kucing Kingdom", "Kucing", "Mythic", 160),
];
export const playerTitles = [
  item("rookie", "Rookie", "Classic", "Common"),
  item("sharp", "Sharp Memory", "Ocean", "Uncommon", 1),
  item("master", "Memory Master", "Velvet", "Rare", 5),
  item("legend", "Table Legend", "Royal", "Epic", 20),
  item("navigator", "Star Navigator", "Celestial", "Epic", 0, 60),
  item("keeper", "Jade Keeper", "Dynasty", "Legendary", 0, 180),
  item("spectre", "Night Spectre", "Phantom", "Legendary", 90),
  item("reborn", "Flame Reborn", "Phoenix", "Mythic", 135),
  item("sage", "Golden Sage", "Alchemy", "Legendary", 0, 270),
  item("frost", "Winter Regent", "Frost", "Mythic", 180),
  item("strategist", "Grand Strategist", "Grandmaster", "Mythic", 260),
  item("timeless", "Timeless", "Memory", "Mythic", 450),
];
const badgeRanks: Record<(typeof achievements)[number]["id"], Rarity> = {
  first_win: "Uncommon",
  triple_match: "Rare",
  perfect_knock: "Epic",
  five_streak: "Legendary",
  ghost_hand: "Rare",
  king_chain: "Epic",
  survivor: "Legendary",
  veteran: "Rare",
  speed_demon: "Rare",
  lightning: "Epic",
  four_match: "Epic",
  untouchable: "Rare",
  knock_win: "Rare",
  comeback: "Epic",
  marathon: "Legendary",
  loyal_5: "Uncommon",
  loyal_10: "Rare",
  loyal_25: "Epic",
  loyal_50: "Epic",
  loyal_100: "Legendary",
  loyal_250: "Mythic",
};
export const lists: Record<Category, readonly CosmeticItem[]> = {
  back: cardBacks,
  theme: tableThemes,
  title: playerTitles,
  badges: achievements.map((a) => ({
    ...item(a.id, a.name, "Achievements", badgeRanks[a.id]),
    description: a.description,
  })),
};
export function isOwned(item: CosmeticItem, progress: Progress) {
  return (
    !item.description &&
    (progress.collectionTest === true || (item.wins <= progress.wins &&
    item.games <= progress.games))
  );
}
export function unlockLabel(i: CosmeticItem) {
  return (
    i.description ||
    (i.wins
      ? i.wins + (i.wins === 1 ? " win" : " wins")
      : i.games
        ? i.games + " games"
        : "Default")
  );
}
export function milestone(i: CosmeticItem, p: Progress, owned: boolean) {
  if (i.wins || i.games)
    return [
      i.wins ? p.wins : p.games,
      i.wins || i.games,
      i.wins ? (i.wins === 1 ? "win" : "wins") : "games",
    ] as const;
  if(i.id.startsWith("loyal_"))return [Math.floor((p.playSeconds||0)/3600),Number(i.id.slice(6)),"hours"] as const;
  switch (i.id) {
    case "veteran":
      return [p.games, 25, "games"] as const;
    case "five_streak":
      return [p.longest || 0, 5, "in a row"] as const;
    case "triple_match":
      return [p.bestMatch || 0, 3, "cards"] as const;
    case "king_chain":
      return [p.bestChain || 0, 3, "Kings"] as const;
    case "survivor":
      return [p.penaltyWin || 0, 6, "penalties"] as const;
    default:
      return [owned ? 1 : 0, 1, i.description ? "" : "Default"] as const;
  }
}
export function validCosmetics(
  value: Partial<Cosmetics>,
  progress: Progress,
): Cosmetics {
  return {
    back:
      cardBacks.find((x) => x.id === value.back && isOwned(x, progress))?.id ||
      "classic",
    theme:
      tableThemes.find((x) => x.id === value.theme && isOwned(x, progress))
        ?.id || "emerald",
    title:
      playerTitles.find((x) => x.id === value.title && isOwned(x, progress))
        ?.id || "rookie",
  };
}
export function fanOverlap(count: number) {
  // Preserve the four-card fan's width (3.76 card widths) by overlapping
  // additional cards, not scaling them. A page holds at most six cards.
  return count <= 4 ? 0.08 : (count - 3.76) / (count - 1);
}
