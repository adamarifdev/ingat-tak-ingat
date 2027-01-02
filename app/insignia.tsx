import {
  Crown,
  Eye,
  Target,
  Flame,
  Ghost,
  ChessKing,
  ShieldCheck,
  Award,
  Spade,
  Feather,
  Brain,
  Compass,
  Diamond,
  Moon,
  Sun,
  Snowflake,
  ChessKnight,
  Hourglass,
} from "lucide-react";
import type { CosmeticItem } from "../lib/cosmetics";

const emblems: Record<string, typeof Crown> = {
  rookie: Spade,
  sharp: Feather,
  master: Brain,
  legend: Crown,
  navigator: Compass,
  keeper: Diamond,
  spectre: Moon,
  reborn: Flame,
  sage: Sun,
  frost: Snowflake,
  strategist: ChessKnight,
  timeless: Hourglass,
};
export function TitleMark({
  item,
  compact = false,
}: {
  item: CosmeticItem;
  compact?: boolean;
}) {
  const Icon = emblems[item.id] || Spade;
  return (
    <span
      className={"titleMark" + (compact ? " compact" : "")}
      data-rarity={item.rarity}
    >
      <Icon aria-hidden strokeWidth={1.6} />
      <span>{item.name}</span>
    </span>
  );
}
const medals: Record<string, [typeof Crown, string, string, number]> = {
  first_win: [Crown, "#31534a", "#f9d37d", 8],
  triple_match: [Eye, "#284d7e", "#a4d9f8", 6],
  perfect_knock: [Target, "#762844", "#ffcd9a", 12],
  five_streak: [Flame, "#853620", "#ffcb74", 5],
  ghost_hand: [Ghost, "#363554", "#c4b9fa", 9],
  king_chain: [ChessKing, "#582961", "#f7cb84", 7],
  survivor: [ShieldCheck, "#224e4b", "#8fe6cd", 6],
  veteran: [Award, "#57402a", "#ebcb8d", 10],
  speed_demon: [Flame, "#31534a", "#f9d37d", 6],
  lightning: [Sun, "#284d7e", "#a4d9f8", 7],
  four_match: [Eye, "#762844", "#ffcd9a", 8],
  untouchable: [ShieldCheck, "#57402a", "#ebcb8d", 9],
  knock_win: [Target, "#363554", "#c4b9fa", 10],
  comeback: [Crown, "#31534a", "#f9d37d", 11],
  marathon: [Compass, "#284d7e", "#a4d9f8", 12],
  loyal_5: [Hourglass, "#762844", "#ffcd9a", 6],
  loyal_10: [Hourglass, "#57402a", "#ebcb8d", 7],
  loyal_25: [Hourglass, "#363554", "#c4b9fa", 8],
  loyal_50: [Hourglass, "#31534a", "#f9d37d", 9],
  loyal_100: [Hourglass, "#284d7e", "#a4d9f8", 10],
  loyal_250: [Hourglass, "#762844", "#ffcd9a", 11],
};
export function MedalArt({ id }: { id: string }) {
  const [Icon, base, metal, n] = medals[id];
  const marks = Array.from({ length: 2 * n }, (_, i) => {
    const theta = (Math.PI * i) / n,
      r = i % 2 ? 39 : 48;
    return [50 + Math.sin(theta) * r, 50 - Math.cos(theta) * r]
      .map((v) => v.toFixed(1))
      .join(",");
  }).join(" ");
  return (
    <svg
      viewBox="0 0 100 110"
      className="medalArt"
      aria-hidden="true"
      fill={base}
      stroke={metal}
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M27 70l-8 35 14-8 9 10 8-31 8 31 9-10 14 8-8-35Z" />
      <polygon points={marks} fill={metal} />
      <polygon points={marks} transform="translate(5 5) scale(.9)" />
      <circle cx="50" cy="50" r="34" />
      <circle cx="50" cy="50" r="30" strokeDasharray="1.5 3" />
      <Icon x="31" y="31" size={38} color={metal} strokeWidth={1.7} />
      <path d="M45 82l5-5 5 5-5 5Z" fill={metal} />
    </svg>
  );
}
