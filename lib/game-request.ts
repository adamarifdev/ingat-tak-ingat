import { InvalidRequest } from "./http-guard";
const fields: Record<string, string[]> = {
  home: ["cached"],
  activity: [],
  tutorial: ["status"],
  stats: [],
  history: ["offset"],
  profile: ["handle", "name"],
  playerCard: ["handle", "result"],
  saveAppearance: ["back", "theme", "title", "reward"],
  inspectCosmetic: ["item"],
  social: ["op", "handle"],
  create: [],
  join: ["code", "invitedRoom"],
  sync: [],
  ready: [],
  start: [],
  leave: [],
  close: [],
  next: [],
  roundReady: ["ready"],
  addBot: ["difficulty","name"],
  editBot: ["other","difficulty","name"],
  remove: ["other"],
  transfer: ["other"],
  settings: ["settings"],
  remember: ["slots"],
  draw: ["source"],
  knock: [],
  replace: ["slots"],
  match: ["slots"],
  discard: [],
  power: ["slots", "slot", "other"],
};
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const wardrobe = ["back", "theme", "title"];
function only(x: unknown, keys: string[]) {
  return (
    !!x &&
    typeof x === "object" &&
    !Array.isArray(x) &&
    Object.keys(x).every((k) => keys.includes(k))
  );
}
export function validateAction(a: Record<string, any>) {
  if (
    typeof a.kind !== "string" ||
    !Object.hasOwn(fields, a.kind) ||
    !only(a, ["kind", "room", "version", "gameId", ...fields[a.kind]])
  )
    throw new InvalidRequest();
  for (const k of ["room", "other", "result", "invitedRoom", "gameId"]) {
    if (k === "gameId" && a[k] === "") continue;
    if (k in a && (typeof a[k] !== "string" || !uuid.test(a[k])))
      throw new InvalidRequest();
  }
  if (
    "version" in a &&
    (!Number.isSafeInteger(a.version) ||
      a.version < 1 ||
      a.version > 2147483647)
  )
    throw new InvalidRequest();
  if (
    "offset" in a &&
    (!Number.isSafeInteger(a.offset) || a.offset < 0 || a.offset > 2147483647)
  )
    throw new InvalidRequest();
  if (
    "slots" in a &&
    (!Array.isArray(a.slots) ||
      a.slots.length > 512 ||
      !a.slots.every(Number.isSafeInteger))
  )
    throw new InvalidRequest();
  if ("slot" in a && !Number.isSafeInteger(a.slot)) throw new InvalidRequest();
  if (
    "settings" in a &&
    !only(a.settings, [
      "max",
      "decks",
      "jokers",
      "games",
      "minimum",
      "seconds",
      "limit",
      "dares",
    ])
  )
    throw new InvalidRequest();
  if ("cached" in a && !only(a.cached, wardrobe)) throw new InvalidRequest();
  for (const k of [...wardrobe, "item", "reward"]) {
    const v = a.cached ?? a;
    if (
      k in v &&
      (typeof v[k] !== "string" || !/^[a-z0-9_:-]{1,80}$/.test(v[k]))
    )
      throw new InvalidRequest();
  }
  if(["addBot","editBot"].includes(a.kind)&&(!["Easy","Medium","Hard","Expert"].includes(a.difficulty)||(a.kind==="editBot"&&!a.other)||("name" in a&&(typeof a.name!=="string"||a.name.length>20||/[\p{Cc}\p{Cf}]/u.test(a.name)))))throw new InvalidRequest();
  if (a.kind === "roundReady" && (!a.room || !a.gameId || !a.version || typeof a.ready !== "boolean"))
    throw new InvalidRequest();
  if (a.kind === "tutorial" && !["completed","skipped"].includes(a.status)) throw new InvalidRequest();
  if (
    a.kind === "profile" &&
    (typeof a.name !== "string" || /[\p{Cc}\p{Cf}]/u.test(a.name))
  )
    throw new InvalidRequest();
}
