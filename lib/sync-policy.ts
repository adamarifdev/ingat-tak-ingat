// Room revisions, not release/build identifiers.
export function unchangedSync(request: {kind?: string; room?: string; version?: number}, current: {room: string; version: number}) {
  return request.kind === "sync" && request.room === current.room && request.version === current.version;
}
export function newerRevision(current: number | undefined, incoming: unknown) {
  return typeof incoming === "number" && Number.isSafeInteger(incoming) && (current === undefined || incoming > current);
}
export function sameMembers(a: string[], b: string[]) {
  return a.length === b.length && a.every(id => b.includes(id));
}
