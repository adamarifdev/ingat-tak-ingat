import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { pileDepth } from "../lib/card-motion";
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
  Pointer,
  ArrowRight,
  Shuffle,
  Eye,
  Repeat2,
  Layers,
  Trophy,
  CircleDot,
  ArrowLeft,
} from "lucide-react";
import type { Snapshot } from "./page";
import { Paged } from "./viewport";
import { useTableCamera } from "./table-camera";
import { turnCueKey } from "../lib/turn-feedback";
import { fanOverlap } from "../lib/cosmetics";
import { faceArtwork } from "../lib/card-art";
import { DealIntro } from "./deal-intro";
import { freshSound, scoreAt, type GameSound } from "../lib/game-feedback";
import { hiddenSlots, visibleCardSlots, rivalPowerDraw, seatedPlayers, slotGrid, tableLayout } from "../lib/table-overview";
import {
  rank,
  face,
  red,
  value,
  power,
  type Play,
  type Profile,
} from "../lib/cards";
import type { Board } from "../lib/engine";
type Seat = Board["players"][number];
type Props = {
  tutorial?: boolean;
  testTools?: (overview: boolean) => void;
  onVisualBusy?: (busy: boolean) => void;
  turnFeedback?: () => void;
  soundEffect?: (kind: GameSound) => void;
  snap: Snapshot;
  id: string;
  send: (move: Play) => Promise<void>;
  pending: boolean;
  notify: (s: string) => void;
};
export function Avatar({ p, localOnly = false }: { p: Pick<Profile, "name" | "avatar">; localOnly?: boolean }) {
  // Don't download off-page profile photos when opening the table.
  return p.avatar && (!localOnly || p.avatar.startsWith("data:")) ? (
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
export function Card({ c, show = false }: { c: string | null; show?: boolean }) {
  if (!c) return <span className="card empty" aria-label="Empty slot" />;
  if (c === "?")
    return (
      <span className="card hiddenCard" aria-label="Hidden card">
        <b aria-hidden="true" />
      </span>
    );
  if (rank(c) === "X") return <span className={"card shown jokerFace" + (Number(c.slice(1)) % 2 === 0 ? " redJoker" : "")} aria-label="Joker, minus one point">
    <small className="jokerCorner first">JOKER</small><span className="jesterArt" aria-hidden="true"/><small className="jokerCorner last">JOKER</small>{show && <i>{value(c)} pts</i>}
  </span>;
  return (
    <span className={"card shown classicFace " + (red(c) ? "red" : "")} aria-label={face(c)}>
      <span className="faceArtwork" aria-hidden="true" style={{backgroundImage:faceArtwork(c)}}/>
      {show && <i>{value(c)} pts</i>}
    </span>
  );
}
// Keep the counter inside the real card so motion anchors and accessibility
// stay consistent in the personal hand and the shared table.
export function StockCard({ count }: { count: number }) {
  return <span className={"card stockFace "+(count>0?"hiddenCard":"empty")} aria-label={count+" cards remaining"}>
    <span className="deckRemaining" aria-hidden="true">{count}</span>
  </span>;
}
// Keep the edge layer outside the card face: flight animations can hide
// the top card without hiding the physical pile underneath it.
export function PileStack({count,children,stock=false}:{count:number;children:ReactNode;stock?:boolean}){
 return <span className={"pileStack"+(stock?" stockCard":"")} data-pile-count={count}>
   <span className="pileDepth" aria-hidden="true" style={{transform:"scaleY("+pileDepth(count)+")"}}/>
   {children}
 </span>;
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
                decks: Number(f.get("decks")),
                jokers: Number(f.get("jokers")),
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
              Standard decks
              <select name="decks" defaultValue={s.decks ?? 1}>
                {[1,2,3,4].map(n=><option key={n} value={n}>{n} {n===1?"deck":"decks"} · {52*n} cards</option>)}
              </select>
            </label>
            <label>
              Total Jokers
              <select name="jokers" defaultValue={s.jokers ?? 2}>
                {Array.from({length:9},(_,n)=><option key={n} value={n}>{n} {n===1?"Joker":"Jokers"}</option>)}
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
          <p className="deckSummary">{s.decks ?? 1} {(s.decks ?? 1)===1?"deck":"decks"} · {s.jokers ?? 2} Jokers · {(s.decks ?? 1)*52+(s.jokers ?? 2)} cards total</p>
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
function AnimatedPoints({score}: {score:number}) {
  const [shown,setShown] = useState(score);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {setShown(score);return;}
    let frame=0;
    const start=performance.now();
    setShown(0);
    const run=(now:number)=>{
      const progress=Math.min(1,(now-start)/650);
      setShown(scoreAt(score,progress));
      if(progress<1)frame=requestAnimationFrame(run);
    };
    frame=requestAnimationFrame(run);
    return ()=>cancelAnimationFrame(frame);
  },[score]);
  return <b className="ml-auto countScore" aria-label={score+" points"}>{shown} pts</b>;
}
function Results({ snap, id, send, pending, testTools, tutorial }: Props) {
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
    <section className="panel results cinematicResults" key={b.gameId}>
      <div className="center resultHero">
        <div className="resultSparks" aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{"--spark-angle":i*30+"deg","--spark-delay":(i%4)*35+"ms"} as CSSProperties}/>)}</div>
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
      <div className="resultDetails">
      <div className="dare resultDare">
        <small>PUNISHMENT · {punished.join(", ")}</small>
        <h3>{b.dare}</h3>Keep it fun and voluntary.
      </div>
      <Paged label="Results" items={[...b.outcome.map((q) => (
        <article className="score" key={q.id}>
          <div className="row">
            <strong>#{q.place}</strong>
            <Avatar p={player(q.id)} />
            {player(q.id).name}
            <AnimatedPoints key={b.gameId+q.id} score={q.score}/>
          </div>
          <div className="hand">
            <Paged label="Cards" perPage={4} items={player(q.id).cards.map((c, i) => (
              <span key={i} className="resultCard cinematicCard" style={{"--reveal-delay":(i%4)*85+"ms"} as CSSProperties}><Card c={c} show /></span>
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
      </div>
      <div className="resultActions">
      {b.host === id ? (
        <button
          className="btn"
          disabled={pending}
          onClick={() => send({ kind: "next" })}
        >
          {tutorial ? "Finish lessons" : testTools ? "New test" : last ? "Back to lobby" : "Next game"}
          <ArrowRight />
        </button>
      ) : (
        <p>Waiting for the host…</p>
      )}
      {b.host === id && (
        <button className="ghost" disabled={pending} onClick={() => (tutorial || testTools || confirm("Close this party for everyone?")) && send({ kind: "close" })}>
          <LogOut /> {tutorial ? "Skip tutorial" : testTools ? "Exit test" : "Close party"}
        </button>
      )}
      </div>
    </section>
  );
}
export function OverviewSeat({ p, self, online, active, knocked, x, y, choose, held }: {
  choose?: () => void;
  p: Seat; self: boolean; online: boolean; active: boolean; knocked: boolean;
  x: number; y: number; held: string|null;
}) {
  const cards=visibleCardSlots(hiddenSlots(p.cards));
  const { columns, size } = slotGrid(cards.length);
  const distance=Math.hypot(x,y)||1;
  const status = online ? "Connected" : "Disconnected";
  const compact = String(p.total).length + String(p.turns).length > 3;
  return <article
    className={"overviewSeat" + (self ? " overviewSelf" : "") + (active ? " overviewActive" : "")}
    data-back={p.back}
    data-card-anchor={"player:"+p.id}
    aria-label={p.name + (self ? " (you)" : "") + (active ? ", current turn" : "")}
    style={{
      left: 50 + x / 16 + "%", top: 50 + y / 10 + "%",
      "--out-x": x * .035 + "cqh", "--out-y": (y - 300) * .035 + "cqh",
    } as CSSProperties}>
    <div className="seatPlate" />
    <div className="seatInfo">
      <span className="seatPortrait" aria-label={status} title={status}>
        <Avatar p={p} localOnly />
        <i className={online ? "connected" : "disconnected"} />
      </span>
      <div className="seatDetails">
        <b title={p.name}>{self ? "You · " : ""}{p.name}</b>
        <small className={compact ? "shortStats" : undefined} aria-label={`${p.total} points, ${p.turns} turns`}>
          {compact ? `${p.total}p · ${p.turns}t` : `${p.total} pts · ${p.turns} turns`}
        </small>
      </div>
      {knocked && <Hand className="seatKnock" aria-label="Knocked" />}
    </div>
    <div className="seatSlots" style={{ fontSize: size + "em", gridTemplateColumns: `repeat(${columns}, 1em)` }}>
      {cards.map((card, i) => (
        <span key={i} data-slot={i} data-card-anchor={"slot:"+p.id+":"+i} className={"overviewSlot" + (card ? "" : " vacant")}
          aria-label={`Slot ${i + 1}, ${card ? "hidden card" : "empty"}`} />
      ))}
    </div>
    <div className={"seatDraw"+(held?" seatDrawVisible":"")} data-card-anchor={"held:"+p.id}
      style={{"--draw-x":(-x/distance*.91)+"em","--draw-y":(-y/distance*.82)+"em"} as CSSProperties}
      aria-hidden={!held}>
      <Card c={held}/><small>Draw</small>
    </div>
    {choose && (self || p.cards.some(Boolean)) && (
      <button className={"chooseSeat" + (self ? " returnSeat" : "")}
        aria-label={self ? "Back to My Cards" : "Choose " + p.name + "’s hand"}
        title={self ? "Back to My Cards" : undefined} onClick={choose} />
    )}
  </article>;
}

type PowerTarget = { other: string; slot: number };
type TargetAction = (target: PowerTarget) => void;

// Keep every slot in its original location. Even a stale private value from
// a reconnected client can only produce an unmarked cosmetic back here.
export function PowerHand({ player, select, disabled }: {
  player: Seat; select: TargetAction; disabled: boolean;
}) {
  const cards=visibleCardSlots(hiddenSlots(player.cards));
  const { columns, size } = slotGrid(cards.length, 1.48, .72);
  return <div className="powerHand" data-back={player.back} role="group" aria-label={player.name + "’s hand"}>
    <div className="powerHandTitle">
      <Avatar p={player} localOnly />
      <b>{player.name}</b>
      <span>Choose a card</span>
    </div>
    <div className="powerSlots" style={{ fontSize: size + "em", gridTemplateColumns: `repeat(${columns}, 1em)` }}>
      {cards.map((card, slot) => (
        <button key={slot} className={"overviewSlot" + (card ? "" : " vacant")}
          disabled={disabled || !card}
          aria-label={`${player.name} slot ${slot + 1}, ${card ? "hidden card" : "empty"}`}
          onClick={() => select({ other: player.id, slot })} />
      ))}
    </div>
  </div>;
}

export function CameraSwitch({view,host,onHand,onTable}:{view:"hand"|"opening"|"table"|"closing";host:boolean;onHand:()=>void;onTable:()=>void}) {
  const table = view === "opening" || view === "table";
  const moving = view === "opening" || view === "closing";
  return <div className={"cameraSwitchDock"+(host?" cameraSwitchHost":"")}>
    <div className="cameraSwitch" role="group" aria-label="Camera view" data-selected={table?"table":"hand"}>
      <span className="cameraSwitchIndicator" aria-hidden="true"/>
      <button type="button" data-camera-view="hand" aria-pressed={!table} disabled={moving} onClick={onHand}><Layers size={15}/> Hand</button>
      <button type="button" data-camera-view="table" aria-pressed={table} disabled={moving} onClick={onTable}><CircleDot size={15}/> Table</button>
    </div>
  </div>;
}

export const TableOverview = memo(function TableOverview({snap,id,back,transitioning,select,pending,testTools,actionLabel,tutorial}: {
  testTools?: Props["testTools"];
  tutorial?: boolean;
  select?: TargetAction; pending: boolean; actionLabel: string;
  snap: Snapshot; id: string; back: () => void; transitioning: boolean;
}) {
  const b = snap.board;
  const players = seatedPlayers(b.players, id);
  const { seats, height } = tableLayout(players.length);
  const actor = players.find(p => p.id === b.actor);
  const [focusedId, setFocusedId] = useState<string>();
  const [returning, setReturning] = useState(false);
  const zoom = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!returning) return;
    // Reduced motion skips the animation. Rotation can cancel it mid-flight.
    const animation = zoom.current?.getAnimations?.()[0];
    const finish = () => {
      setFocusedId(undefined);
      setReturning(false);
    };
    if (!animation) return finish();
    animation.onfinish = animation.oncancel = finish;
    return () => { animation.onfinish = animation.oncancel = null; };
  }, [returning]);
  const index = select ? players.findIndex(p => p.id === focusedId) : -1;
  const focused = index > 0 ? players[index] : undefined;
  const busy = transitioning || returning || pending;
  return <div className="tableOverview" onClick={e=>{
    if (focused && !returning && !transitioning && !(e.target as Element).closest(".handZoom,button")) setReturning(true);
  }}>
    <div className="overviewHeader">
      <span className="overviewMeta">{focused ? <button className="ghost overviewFocusBack" disabled={transitioning || returning} onClick={()=>setReturning(true)}><ArrowLeft size={16}/> Back to Table</button> : testTools ? <button className="badge testTools" onClick={() => testTools(true)}>Test tools</button> : tutorial ? "Practice" : "Party " + snap.code}</span>
      <b>{select && b.held
        ? <span className="powerBadge">
            <span className={red(b.held) ? "red" : ""}>{face(b.held)}</span>
            Your draw
          </span>
        : `Game ${b.game} / ${b.settings.games} · ${players.length} players`}</b>
      <div className="gameMetaActions" aria-hidden="true">
        {b.host === id && <span className="gameCloseParty overviewExitSpacer" />}
      </div>
    </div>
    <div className="overviewBoard">
      <div className="seatRing" style={{ "--seat-height": height / 10 + "cqh" } as CSSProperties}>
        <div className={"tableSeats" + (focused && !returning ? " zoomed" : "")} inert={!!focused} style={focused ? {
          transformOrigin: `${50 + seats[index].x / 16}% ${50 + seats[index].y / 10}%`,
        } : undefined}>
          <div className="overviewSurface">
            <div className="overviewCenter">
              <b aria-live="polite">{select ? "Tap a hand" : b.actor === id ? "Your turn" : actor?.name + "’s turn"}</b>
              <div className="overviewPiles">
                <div data-card-anchor="stock"><small>Deck</small><PileStack count={b.stock} stock><StockCard count={b.stock}/></PileStack></div>
                <div data-card-anchor="pile"><small>Main pile</small><PileStack count={b.pileCount ?? (b.top?1:0)}><Card c={b.top}/></PileStack></div>
              </div>
              {b.knocker && <small>Final turns · {b.finalTurns}</small>}
              {actionLabel && <span className="overviewActionNotice" role="status">{actionLabel}</span>}
            </div>
          </div>
          {players.map((p, i) => <OverviewSeat key={p.id} p={p} self={p.id === id}
            online={snap.live.includes(p.id)} active={p.id === b.actor} knocked={p.id === b.knocker} held={p.id===b.actor?b.held:null}
            choose={p.id === id ? (!busy ? back : undefined)
              : select && !busy ? () => setFocusedId(p.id) : undefined}
            {...seats[i]} />)}
        </div>
        {focused && select && !returning && <button type="button" className="handBackdrop" aria-label="Return to table" onClick={()=>setReturning(true)}/>}
        {focused && select && (
          <div ref={zoom} className={"handZoom" + (returning ? " zoomBack" : "")}
            style={{
              "--seat-x": seats[index].x / 14.4 + "%",
              "--seat-y": seats[index].y / 9 + "%",
              "--seat-scale": height / 900,
            } as CSSProperties}>
            <PowerHand player={focused} select={select} disabled={busy} />
          </div>
        )}
      </div>
    </div>
  </div>;
});

export function Table(props: Props) {
  const { snap, id, send, pending: serverPending, testTools, turnFeedback, tutorial } = props,
    b = snap.board;
  const soundRef = useRef(props.soundEffect);
  soundRef.current = props.soundEffect;
  const deferredMatchSound=useRef<GameSound|undefined>(undefined);
  const audioSeen = useRef<{game:string;event?:string;phase:string} | undefined>(undefined);
  useEffect(() => {
    const prior=audioSeen.current, events=b.events || [], newest=events.at(-1)?.id;
    audioSeen.current={game:b.gameId,event:newest,phase:b.phase};
    if (document.hidden || !prior || prior.game!==b.gameId) return;
    if (b.phase==="results" && prior.phase!=="results") {
      soundRef.current?.(b.outcome.some(q=>q.id===id && q.place===1)?"win":"finish");
      return;
    }
    if (b.phase==="memory" && prior.phase==="memory") {
      // Private reveals are already authorized in the local snapshot.
      return;
    }
    const kind = prior.event ? freshSound(prior.event,events) : newest ? freshSound("first",events) : undefined;
    if(kind==="match"||kind==="miss")deferredMatchSound.current=kind;
    else if(kind) soundRef.current?.(kind);
  },[b.gameId,b.phase,b.events?.at(-1)?.id,id]);
  const [dealGame,setDealGame]=useState("");
  const dealtGame=useRef("");
  const [own, setOwn] = useState<number[]>([]),
    [target, setTarget] = useState<PowerTarget>(),
    [using, setUsing] = useState(false);
  const [now, setNow] = useState(() => snap.now + Date.now() - snap.received);
  const me = b.players.find((p) => p.id === id)!,
    mine = b.actor === id,
    remember = b.phase === "memory",
    held = b.phase === "held" && mine,
    draw = b.phase === "draw" && mine;
  useEffect(()=>{
    if(!remember||me.chosen||b.memoryStart||!b.gameId)return;
    const landscape=matchMedia("(orientation: landscape)");
    const play=()=>{
      if(document.hidden||!landscape.matches||dealtGame.current===b.gameId)return;
      const key="iti.dealt."+b.gameId;
      dealtGame.current=b.gameId;
      try{if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,"1");}catch{}
      if(!matchMedia("(prefers-reduced-motion: reduce)").matches)setDealGame(b.gameId);
    };
    play();
    landscape.addEventListener("change",play);
    document.addEventListener("visibilitychange",play);
    return()=>{landscape.removeEventListener("change",play);document.removeEventListener("visibilitychange",play);};
  },[b.gameId,remember,me.chosen,b.memoryStart]);
  const dealing=remember && !me.chosen && !b.memoryStart && dealGame===b.gameId;
  // A discarded King grants another draw without incrementing turns.
  const guideDraw = draw && me.turns === 0 && b.last?.kind !== "king" && !!b.stock && !serverPending;
  const v = held && b.held ? rank(b.held) : "",
    powerName = b.fromStock ? power[v] : undefined;
  const actor = b.players.find((q) => q.id === b.actor);
  const cue = turnCueKey(b, id);
  const lastCue = useRef<string | undefined>(undefined);
  const cueCallback = useRef(turnFeedback);
  cueCallback.current = turnFeedback;
  const [turnPulse, setTurnPulse] = useState<string>();
  useEffect(() => {
    if (!cue) return;
    const announce = () => {
      if (document.hidden || lastCue.current === cue) return;
      lastCue.current = cue;
      setTurnPulse(cue);
      cueCallback.current?.();
    };
    announce();
    document.addEventListener("visibilitychange", announce);
    return () => document.removeEventListener("visibilitychange", announce);
  }, [cue]);
  const overviewAllowed = b.phase === "draw" || b.phase === "held" || (b.phase === "peek" && !mine);
  const powerDraw = rivalPowerDraw(b, id);
  const camera = useTableCamera(overviewAllowed, b.gameId, powerDraw);
  const motion = useTableMotion(b,id,camera.scene,camera.view,!dealing);
  const pending = serverPending || motion.busy;
  const visualBusy=motion.busy||camera.view==="opening"||camera.view==="closing";
  useLayoutEffect(()=>{props.onVisualBusy?.(visualBusy);},[visualBusy,props.onVisualBusy]);
  useEffect(()=>{
    if(motion.busy)return;
    const frame=requestAnimationFrame(()=>{
      const kind=deferredMatchSound.current;
      deferredMatchSound.current=undefined;
      if(kind&&!document.hidden)soundRef.current?.(kind);
    });
    return()=>cancelAnimationFrame(frame);
  },[motion.busy,b.events?.at(-1)?.id]);
  // One automatic camera choice per turn. Manual camera selection stays
  // available until the next actor changes. Finish the current card flight
  // before zooming so the last action remains visible to every player.
  const autoCameraKey=overviewAllowed ? b.gameId+":"+b.actor : "";
  const autoCameraSeen=useRef("");
  useEffect(()=>{
    if(!autoCameraKey){autoCameraSeen.current="";return;}
    if(pending||autoCameraSeen.current===autoCameraKey||camera.view==="opening"||camera.view==="closing")return;
    const frame=requestAnimationFrame(()=>{
      autoCameraSeen.current=autoCameraKey;
      if(mine&&camera.view==="table")camera.back();
      else if(!mine&&camera.view==="hand"){motion.capture();camera.open();}
    });
    return()=>cancelAnimationFrame(frame);
  },[autoCameraKey,mine,pending,camera.view]);
  const motionRivals = [...new Set([b.last?.actor,b.last?.target,b.actor].filter((p):p is string=>!!p&&p!==id))].slice(0,2).map(p=>b.players.find(q=>q.id===p)).filter((p):p is Seat=>!!p);
  const event = [...(b.events || [])].reverse().find(e => e.kind !== "draw") || b.last;
  // A previous power notice must not carry over to a new, undecided draw.
  const actionLabel = !motion.busy && event && !(event.powerRank && b.phase === "held")
    ? eventLabel(event, b.players, id) : "";
  useEffect(() => {
    const base = snap.received;
    const serverNow = () => snap.now + Date.now() - base;
    const deadline = remember ? me.until : b.phase === "peek" ? b.deadline : 0;
    const revealStart = remember ? b.memoryStart || 0 : 0;
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const time = serverNow();
      setNow(time);
      const remaining = (revealStart > time ? revealStart : deadline) - time;
      // Countdown text changes only once per second; hide private cards at
      // the exact deadline instead of rerendering the whole table 10x/sec.
      if (remaining > 0) timer = setTimeout(update, Math.max(1, (remaining % 1000 || 1000) + 1));
    };
    update();
    const resume = () => { clearTimeout(timer); update(); };
    document.addEventListener("visibilitychange", resume);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", resume); };
  }, [snap.now, snap.received, remember, b.phase, b.deadline, b.memoryStart, me.until]);
  useEffect(() => {
    setOwn([]);
    setTarget(undefined);
    setUsing(false);
  }, [b.phase, b.actor, b.game, me.chosen, powerDraw]);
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
  const synchronizedMemory = remember && b.memoryStart !== undefined;
  const readyCount = b.players.filter(p=>p.chosen).length;
  const startingMemory = synchronizedMemory && !!b.memoryStart && now < b.memoryStart;
  const memorizingNow = remember && me.chosen && !!me.until && now < me.until &&
    (!synchronizedMemory || (!!b.memoryStart && now >= b.memoryStart));
  const chooseSelf =
    (remember && !me.chosen) || (held && (!using || v !== "8"));
  function select(i: number) {
    soundRef.current?.("flip");
    if (own.includes(i)) setOwn(own.filter((x) => x !== i));
    else if (using) setOwn([i]);
    else if (!remember || own.length < 2) setOwn([...own, i]);
  }
  function hand(p: Seat) {
    const self = p.id === id,
      can = self && chooseSelf;
    const action = b.last;
    const cards=visibleCardSlots(p.cards);
    const pageSize = self && cards.length > 4 ? 6 : 4;
    return (
      <div data-back={p.back} className={"hand pagedHand" + (self && cards.length > 4 ? " wideHand" : "")}>
        <Paged label="Card slots" perPage={pageSize} focusIndex={b.phase === "peek" && mine ? p.cards.findIndex(c => !!c && c !== "?") : undefined} items={cards.map((c, i) => {
          const count = Math.min(pageSize, cards.length - Math.floor(i / pageSize) * pageSize);
          const offset = count > 1 ? (i % pageSize) / (count - 1) * 2 - 1 : 0;
          const chosen = self
            ? (can && own.includes(i)) || (synchronizedMemory && me.chosen && !memorizingNow && !me.until && !!b.memorySelected?.includes(i))
            : target?.other === p.id && target.slot === i;
          const shown = synchronizedMemory
            ? (self && memorizingNow ? b.memoryPreview?.[i] || (c && "?") : c && "?")
            : (remember && now >= me.until) || (b.phase === "peek" && now >= b.deadline)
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
              style={self ? { "--fan-overlap": fanOverlap(count), "--fan-angle": `${offset * (count > 4 ? 10 : 15)}deg`, "--fan-drop": `${Math.abs(offset) ** 2 * (count > 4 ? 12 : 22)}px` } as CSSProperties : undefined}
              disabled={!can || !c || pending}
              aria-label={
                p.name +
                " slot " +
                (i + 1) +
                " " +
                (!shown ? "empty" : shown === "?" ? "hidden" : face(shown))
              }
              aria-pressed={chosen}
              onClick={() => select(i)}
            >
              <span className="flipSlot" key={shown || "empty"}>
                <Card c={shown} />
              </span>
            </button>
          );
        })}/>
      </div>
    );
  }
  const rivals = b.players.filter(p => p.id !== id);
  const revealedRival = b.phase === "peek" && mine && now < b.deadline ? rivals.find(p => p.cards.some(c => c && c !== "?")) : undefined;
  function chooseTarget(next: PowerTarget) {
    if (!powerDraw || pending) return;
    if (!using) setOwn([]);
    setTarget(next);
    setUsing(true);
    camera.back();
  }
  function turnInstruction() {
    if (remember) {
      if (!me.chosen) return synchronizedMemory ? "Choose two cards, then ready up" : "Choose two cards";
      if (synchronizedMemory) {
        if (startingMemory) return "Everyone ready · revealing in " + countdown(b.memoryStart!) + "s";
        if (memorizingNow) return "Memorize · " + countdown(me.until) + "s";
        return b.memoryStart ? "Starting the game…" : "Waiting for everyone · " + readyCount + "/" + b.players.length + " ready";
      }
      return countdown(me.until) ? "Memorize · " + countdown(me.until) + "s" : "Waiting for the table…";
    }
    if (b.phase === "peek") return mine ? "Private peek · " + countdown(b.deadline) + "s" : "Using a power…";
    if (draw) return guideDraw ? "Tap the deck to draw" : "Draw a card";
    if (!held) return b.phase === "held" ? "Choosing a move…" : "Waiting for their move";
    if (!using) return "Replace, match or discard your card";
    if (v === "7") return "Pick one of your cards";
    return v === "8" ? "Confirm your peek" : "Choose your card to swap";
  }
  return (
    <>
      <section className="rotateNotice" role="status">
        <RotateCw size={48} />
        <h2>Turn your device sideways</h2>
        {testTools && <button className="ghost" onClick={() => send({ kind: "close" })}>Exit test</button>}
        <p>
          Play in landscape to see all four cards in a row. If the screen stays
          upright, turn off rotation lock.
        </p>
        {memorizingNow && <b>{countdown(me.until)}s left to memorize</b>}
        {startingMemory && <b>Reveal in {countdown(b.memoryStart!)}s</b>}
      </section>
      <div className="matchScene" ref={camera.scene} data-view={camera.view}>
      <section inert={camera.visible || dealing} onClickCapture={e => {
        if ((e.target as Element).closest("button:enabled, summary")) {motion.capture();camera.cancelAuto();}
      }} className={"game fanGame " + (remember ? "memorizing" : "") + (mine ? " myTurn" : "") + (held ? " hasHeldControls" : "") + (held && powerName && !using ? " hasPowerControls" : "") + (held && using ? " confirmingPower" : "")}>
        <div className="row between">
          <b>
            {testTools && b.knocker ? "Final turns · " + b.finalTurns : `Game ${b.game} / ${b.settings.games}`}
          </b>
          {testTools ? <button className="badge testTools" onClick={() => testTools(false)}>Test tools</button> : <span className="badge">
            {b.knocker ? "Final turns · " + b.finalTurns : tutorial ? "Practice" : "Party " + snap.code}
          </span>}
          <div className="gameMetaActions">
           {b.host === id && (
            <button className="ghost gameCloseParty" aria-label={tutorial ? "Skip tutorial" : testTools ? "Exit test" : "Close party"} title={tutorial ? "Skip tutorial" : testTools ? "Exit test" : "Close party"} disabled={pending} onClick={() => (tutorial || testTools || confirm("End this unfinished game and close the party for everyone?")) && send({ kind: "close" })}>
              <LogOut size={18} />
            </button>
          )}
          </div>
        </div>
        <div className="handStats" data-card-anchor={"player:"+id}>
          <b>You · {me.cards.filter(Boolean).length} cards</b>
          <span>{me.turns} {me.turns === 1 ? "turn" : "turns"} · {me.total} pts</span>
        </div>
        <div className={"turnPanel" + (cue && turnPulse === cue ? " turnArrival" : "")} aria-live="polite">
          <h2 className={mine && !remember ? "turnMine" : ""}>
            {remember ? startingMemory ? String(countdown(b.memoryStart!)) : memorizingNow ? "Memorize" : "Ready up" : mine ? "Your turn" : (actor?.name || "Player") + "’s turn"}
          </h2>
          <p>{turnInstruction()}</p>
          {!remember && <div className="actionSpace">{actionLabel && event?.kind !== "draw" && <div key={event?.id || actionLabel} className={"actionNotice " + (event?.kind === "miss" ? "actionMiss" : event?.kind === "match" ? "actionMatch" : "")}>{actionLabel}</div>}</div>}
        </div>
        {!remember && motionRivals.length>0 && <div className="motionRivals" aria-label="Other players involved in the move">{motionRivals.map(p=><div className="motionRival" data-back={p.back} key={p.id} data-card-anchor={"player:"+p.id}><span className="motionRivalName">{p.name}’s hand</span><span className="motionRivalCards">{p.cards.filter(Boolean).length} cards</span></div>)}</div>}
        {!remember && (
          <div className="piles">
            <button
              data-card-anchor="stock"
              disabled={!draw || pending || !b.stock}
              onClick={() => send({ kind: "draw", source: "stock" })}
            >
              <span>Deck</span>
              <PileStack count={b.stock} stock>
                <StockCard count={b.stock} />
                {guideDraw && <span className="tapDeck" aria-hidden="true"><Pointer />Tap</span>}
              </PileStack>
            </button>
            <button
              data-card-anchor="pile"
              disabled={!draw || pending || !b.top}
              onClick={() => send({ kind: "draw", source: "pile" })}
            >
              <span>Main pile</span>
              <PileStack count={b.pileCount ?? (b.top?1:0)}><Card c={b.top} /></PileStack>
            </button>
          </div>
        )}
        {!remember && (
          <div className={"drawn drawArea" + (held ? " drawReady" : "") + (powerDraw ? " powerDraw" : "")} data-card-anchor="held" data-back={actor?.back}>
            <span className="drawLabel">{mine ? "Your draw" : b.held ? (actor?.name || "Player") + "’s draw" : "Drawn card"}</span>
            <Card c={b.held} />
          </div>
        )}
        <article className={"myhand " + (mine ? "active" : "")}>
          {hand(me)}
        </article>
        {revealedRival && (
          <div className="rivalOverlay" role="dialog" aria-label={revealedRival.name + " cards"}>
            <div className="rivalDialog">
              <div className="row between">
                <b>{revealedRival.name} · {revealedRival.cards.filter(Boolean).length} cards</b>
              </div>
              {hand(revealedRival)}
            </div>
          </div>
        )}
        <div className="controls">
          {remember && !me.chosen && (
            <button
              disabled={own.length !== 2 || pending}
              className="btn"
              data-tutorial-action="remember" onClick={() => send({ kind: "remember", slots: own })}
            >
              {synchronizedMemory ? <Check/> : <Eye />}
              {synchronizedMemory ? "Ready up" : "Reveal for " + b.settings.seconds + "s"}
            </button>
          )}
          {synchronizedMemory && !memorizingNow && !startingMemory && <span className="memoryReadyStatus" role="status">{readyCount}/{b.players.length} ready{me.chosen ? " · You’re ready" : ""}</span>}
          {draw && !b.knocker && (
            <button
              className="btn"
              disabled={pending || !b.canKnock}
              data-tutorial-action="knock" onClick={() => send({ kind: "knock" })}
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
                  className="btn discardAction"
                  disabled={pending}
                  data-tutorial-action="discard" onClick={() => send({ kind: "discard" })}
                >
                  Discard
                </button>
                <button
                  className="btn light"
                  disabled={pending || !own.length}
                  data-tutorial-action="match" onClick={() => send({ kind: "match", slots: own })}
                >
                  <Layers />
                  Match {own.length || ""}
                </button>
                <button
                  className="btn light"
                  disabled={pending || own.length !== 1}
                  data-tutorial-action="replace" onClick={() => send({ kind: "replace", slots: own })}
                >
                  <Repeat2 />
                  Replace
                </button>
                {powerName && (
                  <button
                    className="btn"
                    data-tutorial-action="power" aria-label={powerName}
                    title={powerName}
                    disabled={pending}
                    onClick={() => {
                      if (v === "K") void send({ kind: "power" });
                      else if (powerDraw) camera.open();
                      else {
                        setOwn([]);
                        setUsing(true);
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
                    {v === "7" ? "Peek own" : v === "8" ? "Peek rival" : v === "J" ? "Swap blindly" : "Draw again"}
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
                  data-tutorial-action="power"
                  onClick={() =>
                    send({
                      kind: "power",
                      slots: own,
                      ...(v === "7" ? { slot: own[0] } : target),
                    })
                  }
                >
                  <span className="confirmActionLabel">Discard &amp; {v === "J" ? "swap" : "peek"}</span>
                  {target && <span className="confirmTarget"><span className="targetName">{rivals.find(p => p.id === target.other)?.name}</span><span>· Selected</span></span>}
                </button>
                {target && <button className="ghost" disabled={pending} onClick={camera.open}>Change target</button>}
                <button
                  className="ghost"
                  onClick={() => {
                    setUsing(false);
                    setOwn([]);
                    setTarget(undefined);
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
      </section>
      {dealing && <DealIntro key={b.gameId} board={b} id={id} done={()=>setDealGame("")}/>}
      {camera.visible && <TableOverview snap={snap} id={id} back={camera.back} transitioning={camera.view !== "table"}
        pending={pending} actionLabel={actionLabel} testTools={testTools} tutorial={tutorial} select={camera.targeting ? chooseTarget : undefined} />}
      {overviewAllowed && <CameraSwitch view={camera.view} host={b.host===id}
        onHand={()=>{if(pending)return;camera.cancelAuto();if(camera.view==="table")camera.back();}}
        onTable={()=>{if(!pending&&camera.view==="hand"){motion.capture();camera.open();}}}/>}
      </div>
    </>
  );
}
