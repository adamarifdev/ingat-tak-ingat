"use client";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import {
  CircleHelp,
  Settings2,
  LogOut,
  History,
  Trophy,
  Plus,
  KeyRound,
  ArrowLeft,
  UserRound,
  Volume2,
  Smartphone,
  BookOpen,
  Check,
  Spade,
} from "lucide-react";
import type { Board } from "../lib/engine";
import type { Play, Profile } from "../lib/cards";
import { Table, Avatar } from "./table";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const db =
  typeof window !== "undefined" && url && key
    ? createClient(url, key, {
        auth: {
          flowType: "pkce",
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;
type Me = Profile & { google: string };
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
  me?: Me;
  active?: string;
  stats?: Stat[];
  history?: Past[];
  error?: string;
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
function Google() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.6 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.94a5.08 5.08 0 0 1-2.2 3.32v2.76h3.56C21.39 18.42 22.6 15.6 22.6 12.25Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.22 1.04-3.72 1.04-2.86 0-5.28-1.93-6.15-4.53H2.17v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.85 14.09A6.61 6.61 0 0 1 5.5 12c0-.73.13-1.43.35-2.09V7.07H2.17A11 11 0 0 0 1 12c0 1.77.42 3.45 1.17 4.93Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.57 10.57 0 0 0 12 1a11 11 0 0 0-9.83 6.07l3.68 2.84C6.72 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}
function Guide() {
  return (
    <div className="guide">
      <h3>Remember two</h3>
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
      <h3>Match by rank</h3>
      <p>
        Select one or more slots with the same rank as your draw. Suits and
        colours don’t matter. If even one is wrong, discard the whole selection
        and the drawn card, then take two hidden penalty cards in new slots.
        Your last selection goes on top of the pile.
      </p>
      <h3>Use a power</h3>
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
      <h3>Knock instead of drawing</h3>
      <p>
        Once everyone completes the minimum turns (normally five), knock to give
        each other player one last turn. Finish first or second to stay safe. A
        failed knock earns the same punishment as the highest score, once.
      </p>
      <h3>Lowest score wins</h3>
      <p>
        Clear your cards to win immediately with −2. Otherwise the game ends
        after the last turn or when the draw pile runs out. Finish the last
        draw’s action before scoring. If there aren’t enough penalty cards, take
        what’s left. Ties share a place. Ace is 1, numbers count at face value,
        J, black Q and K are 10. Red Q is 0 and Joker is −1.
      </p>
      <p>
        Everyone tied for highest score gets the same silly punishment. Keep it
        safe and voluntary. Lowest total wins the set, usually five games. No
        extra punishment.
      </p>
    </div>
  );
}
function feedback(sound: boolean, buzz: boolean) {
  if (buzz) navigator.vibrate?.(28);
  if (sound)
    try {
      const ctx = new AudioContext(),
        o = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(560, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(830, ctx.currentTime + 0.09);
      g.gain.value = 0.07;
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.17);
      o.onended = () => void ctx.close();
    } catch {}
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
  const [stats, setStats] = useState<Stat[]>([]),
    [sort, setSort] = useState("wins"),
    [past, setPast] = useState<Past[]>([]);
  const busy = useRef(false),
    ref = useRef<Snapshot | undefined>(undefined),
    syncing = useRef(false),
    queued = useRef(false);
  const user = session?.user.id;
  const [provider, setProvider] = useState<boolean | null>(null);
  useEffect(() => {
    if (!db || user) return;
    const refresh = () =>
      fetch("/api/game", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => setProvider(d.google === true))
        .catch(() => setProvider(false));
    void refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [user]);
  useEffect(() => {
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    setSound(localStorage.sound === "yes");
    setBuzz(localStorage.buzz === "yes");
    const q = new URLSearchParams(location.search),
      invite = q.get("join") || sessionStorage.invite;
    if (invite && /^\d{4}$/.test(invite)) {
      sessionStorage.invite = invite;
      setCode(invite);
    }
    if (q.has("error") || location.hash.includes("error="))
      setMsg("Google sign-in didn’t finish. Please try again.");
    if (!db) {
      setReady(true);
      return;
    }
    const sub = db.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setReady(true);
      if (!s) {
        setPage("");
        setMe(undefined);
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
    const res = await fetch("/api/game", {
      method: "POST",
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...extra, kind }),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw Error(data.error || "Please try again.");
    return data;
  }
  function accept(d: Payload) {
    if (d.left) {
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
  }
  async function sync() {
    if (syncing.current || busy.current) {
      queued.current = true;
      return;
    }
    syncing.current = true;
    const room = ref.current?.room;
    try {
      const d = await request("sync");
      if (ref.current?.room === room && !busy.current) accept(d);
    } catch {
      setMsg("Connection interrupted. Retrying…");
    } finally {
      syncing.current = false;
      if (queued.current && !busy.current) {
        queued.current = false;
        void sync();
      }
    }
  }
  async function send(a: Play | { kind: string; [k: string]: unknown }) {
    if (busy.current) return;
    setMsg("");
    busy.current = true;
    setPending(true);
    try {
      const s = ref.current;
      const d = await request(a.kind, {
        ...a,
        room: s?.room,
        version: s?.version,
        gameId: s?.board.gameId,
      });
      if (d.me) {
        setMe(d.me);
        setPage(
          !d.me.handle
            ? "My profile"
            : !d.active && sessionStorage.invite
              ? "Join party"
              : "",
        );
        if (d.active) queued.current = true;
      }
      if (d.stats) setStats(d.stats);
      if (d.history)
        setPast((old) =>
          "offset" in a && a.offset ? [...old, ...d.history!] : d.history!,
        );
      if (d.board || d.left) {
        accept(d);
        setPage("");
        sessionStorage.removeItem("invite");
        feedback(sound, buzz);
      }
    } catch (e) {
      setMsg((e as Error).message);
      if (ref.current) queued.current = true;
    } finally {
      busy.current = false;
      setPending(false);
      if (queued.current) {
        queued.current = false;
        void sync();
      }
    }
  }
  useEffect(() => {
    if (user) void send({ kind: "home" });
  }, [user]);
  const room = snap?.room;
  useEffect(() => {
    if (!room || !db) return;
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
        () => void sync(),
      )
      .subscribe((s) => {
        if (s === "SUBSCRIBED") void sync();
      });
    const timer = setInterval(sync, 10000);
    const resume = () => {
      if (!document.hidden) void sync();
    };
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(timer);
      void db?.removeChannel(channel);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [room]);
  useEffect(() => {
    if (!snap) return;
    const own = snap.board.players.find((p) => p.id === user)?.until || 0;
    const deadline =
      snap.board.phase === "memory" && own > snap.now
        ? own
        : snap.board.deadline;
    if (!deadline) return;
    const t = setTimeout(sync, Math.max(80, deadline - snap.now + 100));
    return () => clearTimeout(t);
  }, [snap]);
  async function login() {
    if (!db) return setMsg("Google sign-in is waiting for server setup.");
    const { data, error: err } = await db.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: location.origin + "/", skipBrowserRedirect: true },
    });
    if (data.url && !err) location.assign(data.url);
    else setMsg("Could not connect to Google.");
  }
  function open(p: string) {
    setPage(p);
    if (p === "Global leaderboard" || p === "My profile")
      void send({ kind: "stats" });
    if (p === "Game history") void send({ kind: "history" });
  }
  const logout = async () => {
    await db?.auth.signOut({ scope: "local" });
    setPage("");
    setStats([]);
    setPast([]);
  };
  const panel = (children: ReactNode) => (
    <section className="panel">
      <div className="row heading">
        {(!session || me?.handle) && (
          <button
            className="round"
            aria-label="Back"
            onClick={() => setPage("")}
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
  return (
    <main>
      <div className="decor" aria-hidden>
        <i>♠</i>
        <i>♦</i>
        <i>♣</i>
        <i>♥</i>
      </div>
      <header>
        <div className="brand">
          <img src="/icon.svg" alt="" width="44" height="44" />
          {me?.handle ? "Ingat Tak Ingat" : ""}
        </div>
        <div className="row">
          {me?.handle && !room && (
            <button className="ghost" onClick={() => open("My profile")}>
              <Avatar p={me} />@{me.handle}
            </button>
          )}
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
      </header>
      <div className="stage">
        {page === "How to play" ? (
          panel(<Guide />)
        ) : page === "Settings" ? (
          panel(
            <>
              <button
                className="line"
                onClick={() => {
                  localStorage.sound = sound ? "no" : "yes";
                  setSound(!sound);
                  feedback(!sound, false);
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
            <button
              className="google"
              disabled={!ready || !provider}
              onClick={login}
            >
              <Google />
              Continue with Google
            </button>
            {(!url || !key || provider === false) && (
              <small className="mt-4">
                Preview · Google sign-in is awaiting setup
              </small>
            )}
            <button className="ghost learn" onClick={() => open("How to play")}>
              <BookOpen />
              How to play
            </button>
          </section>
        ) : !me ? (
          <section className="panel">
            <h2>Finding your table…</h2>
            <button className="btn" onClick={() => void send({ kind: "home" })}>
              Retry
            </button>
            <button className="ghost" onClick={logout}>
              Sign out
            </button>
          </section>
        ) : page === "My profile" ? (
          panel(
            <>
              <form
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
                <label>
                  Profile picture
                  <select
                    name="avatar"
                    defaultValue={me.avatar ? "google" : "initials"}
                  >
                    <option value="google">Google picture</option>
                    <option value="initials">Initials</option>
                  </select>
                </label>
                <button className="btn" disabled={pending}>
                  <Check />
                  Save profile
                </button>
              </form>
              {me.handle && (
                <div className="stats">
                  {Object.entries(labels).map(([k, v]) => (
                    <div key={k}>
                      <strong>{metric(mine, k)}</strong>
                      {v}
                    </div>
                  ))}
                </div>
              )}
              <button className="ghost" onClick={logout}>
                Sign out
              </button>
            </>,
          )
        ) : page === "Join party" ? (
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
              {[...stats]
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
                    <span>@{p.handle}</span>
                    <b>{metric(p, sort)}</b>
                  </div>
                ))}
            </>,
          )
        ) : page === "Game history" ? (
          panel(
            <>
              {past.length === 0 && (
                <p>Your finished games will appear here.</p>
              )}
              {past.map((g) => (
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
              ))}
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
            snap={snap}
            id={me.id}
            send={send}
            pending={pending}
            notify={setMsg}
          />
        ) : (
          <section className="welcome menu">
            <img src="/kucing.svg" className="cat" alt="" />
            <h1>
              Ingat <em>Tak</em> Ingat
            </h1>
            <div className="actions">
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
            </div>
            <div className="links">
              {[
                ["Global leaderboard", Trophy],
                ["Game history", History],
                ["My profile", UserRound],
                ["How to play", BookOpen],
              ].map(([label, Icon]) => (
                <button key={String(label)} onClick={() => open(String(label))}>
                  <Icon />
                  {String(label)}
                </button>
              ))}
            </div>
            <button className="ghost" onClick={logout}>
              <LogOut />
              Sign out
            </button>
          </section>
        )}
      </div>
      {!room && !page && (
        <footer>
          <span />♣ <i>♥</i> <Spade fill="currentColor" /> <i>♦</i>
          <span />
        </footer>
      )}
      {msg && (
        <div role="status" className="toast" onClick={() => setMsg("")}>
          {msg}
        </div>
      )}
    </main>
  );
}
