"use client";
import { lazy, Suspense, useEffect, useState, useRef, type ReactNode, type ComponentProps } from "react";
import { Verification } from "./verification";
import { RecoveryForm } from "./recovery-form";
import { createClient, type Session } from "@supabase/supabase-js";
import {
  CircleHelp,
  FlaskConical,
  Settings2,
  LogOut,
  History,
  Trophy,
  Medal,
  Plus,
  KeyRound,
  ArrowLeft,
  ArrowRight,
  UserRound,
  Volume2,
  Smartphone,
  BookOpen,
  Check,
  Spade,
  Eye,
  EyeOff,
  Palette,
  Users,
} from "lucide-react";
import type { Board } from "../lib/engine";
import type { Play, Profile } from "../lib/cards";
import { Table, Avatar } from "./table";
import {AvatarEditor} from "./avatar-editor";
import { TitleMark } from "./insignia";
import { Customize,Reward } from "./customize";
import { Friends } from "./friends";
import { PlayerProfile } from "./player-card";
import type {PlayerCard} from "../lib/player-card";
import { emptySocial, type Social } from "../lib/social";
import { defaultCosmetics, validCosmetics, playerTitles, type Cosmetics, type Progress } from "../lib/cosmetics";
import { FitStage, Paged } from "./viewport";
import { GAME_BUILD, UPDATE_MESSAGE, matchInProgress, needsCurrentBuild } from "../lib/game-version";
import { newerRevision, sameMembers } from "../lib/sync-policy";
import { TURN_VIBRATION } from "../lib/turn-feedback";
import { gameSound, unlockAudio } from "./game-audio";
import type { GameSound } from "../lib/game-feedback";
import {homePreviewKey,readHomePreview,type HomePreview} from "../lib/startup";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const db =
  typeof window !== "undefined" && url && key
    ? createClient(url, key, {
        auth: {
          flowType: "pkce",
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
      })
    : null;
const Practice = lazy(() => import("./practice"));
const Tutorial = lazy(() => import("./tutorial"));
import {TutorialWelcome} from "./tutorial-welcome";
import {tutorialPendingKey,type TutorialStatus} from "../lib/tutorial-status";
type Me = Profile & { practiceBots?: string[] };
export type Snapshot = {
  board: Board;
  room: string;
  version: number;
  code: string;
  live: string[];
  now: number;
  received: number;
};
type Stat = Profile & Record<string, number>;
type Past = {
  game: string;
  ended: string;
  place: number;
  n: number;
  total: number;
  score: number;
  punished: boolean;
  dare: string;
  last_game: boolean;
  set_place: number;
};
type Payload = Partial<Snapshot> & {
  tutorialEligible?: boolean;
  tutorialSaved?: boolean;
  me?: Me;
  social?: Social;
  playerCard?: PlayerCard;
  appearance?: Cosmetics;
  wardrobe?: Progress & {id:string;selected?:Cosmetics};
  active?: string;
  stats?: Stat[];
  history?: Past[];
  error?: string;
  updateRequired?: boolean;
  unchanged?: boolean;
  serverElapsed?: number;
  left?: boolean;
};
const categories: Record<string, string> = {
  wins: "Game wins",
  setWins: "Set wins",
  winRate: "Win rate",
  average: "Best average score",
  safe: "Successful knocks",
  longest: "Longest streak",
};
const labels = {
  ...categories,
  games: "Games played",
  sets: "Sets played",
  setRate: "Set win rate",
  lowest: "Lowest score",
  failed: "Failed knocks",
  knockRate: "Knock success",
  hits: "Matches",
  misses: "Missed matches",
  matchRate: "Match success",
  zeros: "Zero-card wins",
  punishments: "Punishments",
  current: "Current streak",
};
function metric(p: Stat | undefined, k: string) {
  return p?.[k] == null
    ? ["average", "lowest"].includes(k)
      ? "—"
      : "0" + (k.endsWith("Rate") ? "%" : "")
    : p[k] + (k.endsWith("Rate") ? "%" : "");
}
function PasswordInput(props: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="passwordField">
      <input {...props} type={visible ? "text" : "password"} />
      <button type="button" className="passwordToggle"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible} onClick={() => setVisible((v) => !v)}>
        {visible ? <EyeOff /> : <Eye />}
      </button>
    </span>
  );
}
function Guide() {
  return (
    <div className="guide"><Paged label="Rules" items={[
      <div key="basics"><h3>Remember two</h3>
      <p>
        Choose any two of your four cards. You get 5 or 10 seconds to look.
        Remember their positions. Empty spaces stay empty.
      </p>
      <h3>Draw one</h3>
      <p>
        On your turn take the hidden top card or the visible discard. Replace
        one card, discard your draw, use its power, or match. Replaced cards go
        face up on the pile.
      </p>
      </div>, <div key="matches"><h3>Match by rank</h3>
      <p>
        Select one or more slots with the same rank as your draw. Suits and
        colours don’t matter. If even one is wrong, discard the whole selection
        and the drawn card, then take two hidden penalty cards. Refill the failed slots first, then add new slots.
        Your last selection goes on top of the pile.
      </p>
      </div>, <div key="powers"><h3>Use a power</h3>
      <p>
        Only a card drawn from the hidden pile and discarded directly can use a
        power. A match or replacement never triggers one.
      </p>
      {[
        ["7", "Peek at one of your cards."],
        ["8", "Peek at one opponent’s card."],
        ["J", "Blindly swap a card with an opponent."],
        ["K", "Draw again. You can chain Kings."],
      ].map(([k, v]) => (
        <div className="row" key={k}>
          <strong>{k}</strong>
          {v}
        </div>
      ))}
      </div>, <div key="knocking"><h3>Knock instead of drawing</h3>
      <p>
        Once everyone completes the minimum turns (normally five), knock to give
        each other player one last turn. Finish first or second to stay safe. A
        failed knock earns the same punishment as the highest score, once.
      </p>
      </div>, <div key="scores"><h3>Lowest score wins</h3>
      <p>
        Clear your cards to win immediately with −2. Otherwise the game ends
        after the last turn or when the draw pile runs out. Finish the last
        draw’s action before scoring. If there aren’t enough penalty cards, take
        what’s left. Ties share a place. Ace is 1, numbers count at face value,
        J, black Q and K are 10. Red Q is 0 and Joker is −1.
      </p>
      <p>
        Everyone tied for highest score gets the same punishment. Keep it
        safe and voluntary. Lowest total wins the set, usually five games. No
        extra punishment.
      </p></div>
    ]}/></div>
  );
}
function feedback(sound: boolean, buzz: boolean, turn = false) {
  if (buzz) navigator.vibrate?.(turn ? TURN_VIBRATION : 28);
  if (sound) gameSound(turn ? "turn" : "tap");
}
export default function Page() {
  const [session, setSession] = useState<Session | null>(null),
    [me, setMe] = useState<Me>(),
    [ready, setReady] = useState(false);
  const [page, setPage] = useState(""),
    [msg, setMsg] = useState(""),
    [code, setCode] = useState(""),
    [snap, setSnap] = useState<Snapshot>();
  const [sound, setSound] = useState(false),
    [buzz, setBuzz] = useState(false),
    [pending, setPending] = useState(false);
  const [connection, setConnection] = useState<"online" | "offline" | "recovering">("online");
  const connectionRef = useRef<"online" | "offline" | "recovering">("online");
  function connectionState(value: "online" | "offline" | "recovering") {
    connectionRef.current = value;
    setConnection(value);
  }
  const soundEffect = (kind: GameSound) => { if (sound) gameSound(kind); };
  const [stats, setStats] = useState<Stat[]>([]),
    [sort, setSort] = useState("wins"),
    [past, setPast] = useState<Past[]>([]);
  const busy = useRef(false),
    ref = useRef<Snapshot | undefined>(undefined),
    syncing = useRef(false),
    queued = useRef(false);
  const wantedRevision = useRef<{ room: string; version: number } | undefined>(undefined);
  const lastRoomActivity = useRef(0);
  const user = session?.user.id;
  const [social,setSocial]=useState<Social>(emptySocial);
  const [profileCard,setProfileCard]=useState<PlayerCard>();
  const [profileHandle,setProfileHandle]=useState("");
  const [profileBack,setProfileBack]=useState("Friends");
  const [rewards,setRewards]=useState<string[]>([]);
  const [cosmetics,setCosmetics] = useState<Cosmetics>(defaultCosmetics);
  const [progress,setProgress] = useState<Progress>({games:0,wins:0});
  const cachedLook=useRef<Cosmetics|undefined>(undefined);
  const [progressLoaded,setProgressLoaded] = useState(false);
  useEffect(()=>{
    setSocial(emptySocial);
    setRewards([]);
    setProfileCard(undefined);
    setProfileHandle("");
    setProgressLoaded(false);
    setProgress({games:0,wins:0});
    cachedLook.current=undefined;
    setCosmetics(defaultCosmetics);
    if(!user)return;
    try {
      const saved=JSON.parse(localStorage.getItem("iti.cosmetics."+user)||"null");
      if(saved?.progress && saved?.selected){
        setProgress(saved.progress);
        cachedLook.current=validCosmetics(saved.selected,saved.progress);
        setCosmetics(cachedLook.current);
      }
    } catch {}
  },[user]);
  function saveCosmetics(selected:Cosmetics, stats=progress){
    const safe=validCosmetics(selected,stats);
    cachedLook.current=safe;
    setCosmetics(safe);
    if(user)try{localStorage.setItem("iti.cosmetics."+user,JSON.stringify({selected:safe,progress:stats}));}catch{}
  }
  useEffect(()=>{
    document.documentElement.dataset.back=cosmetics.back;
    document.documentElement.dataset.theme=cosmetics.theme;
    const color=getComputedStyle(document.documentElement).getPropertyValue("--felt-mid").trim();
    if(color)document.querySelector('meta[name="theme-color"]')?.setAttribute("content",color);
  },[cosmetics.back,cosmetics.theme]);
  useEffect(() => {
    if (!sound) return;
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, {passive:true});
    window.addEventListener("keydown", unlock);
    return () => {window.removeEventListener("pointerdown", unlock);window.removeEventListener("keydown", unlock);};
  }, [sound]);
  const [register, setRegister] = useState(false);
  const [challenge,setChallenge]=useState(false);
  const [challengeId,setChallengeId]=useState(0);
  const [working, setWorking] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [membershipKnown, setMembershipKnown] = useState(false);
  const [activeRoom, setActiveRoom] = useState(false);
  const [startupCache,setStartupCache]=useState<HomePreview>();
  const [startupError,setStartupError]=useState(false);
  const startupWaiting=!!session && (!membershipKnown || (activeRoom && !snap));
  const preview= startupWaiting && !activeRoom && !startupError && startupCache?.profile.id===user ? startupCache : undefined;
  const displayMe=me || preview?.profile;
  useEffect(()=>{
    if(!user||!me||me.id!==user||!membershipKnown)return;
    try {
      if(activeRoom||snap||me.practiceBots) localStorage.removeItem(homePreviewKey(user));
      else if(me.handle) localStorage.setItem(homePreviewKey(user),JSON.stringify({profile:{id:me.id,handle:me.handle,name:me.name,avatar:me.avatar,ready:false}}));
    }catch{}
  },[user,me,membershipKnown,activeRoom,snap?.room]);
  const [restarting, setRestarting] = useState(false);
  const lastVersionCheck = useRef(0);
  const checkingVersion = useRef(false);
  useEffect(() => {
    let disposed = false;
    async function checkVersion() {
      if (document.hidden || !navigator.onLine || checkingVersion.current) return;
      if (Date.now() - lastVersionCheck.current < 15000) return;
      lastVersionCheck.current = Date.now();
      checkingVersion.current = true;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!disposed && typeof data.build === "string" && data.build !== GAME_BUILD)
          setUpdateAvailable(true);
      } catch { /* Offline is not an update. */ }
      finally { checkingVersion.current = false; }
    }
    void checkVersion();
    const timer = setInterval(() => { if (!ref.current) void checkVersion(); }, 60000);
    window.addEventListener("online", checkVersion);
    window.addEventListener("pageshow", checkVersion);
    document.addEventListener("visibilitychange", checkVersion);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("online", checkVersion);
      window.removeEventListener("pageshow", checkVersion);
      document.removeEventListener("visibilitychange", checkVersion);
    };
  }, []);
  const bots = me && me.id === user && !snap && !activeRoom && membershipKnown ? me.practiceBots : undefined;
  const testing = !!bots && page === "Private test";
  const tutoring=page==="Tutorial" && !!me && !snap && !activeRoom && membershipKnown;
  const [tutorialReplay,setTutorialReplay]=useState(false);
  const [tutorialSaving,setTutorialSaving]=useState(false);
  const tutorialSaveLock=useRef(false);
  const deferredUpdate = testing || tutoring || matchInProgress(snap?.board.phase) || (!!session && (!membershipKnown || (activeRoom && !snap)));
  async function restartGame() {
    if (deferredUpdate || busy.current || syncing.current || working || restarting) return;
    setRestarting(true);
    try {
      // Verify the latest server-side room state immediately before restarting.
      if (session) {
        const d = await request("sync");
        if (d.board || d.left) accept(d);
        if (matchInProgress(d.board?.phase)) {
          setRestarting(false);
          return;
        }
      }
      // The service worker is network-first; reload retains Supabase login and seat.
      location.reload();
    } catch {
      setRestarting(false);
      setMsg("Reconnect before restarting the game.");
    }
  }
  useEffect(() => {
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    setSound(localStorage.sound === "yes");
    setBuzz(localStorage.buzz !== "no");
    const q = new URLSearchParams(location.search),
      invite = q.get("join") || sessionStorage.invite;
    if (invite && /^\d{4}$/.test(invite)) {
      sessionStorage.invite = invite;
      setCode(invite);
    }
    if (!db) {
      setReady(true);
      return;
    }
    const sub = db.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setReady(true);
      if(s) {
        try{setStartupCache(readHomePreview(localStorage.getItem(homePreviewKey(s.user.id)),s.user.id));}catch{setStartupCache(undefined);}
      } else {setStartupCache(undefined);setStartupError(false);}
      if (!s) {
        setPage("");
        setMe(undefined);
        setMembershipKnown(false);
        setActiveRoom(false);
        ref.current = undefined;
        setSnap(undefined);
      } else if (event === "SIGNED_IN") history.replaceState(null, "", "/");
    });
    return () => sub.data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!msg) return;
    const n = setTimeout(() => setMsg(""), 5000);
    return () => clearTimeout(n);
  }, [msg]);
  async function request(kind: string, extra: object = {}): Promise<Payload> {
    const token = (await db?.auth.getSession())?.data.session?.access_token;
    if (!token) throw Error("Sign in again to continue.");
    if (!navigator.onLine) { connectionState("offline"); throw Error("You’re offline. Your party is saved."); }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let res: Response, data: Payload;
    const sentAt = performance.now();
    try {
    res = await fetch("/api/game", {
      method: "POST",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        "X-Game-Build": GAME_BUILD,
      },
      body: JSON.stringify({ ...extra, kind }),
    });
    data = await res.json();
    } catch {
      if (ref.current || kind === "sync") connectionState(navigator.onLine ? "recovering" : "offline");
      throw Error("Connection interrupted. Reconnecting…");
    } finally { clearTimeout(timeout); }
    const serverBuild = res.headers.get("X-Game-Build");
    if ((serverBuild && serverBuild !== GAME_BUILD) || data.updateRequired) setUpdateAvailable(true);
    if (res.status >= 500 && ref.current) connectionState("recovering");
    if (!res.ok || data.error) throw Error(data.error || "Please try again.");
    if (data.board || data.unchanged) lastRoomActivity.current = Date.now();
    // Estimate the receive-side travel time from the existing request, excluding
    // server work. This reduces countdown skew without another network request.
    if (data.board?.phase === "memory" && data.board.memoryStart && typeof data.now === "number" && typeof data.serverElapsed === "number") {
      data.now += Math.max(0, Math.min(500, (performance.now() - sentAt - data.serverElapsed) / 2));
    }
    return data;
  }
  function accept(d: Payload) {
    if (d.board || d.unchanged || d.left) {connectionState("online");setStartupError(false);}
    if(d.board && user)try{localStorage.removeItem(homePreviewKey(user));}catch{}
    if (d.unchanged) {
      const current = ref.current;
      if (current && current.room === d.room && current.version === d.version && d.live && !sameMembers(current.live, d.live)) {
        const next = { ...current, live: d.live };
        ref.current = next;
        setSnap(next);
      }
      return;
    }
    if (d.left) {
      setMembershipKnown(true);
      setActiveRoom(false);
      wantedRevision.current = undefined;
      ref.current = undefined;
      setSnap(undefined);
      setPage("");
      return;
    }
    if (
      !d.board ||
      (ref.current &&
        ref.current.room === d.room &&
        ref.current.version > d.version!)
    )
      return;
    const next = { ...d, received: Date.now() } as Snapshot;
    ref.current = next;
    setSnap(next);
    setMembershipKnown(true);
    setActiveRoom(true);
  }
  function flushSync() {
    if (busy.current || syncing.current) return;
    const wanted = wantedRevision.current;
    wantedRevision.current = undefined;
    const current = ref.current;
    const needed = queued.current || (!!wanted && !!current && wanted.room === current.room && wanted.version > current.version);
    queued.current = false;
    if (needed) void sync();
  }
  async function sync() {
    if (!navigator.onLine) { connectionState("offline"); return; }
    if (syncing.current || busy.current) {
      queued.current = true;
      return;
    }
    syncing.current = true;
    const current = ref.current;
    const room = current?.room;
    // An in-flight sync covers all notifications received before it starts.
    wantedRevision.current = undefined;
    try {
      const d = await request("sync", { room, version: current?.version });
      if (ref.current?.room === room && !busy.current) accept(d);
      else if (busy.current && d.room && typeof d.version === "number" && newerRevision(ref.current?.version, d.version)) {
        const wanted = wantedRevision.current as { room: string; version: number } | undefined;
        if (!wanted || wanted.room !== d.room || wanted.version < d.version)
          wantedRevision.current = { room: d.room, version: d.version };
      }
    } catch {
      connectionState(navigator.onLine ? "recovering" : "offline");
      if(!ref.current)setStartupError(true);
      // Do not create a tight retry loop if the connection is down.
      wantedRevision.current = undefined;
      queued.current = false;
    } finally {
      syncing.current = false;
      flushSync();
    }
  }
  async function send(a: Play | { kind: string; [k: string]: unknown }) {
    if (busy.current || restarting) return;
    if (a.kind==="home")setStartupError(false);
    if (ref.current && connectionRef.current !== "online") { setMsg("Reconnecting to your table…"); return; }
    if (updateAvailable && needsCurrentBuild(a.kind)) { setMsg(UPDATE_MESSAGE); return; }
    setMsg("");
    busy.current = true;
    setPending(true);
    try {
      const s = ref.current;
      const d = await request(a.kind, {
        ...a,
        ...(a.kind==="home" && cachedLook.current && Object.entries(defaultCosmetics).some(([k,id])=>cachedLook.current?.[k as keyof Cosmetics]!==id)
          ? {cached:cachedLook.current}:{}),
        room: a.kind==="social" && "room" in a ? a.room : s?.room,
        version: s?.version,
        gameId: s?.board.gameId,
      });
      if (d.me) {
        setMe(d.me);
        let savedTutorial:string|null=null;
        try{savedTutorial=localStorage.getItem(tutorialPendingKey(d.me.id));}catch{}
        if(d.tutorialEligible && (savedTutorial==="skipped"||savedTutorial==="completed")){
          const key=tutorialPendingKey(d.me.id);
          void request("tutorial",{status:savedTutorial}).then(result=>{if(result.tutorialSaved)try{localStorage.removeItem(key);}catch{}}).catch(()=>{});
        }
        if(d.me.practiceBots)sessionStorage.removeItem("invite");
        setStartupError(false);
        if(d.active && user)try{localStorage.removeItem(homePreviewKey(user));}catch{}
        setMembershipKnown(true);
        setActiveRoom(!!d.active);
        setPage(
          !d.me.handle
            ? "My profile"
            : !d.active && d.tutorialEligible && !savedTutorial
              ? "Tutorial welcome"
              : !d.active && sessionStorage.invite
                ? "Join party"
                : "",
        );
        if (d.active) queued.current = true;
      }
      if (d.social) {
        setSocial(d.social);
        if(a.kind==="social" && "op" in a && a.op==="invite")setMsg("Invitation sent.");
        if(a.kind==="social" && "op" in a && a.op==="request")setMsg("Friend request sent or already pending.");
      }
      if(d.wardrobe && d.wardrobe.id===user){
        const {games,wins,selected}=d.wardrobe;
        setProgress({games,wins});
        saveCosmetics(selected||cachedLook.current||defaultCosmetics,{games,wins});
      }
      if(d.playerCard) {
        setProfileCard(d.playerCard);
        if(d.playerCard.id===user){const next=d.playerCard.stats;setProgress(next);setProgressLoaded(true);saveCosmetics(d.playerCard.appearanceSaved?d.playerCard.appearance:cosmetics,next);}
      }
      if(d.appearance) {if(a.kind==="saveAppearance" && "reward" in a && a.reward)setRewards(old=>old.filter(id=>id!==a.reward)); saveCosmetics(d.appearance);setProfileCard(old=>old&&old.id===user?{...old,appearance:d.appearance!,appearanceSaved:true}:old);}
      if (d.stats) {
        setStats(d.stats);
        const p=d.stats.find(x=>x.id===user);
        if(p) {
          const next={games:Number(p.games)||0,wins:Number(p.wins)||0};
          setProgress(next);setProgressLoaded(true);saveCosmetics(cosmetics,next);
        }
      }
      if (d.history)
        setPast((old) =>
          "offset" in a && a.offset ? [...old, ...d.history!] : d.history!,
        );
      if (d.board || d.left) {
        accept(d);
        setPage("");
        sessionStorage.removeItem("invite");
        feedback(!d.board && sound, buzz);
      }
    } catch (e) {
      if(a.kind==="home")setStartupError(true);
      setMsg((e as Error).message);
      if (ref.current || (e as Error).message === "You are already in a party.") queued.current = true;
    } finally {
      busy.current = false;
      setPending(false);
      flushSync();
    }
  }
  useEffect(() => {
    if (user) void send({ kind: "home" });
  }, [user]);
  const room = snap?.room;
  const resultId=snap?.board.phase==="results"?snap.board.gameId:undefined;
  // Private Test owns a separate local board. Only online results reach this effect.
  useEffect(()=>{
    if(!resultId||!me?.handle||!user)return;
    let stopped=false;
    const timer=setTimeout(()=>{
      void request("playerCard",{handle:me.handle,result:resultId}).then(({playerCard:card})=>{
        if(stopped||!card||card.id!==user)return;
        setProgress(card.stats);
        saveCosmetics(card.appearanceSaved?card.appearance:cosmetics,card.stats);
        setRewards(previous=>[...new Set([...previous,...(card.reveals||[])])]);
      }).catch(()=>{/* The next profile load can still show uninspected items. */});
    },550);
    return ()=>{stopped=true;clearTimeout(timer)};
  },[resultId,user,me?.handle]);
  function inspect(item:string){
    if(!user)return;
    setProfileCard(old=>old?.id===user?{...old,fresh:old.fresh?.filter(x=>x!==item)}:old);
    void request("inspectCosmetic",{item}).catch(()=>{
      setProfileCard(old=>old?.id===user?{...old,fresh:[...new Set([...(old.fresh||[]),item])]}:old);
    });
  }
  useEffect(()=>{if(["Friends","Player profile","Achievements","Collection"].includes(page) && matchInProgress(snap?.board.phase))setPage("");},[page,snap?.board.phase]);
  useEffect(() => {
    if (!room || !db) return;
    let connected = false;
    let lastHeartbeat = Date.now();
    const channel = db
      .channel("table-" + room)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "iti_changes",
          filter: "room=eq." + room,
        },
        (event) => {
          if (document.hidden) return;
          const current = ref.current;
          if (!current || current.room !== room) return;
          const incoming = (event.new as { version?: number }).version;
          if (typeof incoming !== "number") { void sync(); return; }
          if (!newerRevision(current.version, incoming)) return;
          const wanted = wantedRevision.current;
          if (!wanted || wanted.room !== room || wanted.version < incoming)
            wantedRevision.current = { room, version: incoming };
          // The action response usually already contains our own Realtime event.
          // Only read again if a genuinely newer revision remains outstanding.
          if (!busy.current && !syncing.current) void sync();
        },
      )
      .subscribe((s) => {
        connected = s === "SUBSCRIBED";
        if (connected && !document.hidden) void sync();
      });
    const timer = setInterval(() => {
      if (document.hidden || !navigator.onLine) return;
      const now = Date.now();
      if (now - Math.max(lastHeartbeat, lastRoomActivity.current) < (connected ? 20000 : 10000)) return;
      lastHeartbeat = now;
      void sync();
    }, 5000);
    const resume = () => {
      if (!document.hidden && navigator.onLine) {
        // Check the current server revision before allowing another move.
        connectionState("recovering");
        lastHeartbeat = Date.now();
        if (!syncing.current || busy.current) void sync();
      }
    };
    const offline = () => connectionState("offline");
    window.addEventListener("offline", offline);
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(timer);
      void db?.removeChannel(channel);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [room]);
  useEffect(() => {
    if (!snap) return;
    // A personal memory reveal expires locally. Only a server phase deadline
    // needs a network request, and only while the round has a timed phase.
    const deadline = ["memory", "peek"].includes(snap.board.phase) ? snap.board.deadline : 0;
    if (!deadline) return;
    const remaining = deadline - (snap.now + Date.now() - snap.received);
    const t = setTimeout(sync, Math.max(80, remaining + 100));
    return () => clearTimeout(t);
  }, [snap?.room, snap?.version, snap?.board.phase, snap?.board.deadline]);
  async function authenticate(form: HTMLFormElement) {
    if (!db || working) return;
    const fields = new FormData(form);
    const token=fields.get("verification");
    if(register && !token){setMsg("Complete verification first.");return;}
    setWorking(true);
    setMsg("");
    try {
      const res = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: fields.get("username"),
          password: fields.get("password"),
          token: token || undefined,
          action: register ? "register" : "login",
          ...(register?{recoveryEmail:fields.get("recoveryEmail")||undefined}:{}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChallenge(!!data.challenge);
        setMsg(data.error || "Please try again.");
        return;
      }
      const {error}=await db.auth.setSession({access_token:data.access_token,refresh_token:data.refresh_token});
      if(error) setMsg("Couldn’t save this session. Please sign in again.");
      else {
        setChallenge(false);
        setRegister(false);
        setPage("");
        if(data.recoveryNotice)setMsg(data.recoveryNotice);
      }
    } catch {
      setMsg("Could not connect. Try again.");
    } finally {
      setChallengeId(n=>n+1);
      setWorking(false);
    }
  }
  async function changePassword(form: HTMLFormElement) {
    if (!db || working) return;
    const password = String(new FormData(form).get("password"));
    if (new TextEncoder().encode(password).length > 72)
      return setMsg("Password is too long.");
    setWorking(true);
    try {
      const { error } = await db.auth.updateUser({ password });
      if (!error) form.reset();
      setMsg(error ? error.message : "Password updated.");
    } catch {
      setMsg("Could not update password.");
    } finally {
      setWorking(false);
    }
  }
  function viewProfile(handle:string,back="Friends",badges=false){
    setProfileHandle(handle);setProfileCard(undefined);setProfileBack(back);setPage(badges?"Achievements":"Player profile");
    void send({kind:"playerCard",handle});
  }
  function leaveTutorial(){
    setPage(tutorialReplay?"How to play":sessionStorage.invite?"Join party":"");
    setTutorialReplay(false);
  }
  async function saveTutorial(status:TutorialStatus){
    if(!user||tutorialSaveLock.current)return;
    tutorialSaveLock.current=true;setTutorialSaving(true);
    const key=tutorialPendingKey(user);
    try{localStorage.setItem(key,status);}catch{}
    try{const d=await request("tutorial",{status});if(!d.tutorialSaved)throw Error();try{localStorage.removeItem(key);}catch{}}catch{setMsg("Tutorial saved on this device. We’ll sync it next time you sign in.");}
    finally{tutorialSaveLock.current=false;setTutorialSaving(false);}
  }
  function open(p: string) {
    setPage(p);
    if (p === "Global leaderboard" || (p === "My profile" && !bots))
      void send({ kind: "stats" });
    if(p==="Collection" && me?.handle){setProgressLoaded(false);void send({kind:"playerCard",handle:me.handle});}
    if (p === "Game history") void send({ kind: "history" });
    if (p === "Friends") void send({kind:"social",op:"list"});
    if(p==="Achievements" && me?.handle)viewProfile(me.handle,"",true);
  }
  const logout = async () => {
    if(user)try{localStorage.removeItem(homePreviewKey(user));}catch{}
    await db?.auth.signOut({ scope: "local" });
    setPage("");
    setStats([]);
    setPast([]);
  };
  const panel = (children: ReactNode) => (
    <section className={"panel"+(page==="Friends"?" friendsScreen":"")}>
      <div className="row heading">
        {(!session || me?.handle) && (
          <button
            className="round"
            aria-label="Back"
            onClick={() => setPage(page==="Player profile"||page==="Achievements"?profileBack:"")}
          >
            <ArrowLeft />
          </button>
        )}
        <h2>{page}</h2>
      </div>
      {children}
    </section>
  );
  const mine = stats.find((x) => x.id === user);
  const friendNotifications = social.invites.length + social.friends.filter(f=>f.status==="incoming").length;
  const homeMenu=(waiting=false)=> (
    <section className={"welcome menu"+(waiting?" startupPreview":"")} inert={waiting} aria-busy={waiting}>
            <img src="/kucing.svg" className="cat" alt="" />
            <h1>
              Ingat <em>Tak</em> Ingat
            </h1>
            <div className="actions">
              {bots ? (
                <button className="btn practiceLink" disabled={pending || restarting} onClick={() => open("Private test")}>
                  <FlaskConical /> Private Test
                </button>
              ) : <>
              <button
                className="btn"
                disabled={pending}
                onClick={() => send({ kind: "create" })}
              >
                <Plus />
                Create party
              </button>
              <button className="btn light" onClick={() => open("Join party")}>
                <KeyRound />
                Join party
              </button>
              </>}
            </div>
            <div className="localTitle"><TitleMark compact item={playerTitles.find(t=>t.id===cosmetics.title)||playerTitles[0]}/></div>
            <nav className="links featuredMenu" aria-label="Game menu">
              {[
                {label:"Leaderboard",page:"Global leaderboard",subtitle:"Climb the rankings",Icon:Trophy},
                {label:"Achievements",page:"Achievements",subtitle:"Collect your badges",Icon:Medal},
              ].map(({label,page,subtitle,Icon})=>(
                <button type="button" key={page} className="featureTile" onClick={()=>open(page)}>
                  <Icon aria-hidden="true"/>
                  <span className="featureCopy"><strong>{label}</strong><small>{subtitle}</small></span>
                </button>
              ))}
              {[
                {label:"Game history",Icon:History},
                {label:"My profile",Icon:UserRound},
                {label:"Friends",Icon:Users},
                {label:"Collection",Icon:Palette},
                {label:"How to play",Icon:BookOpen},
                {label:"Settings",Icon:Settings2},
              ].filter(({label})=>!bots || (label!=="Friends" && label!=="Game history")).map(({label,Icon})=>(
                <button type="button" key={label} className="standardTile" onClick={()=>open(label)}
                  aria-label={label==="Friends" && friendNotifications ? "Friends, "+friendNotifications+" new requests or invitations" : undefined}>
                  <span className="menuTileIcon"><Icon aria-hidden="true"/>{label==="Friends" && friendNotifications>0 && <span className="menuUnread" aria-hidden="true">{friendNotifications>99?"99+":friendNotifications}</span>}</span>
                  <span>{label}</span>
                </button>
              ))}
            </nav>
            <button className="ghost" onClick={logout}>
              <LogOut />
              Sign out
            </button>
          </section>
  );
  return (
    <main className={tutoring?"learning":page==="Collection"?"showCollection":undefined}>
      <div className="statusEdge" aria-hidden="true" />
      <div className="decor" aria-hidden>
        <i>♠</i>
        <i>♦</i>
        <i>♣</i>
        <i>♥</i>
      </div>
      {!testing && !tutoring && page!=="Tutorial welcome" && page!=="Collection" && <header inert={!ready || startupWaiting}>
        <div className="brand">
          <img src="/icon.svg" alt="Ingat Tak Ingat" width="44" height="44" />
          {!page && snap?.board.phase==="lobby" && <h2>Party lobby</h2>}
        </div>
        <div className="row">
          {displayMe?.handle && !room && (
            <button className="ghost" onClick={() => open("My profile")}>
              <Avatar p={displayMe} />@{displayMe.handle}
            </button>
          )}
          {snap?.board.phase==="lobby" && <button className="round" aria-label="Invite friends" onClick={()=>open("Friends")}><Users/></button>}
          <button
            className="round"
            aria-label="How to play"
            onClick={() => open("How to play")}
          >
            <CircleHelp />
          </button>
          <button
            className="round"
            aria-label="Settings"
            onClick={() => open("Settings")}
          >
            <Settings2 />
          </button>
        </div>
      </header>}
      <FitStage screenKey={page || (snap ? `party:${snap.room}:${snap.board.phase === "lobby" || snap.board.phase === "results" ? snap.board.phase : "playing"}` : session ? displayMe?.handle ? "home" : "profile" : ready ? "login" : "startup")}>
        {!ready || startupWaiting ? (
          startupError && session ? <section className="panel"><h2>Couldn’t connect</h2><p>Your game and account are safe. Try reconnecting.</p><button className="btn" disabled={pending} onClick={()=>void send({kind:"home"})}>Retry</button><button className="ghost" onClick={logout}>Sign out</button></section>
          : preview ? homeMenu(true) : <section className="welcome startupSplash" role="status"><img src="/kucing.svg" className="cat" alt=""/><h1>Ingat <em>Tak</em> Ingat</h1><span className="startupSpinner" aria-hidden="true"/><small>{activeRoom?"Reconnecting to your party…":"Loading…"}</small></section>
        ) : page==="Tutorial welcome" && me && !activeRoom ? (
          <TutorialWelcome pending={tutorialSaving} start={()=>{setTutorialReplay(false);setPage("Tutorial");}} skip={()=>{void saveTutorial("skipped");leaveTutorial();}}/>
        ) : tutoring && me ? (
          <Suspense fallback={<p>Preparing your practice table…</p>}><Tutorial key={me.id} me={me} save={saveTutorial} leave={leaveTutorial} returnLabel={tutorialReplay?"Back to How to play":sessionStorage.invite?"Join party":"Back to home"} feedback={()=>feedback(false,buzz)} soundEffect={soundEffect}/></Suspense>
        ) : testing && me && bots ? (
          <Suspense fallback={<p>Preparing your table…</p>}>
            <Practice key={me.id} me={{ ...me, practiceBots: bots }} exit={() => setPage("")}
              notify={setMsg} feedback={() => feedback(false, buzz)} turnFeedback={() => feedback(sound, buzz, true)} soundEffect={soundEffect} />
          </Suspense>
        ) : page === "How to play" ? (
          panel(<>{me&&membershipKnown&&!snap&&!activeRoom&&<button className="btn" disabled={tutorialSaving} onClick={()=>{setTutorialReplay(true);setPage("Tutorial");}}><BookOpen/> Interactive tutorial <ArrowRight/></button>}<Guide /></>)
        ) : page === "Friends" && me && !bots ? (
          panel(<Friends social={social} pending={pending} lobby={snap?.board.phase==="lobby"} inRoom={!!snap} action={send} viewProfile={h=>viewProfile(h)}/>)
        ) : page === "Player profile" || page === "Achievements" ? (
          panel(profileCard?.handle===profileHandle ? <PlayerProfile key={profileHandle+page} profile={profileCard} onlyBadges={page==="Achievements"}/> : <><p>{pending?"Loading player…":"Profile not loaded."}</p><button className="ghost" disabled={pending} onClick={()=>void send({kind:"playerCard",handle:profileHandle})}>Refresh</button></>)
        ) : page === "Collection" ? (
          <Customize exit={()=>setPage("")} retry={()=>open("Collection")} fresh={profileCard&&profileCard.id===user?profileCard.fresh||[]:[]} inspect={inspect} selected={cosmetics} progress={progress} loaded={progressLoaded} pending={pending} name={me?.handle||"Player"} badges={profileCard&&profileCard.id===user?profileCard.badges:[]} published={!!profileCard&&profileCard.id===user&&profileCard.appearance.back===cosmetics.back&&profileCard.appearance.theme===cosmetics.theme&&profileCard.appearance.title===cosmetics.title} change={v=>void send({kind:"saveAppearance",...v})}/>
        ) : page === "Forgot password" && !session ? (
          panel(<RecoveryForm mode="request" exit={()=>{setPage("");setMsg("");}}/>)
        ) : page === "Recovery email" && session ? (
          panel(<RecoveryForm mode="link" accessToken={session.access_token} exit={()=>setPage("Settings")}/>)
        ) : page === "Settings" ? (
          panel(
            <>
              <button
                className="line"
                onClick={() => {
                  localStorage.sound = sound ? "no" : "yes";
                  setSound(!sound);
                  if (!sound) { unlockAudio(); window.setTimeout(() => gameSound("tap"), 80); }
                }}
              >
                <Volume2 />
                Sound effects <b>{sound ? "On" : "Off"}</b>
              </button>
              <button
                className="line"
                onClick={() => {
                  localStorage.buzz = buzz ? "no" : "yes";
                  setBuzz(!buzz);
                  feedback(false, !buzz);
                }}
              >
                <Smartphone />
                Vibration <b>{buzz ? "On" : "Off"}</b>
              </button>
              <p>
                On iPhone, open Share in Safari and choose Add to Home Screen.
                In Chrome, choose Install app. Play needs an internet
                connection.
              </p>
              {session&&<button className="line" onClick={()=>setPage("Recovery email")}><KeyRound/> Recovery email <ArrowRight/></button>}
              {session && (
                <button className="ghost" onClick={logout}>
                  <LogOut />
                  Sign out
                </button>
              )}
            </>,
          )
        ) : !session ? (
          <section className="welcome">
            <img
              className="cat"
              src="/kucing.svg"
              alt="A winking orange cat holding four cards"
            />
            <h1>
              Ingat <em>Tak</em> Ingat
            </h1>
            <p>Remember your cards. Mess with your friends.</p>
            <form
              className="account"
              onSubmit={(e) => {
                e.preventDefault();
                void authenticate(e.currentTarget);
              }}
            >
              <label>
                Username
                <input
                  required
                  name="username"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  minLength={3}
                  maxLength={20}
                  pattern="[A-Za-z0-9_]{3,20}"
                  title="3–20 letters, numbers or underscores"
                  placeholder="Your username"
                />
              </label>
              <label>
                Password
                <PasswordInput
                  key={register ? "register" : "login"}
                  required
                  name="password"
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={8}
                  maxLength={72}
                  placeholder={
                    register ? "At least 8 characters" : "Your password"
                  }
                />
              </label>
              {register && (
                <label>Recovery email (optional)<input type="email" name="recoveryEmail" autoComplete="email" maxLength={254} placeholder="name@example.com"/></label>
              )}
              {!register&&<button type="button" className="ghost" disabled={working} onClick={()=>{setPage("Forgot password");setMsg("");}}>Forgot password?</button>}
              {(register||challenge)&&<Verification key={String(register)+challengeId} signup={register}/>}
              <button className="btn" disabled={!ready || !db || working || (register&&!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)}>
                {working
                  ? "Please wait…"
                  : register
                    ? "Create account"
                    : "Sign in"}
                <ArrowRight />
              </button>
              <button
                className="ghost"
                type="button"
                disabled={working}
                onClick={() => {
                  setRegister(!register);
                  setChallenge(false);
                  setMsg("");
                }}
              >
                {register
                  ? "Already playing? Sign in"
                  : "New here? Create account"}
              </button>
            </form>
            <button className="ghost learn" onClick={() => open("How to play")}>
              <BookOpen />
              How to play
            </button>
          </section>
        ) : !me ? (
          <section className="panel"><h2>Couldn’t load your profile</h2><button className="btn" disabled={pending} onClick={()=>void send({kind:"home"})}>Retry</button><button className="ghost" onClick={logout}>Sign out</button></section>
        ) : page === "Profile picture" && me && session ? (
          <AvatarEditor key={me.id} me={me} exit={()=>setPage("My profile")} save={async image=>{
            const token=(await db?.auth.getSession())?.data.session?.access_token;
            if(!token)throw Error("Sign in again.");
            const res=await fetch("/api/avatar",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(image===null?{action:"remove"}:{action:"upload",image}),signal:AbortSignal.timeout(20000)});
            const d=await res.json();if(!res.ok||typeof d.avatar!=="string")throw Error(d.error||"Could not save photo.");
            setMe(old=>old?.id===me.id?{...old,avatar:d.avatar}:old);
            setProfileCard(old=>old?.id===me.id?{...old,avatar:d.avatar}:old);
            setStats(old=>old.map(p=>p.id===me.id?Object.assign({},p,{avatar:d.avatar}):p));
          }}/>
        ) : page === "My profile" ? (
          panel(
            <>
              {me.handle&&!snap&&!activeRoom&&<button className="ghost avatarProfileLink" disabled={pending} onClick={()=>setPage("Profile picture")}><Avatar p={me}/><span>{me.avatar?"Edit profile picture":"Add profile picture"}</span><ArrowRight size={17}/></button>}
              {me.handle && <button className="ghost profileLink" disabled={pending} onClick={()=>viewProfile(me.handle,"My profile")}>{bots ? "Preview my profile" : "View my public profile"}</button>}
              <Paged label="Profile" items={[
              <div key="profile"><form
                onSubmit={(e) => {
                  e.preventDefault();
                  void send({
                    kind: "profile",
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                  });
                }}
              >
                <label>
                  Username
                  <input
                    name="handle"
                    readOnly
                    defaultValue={me.handle || ""}
                    placeholder="e.g. adamarif"
                    pattern="[A-Za-z0-9_]{3,20}"
                    required
                    maxLength={20}
                  />
                </label>
                <label>
                  Display name
                  <input
                    name="name"
                    defaultValue={
                      me.name || session.user.user_metadata.full_name || ""
                    }
                    required
                    maxLength={30}
                  />
                </label>
                <button className="btn" disabled={pending}>
                  <Check />
                  Save profile
                </button>
              </form>
              </div>, <div key="password"><h3>Change password</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void changePassword(e.currentTarget);
                  }}
                >
                  <label>
                    New password
                    <PasswordInput
                      name="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      maxLength={72}
                    />
                  </label>
                  <button className="btn" disabled={working}>
                    Update password
                  </button>
                </form>
              </div>, ...(me.handle && !bots ? Array.from({length: Math.ceil(Object.keys(labels).length / 4)}, (_, i) => (
                <div className="stats" key={i}>
                  {Object.entries(labels).slice(i * 4, i * 4 + 4).map(([k, v]) => (
                    <div key={k}>
                      <strong>{metric(mine, k)}</strong>
                      {v}
                    </div>
                  ))}
                </div>
              )) : [])]}/>
              <button className="ghost" onClick={logout}>
                Sign out
              </button>
            </>,
          )
        ) : page === "Join party" && !bots ? (
          panel(
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send({ kind: "join", code });
              }}
            >
              <label>
                Four-digit party code
                <input
                  className="pin"
                  autoFocus
                  inputMode="numeric"
                  value={code}
                  placeholder="0000"
                  onChange={(e) =>
                    setCode(e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                />
              </label>
              <button className="btn" disabled={pending || code.length !== 4}>
                Join party
              </button>
            </form>,
          )
        ) : page === "Global leaderboard" ? (
          panel(
            <>
              <select
                aria-label="Leaderboard category"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                {Object.entries(categories).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <Paged key={sort} label="Rankings" perPage={4} items={[...stats]
                .sort((a, b) =>
                  a[sort] == null
                    ? b[sort] == null
                      ? 0
                      : 1
                    : b[sort] == null
                      ? -1
                      : (a[sort] - b[sort]) * (sort === "average" ? 1 : -1),
                )
                .map((p, i) => (
                  <div className="line" key={p.id}>
                    {i + 1}
                    <Avatar p={p} />
                    <button className="profileLink" onClick={()=>viewProfile(p.handle,"Global leaderboard")}>@{p.handle}</button>
                    <b>{metric(p, sort)}</b>
                  </div>
                ))}/>
            </>,
          )
        ) : page === "Game history" ? (
          panel(
            <>
              {past.length === 0 && (
                <p>Your finished games will appear here.</p>
              )}
              <Paged label="Game history" perPage={3} items={past.map((g) => (
                <div key={g.game} className="history">
                  <strong>
                    #{g.place} · {g.score} points
                  </strong>
                  <p>
                    {new Date(g.ended).toLocaleDateString()} · Game {g.n} · Set
                    total {g.total}
                    {g.last_game ? " · Finished #" + g.set_place : ""}
                  </p>
                  {g.punished && g.dare}
                </div>
              ))}/>
              {past.length > 0 && past.length % 50 === 0 && (
                <button
                  className="ghost"
                  onClick={() => send({ kind: "history", offset: past.length })}
                >
                  Load more
                </button>
              )}
            </>,
          )
        ) : snap ? (
          <Table
            inviteFriends={()=>open("Friends")}
            snap={snap}
            id={me.id}
            send={send}
            pending={pending || connection !== "online"}
            notify={setMsg}
            soundEffect={soundEffect}
            turnFeedback={() => feedback(sound, buzz, true)}
          />
        ) : (
          homeMenu()
        )}
      </FitStage>
      {rewards.length>0&&!page&&!testing&&resultId&&me&&
        <Reward key={rewards[0]} code={rewards[0]} name={me.handle||"Player"} pending={pending}
         selected={cosmetics} close={()=>setRewards(old=>old.slice(1))}
         equip={v=>void send({kind:"saveAppearance",reward:rewards[0],...v})}/>}
      {!room && !page && (
        <footer>
          <span />♣ <i>♥</i> <Spade fill="currentColor" /> <i>♦</i>
          <span />
        </footer>
      )}
      {room && !testing && connection !== "online" && <div className="connectionNotice" role="status"><span className="connectionDot" />{connection === "offline" ? "Offline · your party is saved" : "Reconnecting · restoring your table…"}</div>}
      {updateAvailable && !tutoring && (
        <div className={"gameUpdate" + (deferredUpdate ? " updateDeferred" : "")} role="status">
          {deferredUpdate ? <span>Update available · Restart after this match</span> : <button className="btn" disabled={pending || working || restarting} onClick={() => void restartGame()}>{restarting ? "Restarting…" : UPDATE_MESSAGE}</button>}
        </div>
      )}
      {msg && (
        <div role="status" className="toast" onClick={() => setMsg("")}>
          {msg}
        </div>
      )}
    </main>
  );
}
