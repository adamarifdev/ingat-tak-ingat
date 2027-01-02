export type GameSound = "shuffle" | "deal" | "tap" | "turn" | "draw" | "flip" | "discard" | "replace" | "match" | "miss" | "swap" | "knock" | "peek" | "king" | "win" | "finish";
export function eventSound(kind?: string): GameSound | undefined {
  switch(kind) {
    case "draw": case "discard": case "replace": case "match": case "miss": case "swap": case "knock": case "peek": case "king": return kind;
    default: return undefined;
  }
}
// Never replay old sounds after a reconnect or on mounting a table.
export function freshSound(last: string | undefined, events: {id?:string;kind:string}[]) {
  const e = events.at(-1);
  if (!e?.id || !last || e.id === last) return undefined;
  return eventSound(e.kind);
}
export function scoreAt(score: number, progress: number) {
  const p = Math.max(0,Math.min(1,progress));
  return p === 1 ? score : Math.trunc(score * (1 - (1-p)**3));
}
