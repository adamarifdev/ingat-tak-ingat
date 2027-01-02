// A release identifier, not the room's optimistic concurrency version.
export const GAME_BUILD = process.env.NEXT_PUBLIC_GAME_BUILD || "local-dev";
export const UPDATE_MESSAGE = "Update Available — Restart Game";
export function matchInProgress(phase?: string) {
  return !!phase && ["memory", "draw", "held", "peek"].includes(phase);
}
export function needsCurrentBuild(kind: string) {
  return ["create", "join", "start", "next", "roundReady", "addBot", "editBot"].includes(kind);
}
export function outdatedPlayers(
  players: {id: string; name: string; bot?: string}[],
  versions: Record<string, string> | undefined,
  build: string,
) {
  return players.filter(p => !p.bot && versions?.[p.id] !== build).map(p => p.name);
}
export function recordBuild(versions: Record<string, string> | undefined, player: string, build: unknown) {
  const value = typeof build === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(build) ? build : "legacy";
  if (versions?.[player] === value) return undefined;
  return { ...versions, [player]: value };
}
