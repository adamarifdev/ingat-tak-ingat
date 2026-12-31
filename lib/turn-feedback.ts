// A turn is identified by the round and completed-turn count, not the
// snapshot revision. Drawing, syncing, switching views and King redraws
// must not trigger another alert.
export function turnCueKey(board: {gameId:string; phase:string; actor?:string|null; players:{id:string;turns:number}[]}, id:string) {
  if (board.phase !== "draw" || board.actor !== id) return undefined;
  const me = board.players.find(p => p.id === id);
  return me ? JSON.stringify([board.gameId, id, me.turns]) : undefined;
}
export const TURN_VIBRATION = [70, 50, 110];
