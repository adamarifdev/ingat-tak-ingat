"use client";
import { lazy, Suspense, useEffect, useLayoutEffect, useState, useRef, type ReactNode, type ComponentProps } from "react";
import { Verification } from "./verification";
import { RecoveryForm } from "./recovery-form";
import { createClient, type Session } from "@supabase/supabase-js";
import {
  CircleHelp,
  Settings2,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Club,
  Heart,
  Spade,
  Diamond,
  Eye,
  EyeOff,
  Users,
} from "lucide-react";
import type { Board } from "../lib/engine";
import type { Play, Profile } from "../lib/cards";
import { Table, Avatar } from "./table";
import {MyProfile} from "./my-profile";
import "./my-profile.css";
import { Settings } from "./settings";
import "./settings.css";
import {AvatarEditor} from "./avatar-editor";
import {Leaderboard} from "./leaderboard";
import {GameHistory} from "./game-history";
import type {Past} from "../lib/game-history";
import "./game-history.css";
import {JoinParty} from "./join-party";
import "./join-party.css";
import "./leaderboard.css";
import "./menu-screens.css";
import {type RankingCategory} from "../lib/leaderboard";
import { HomeMenu, HomeProfile } from "./home";
import "./home.css";
import "./reactions.css";
import { Customize,Reward } from "./customize";
import { Friends } from "./friends";
import { PlayerProfile } from "./player-card";
import { AchievementGallery } from "./achievement-gallery";
import "./achievement-gallery.css";
import type {PlayerCard} from "../lib/player-card";
import { emptySocial, type Social } from "../lib/social";
import { defaultCosmetics, validCosmetics, type Cosmetics, type Progress } from "../lib/cosmetics";
import { FitStage } from "./viewport";
import { QuickGuide } from "./quick-guide";
import "./quick-guide.css";
import { GAME_BUILD, UPDATE_MESSAGE, matchInProgress, needsCurrentBuild } from "../lib/game-version";
import { newerRevision, sameMembers, syncCursor, recoveryDelay, resumeNeeded } from "../lib/sync-policy";
import {wireHeaders,applyReadyState,unpackBoard,type CompactBoard} from "../lib/board-wire";
import { TURN_VIBRATION } from "../lib/turn-feedback";
import { gameSound, unlockAudio } from "./game-audio";
import {lobbySounds,socialSounds,rewardSound,rewardAudioKey,type GameSound} from "../lib/game-feedback";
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
  wireTag?: string;
};
type Stat = Profile & Record<string, number>;
type Payload = Partial<Snapshot> & {
  readyState?:boolean[];
  compactBoard?: CompactBoard;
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
  const soundEnabled=useRef(sound);soundEnabled.current=sound;
  const soundEffect = (kind: GameSound) => { if (soundEnabled.current) gameSound(kind); };
  const [stats, setStats] = useState<Stat[]>([]),
    [sort, setSort] = useState<RankingCategory>("wins"),
    [past, setPast] = useState<Past[]>([]);
  const [historyMore,setHistoryMore]=useState(false);
  const busy = useRef(false),
    ref = useRef<Snapshot | undefined>(undefined),
    syncing = useRef(false),
    queued = useRef(false);
  const wantedRevision = useRef<{ room: string; version: number } | undefined>(undefined);
  const lastRoomActivity = useRef(0);
  const forceFullWire = useRef(false);
  const recoveryFailures=useRef(0);
  const activityToken=useRef("");
  const activitySeen=useRef(0);
  const user = session?.user.id;
  const [social,setSocial]=useState<Social>(emptySocial);
  const socialAudio=useRef<{user:string;data:Social}|undefined>(undefined);
  const [recoveryVerified, setRecoveryVerified] = useState<boolean>();
  const [profileDraft,setProfileDraft] = useState<string>();
  const [profileStatsLoaded,setProfileStatsLoaded] = useState(false);
  const [profileCard,setProfileCard]=useState<PlayerCard>();
  const [profileHandle,setProfileHandle]=useState("");
  const [profileBack,setProfileBack]=useState("Friends");
  const [rewards,setRewards]=useState<string[]>([]);
  const rewardAudio=useRef<{user:string;game:string;seen:Set<string>}|undefined>(undefined);
  const [cosmetics,setCosmetics] = useState<Cosmetics>(defaultCosmetics);
  const [progress,setProgress] = useState<Progress>({games:0,wins:0});
  const cachedLook=useRef<Cosmetics|undefined>(undefined);
  const [progressLoaded,setProgressLoaded] = useState(false);
  useEffect(()=>{
    setProfileDraft(undefined);
    setRecoveryVerified(undefined);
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
  useLayoutEffect(()=>{
    const root=document.documentElement;
    root.dataset.back=cosmetics.back;
    root.dataset.theme=cosmetics.theme;
    const color=getComputedStyle(root).getPropertyValue("--felt-mid").trim();
    if(color){
      // Give WebKit a fresh opaque fixed top edge when the theme changes.
      root.style.backgroundColor=color;
      document.body.style.backgroundColor=color;
      const edge=document.getElementById("nativeStatusEdge");
      if(edge)edge.style.backgroundColor=color;
      document.querySelectorAll('meta[name="theme-color"]').forEach(meta=>meta.setAttribute("content",color));
    }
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
  const onlineTest = !!bots && me?.handle === "test";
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
        socialAudio.current=undefined;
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
    const wireBase = !forceFullWire.current && "room" in extra && extra.room===ref.current?.room ? ref.current : undefined;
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
        ...wireHeaders(wireBase),
        ...(!document.hidden&&navigator.onLine&&activityToken.current&&page!=="Private test"&&!page.startsWith("Tutorial")?{"X-Game-Activity":activityToken.current}:{}),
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
    if (data.compactBoard || data.readyState) {
      try {
        if(!data.room)throw Error("Missing room");
        data.board=data.readyState ? applyReadyState(wireBase,data.room,data.readyState) : unpackBoard(data.compactBoard!,data.room,wireBase);
        data.wireTag=data.compactBoard?.tag ?? wireBase?.wireTag;
        delete data.readyState;
        delete data.compactBoard;
        forceFullWire.current=false;
      } catch {
        // Never guess missing state or replay a move. The next sync requests a
        // self-contained snapshot, and normal revision checks still apply.
        forceFullWire.current=true;
        connectionState("recovering");
        throw Error("Refreshing your table…");
      }
    } else if(data.board)forceFullWire.current=false;
    if (data.board || data.unchanged) lastRoomActivity.current = Date.now();
    // Estimate the receive-side travel time from the existing request, excluding
    // server work. This reduces countdown skew without another network request.
    if (data.board?.phase === "memory" && data.board.memoryStart && typeof data.now === "number" && typeof data.serverElapsed === "number") {
      data.now += Math.max(0, Math.min(500, (performance.now() - sentAt - data.serverElapsed) / 2));
    }
    return data;
  }
  function accept(d: Payload) {
    const wasOnline=connectionRef.current==="online";
    if (d.board || d.unchanged || d.left) {
      recoveryFailures.current=0;
      connectionState(navigator.onLine?"online":"offline");
      setStartupError(false);
    }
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
    if(wasOnline&&user)for(const cue of lobbySounds(ref.current,next,user))soundEffect(cue);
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
      const d = await request("sync", syncCursor(current,forceFullWire.current));
      if (ref.current?.room === room && !busy.current) accept(d);
      else if (busy.current && d.room && typeof d.version === "number" && newerRevision(ref.current?.version, d.version)) {
        const wanted = wantedRevision.current as { room: string; version: number } | undefined;
        if (!wanted || wanted.room !== d.room || wanted.version < d.version)
          wantedRevision.current = { room: d.room, version: d.version };
      }
    } catch {
      connectionState(navigator.onLine ? "recovering" : "offline");
      if(!ref.current)setStartupError(true);
      recoveryFailures.current++;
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
        gameId: a.kind==="roundReady" ? a.gameId : s?.board.gameId,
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
        if (a.kind==="profile") {
          setProfileDraft(undefined);
          setMsg("Profile saved.");
        }
        if (a.kind!=="profile" || d.active || !me?.handle) setPage(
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
        if(user){const prior=socialAudio.current;const cues=socialSounds(prior?.user===user?prior.data:undefined,d.social);socialAudio.current={user,data:d.social};for(const cue of cues)soundEffect(cue);}
        setSocial(d.social);
        if(a.kind==="social" && "op" in a && a.op==="invite")setMsg("Invitation sent.");
        if(a.kind==="social" && "op" in a && a.op==="request")setMsg("Friend request sent or already pending.");
      }
      if(d.wardrobe && d.wardrobe.id===user){
        const {games,wins,selected,collectionTest}=d.wardrobe;
        const next={games,wins,collectionTest:collectionTest===true};
        setProgress(next);
        saveCosmetics(selected||cachedLook.current||defaultCosmetics,next);
      }
      if(d.playerCard) {
        setProfileCard(d.playerCard);
        if(d.playerCard.id===user){const next={...d.playerCard.stats,collectionTest:d.playerCard.collectionTest===true};setProgress(next);setProgressLoaded(true);saveCosmetics(d.playerCard.appearanceSaved?d.playerCard.appearance:cosmetics,next);}
      }
      if(d.appearance) {if(a.kind==="saveAppearance" && "reward" in a && a.reward)setRewards(old=>old.filter(id=>id!==a.reward)); saveCosmetics(d.appearance);setProfileCard(old=>old&&old.id===user?{...old,appearance:d.appearance!,appearanceSaved:true}:old);}
      if (d.stats) {
        setStats(d.stats);
        if(page==="My profile") setProfileStatsLoaded(true);
        const p=d.stats.find(x=>x.id===user);
        if(p) {
          const next={games:Number(p.games)||0,wins:Number(p.wins)||0};
          setProgress(next);setProgressLoaded(true);saveCosmetics(cosmetics,next);
        }
      }
      if (d.history){
        setHistoryMore(d.history.length===50);
        setPast((old) => "offset" in a && a.offset ? [...old, ...d.history!.filter(g=>!old.some(h=>h.game===g.game))] : d.history!);
      }
      if (d.board || d.left) {
        accept(d);
        setPage("");
        sessionStorage.removeItem("invite");
        feedback(false, buzz);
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
  useEffect(()=>{
    if(!user)return;
    const reset=()=>{activityToken.current=!document.hidden&&navigator.onLine?crypto.randomUUID():"";activitySeen.current=Date.now();};
    const touch=()=>{activitySeen.current=Date.now();};
    reset();document.addEventListener("visibilitychange",reset);window.addEventListener("offline",reset);window.addEventListener("online",reset);window.addEventListener("pointerdown",touch,{passive:true});window.addEventListener("keydown",touch);
    return()=>{activityToken.current="";document.removeEventListener("visibilitychange",reset);window.removeEventListener("offline",reset);window.removeEventListener("online",reset);window.removeEventListener("pointerdown",touch);window.removeEventListener("keydown",touch);};
  },[user]);
  useEffect(()=>{
    if(!user||!me?.handle||me.handle==="test"||me.handle==="test2"||room||activeRoom||page==="Private test"||page.startsWith("Tutorial"))return;
    const pulse=()=>{if(!document.hidden&&navigator.onLine&&activityToken.current&&Date.now()-activitySeen.current<300000&&!busy.current&&!syncing.current)void request("activity").catch(()=>{});};
    pulse();const timer=setInterval(pulse,60000);return()=>clearInterval(timer);
  },[user,me?.handle,room,activeRoom,page]);
  const [shownResults,setShownResults]=useState("");
  const resultId=snap?.board.phase==="results" && !snap.board.players.some(p=>p.handle==="test"||p.bot) ? snap.board.gameId:undefined;
  const rewardHead=rewards[0];
  useEffect(()=>{
    if(!user||!me||!resultId||shownResults!==resultId||!rewardHead||page||testing)return;
    if(rewardAudio.current?.user!==user||rewardAudio.current?.game!==resultId)rewardAudio.current={user,game:resultId,seen:new Set()};
    const key=rewardAudioKey(user,resultId,rewardHead),seen=rewardAudio.current.seen;
    if(seen.has(key))return;
    seen.add(key);
    const cue=rewardSound(rewardHead);
    if(cue&&!document.hidden)soundEffect(cue);
  },[user,me?.id,resultId,shownResults,rewardHead,page,testing]);
  // Unranked test results must not refresh or claim progression rewards.
  useEffect(()=>{
    if(!resultId||!me?.handle||!user)return;
    let stopped=false;
    const timer=setTimeout(()=>{
      void request("playerCard",{handle:me.handle,result:resultId}).then(({playerCard:card})=>{
        if(stopped||!card||card.id!==user)return;
        const next={...card.stats,collectionTest:card.collectionTest===true};
        setProgress(next);
        saveCosmetics(card.appearanceSaved?card.appearance:cosmetics,next);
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
        // Always reconcile on subscription: an update may have arrived in
        // the gap between our last HTTP response and the channel handshake.
        // sync() queues at most one follow-up if a request is already active.
        if (connected && !document.hidden && navigator.onLine) void sync();
      });
    const timer = setInterval(() => {
      if (document.hidden || !navigator.onLine) return;
      const now = Date.now();
      if (now - Math.max(lastHeartbeat, lastRoomActivity.current) < (connected ? 20000 : 10000)) return;
      // An outstanding read or move already covers this routine heartbeat.
      if(busy.current||syncing.current||connectionRef.current==="recovering")return;
      lastHeartbeat = now;
      void sync();
    }, 5000);
    let wasHidden=document.hidden;
    const resume = () => {
      if(document.hidden){wasHidden=true;return;}
      if (navigator.onLine) {
        const returning=wasHidden;wasHidden=false;
        if(!returning&&!resumeNeeded(connectionRef.current,lastRoomActivity.current,Date.now()))return;
        connectionState("recovering");
        lastHeartbeat = Date.now();
        // A simultaneous visibility/pageshow/online batch shares the same read.
        if (!syncing.current && !busy.current) void sync();
        else if(busy.current)queued.current=true;
      }
    };
    const offline = () => {recoveryFailures.current=0;connectionState("offline");};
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
  // Recover even when no Realtime notification arrives. Never replay a
  // mutation: reconcile the server's current board first. Pause while hidden.
  useEffect(()=>{
    if(!room||connection!=="recovering")return;
    let stopped=false;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const schedule=()=>{
      if(stopped||document.hidden||!navigator.onLine||connectionRef.current!=="recovering")return;
      clearTimeout(timer);
      timer=setTimeout(async()=>{
        if(stopped||document.hidden||!navigator.onLine||connectionRef.current!=="recovering")return;
        if(!busy.current&&!syncing.current)await sync();
        if(!stopped&&connectionRef.current==="recovering")schedule();
      },recoveryDelay(recoveryFailures.current));
    };
    const wake=()=>{clearTimeout(timer);schedule();};
    schedule();
    document.addEventListener("visibilitychange",wake);
    return()=>{stopped=true;clearTimeout(timer);document.removeEventListener("visibilitychange",wake);};
  },[room,connection]);
  useEffect(() => {
    if (!snap) return;
    // A personal memory reveal expires locally. Only a server phase deadline
    // needs a network request, and only while the round has a timed phase.
    const deadline = ["memory", "peek"].includes(snap.board.phase) ? snap.board.deadline : 0;
    if (!deadline) return;
    const remaining = deadline - (snap.now + Date.now() - snap.received);
    const t = setTimeout(()=>{
      if(!document.hidden&&navigator.onLine&&ref.current?.room===snap.room&&ref.current.version===snap.version)void sync();
    }, Math.max(80, remaining + 100));
    return () => clearTimeout(t);
  }, [snap?.room, snap?.version, snap?.board.phase, snap?.board.deadline]);
  // The server stores the randomized deadline. Other humans are delayed
  // fallback drivers; the room revision prevents duplicate moves.
  useEffect(()=>{
    if(!snap?.board.botAt||!user)return;
    const humans=snap.board.players.filter(p=>!p.bot);
    const i=humans.findIndex(p=>p.id===user);
    if(i<0)return;
    const remaining=snap.board.botAt-(snap.now+Date.now()-snap.received);
    const t=setTimeout(()=>{
      if(!document.hidden&&navigator.onLine&&ref.current?.room===snap.room&&ref.current.version===snap.version)void sync();
    },Math.max(100,remaining+250+i*750));
    return ()=>clearTimeout(t);
  },[snap?.room,snap?.version,snap?.board.botAt,user]);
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
    if (p === "My profile") {setProfileDraft(undefined);setProfileStatsLoaded(false);}
    if (p === "Global leaderboard")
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
    setHistoryMore(false);
  };
  // My Profile and Settings already have their own matching native layouts.
  const menuSubpage = ["Global leaderboard","Achievements","Game history","Friends","Collection","How to play","Player profile"].includes(page);
  const panel = (children: ReactNode) => (
    <section className={"panel"+(page==="Friends"?" friendsScreen":"")+(menuSubpage?" menuDetail":"")} aria-label={page}>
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
    <HomeMenu waiting={waiting} mode={!bots ? "regular" : onlineTest ? "unranked" : "private"}
      pending={pending} restarting={restarting} notifications={friendNotifications}
      open={open} create={() => void send({ kind: "create" })} />
  );
  const homeHeader=!page&&!room&&!!displayMe?.handle;
  return (
    <>
    <div key={cosmetics.theme} id="nativeStatusEdge" className="statusEdge" aria-hidden="true" />
    <main onClickCapture={e=>{if(!soundEnabled.current||testing||tutoring||matchInProgress(snap?.board.phase))return;const target=e.target;if(target instanceof Element&&target.closest("button:enabled:not([aria-disabled=true])")&&!target.closest("[inert]"))soundEffect("tap");}} className={homeHeader?"homeScreen":page==="My profile"||page==="Settings"?"showMyProfile":tutoring?"learning":menuSubpage?(page==="Collection"?"showCollection menuSubpage":"menuSubpage"):undefined}>
      <div className="decor" aria-hidden>
        <i>♠</i>
        <i>♦</i>
        <i>♣</i>
        <i>♥</i>
      </div>
      {!testing && !tutoring && !menuSubpage && page!=="Tutorial welcome" && page!=="Collection" && page!=="My profile" && page!=="Profile picture" && page!=="Settings" && <header inert={!ready || startupWaiting}>
        <div className="brand">
          {!homeHeader&&<img src="/icon.svg" alt="Ingat Tak Ingat" width="44" height="44" />}
          {!page && snap?.board.phase==="lobby" && <h2>Party lobby</h2>}
        </div>
        <div className="row">
          {homeHeader ? (
            <HomeProfile player={displayMe} title={cosmetics.title} open={open} />
          ) : displayMe?.handle && !room && (
            <button className="ghost" onClick={() => open("My profile")}>
              <Avatar p={displayMe} />@{displayMe.handle}
            </button>
          )}
          {snap?.board.phase==="lobby" && <button className="round" aria-label="Invite friends" onClick={()=>open("Friends")}><Users/></button>}
          {(room || page || !displayMe?.handle) && <>
            <button className="round" aria-label="How to play" onClick={() => open("How to play")}>
              <CircleHelp />
            </button>
            <button className="round" aria-label="Settings" onClick={() => open("Settings")}>
              <Settings2 />
            </button>
          </>}
        </div>
      </header>}
      <FitStage screenKey={page || (snap ? `party:${snap.room}:${snap.board.phase === "lobby" || snap.board.phase === "results" ? snap.board.phase : "playing"}` : session ? displayMe?.handle ? "home" : "profile" : ready ? "login" : "startup")}>
        {!ready || startupWaiting ? (
          startupError && session ? <section className="panel"><h2>Couldn’t connect</h2><p>Your game and account are safe. Try reconnecting.</p><button className="btn" disabled={pending} onClick={()=>void send({kind:"home"})}>Retry</button><button className="ghost" onClick={logout}>Sign out</button></section>
          : preview ? homeMenu(true) : <section className="welcome startupSplash" role="status"><img src="/mascot-vintage-6f6bed43.webp" width={520} height={330} className="cat mascotArt" alt=""/><h1>Ingat <em>Tak</em> Ingat</h1><span className="startupSpinner" aria-hidden="true"/><small>{activeRoom?"Reconnecting to your party…":"Loading…"}</small></section>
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
          panel(<QuickGuide tutorial={me&&membershipKnown&&!snap&&!activeRoom?()=>{setTutorialReplay(true);setPage("Tutorial");}:undefined} pending={tutorialSaving}/>)
        ) : page === "Friends" && me && !bots ? (
          panel(<Friends social={social} pending={pending} lobby={snap?.board.phase==="lobby"} inRoom={!!snap} action={send} viewProfile={h=>viewProfile(h)}/>)
        ) : page === "Achievements" ? (
          <AchievementGallery key={profileHandle} earned={profileCard?.handle===profileHandle ? profileCard?.badges : undefined} pending={pending} back={()=>setPage(profileBack)} refresh={()=>void send({kind:"playerCard",handle:profileHandle})}/>
        ) : page === "Player profile" ? (
          panel(profileCard?.handle===profileHandle ? <PlayerProfile key={profileHandle+page} profile={profileCard}/> : <><p>{pending?"Loading player…":"Profile not loaded."}</p><button className="ghost" disabled={pending} onClick={()=>void send({kind:"playerCard",handle:profileHandle})}>Refresh</button></>)
        ) : page === "Collection" ? (
          <Customize exit={()=>setPage("")} retry={()=>open("Collection")} fresh={profileCard&&profileCard.id===user?profileCard.fresh||[]:[]} inspect={inspect} selected={cosmetics} progress={progress} loaded={progressLoaded} pending={pending} name={me?.handle||"Player"} badges={profileCard&&profileCard.id===user?profileCard.badges:[]} published={!!profileCard&&profileCard.id===user&&profileCard.appearance.back===cosmetics.back&&profileCard.appearance.theme===cosmetics.theme&&profileCard.appearance.title===cosmetics.title} change={v=>void send({kind:"saveAppearance",...v})}/>
        ) : page === "Forgot password" && !session ? (
          panel(<RecoveryForm mode="request" exit={()=>{setPage("");setMsg("");}}/>)
        ) : page === "Settings" ? (
          <Settings key={user} token={session?.access_token} back={()=>setPage("")} logout={logout}
            verified={recoveryVerified} onStatus={setRecoveryVerified}
            sound={sound} buzz={buzz}
            toggleSound={()=>{
              localStorage.sound = sound ? "no" : "yes";
              setSound(!sound);
              if (!sound) { unlockAudio(); window.setTimeout(() => gameSound("tap"), 80); }
            }}
            toggleBuzz={()=>{
              localStorage.buzz = buzz ? "no" : "yes";
              setBuzz(!buzz);
              feedback(false, !buzz);
            }}
          />
        ) : !session ? (
          <section className="welcome">
            <img
              className="cat mascotArt"
              src="/mascot-vintage-6f6bed43.webp" width={520} height={330}
              alt="An orange tabby holding four playing cards"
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
          <MyProfile key={me.id} me={me} initialName={profileDraft ?? (me.name || session.user.user_metadata.full_name || "")}
            token={session.access_token} email={session.user.email} pending={pending} working={working} preview={!!bots}
            onRecoveryStatus={setRecoveryVerified}
            saved={msg==="Profile saved."} stats={profileStatsLoaded ? mine ?? null : undefined} loadStats={me.handle&&!bots ? ()=>void send({kind:"stats"}) : undefined}
            exit={()=>setPage("")}
            photo={me.handle&&!snap&&!activeRoom ? draft=>{setProfileDraft(draft);setPage("Profile picture")} : undefined}
            view={draft=>{setProfileDraft(draft);viewProfile(me.handle,"My profile")}}
            save={name=>void send({kind:"profile",handle:me.handle,name})}
            passwordInput={<PasswordInput name="password" autoComplete="new-password" required minLength={8} maxLength={72}/>}
            changePassword={changePassword} logout={logout}/>
        ) : page === "Join party" && (!bots || onlineTest) ? (
          <JoinParty code={code} pending={pending} message={msg} onCode={value=>{if(value.length>code.length)feedback(false,buzz);setCode(value);setMsg("");}} join={()=>void send({kind:"join",code})} back={()=>{setMsg("");setPage("");}}/>
        ) : page === "Global leaderboard" ? (
          <Leaderboard players={stats} user={user} category={sort} onCategory={setSort} back={()=>setPage("")} view={h=>viewProfile(h,"Global leaderboard")} refresh={()=>void send({kind:"stats"})} loading={pending}/>
        ) : page === "Game history" ? (
          <GameHistory games={past} pending={pending} hasMore={historyMore} back={()=>setPage("")} loadMore={()=>void send({kind:"history",offset:past.length})} refresh={()=>void send({kind:"history"})}/>
        ) : snap ? (
          <Table
            reactionClient={db??undefined}
            reactionOnline={connection==="online"}
            onResults={setShownResults}
            inviteFriends={me.handle==="test"?undefined:()=>open("Friends")}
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
      {rewards.length>0&&!page&&!testing&&resultId&&shownResults===resultId&&me&&
        <Reward key={rewards[0]} code={rewards[0]} name={me.handle||"Player"} pending={pending}
         selected={cosmetics} close={()=>setRewards(old=>old.slice(1))}
         equip={v=>void send({kind:"saveAppearance",reward:rewards[0],...v})}/>}
      {!room && !page && (
        <footer aria-hidden="true">
          <span />
          {homeHeader ? (
            <><Club /><i><Heart /></i><Spade /><i><Diamond /></i></>
          ) : (
            <>♣ <i>♥</i> <Spade fill="currentColor" /> <i>♦</i></>
          )}
          <span />
        </footer>
      )}
      {room && !testing && connection !== "online" && <div className="connectionNotice" role="status"><span className="connectionDot" />{connection === "offline" ? "Offline · your party is saved" : "Reconnecting · restoring your table…"}</div>}
      {updateAvailable && !tutoring && (
        <div className={"gameUpdate" + (deferredUpdate ? " updateDeferred" : "")} role="status">
          {deferredUpdate ? <span>Update available · Restart after this match</span> : <button className="btn" disabled={pending || working || restarting} onClick={() => void restartGame()}>{restarting ? "Restarting…" : UPDATE_MESSAGE}</button>}
        </div>
      )}
      {msg && page!=="Join party" && !(page==="My profile" && msg==="Profile saved.") && (
        <div role="status" className="toast" onClick={() => setMsg("")}>
          {msg}
        </div>
      )}
    </main>
    </>
  );
}
