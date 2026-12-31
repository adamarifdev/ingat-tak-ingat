// Seats are ordered clockwise relative to the local player, not by score.
export const RIVALS_PER_TABLE = 5;
export function clockwiseRivals<T extends {id:string}>(players: T[], self: string): T[] {
  const i = players.findIndex(p => p.id === self);
  if (i < 0) return players.filter(p => p.id !== self);
  return [...players.slice(i+1), ...players.slice(0,i)];
}
const positions = [
  [],
  ["top"],
  ["left","right"],
  ["left","top","right"],
  ["left","topLeft","topRight","right"],
  ["left","topLeft","top","topRight","right"],
] as const;
export function seatPositions(count: number): readonly string[] {
  return positions[Math.min(RIVALS_PER_TABLE, Math.max(0, count))];
}
// The overview is intentionally read-only and face-down, even during a private peek.
export function hiddenSlots(cards: (string|null)[]): ("?"|null)[] {
  return cards.map(c => c ? "?" : null);
}
