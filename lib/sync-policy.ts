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

// A lost compact base must request an actual board even if the room revision
// did not change. Omit the version rather than sending a magic revision.
export function syncCursor(current?:{room:string;version:number},full=false){
 return {room:current?.room,version:full?undefined:current?.version};
}
// Foreground-only exponential recovery, bounded to avoid a reconnect storm.
export function recoveryDelay(failures:number){
 return Math.min(8000,400*2**Math.min(5,Math.max(0,failures)));
}
// Lifecycle notifications often arrive as a batch on iOS. A fresh accepted
// board covers the batch, but never suppress a genuinely offline recovery.
export function resumeNeeded(connection:string,lastActivity:number,now:number){
 return connection!=="online"||now-lastActivity>=750;
}
