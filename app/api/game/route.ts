import { InvalidRequest, networkId, readJson } from "../../../lib/http-guard";
import {validateAction} from "../../../lib/game-request";
import { randomInt,createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  check,
  join,
  lobby,
  Rule,
  view,
  type Room,
} from "../../../lib/engine";
import type { Profile } from "../../../lib/cards";
import { GAME_BUILD, UPDATE_MESSAGE, matchInProgress, needsCurrentBuild, outdatedPlayers, recordBuild } from "../../../lib/game-version";
import { withPracticeAccess } from "../../../lib/practice-access";
import { unchangedSync } from "../../../lib/sync-policy";
import {BOARD_WIRE,boardMeta,packBoard} from "../../../lib/board-wire";
import {advanceBot,scheduleBot,playWithBots,tickWithBots} from "../../../lib/party-bots";
export const runtime = "nodejs";
// The game database is in AWS ap-southeast-1 (Singapore).
export const preferredRegion = "sin1";
class RateLimit extends Rule {
  constructor(message:string,readonly retry:number){super(message)}
}
function checkResult(data:{error?:string; retry?:number}){
  if(!data?.error)return;
  if(data.retry || data.error.startsWith("Too many")) throw new RateLimit(data.error,data.retry||60);
  throw new Rule(data.error);
}
const respond = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      Vary: "Authorization",
      "X-Game-Build": GAME_BUILD,
    },
  });
export async function POST(req: Request) {
  const requestStarted = Date.now();
  try {
    const auth = req.headers.get("authorization");
    if (!auth || auth.length>8192 || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth))
      return respond({ error: "Please sign in." }, 401);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      cap = process.env.GAME_CAPABILITY;
    if (!url || !key || !cap)
      return respond({ error: "Server setup is still in progress." }, 503);
    const a = await readJson(req,16000);
    validateAction(a);
    const clientBuild = req.headers.get("x-game-build");
    if (needsCurrentBuild(a.kind) && clientBuild !== GAME_BUILD)
      return respond({ error: UPDATE_MESSAGE, updateRequired: true }, 409);
    const sb = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: { headers: { Authorization: auth } },
    });
    const activityToken=req.headers.get("x-game-activity");
    const rpc = async (op: string, args: Record<string, unknown> = {}) => {
      if(activityToken)args={...args,activityToken};
      // A move's initial read stays internal. Fetch cosmetics only for
      // snapshots that can actually reach a player.
      const endpoint = (op === "read" && a.kind === "sync") || op === "commit"
        ? "iti_table_api" : "iti_api";
      const { data, error } = await sb.rpc(endpoint, { cap, op, args });
      if (error) {
        if (error.code === "23505")
          throw new Rule(
            op === "profile"
              ? "That username is taken."
              : "Please try again or refresh your current party.",
          );
        if (error.code === "42501" || error.code === "PGRST301")
          throw new Rule("Please sign in again.");
        throw new Error("Database unavailable");
      }
      checkResult(data);
      return data;
    };
    const social = async (op:string,args:Record<string,unknown>={}) => {
      const {data,error}=await sb.rpc("iti_social",{cap,op,args});
      if(error)throw new Rule("Friends are temporarily unavailable.");
      checkResult(data);
      return data;
    };
    if (a.kind === "playerCard" || a.kind === "saveAppearance" || a.kind==="inspectCosmetic") {
      const op=a.kind==="playerCard"?"get":a.kind==="inspectCosmetic"?"inspect":"save";
      if(op==="get")check(typeof a.handle==="string" && /^[a-z0-9_]{3,20}$/.test(a.handle),"Invalid username.");
      const args=op==="get"?{handle:a.handle,result:a.result}:op==="inspect"?{item:a.item}:{back:a.back,theme:a.theme,title:a.title};
      const {data,error}=await sb.rpc("iti_player_card",{cap,op,args});
      if(error)throw new Rule("Player profiles are temporarily unavailable.");
      checkResult(data);
      return respond(data);
    }
    if (a.kind === "social") {
      check(["list","request","accept","remove","invite","dismiss"].includes(a.op),"Unknown friend action.");
      if(["request","accept","remove","invite"].includes(a.op)) check(typeof a.handle==="string" && /^[a-z0-9_]{3,20}$/.test(a.handle),"Enter a valid username.");
      if(a.op==="dismiss") check(typeof a.room==="string" && /^[0-9a-f-]{36}$/.test(a.room),"Invalid invitation.");
      return respond({social:await social(a.op,{handle:a.handle,room:a.room})});
    }
    if (a.kind === "home") {
      // Independent reads overlap for returning players. A first-time profile
      // may not exist when social starts; its optional result can be omitted.
      const [home,inbox,look]=await Promise.all([
        rpc("home"),social("list").catch(()=>undefined),
        sb.rpc("iti_player_card",{cap,op:"look",args:{back:a.cached?.back,theme:a.cached?.theme,title:a.cached?.title}}).then(({data})=>data?.wardrobe,()=>undefined),
      ]);
      const data=withPracticeAccess(home);
      return respond({...data,social:inbox,wardrobe:look});
    }
    if (a.kind === "activity") return respond(await rpc("activity"));
    if (a.kind === "tutorial") return respond(await rpc("tutorial",{status:a.status}));
    if (a.kind === "stats") return respond(await rpc("stats"));
    if (a.kind === "history")
      return respond(
        await rpc("history", {
          offset:
            Number.isSafeInteger(a.offset) && a.offset >= 0 ? a.offset : 0,
        }),
      );
    if (a.kind === "profile") {
      check(
        typeof a.name === "string" &&
          typeof a.handle === "string" &&
          /^[a-zA-Z0-9_]{3,20}$/.test(a.handle) &&
          a.name.trim().length > 0 &&
          a.name.length <= 30,
        "Use 3–20 letters, digits or underscores for your username and enter a display name.",
      );
      return respond(
        withPracticeAccess(await rpc("profile", {
          handle: a.handle.toLowerCase(),
          name: a.name.trim(),
        })),
      );
    }
    const network = ["create","join"].includes(a.kind) ? networkId(req,cap) : undefined;
    const profile = (p: Profile) => ({
      id: p.id,
      handle: p.handle,
      name: p.name,
      avatar: p.avatar,
      ready: false,
    });
    const send = (d: {
      body: Room;
      backs?: Record<string, string>;
      actor: string;
      version: number;
      room: string;
      code: string;
      live: string[];
      left?: boolean;
    }) => {
      if (d.left) return respond({ left: true });
      const now = Date.now();
      const board=view(d.body,d.actor,now,d.backs);
      // Never pack the unfiltered room. Old clients still receive a regular
      // board, so updates do not interrupt a match already in progress.
      const compact=req.headers.get("x-game-wire")===BOARD_WIRE;
      const tag=compact?createHash("sha256").update(JSON.stringify(boardMeta(board))).digest("base64url").slice(0,22):"";
      const sameRoom=a.room===d.room;
      // Results are immutable for this game ID apart from readiness. Require a
      // matching roster/appearance tag and an explicit final snapshot cursor.
      const delta=compact && sameRoom && board.phase==="results" && !board.players.some(p=>p.bot) &&
        req.headers.get("x-game-result")===board.gameId && req.headers.get("x-game-meta")===tag;
      const payload=delta ? {readyState:board.players.map(p=>p.ready)} : compact?{compactBoard:packBoard(board,tag,sameRoom?req.headers.get("x-game-meta"):null,sameRoom?req.headers.get("x-game-events"):null)}:{board};
      return respond({
        ...payload,
        version: d.version,
        room: d.room,
        code: d.code,
        live: [...(d.live || []),...board.players.filter(p=>p.bot).map(p=>p.id)],
        now,
        serverElapsed: now - requestStarted,
      });
    };
    if (a.kind === "create") {
      const { me } = await rpc("home");
      check(me?.handle);
      for (let i = 0; i < 5; i++) {
        try {
          return send(
            await rpc("create", {
              body: { ...lobby(profile(me)), clientBuilds: { [me.id]: GAME_BUILD } },
              network,
              code: String(randomInt(10000)).padStart(4, "0"),
            }),
          );
        } catch (e) {
          if (
            i === 4 ||
            !(e instanceof Rule) ||
            !e.message.startsWith("Please try")
          )
            throw e;
        }
      }
    }
    if (a.kind === "join")
      check(
        typeof a.code === "string" && /^\d{4}$/.test(a.code),
        "Enter four digits.",
      );
    for (let i = 0; i < (a.kind==="roundReady" ? 14 : 4); i++) {
      const d =
        a.kind === "join"
          ? await rpc("join", { code: a.code, network, invitedRoom:a.invitedRoom })
          : await rpc("read", a.kind === "sync"
              ? { knownRoom: a.room, knownVersion: a.version }
              : {});
      if (d.left) return respond({ left: true });
      if (a.kind === "join" && a.invitedRoom) check(a.invitedRoom === d.room,"This invitation has expired.");
      const r: Room = d.body,
        now = Date.now();
      const wasResults=r.phase==="results";
      // Closing is intentional even if a memory/peek timer expired meanwhile.
      let progressed = a.kind === "close" ? false : tickWithBots(r, now);
      if(a.kind==="sync"&&!progressed){
        progressed=advanceBot(r,now,d.version+1);
        if(!progressed)progressed=scheduleBot(r,now);
      }
      // Existing live rounds keep accepting their old clients. At safe
      // boundaries, every seated client reports its actual loaded release.
      const buildChange = !matchInProgress(r.phase) || a.kind === "join"
        ? recordBuild(r.clientBuilds, d.actor, clientBuild)
        : undefined;
      if (buildChange) r.clientBuilds = buildChange;
      if (needsCurrentBuild(a.kind)) {
        const old = outdatedPlayers(r.players, r.clientBuilds, GAME_BUILD);
        if (old.length) return respond({ error: "Waiting for players to restart and update: " + old.join(", ") }, 409);
      }
      if (a.kind === "join") join(r, profile(d.profile));
      else if (!progressed && a.kind === "sync") {
        if (!buildChange) {
          if (unchangedSync(a, d)) return respond({ unchanged: true, room: d.room, version: d.version, live: [...(d.live || []),...r.players.filter(p=>p.bot).map(p=>p.id)], now });
          return send(d);
        }
      } else if (a.kind === "roundReady") {
        // Rebase across other seats only. The database locks the room and
        // compares d.version on commit, including the last vote + redeal.
        check(!progressed && a.room===d.room && a.gameId===r.gameId &&
          r.phase==="results" && r.game<r.settings.games && a.version<=d.version && a.version>=(r.resultVersion??1),
          "This game has already ended.");
        const voter=r.players.find(p=>p.id===d.actor);
        check(voter);
        const last=r.readyRevision?.[d.actor] ?? 0;
        if (last && voter.ready===a.ready && !buildChange)
          return send(d);
        check(a.version>=last, "Your readiness changed. Try again.");
        playWithBots(r,d.actor,a,now,d.version+1);
      } else if (!progressed) {
        // Different players may choose their two cards simultaneously. Never rebase a normal turn.
        const concurrentMemory =
          a.kind === "remember" &&
          r.phase === "memory" &&
          a.version <= d.version && r.gameId === a.gameId;
        check(
          (a.version === d.version || concurrentMemory) && a.room === d.room && a.gameId===r.gameId,
          "The table changed. Try again.",
        );
        playWithBots(r,d.actor,a,now,d.version+1);
      }
      scheduleBot(r,now);
      if(!wasResults && r.phase==="results") r.resultVersion=d.version+1;
      const next = await rpc("commit", {
        room: d.room,
        version: d.version,
        action: progressed ? "sync" : a.kind,
        invitedRoom: a.invitedRoom,
        code: d.code,
        body: r,
      });
      if (!next.retry) return send(next);
    }
    return respond({ error: "The table is busy. Please retry." }, 409);
  } catch (e) {
    if (e instanceof InvalidRequest) return respond({error:e.message},e.status);
    if (e instanceof RateLimit) {
      console.warn(JSON.stringify({event:"game_rate_limited"}));
      const response=respond({error:e.message,retry:e.retry},429);
      response.headers.set("Retry-After",String(e.retry));
      return response;
    }
    if (e instanceof Rule) {
      console.warn(JSON.stringify({event:"game_request_denied"}));
      return respond({error:e.message},400);
    }
    return respond(
      { error: "Could not reach the game. Reconnect and try again." },
      503,
    );
  }
}
