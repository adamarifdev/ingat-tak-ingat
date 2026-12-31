// Browser-only adapter for the local simulator. Multiplayer uses node:crypto.
export function randomUUID() {
  return crypto.randomUUID();
}
export function randomInt(max: number) {
  return Math.floor(Math.random() * max);
}
