import { useEffect, useState, type CSSProperties } from "react";
import { useTableMotion, eventLabel } from "./table-motion";
import {
  RotateCw,
  Copy,
  Share2,
  Crown,
  UserMinus,
  Check,
  Settings2,
  LogOut,
  Hand,
  ArrowRight,
  Shuffle,
  Eye,
  Repeat2,
  Layers,
  Trophy,
  LayoutGrid,
  ArrowLeft,
} from "lucide-react";
import type { Snapshot } from "./page";
import { Paged } from "./viewport";
import { clockwiseRivals, hiddenSlots, RIVALS_PER_TABLE, seatPositions } from "../lib/table-overview";
import {
  rank,
  face,
  red,
  value,
  power,
  suits,
  type Play,
  type Profile,
} from "../lib/cards";
import type { Board } from "../lib/engine";
type Seat = Board["players"][number];
type Props = {
  snap: Snapshot;
  id: string;
  send: (move: Play) => Promise<void>;
  pending: boolean;
  notify: (s: string) => void;
};
export function Avatar({ p }: { p: Pick<Profile, "name" | "avatar"> }) {
  return p.avatar ? (
    <img
      className="avatar"
      src={p.avatar}
      referrerPolicy="no-referrer"
      alt=""
    />
  ) : (
    <span className="avatar">{p.name.slice(0, 2).toUpperCase()}</span>
  );
}
function Card({ c, show = false }: { c: string | null; show?: boolean }) {
  if (!c) return <span className="card empty" aria-label="Empty slot" />;
  if (c === "?")
    return (
      <span className="card hiddenCard" aria-label="Hidden card">
        <b>♥</b>
      </span>
    );
  return (
    <span className={"card shown " + (red(c) ? "red" : "")}>
      <small>{rank(c) === "X" ? "★" : rank(c)}</small>
      <b>{rank(c) === "X" ? "★" : suits[c.at(-1)!]}</b>
      <small>{rank(c) === "X" ? "Joker" : rank(c)}</small>
      {show && <i>{value(c)} pts</i>}
    </span>
  );
}
function Lobby({ snap, id, send, pending, notify }: Props) {
  const b = snap.board,
    s = b.settings,
    host = b.host === id,
    me = b.players.find((p) => p.id === id)!;
  const [edit, setEdit] = useState(false);
  async function share(link = false) {
    const text = link ? location.origin + "/?join=" + snap.code : snap.code;
    try {
      if (link && navigator.share)
        await navigator.share({ title: "Ingat Tak Ingat", url: text });
      else {
        await navigator.clipboard.writeText(text);
        notify(link ? "Invite link copied" : "Code copied");
      }
    } catch {
      notify("Share code " + snap.code);
    }
  }
  return (
    <section className="panel lobby">
      <div className="row heading">
        <h2>Party lobby</h2>
        <span className="badge">
          {b.players.length} / {s.max}
        </span>
      </div>
      <div className="partycode">
        <small>PARTY CODE</small>
        <strong>{snap.code}</strong>
        <div className="row">
          <button className="ghost" onClick={() => share()}>
            <Copy />
            Copy
          </button>
          <button className="ghost" onClick={() => share(true)}>
            <Share2 />
            Invite
          </button>
        </div>
      </div>
      <Paged label="Players" perPage={3} items={b.players.map((p) => (
        <div className="line" key={p.id}>
          <Avatar p={p} />
          <span>
            {p.name} {p.id === id ? "(you)" : ""}
            <small>
              @{p.handle} ·{" "}
              {snap.live.includes(p.id) ? "Connected" : "Disconnected"}
            </small>
          </span>
          {p.id === b.host ? (
            <b>
              <Crown />
              Host
            </b>
          ) : (
            <>
              <b>{p.ready ? "Ready" : "Waiting"}</b>
              {host && (
                <>
                  <button
                    className="round"
                    title="Transfer host"
                    aria-label={"Make " + p.name + " host"}
                    onClick={() =>
                      confirm("Make " + p.name + " host?") &&
                      send({ kind: "transfer", other: p.id })
                    }
                  >
                    <Crown />
                  </button>
                  <button
                    className="round"
                    title="Remove player"
                    aria-label={"Remove " + p.name}
                    onClick={() =>
                      confirm("Remove " + p.name + "?") &&
                      send({ kind: "remove", other: p.id })
                    }
                  >
                    <UserMinus />
                  </button>
                </>
              )}
            </>
          )}
        </div>
      ))}/>
      <div className="row between">
        <h3>Party settings</h3>
        {host && (
          <button className="ghost" onClick={() => setEdit(!edit)}>
            <Settings2 />
            {edit ? "Cancel" : "Edit"}
          </button>
        )}
      </div>
      {host && edit ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            await send({
              kind: "settings",
              settings: {
                max: Number(f.get("max")),
                games: Number(f.get("games")),
                minimum: Number(f.get("minimum")),
                seconds: Number(f.get("seconds")),
                limit: 0,
                dares: String(f.get("dares"))
                  .split("\n")
                  .map((x) => x.trim())
                  .filter(Boolean),
              },
            });
            setEdit(false);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label>
              Max players
              <input
                type="number"
                name="max"
                min={Math.max(2, b.players.length)}
                max="13"
                defaultValue={s.max}
                required
              />
            </label>
            <label>
              Memorize
              <select name="seconds" defaultValue={s.seconds}>
                <option value="5">5 seconds</option>
                <option value="10">10 seconds</option>
              </select>
            </label>
            <label>
              Games per set
              <input
                name="games"
                type="number"
                min="1"
                max="100"
                defaultValue={s.games}
                required
              />
            </label>
            <label>
              Turns to knock
              <input
                name="minimum"
                type="number"
                min="0"
                max="100"
                defaultValue={s.minimum}
                required
              />
            </label>
          </div>
          <label>
            Safe punishments · one per line
            <textarea
              name="dares"
              required
              rows={5}
              defaultValue={s.dares.join("\n")}
            />
          </label>
          <button className="btn" disabled={pending}>
            Save and reset readiness
          </button>
        </form>
      ) : (
        <>
          <p>
            {s.seconds}s to memorize · {s.games} games · Knock after {s.minimum}{" "}
            turns each · No timer
          </p>
          <details>
            <summary>{s.dares.length} punishments</summary>
            <Paged label="Punishments" perPage={2} items={s.dares.map((d, i) => (
              <p key={i}>{d}</p>
            ))}/>
          </details>
          <button
            disabled={
              pending ||
              (host &&
                (b.players.length < 2 ||
                  b.players.some((p) => p.id !== id && !p.ready)))
            }
            className="btn"
            onClick={() => send({ kind: host ? "start" : "ready" })}
          >
            {host ? (
              <>
                <ArrowRight />
                Start game
              </>
            ) : me.ready ? (
              "Cancel ready"
            ) : (
              <>
                <Check />
                I’m ready
              </>
            )}
          </button>
        </>
      )}
      <button
        className="ghost"
        onClick={() =>
          confirm(
            host ? "Close this party for everyone?" : "Leave this party?",
          ) && send({ kind: host ? "close" : "leave" })
        }
      >
        <LogOut />
        {host ? "Close party" : "Leave party"}
      </button>
    </section>
  );
}
function Results({ snap, id, send, pending }: Props) {
  const b = snap.board,
    last = b.game === b.settings.games;
  const player = (id: string) => b.players.find((p) => p.id === id)!;
  const names = (k: "place" | "setPlace") =>
    b.outcome
      .filter((q) => q[k] === 1)
      .map((q) => player(q.id).name)
      .join(" & ");
  const punished = b.outcome
    .filter((q) => q.punished)
    .map((q) => player(q.id).name);
  return (
    <section className="panel results">
      <div className="center">
        <Trophy className="gold" size={40} />
        <small>
          GAME {b.game} OF {b.settings.games} ·{" "}
          {b.outcome.some((q) => q.zero)
            ? "ZERO CARDS"
            : b.stock === 0
              ? "DECK EMPTY"
              : "FINAL TURN"}
        </small>
        <h2>
          {names("place")}{" "}
          {b.outcome.filter((x) => x.place === 1).length > 1
            ? "tie for first"
            : "wins!"}
        </h2>
      </div>
      <div className="dare">
        <small>PUNISHMENT · {punished.join(", ")}</small>
        <h3>{b.dare}</h3>Keep it fun and voluntary.
      </div>
      <Paged label="Results" items={[...b.outcome.map((q) => (
        <article className="score" key={q.id}>
          <div className="row">
            <strong>#{q.place}</strong>
            <Avatar p={player(q.id)} />
            {player(q.id).name}
            <b className="ml-auto">{q.score} pts</b>
          </div>
          <div className="hand">
            <Paged label="Cards" perPage={4} items={player(q.id).cards.map((c, i) => (
              <span key={i} className="resultCard"><Card c={c} show /></span>
            ))}/>
          </div>
          {q.zero && <small>All cards cleared · −2 points</small>}
          {q.knock && (
            <small>Knock {q.knock === "safe" ? "succeeded" : "failed"}</small>
          )}
          {q.score === Math.max(...b.outcome.map((x) => x.score)) && (
            <small>Highest score</small>
          )}
        </article>
      )), <div key="standings"><h3>{last ? "Final set standings" : "Set standings"}</h3>
      {last && <p className="gold">Set winner · {names("setPlace")}</p>}
      <Paged label="Standings" perPage={4} items={[...b.outcome]
        .sort((a, b) => a.setPlace - b.setPlace)
        .map((q) => (
          <div key={q.id} className="line">
            #{q.setPlace} {player(q.id).name}
            <b>{q.total} pts</b>
          </div>
        ))}/></div>]}/>
      {b.host === id ? (
        <button
          className="btn"
          disabled={pending}
          onClick={() => send({ kind: "next" })}
        >
          {last ? "Back to lobby" : "Next game"}
          <ArrowRight />
        </button>
      ) : (
        <p>Waiting for the host…</p>
      )}
      {b.host === id && (
        <button className="ghost" disabled={pending} onClick={() => confirm("Close this party for everyone?") && send({ kind: "close" })}>
          <LogOut /> Close party
        </button>
      )}
    </section>
  );
}
function OverviewSeat({p, snap, self = false, position}: {p: Seat; snap: Snapshot; self?: boolean; position: string}) {
  const b = snap.board, active = b.actor === p.id, knocked = b.knocker === p.id;
  return <article className={"overviewSeat overview-" + position + (active ? " overviewActive" : "")}>
    <div className="overviewSeatMeta">
      <Avatar p={p} />
      <div className="overviewPlayerInfo">
        <b>{self ? "You" : p.name}</b>
        <small>{p.total} pts · {p.turns} turns{knocked ? " · Knocked" : ""}</small>
      </div>
      <span className="overviewCount" aria-label={p.cards.filter(Boolean).length + " cards"}>{p.cards.filter(Boolean).length}</span>
      {!snap.live.includes(p.id) && !self && <span className="overviewOffline" title="Disconnected" aria-label="Disconnected">○</span>}
    </div>
    <Paged label="Slots" perPage={6} items={hiddenSlots(p.cards).map((c,i) => <div className="overviewSlot" key={i} aria-label={"Slot " + (i+1) + (c ? ", hidden card" : ", empty")}>
      <Card c={c}/><small>{i+1}</small>
    </div>)}/>
  </article>;
}
function TableOverview({snap,id,back}: {snap: Snapshot; id: string; back: () => void}) {
  const b = snap.board, me = b.players.find(p => p.id === id)!;
  const rivals = clockwiseRivals(b.players,id);
  const [page,setPage] = useState(0);
  const pages = Math.max(1,Math.ceil(rivals.length/RIVALS_PER_TABLE));
  const current = Math.min(page,pages-1);
  const visible = rivals.slice(current*RIVALS_PER_TABLE,(current+1)*RIVALS_PER_TABLE);
  const positions = seatPositions(visible.length);
  const actor = b.players.find(p=>p.id===b.actor);
  return <div className="tableOverview">
    <div className="overviewHeader">
      <button autoFocus className="overviewBack ghost" onClick={back}><ArrowLeft/> Back to my cards</button>
      <b>Table view</b>
      <span>Game {b.game}/{b.settings.games} · Party {snap.code}</span>
    </div>
    <div className="overviewBoard">
      {visible.map((p,i)=><OverviewSeat key={p.id} p={p} snap={snap} position={positions[i]}/>)}
      <div className="overviewCenter">
        <span className="overviewTurn" aria-live="polite">{b.actor === id ? "Your turn" : actor ? actor.name + "’s turn" : "Memorization"}{b.knocker ? " · Final turns" : ""}</span>
        <div className="overviewPiles">
          <div><Card c={b.stock ? "?" : null}/><small>Deck · {b.stock}</small></div>
          <div><Card c={b.top}/><small>Main pile</small></div>
        </div>
      </div>
      <OverviewSeat p={me} snap={snap} self position="self"/>
    </div>
    <div className="overviewFooter">
      <span>Hidden cards · numbered slots · total points</span>
      {pages > 1 && <div className="overviewPages">
        <button className="round" disabled={current===0} aria-label="Previous players" onClick={()=>setPage(current-1)}><ArrowLeft/></button>
        <small>Players {current+1}/{pages}</small>
        <button className="round" disabled={current===pages-1} aria-label="Next players" onClick={()=>setPage(current+1)}><ArrowRight/></button>
      </div>}
    </div>
  </div>;
}
export function Table(props: Props) {
  const { snap, id, send, pending } = props,
    b = snap.board;
  const [own, setOwn] = useState<number[]>([]),
    [target, setTarget] = useState<{ other: string; slot: number }>(),
    [using, setUsing] = useState(false);
  const [opponent, setOpponent] = useState<string>();
  const [overview, setOverview] = useState(false);
  const [now, setNow] = useState(() => snap.now + Date.now() - snap.received);
  const me = b.players.find((p) => p.id === id)!,
    mine = b.actor === id,
    remember = b.phase === "memory",
    held = b.phase === "held" && mine,
    draw = b.phase === "draw" && mine;
  const v = held && b.held ? rank(b.held) : "",
    powerName = b.fromStock ? power[v] : undefined;
  const actor = b.players.find((q) => q.id === b.actor);
  const overviewAllowed = b.phase === "draw" || b.phase === "held";
  const showOverview = overview && overviewAllowed;
  useTableMotion(b, id, !showOverview);
  useEffect(() => { if (!overviewAllowed) setOverview(false); }, [overviewAllowed, b.gameId]);
  const event = [...(b.events || [])].reverse().find(e => e.kind !== "draw") || b.last;
  const actionLabel = event ? eventLabel(event, b.players, id) : "";
  useEffect(() => {
    const base = snap.received;
    const serverNow = () => snap.now + Date.now() - base;
    const deadline = remember ? me.until : b.phase === "peek" ? b.deadline : 0;
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const time = serverNow();
      setNow(time);
      const remaining = deadline - time;
      // Countdown text changes only once per second; hide private cards at
      // the exact deadline instead of rerendering the whole table 10x/sec.
      if (remaining > 0) timer = setTimeout(update, Math.max(1, (remaining % 1000 || 1000) + 1));
    };
    update();
    const resume = () => { clearTimeout(timer); update(); };
    document.addEventListener("visibilitychange", resume);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", resume); };
  }, [snap.now, snap.received, remember, b.phase, b.deadline, me.until]);
  useEffect(() => {
    setOwn([]);
    setTarget(undefined);
    setUsing(false);
    setOpponent(undefined);
  }, [b.phase, b.actor, b.game, me.chosen]);
  const playing = !["results", "lobby"].includes(b.phase);
  useEffect(() => {
    if (!playing) return;
    const o = screen.orientation as ScreenOrientation & {
      lock?: (v: string) => Promise<void>;
    };
    if (!o?.lock) return;
    let gone = false,
      locked = false;
    o.lock("landscape")
      .then(() => {
        locked = true;
        if (gone) o.unlock();
      })
      .catch(() => {});
    return () => {
      gone = true;
      if (locked) o.unlock();
    };
  }, [playing]);
  if (b.phase === "lobby") return <Lobby {...props} />;
  if (b.phase === "results") return <Results {...props} />;
  const countdown = (t: number) => Math.max(0, Math.ceil((t - now) / 1000));
  const chooseSelf =
    (remember && !me.chosen) || (held && (!using || v !== "8"));
  function select(i: number) {
    if (own.includes(i)) setOwn(own.filter((x) => x !== i));
    else if (using) setOwn([i]);
    else if (!remember || own.length < 2) setOwn([...own, i]);
  }
  function hand(p: Seat) {
    const self = p.id === id,
      can = self ? chooseSelf : held && using && v !== "7";
    const action = b.last;
    const pageSize = self && p.cards.length > 4 ? 6 : 4;
    return (
      <div className={"hand pagedHand" + (self && p.cards.length > 4 ? " wideHand" : "")}>
        <Paged label="Card slots" perPage={pageSize} focusIndex={b.phase === "peek" && mine ? p.cards.findIndex(c => !!c && c !== "?") : undefined} items={p.cards.map((c, i) => {
          const count = Math.min(pageSize, p.cards.length - Math.floor(i / pageSize) * pageSize);
          const offset = count > 1 ? (i % pageSize) / (count - 1) * 2 - 1 : 0;
          const chosen = self
            ? own.includes(i)
            : target?.other === p.id && target.slot === i;
          const shown =
            (remember && now >= me.until) ||
            (b.phase === "peek" && now >= b.deadline)
              ? c && "?"
              : c;
          const changed =
            action &&
            ((p.id === action.actor && action.slots?.includes(i)) ||
              (p.id === action.target && action.index === i));
          return (
            <button
              key={i}
              data-card-anchor={"slot:" + p.id + ":" + i}
              className={
                "slot " +
                (chosen ? "selected " : "") +
                (changed ? "lastAction" : "")
              }
              style={self ? { "--fan-angle": `${offset * (count > 4 ? 10 : 15)}deg`, "--fan-drop": `${Math.abs(offset) ** 2 * (count > 4 ? 12 : 22)}px` } as CSSProperties : undefined}
              disabled={!can || !c || pending}
              aria-label={
                p.name +
                " slot " +
                (i + 1) +
                " " +
                (!shown ? "empty" : shown === "?" ? "hidden" : face(shown))
              }
              aria-pressed={chosen}
              onClick={() => {
                if (self) select(i);
                else { setTarget({ other: p.id, slot: i }); setOpponent(undefined); }
              }}
            >
              <span className="flipSlot" key={shown || "empty"}>
                <Card c={shown} />
              </span>
              <small>{i + 1}</small>
            </button>
          );
        })}/>
      </div>
    );
  }
  const rivals = b.players.filter(p => p.id !== id);
  const revealedRival = b.phase === "peek" && mine && now < b.deadline ? rivals.find(p => p.cards.some(c => c && c !== "?")) : undefined;
  const inspected = revealedRival || rivals.find(p => p.id === opponent);
  const instruction = remember
    ? !me.chosen
      ? "Choose two cards"
      : countdown(me.until)
        ? "Memorize · " + countdown(me.until) + "s"
        : "Waiting for the table…"
    : b.phase === "peek"
      ? (mine ? "Private peek" : "Private peek in progress") +
        " · " +
        countdown(b.deadline) +
        "s"
      : draw
        ? "Your turn · Draw a card"
        : held
          ? using
            ? v === "7"
              ? "Pick one of your cards"
              : v === "8"
                ? "Tap a player to choose their card"
                : "Choose your card and tap a player"
            : "Your turn · Play your draw"
          : actor?.name + "’s turn";
  return (
    <>
      <section className="rotateNotice" role="status">
        <RotateCw size={48} />
        <h2>Turn your device sideways</h2>
        <p>
          Play in landscape to see all four cards in a row. If the screen stays
          upright, turn off rotation lock.
        </p>
        {remember && me.chosen && countdown(me.until) > 0 && (
          <b>{countdown(me.until)}s left to memorize</b>
        )}
      </section>
      <section className={"game fanGame " + (remember ? "memorizing" : "") + (mine ? " myTurn" : "") + (showOverview ? " viewingTable" : "")}>
        {showOverview ? <TableOverview snap={snap} id={id} back={() => setOverview(false)}/> : <>
        <div className="row between">
          <b>
            Game {b.game} / {b.settings.games}
          </b>
          <span className="badge">
            {b.knocker ? "Final turns · " + b.finalTurns : "Party " + snap.code}
          </span>
          <div className="gameMetaActions">
          {overviewAllowed && <button className="tableViewToggle" aria-label="View full table" onClick={() => {setOpponent(undefined);setOverview(true);}}><LayoutGrid size={16}/> View Table</button>}
          {b.host === id && (
            <button className="ghost" aria-label="Close party" title="Close party" disabled={pending} onClick={() => confirm("End this unfinished game and close the party for everyone?") && send({ kind: "close" })}>
              <LogOut size={18} />
            </button>
          )}
          </div>
        </div>
        <div className="rivalStrip">
          <Paged label="Players" perPage={3} focusIndex={!mine && actor ? rivals.findIndex(p => p.id === actor.id) : undefined} items={rivals.map(p => (
            <button key={p.id} data-card-anchor={"player:" + p.id}
              className={"rivalChip " + (b.actor === p.id ? "rivalActive " : "") + (target?.other === p.id ? "rivalSelected" : "")}
              aria-label={p.name + ", " + p.cards.filter(Boolean).length + " cards, " + p.turns + " turns" + (snap.live.includes(p.id) ? "" : ", disconnected")}
              title={p.name + " · " + (snap.live.includes(p.id) ? p.turns + " turns" : "Disconnected")}
              disabled={pending || !!revealedRival} onClick={() => setOpponent(p.id)}>
              <Avatar p={p} /><span>{p.name} · {p.cards.filter(Boolean).length}</span>
              {((remember && p.chosen) || target?.other === p.id) && <Check size={12} />}
            </button>
          ))}/>
        </div>
        <div className="turnPanel" aria-live="polite">
          <h2 className={mine && !remember ? "turnMine" : ""}>{remember ? "Memorization" : mine ? "Your turn" : (actor?.name || "Player") + "’s turn"}</h2>
          <p>{remember ? instruction : mine ? (draw ? "Draw a card" : held ? using ? instruction : "Replace, match or discard your card" : "Private peek") : b.phase === "held" ? "Choosing a move…" : b.phase === "peek" ? "Using a power…" : "Waiting for their move"}</p>
          {!remember && <div className="actionSpace">{actionLabel && event?.kind !== "draw" && <div key={event?.id || actionLabel} className={"actionNotice " + (event?.kind === "miss" ? "actionMiss" : event?.kind === "match" ? "actionMatch" : "")}>{actionLabel}</div>}</div>}
        </div>
        {!remember && (
          <div className="piles">
            <button
              data-card-anchor="stock"
              disabled={!draw || pending || !b.stock}
              onClick={() => send({ kind: "draw", source: "stock" })}
            >
              <Card c={b.stock ? "?" : null} />
              Deck · {b.stock}
            </button>
            <button
              data-card-anchor="pile"
              disabled={!draw || pending || !b.top}
              onClick={() => send({ kind: "draw", source: "pile" })}
            >
              <Card c={b.top} />
              Main pile
            </button>
          </div>
        )}
        {!remember && (
          <div className={"drawn drawArea" + (held ? " drawReady" : "")} data-card-anchor="held">
            <span className="drawLabel">{mine ? "Your draw" : b.held ? (actor?.name || "Player") + "’s draw" : "Drawn card"}</span>
            <Card c={b.held} />
          </div>
        )}
        <article data-card-anchor={"player:" + id} className={"myhand " + (mine ? "active" : "")}>
          <div className="row between fanHandMeta">
            <b>You · {me.cards.filter(Boolean).length} cards</b>
            <small>
              {me.turns} turns · {me.total} pts
            </small>
          </div>
          {hand(me)}
        </article>
        {inspected && (
          <div className="rivalOverlay" role="dialog" aria-label={inspected.name + " cards"}>
            <div className="rivalDialog">
              <div className="row between"><b>{inspected.name} · {inspected.cards.filter(Boolean).length} cards</b>
                {!revealedRival && <button className="ghost" onClick={() => setOpponent(undefined)}>Back to your cards</button>}
              </div>
              <p>{revealedRival ? "Private peek · " + countdown(b.deadline) + "s" : held && using && v !== "7" ? "Choose a card" : "Hidden cards"}</p>
              {hand(inspected)}
            </div>
          </div>
        )}
        <div className="controls">
          {remember && !me.chosen && (
            <button
              disabled={own.length !== 2 || pending}
              className="btn"
              onClick={() => send({ kind: "remember", slots: own })}
            >
              <Eye />
              Reveal for {b.settings.seconds}s
            </button>
          )}
          {draw && !b.knocker && (
            <button
              className="btn"
              disabled={pending || !b.canKnock}
              onClick={() => send({ kind: "knock" })}
            >
              <Hand />
              {b.canKnock
                ? "Knock"
                : "Knock · " +
                  Math.min(...b.players.map((p) => p.turns)) +
                  "/" +
                  b.settings.minimum +
                  " turns each"}
            </button>
          )}
          {held &&
            (!using ? (
              <>
                <button
                  className="btn light"
                  disabled={pending || own.length !== 1}
                  onClick={() => send({ kind: "replace", slots: own })}
                >
                  <Repeat2 />
                  Replace
                </button>
                <button
                  className="btn light"
                  disabled={pending || !own.length}
                  onClick={() => send({ kind: "match", slots: own })}
                >
                  <Layers />
                  Match {own.length || ""}
                </button>
                <button
                  className="btn light"
                  disabled={pending}
                  onClick={() => send({ kind: "discard" })}
                >
                  Discard
                </button>
                {powerName && (
                  <button
                    className="btn"
                    disabled={pending}
                    onClick={() => {
                      if (v === "K") void send({ kind: "power" });
                      else {
                        setOwn([]);
                        setUsing(true);
                        if (v !== "7") setOpponent(rivals[0]?.id);
                      }
                    }}
                  >
                    {v === "J" ? (
                      <Shuffle />
                    ) : v === "K" ? (
                      <Repeat2 />
                    ) : (
                      <Eye />
                    )}
                    {powerName}
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  className="btn"
                  disabled={
                    pending ||
                    (v !== "8" && !own.length) ||
                    (v !== "7" && !target)
                  }
                  onClick={() =>
                    send({
                      kind: "power",
                      slots: own,
                      ...(v === "7" ? { slot: own[0] } : target),
                    })
                  }
                >
                  Discard &amp; {powerName?.toLowerCase()}{target ? ` · ${rivals.find(p => p.id === target.other)?.name || "Player"} #${target.slot + 1}` : ""}
                </button>
                <button
                  className="ghost"
                  onClick={() => {
                    setUsing(false);
                    setOwn([]);
                    setTarget(undefined);
                    setOpponent(undefined);
                  }}
                >
                  Cancel
                </button>
              </>
            ))}
        </div>
        {b.log.length > 0 && (
          <details className="fanHistory">
            <summary>Activity history</summary>
            <div className="fanHistoryBody"><h3>Table history</h3>
            <Paged label="Table history" perPage={2} items={b.log.map((x, i) => (
              <p key={i}>{x}</p>
            ))}/></div>
          </details>
        )}
        </>}
      </section>
    </>
  );
}
