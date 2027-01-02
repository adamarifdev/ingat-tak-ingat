import { useState } from "react";
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  LogOut,
  Pencil,
  Plus,
  Share2,
  UserMinus,
} from "lucide-react";
import { defaults, botDifficulties, type BotDifficulty, type Play, type Settings } from "../lib/cards";
import type { Snapshot } from "./page";
import { Avatar } from "./avatar";
import { CollectionPager } from "./collection-pager";

const seatsPerPage = 6;

type Props = {
  snap: Snapshot;
  id: string;
  send: (move: Play) => Promise<void>;
  pending: boolean;
  notify: (message: string) => void;
  inviteFriends?: () => void;
};
type View = "lobby" | "rules" | "punishments" | "edit" | "seat" | "vacant" | "bot";
function amount(n: number, label: string) {
  return n + " " + label + (n === 1 ? "" : "s");
}
function Pages({
  index,
  count,
  change,
  label,
}: {
  index: number;
  count: number;
  change: (page: number) => void;
  label: string;
}) {
  if (count <= 1) return null;
  return (
    <span className="partyPages">
      <button
        type="button"
        aria-label={"Previous " + label}
        disabled={!index}
        onClick={() => change(index - 1)}
      >
        <ChevronLeft />
      </button>
      <span>
        {index + 1}/{count}
      </span>
      <button
        type="button"
        aria-label={"Next " + label}
        disabled={index === count - 1}
        onClick={() => change(index + 1)}
      >
        <ChevronRight />
      </button>
    </span>
  );
}

function Rules({
  settings: s,
  players,
  host,
  pending,
  save,
}: {
  settings: Settings;
  players: number;
  host: boolean;
  pending: boolean;
  save: (s: Settings) => void;
}) {
  const [draft, setRule] = useState({
    ...s,
    decks: s.decks ?? 1,
    jokers: s.jokers ?? 2,
  });
  // Another player may join while the host is choosing a smaller table.
  const rule = { ...draft, max: Math.max(players, draft.max) };
  const total = rule.decks * 52 + rule.jokers;
  const fields = [
    ["games", "Games per set", 1, 100],
    ["seconds", "Memorize", 5, 10],
    ["minimum", "Turns to knock", 0, 100],
    ["max", "Player limit", Math.max(2, players), 13],
    ["decks", "Decks", 1, 4],
    ["jokers", "Jokers", 0, 8],
  ] as const;
  const changed = fields.some(
    ([key]) => rule[key] !== (s[key] ?? defaults[key]),
  );
  return (
    <form
      className="partyRules"
      onSubmit={(e) => {
        e.preventDefault();
        if (host && changed) save(rule);
      }}
    >
      <div className="partyFields">
        {fields.map(([key, title, min, max]) => (
          <label key={key}>
            {title}
            <select
              name={key}
              disabled={!host || pending}
              value={rule[key]}
              onChange={(e) =>
                setRule({ ...rule, [key]: Number(e.target.value) })
              }
            >
              {(key === "seconds"
                ? [5, 10]
                : Array.from({ length: max - min + 1 }, (_, i) => i + min)
              ).map((n) => (
                <option key={n} value={n}>
                  {key === "seconds"
                    ? n + " seconds"
                    : key === "minimum" && !n
                      ? "Anytime"
                      : n}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="partyTotals">
        <span>{total} cards in play</span>
        <span>No turn timer</span>
      </div>
      {host && (
        <button disabled={!changed || pending} className="btn">
          {changed ? "Save and reset readiness" : "Save rules"}
        </button>
      )}
    </form>
  );
}

function Punishments({
  settings: s,
  editing,
  pending,
  save,
}: {
  settings: Settings;
  editing: boolean;
  pending: boolean;
  save: (s: Settings) => void;
}) {
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState(s.dares.join("\n"));
  const lines = draft
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const issue =
    lines.length < 1 || lines.length > 30
      ? "Choose 1 to 30 punishments."
      : lines.some((x) => x.length > 100)
        ? "Use up to 100 characters per line."
        : "";
  const changed = lines.join("\n") !== s.dares.join("\n");
  if (editing)
    return (
      <form
        className="partyWrite"
        onMouseDown={(e) => {
          // Avoid moving a tapped control between press and release when
          // the mobile keyboard closes and restores the header.
          if ((e.target as HTMLElement).closest("button")) e.preventDefault();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!issue && changed) save({ ...s, dares: lines });
        }}
      >
        <label htmlFor="partyDares">One punishment per line</label>
        <textarea
          name="dares"
          id="partyDares"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          required
          rows={7}
        />
        <div className="partyTotals">
          <span role="status">
            {issue || amount(lines.length, "punishment")}
          </span>
          <button
            type="button"
            onClick={() => setDraft(defaults.dares.join("\n"))}
          >
            Use defaults
          </button>
        </div>
        <button className="btn" disabled={pending || !!issue || !changed}>
          {changed ? "Save and reset readiness" : "Save punishments"}
        </button>
      </form>
    );
  const perPage = s.dares.some((line) => line.length > 52) ? 2 : 4;
  return (
    <div className="partyList">
      <ol start={index * perPage + 1}>
        {s.dares
          .slice(index * perPage, (index + 1) * perPage)
          .map((text, i) => (
            <li key={i}>{text}</li>
          ))}
      </ol>
      <Pages
        label="punishments"
        count={Math.ceil(s.dares.length / perPage)}
        index={index}
        change={setIndex}
      />
    </div>
  );
}

export function PartyLobby({
  snap,
  id,
  send,
  pending,
  notify,
  inviteFriends,
}: Props) {
  const { board: b, live, code } = snap;
  const { settings: s, players } = b;
  const host = b.host === id;
  const me = players.find((p) => p.id === id)!;
  const [view, open] = useState<View>("lobby");
  const [who, select] = useState("");
  const [page, setPage] = useState(0);
  const [difficulty,setDifficulty]=useState<BotDifficulty>("Medium");
  const [botName,setBotName]=useState("");
  const hasBots=players.some(p=>p.bot);
  const seat = players.find((p) => p.id === who);
  const waiting = players.filter((p) => p.id !== id && !p.ready);
  // Page by capacity so open seats stay accessible as people join or leave.
  const count = Math.ceil(s.max / seatsPerPage);
  const canStart = players.length >= 2 && !waiting.length;
  const save = (settings: Settings) => {
    if (host && !pending) void send({ kind: "settings", settings });
  };
  async function share(link = false) {
    const text = link ? location.origin + "/?join=" + code : code;
    try {
      if (link && navigator.share)
        await navigator.share({ title: "Ingat Tak Ingat", url: text });
      else {
        await navigator.clipboard.writeText(text);
        notify(link ? "Invite link copied" : "Code copied");
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError"))
        notify("Share code " + code);
    }
  }
  if (view !== "lobby" && (view !== "seat" || seat)) {
    const editing = view === "edit" && host;
    const title =
      view === "vacant" ? "Add player" : view === "bot" ? (seat?.bot?"Edit bot":"Add bot") : view === "rules"
        ? "Table rules"
        : view === "seat"
          ? "Player"
          : "Punishments";
    return (
      <section className="partySheet" aria-label={title}>
        <div className="partyHeading">
          <button
            aria-label="Back"
            onClick={() => open(editing ? "punishments" : "lobby")}
          >
            <ArrowLeft />
          </button>
          <h2>{title}</h2>
          {view === "punishments" && host && (
            <button onClick={() => open("edit")}>
              <Pencil />
              Edit
            </button>
          )}
        </div>
        {view==="vacant" ? <div className="partyBotForm">
          <button className="btn" onClick={()=>{open("lobby");if(inviteFriends)inviteFriends();else void share(true);}}>Invite a friend</button>
          {host&&<button className="btn" onClick={()=>{select("");setBotName("");setDifficulty("Medium");open("bot");}}><Bot/> Add bot</button>}
        </div> : view==="bot" ? <form className="partyBotForm" onSubmit={e=>{
          e.preventDefault();if(!host||pending)return;
          void send({kind:seat?.bot?"editBot":"addBot",...(seat?.bot?{other:seat.id}:{}),difficulty,name:botName.trim()}).then(()=>open("lobby"));
        }}>
          <label>Bot name<input maxLength={20} value={botName} placeholder="Automatic name" onChange={e=>setBotName(e.target.value)}/></label>
          <label>Difficulty<select value={difficulty} onChange={e=>setDifficulty(e.target.value as BotDifficulty)}>{botDifficulties.map(d=><option key={d}>{d}</option>)}</select></label>
          <p>{({Easy:"Occasionally forgets cards and makes mistakes.",Medium:"Balanced memory and strategy.",Hard:"Strong memory and calculated plays.",Expert:"Tracks observed cards and uses advanced strategy."})[difficulty]}</p>
          <small>Bot games are unranked. No official wins or rewards.</small>
          <button className="btn" disabled={pending||!host||(!seat?.bot&&players.length>=s.max)}>{seat?.bot?"Save bot":"Add bot"}</button>
        </form> : view === "rules" ? (
          <Rules
            settings={s}
            players={players.length}
            host={host}
            pending={pending}
            save={save}
          />
        ) : view === "seat" && seat ? (
          <div className="partyPerson">
            <Avatar p={seat} />
            <strong>{seat.name}</strong>
            <span>{seat.bot?"Bot · "+seat.bot:"@"+seat.handle}</span>
            <span>{seat.bot?"Ready":live.includes(seat.id) ? "Connected" : "Disconnected"}</span>
            {host && seat.id !== id && (
              <div>
                {seat.bot?<button disabled={pending} onClick={()=>{setDifficulty(seat.bot!);setBotName(seat.name);open("bot");}}><Pencil/> Edit bot</button>:<button
                  disabled={pending}
                  onClick={() => {
                    if (confirm("Make " + seat.name + " host?")) {
                      open("lobby");
                      void send({ kind: "transfer", other: seat.id });
                    }
                  }}
                >
                  <Crown />
                  Make host
                </button>}
                <button
                  disabled={pending}
                  onClick={() => {
                    if (confirm("Remove " + seat.name + "?")) {
                      open("lobby");
                      void send({ kind: "remove", other: seat.id });
                    }
                  }}
                >
                  <UserMinus />
                  Remove
                </button>
              </div>
            )}
          </div>
        ) : (
          <Punishments
            key={view}
            settings={s}
            editing={editing}
            save={save}
            pending={pending}
          />
        )}
      </section>
    );
  }
  function renderSeats(index: number) {
    const offset = index * seatsPerPage;
    return (
      <div className="partySeats">
        {Array.from(
          { length: Math.min(seatsPerPage, s.max - offset) },
          (_, i) => {
            const p = players[offset + i];
            if (!p)
              return (
                <button
                  className="partyVacant"
                  key={"open" + i}
                  aria-label={host?"Add player":"Invite a friend"}
                  onClick={host?()=>open("vacant"):inviteFriends || (() => share(true))}
                >
                  <span>
                    <Plus />
                  </span>
                </button>
              );
            const owner = p.id === b.host;
            const status = p.bot ? "Bot · "+p.bot : !live.includes(p.id)
              ? "Offline"
              : owner
                ? "Host"
                : p.ready
                  ? "Ready"
                  : "Waiting";
            return (
              <button
                key={p.id}
                className="partySeat"
                data-status={status}
                aria-label={p.name + " @" + p.handle + ", " + status}
                onClick={() => {
                  select(p.id);
                  open("seat");
                }}
              >
                <span className="partyPhoto">
                  <Avatar p={p} />
                  {owner && <Crown />}
                </span>
                <strong>{p.id === id ? "You" : p.name}</strong>
                <small>
                  {status === "Ready" && <Check />}
                  {status}
                </small>
              </button>
            );
          },
        )}
      </div>
    );
  }
  return (
    <section className="partyLobby" aria-label="Party lobby">
      <div className="partyDeal">
        <h3>Party code</h3>
        <button
          className="partyDigits"
          onClick={() => share()}
          aria-label={"Copy party code " + code}
        >
          {Array.from(code, (digit, i) => (
            <span key={i} aria-hidden="true">
              <i>{["♠", "♥", "♣", "♦"][i]}</i>
              {digit}
            </span>
          ))}
        </button>
        <div className="partyShare">
          <button onClick={() => share()}>
            <Copy />
            Copy code
          </button>
          <button onClick={() => share(true)}>
            <Share2 />
            Share link
          </button>
        </div>
      </div>
      <div className="partyRoster" onDragStart={(e) => e.preventDefault()}>
        <div className="partyHeading">
          <h3>
            Players{" "}
            <span>
              {players.length}/{s.max}
            </span>
          </h3>
        </div>
        {hasBots&&<p className="partyUnranked">Unranked · Bots in party</p>}
        {count === 1 ? (
          renderSeats(0)
        ) : (
          <CollectionPager
            label="Player pages"
            page={page}
            count={count}
            go={(p) => setPage(Math.max(0, Math.min(count - 1, p)))}
            render={renderSeats}
          />
        )}
      </div>
      <div className="partyOptions">
        <button
          className="partyFacts"
          aria-label={host ? "Edit table rules" : "View table rules"}
          onClick={() => open("rules")}
        >
          <span>
            Set length<strong>{amount(s.games, "game")}</strong>
          </span>
          <span>
            Memorize<strong>{s.seconds} sec</strong>
          </span>
          <span>
            {s.minimum ? "Knock after" : "Knock"}
            <strong>
              {s.minimum ? amount(s.minimum, "turn") + " each" : "Anytime"}
            </strong>
          </span>
          {host ? <Pencil /> : <ChevronRight />}
        </button>
        <button className="partyStakes" onClick={() => open("punishments")}>
          <span>
            Punishments <small>{s.dares.length}</small>
          </span>
          <ChevronRight />
        </button>
      </div>
      <div className="partyActions">
        {host && players.length === 1 && inviteFriends ? (
          <button className="btn" onClick={inviteFriends}>
            <Plus />
            Invite friends
          </button>
        ) : (
          <button
            className="btn"
            disabled={pending || (host && !canStart)}
            onClick={() => send({ kind: host ? "start" : "ready" })}
          >
            {host ? (
              canStart ? (
                "Start game"
              ) : waiting.length === 1 ? (
                <>
                  Waiting for <span>{waiting[0].name}</span>
                </>
              ) : (
                "Waiting for players"
              )
            ) : me.ready ? (
              "Cancel ready"
            ) : (
              <>
                <Check />
                I’m ready
              </>
            )}
          </button>
        )}
        <button
          className="partyExit"
          disabled={pending}
          onClick={() =>
            confirm(
              host ? "Close this party for everyone?" : "Leave this party?",
            ) && send({ kind: host ? "close" : "leave" })
          }
        >
          <LogOut />
          {host ? "Close party" : "Leave party"}
        </button>
      </div>
    </section>
  );
}
