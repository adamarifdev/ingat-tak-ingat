import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowLeft, ArrowRight, Check, CircleDot, LogOut } from "lucide-react";
import type { Board } from "../lib/engine";
import type { Play } from "../lib/cards";
import {
  deckEmptyResult,
  RESULT_SCORE_TICKS,
  resultCelebration,
  scoreAt,
  type GameSound,
} from "../lib/game-feedback";
import { Avatar } from "./avatar";
import {ReactionDock} from "./reactions";

type Phase = "waiting" | "flip" | "score" | "win" | "review";
export type Finale = {
  phase: Phase | "gather";
  header: ReactNode;
  inspect: boolean;
  winner: string;
};
export function winners(b: Board, id: string, set = false) {
  const names = b.outcome
    .filter((row) => (set ? row.setPlace : row.place) === 1)
    .map((row) =>
      row.id === id ? "You" : b.players.find((p) => p.id === row.id)!.name,
    );
  if (names.length > 2)
    return names.length + (set ? " set winners" : " tied for first");
  return (
    names.join(" and ") +
    (names.length === 1 && names[0] !== "You" ? " wins" : " win") +
    (set ? " the set!" : "!")
  );
}

// A first snapshot already at results is a reconnect. Only a live transition
// from the same game plays the sequence. Presence and votes never restart it.
export function useFinale(
  b: Board,
  id: string,
  busy: boolean,
  camera: { view: string; open: () => void },
  sound: ((kind: GameSound) => void) | undefined,
  onResults?: (game: string) => void,
) {
  const game = b.phase === "results" ? b.gameId : "";
  const [phase, setPhase] = useState<Phase>(game ? "review" : "waiting");
  const [inspectId, setInspectId] = useState("");
  const inspect = !!game && game === inspectId;
  const setInspect = (show: boolean) => setInspectId(show ? game : "");
  const skip = () => setPhase("review");
  const audio = useRef(sound);
  audio.current = sound;
  useLayoutEffect(() => {
    if (!game) {
      setPhase("waiting");
      setInspect(false);
      return;
    }
    if (busy || phase !== "waiting") return;
    if (document.hidden) {
      skip();
      return;
    }
    // Let motion capture the last local action in its layout effect first.
    const frame = requestAnimationFrame(() => {
      if (
        document.hidden ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        skip();
      else if (camera.view === "hand") camera.open();
    });
    return () => cancelAnimationFrame(frame);
  }, [game, phase, busy, camera.view]);
  useEffect(() => {
    if (!game || phase !== "waiting" || busy || camera.view !== "table") return;
    const timer = setTimeout(
      () => setPhase((current) => (current === "waiting" ? "flip" : current)),
      260,
    );
    return () => clearTimeout(timer);
  }, [game, phase, busy, camera.view]);
  useEffect(() => {
    if (!game || phase === "review") return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const end = () => {
      if (document.hidden || reduced.matches) skip();
    };
    reduced.addEventListener("change", end);
    document.addEventListener("visibilitychange", end);
    return () => {
      reduced.removeEventListener("change", end);
      document.removeEventListener("visibilitychange", end);
    };
  }, [game, phase]);
  useEffect(() => {
    if (!game) return;
    if (phase === "review") {
      onResults?.(game);
      return;
    }
    const timers: number[] = [];
    const after = (ms: number, fn: () => void) =>
      timers.push(window.setTimeout(fn, ms));
    const play = (kind?: GameSound) => {
      if (kind && !document.hidden) audio.current?.(kind);
    };
    if (phase === "flip") {
      if (deckEmptyResult(b)) play("deckEmpty");
      play("resultReveal");
      after(1280, () =>
        setPhase((current) => (current === "flip" ? "score" : current)),
      );
    } else if (phase === "score") {
      if (b.outcome.some((q) => q.score))
        for (const ms of RESULT_SCORE_TICKS) after(ms, () => play("scoreTick"));
      after(760, () =>
        setPhase((current) => (current === "score" ? "win" : current)),
      );
    } else if (phase === "win") {
      play(resultCelebration(b.outcome, id));
      after(1000, skip);
    }
    return () => timers.forEach((t) => clearTimeout(t));
  }, [game, phase, id, onResults]);
  return { phase, inspect, setInspect, skip };
}

export function Points({ score, count }: { score: number; count: boolean }) {
  const node = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = node.current;
    if (!el || !count) return;
    const start = performance.now();
    let frame = 0;
    function run(now: number) {
      const t = Math.max(0, Math.min(1, (now - start) / 650));
      el!.textContent = String(scoreAt(score, t));
      if (t < 1) frame = requestAnimationFrame(run);
    }
    run(start);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = String(score);
    };
  }, [count, score]);
  return (
    <strong className="seatPoints" aria-label={score + " points"} ref={node}>
      {score}
    </strong>
  );
}
type ResultProps = {
  b: Board;
  id: string;
  send: (move: Play) => Promise<void>;
  pending: boolean;
  test: boolean;
  inspect: (show: boolean) => void;
  setTime?: ReactNode;
};
export function ReadyControl({
  b,
  id,
  send,
  pending,
}: {
  b: Board;
  id: string;
  send: ResultProps["send"];
  pending: boolean;
}) {
  const ready = b.players.find((p) => p.id === id)!.ready;
  return (
    <div className="readyControl">
      <span role="status">
        {b.players.filter((p) => p.ready).length}/{b.players.length} ready
        {ready && <small>Waiting for other players</small>}
      </span>
      <button
        className="btn"
        disabled={pending}
        onClick={() =>
          send({ kind: "roundReady", gameId: b.gameId, ready: !ready })
        }
      >
        {ready ? "Cancel ready" : "Ready up"}
      </button>
    </div>
  );
}
export function Results({ b, id, send, pending, test, inspect, setTime }: ResultProps) {
  const [set, showSet] = useState(false);
  const [page, setPage] = useState(0);
  const last = b.game === b.settings.games,
    multiple = b.settings.games > 1;
  const rows = set
    ? [...b.outcome].sort((a, c) => a.setPlace - c.setPlace)
    : b.outcome;
  const player = (key: string) => b.players.find((p) => p.id === key)!;
  const punished = b.outcome
    .filter((q) => q.punished)
    .map((q) => (q.id === id ? "You" : player(q.id).name));
  const names =
    punished.length === rows.length ? "Everyone" : punished.join(", ");
  const leaders = rows.filter((q) => q.setPlace === 1);
  const lead =
    leaders.length > 1
      ? leaders.length + " tied for first"
      : leaders[0].id === id
        ? "You lead"
        : player(leaders[0].id).name + " leads";
  const clear = b.outcome.some((q) => q.zero);
  const pages = Math.ceil(rows.length / 6);
  const host = b.host === id;
  return (
    <section
      className="roundResults"
      aria-label="Results"
      data-large={pages > 1}
    >
      <div className="roundRanks">
        <div className="rankTabs">
          {multiple ? (
            <>
              {["Game results", "Set standings"].map((label, i) => (
                <button
                  key={label}
                  aria-pressed={set === !!i}
                  onClick={() => {
                    showSet(!!i);
                    setPage(0);
                  }}
                >
                  {label}
                </button>
              ))}
            </>
          ) : (
            <b>Game results</b>
          )}
          <ReactionDock fallback/>
          {pages > 1 && (
            <div className="rankPages">
              <button
                aria-label="Previous players"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                <ArrowLeft />
              </button>
              {page + 1}/{pages}
              <button
                aria-label="More players"
                disabled={page + 1 === pages}
                onClick={() => setPage(page + 1)}
              >
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
        <ol aria-label={set ? "Set standings" : "Game results"}>
          {rows.slice(page * 6, page * 6 + 6).map((q) => {
            const p = player(q.id),
              place = set ? q.setPlace : q.place;
            return (
              <li key={p.id} data-first={place === 1}>
                <span>{place}</span>
                <Avatar p={p} />
                <b title={p.name}>{p.id === id ? "You" : p.name}{p.bot&&" · Bot"}</b>
                {!last && (
                  <span
                    className="voteMark"
                    aria-label={p.ready ? "Ready" : "Not ready"}
                  >
                    {p.ready && <Check />}
                  </span>
                )}
                <strong>
                  {set ? q.total : q.score} <small>pts</small>
                </strong>
              </li>
            );
          })}
        </ol>
      </div>
      <aside className="roundSummary">
        <div className="roundHeadline">
          <span>
            Game {b.game} of {b.settings.games}
          </span>
          {setTime&&<small>{setTime}</small>}
          <h2>{set && !last ? lead : winners(b, id, set)}</h2>
          {clear && !set && !last && <small>Hand cleared · −2 points</small>}
          {last && multiple && !set && <b>{winners(b, id, true)}</b>}
          {!test && b.players.some(p=>p.bot) && <small>Unranked · Statistics unchanged</small>}
          {!test && !b.players.some(p=>p.bot) && b.players.some((p) => p.handle === "test") && (
            <small>Test match · Statistics unchanged</small>
          )}
        </div>
        <div className="roundDare" data-long={b.dare.length > 56}>
          <div>
            <span>{set ? "Game " + b.game + " punishment" : "Punishment"}</span>{" "}
            <small>Optional</small>
          </div>
          <b title={names}>{names}</b>
          <p>{b.dare}</p>
        </div>
        <button className="viewFinal" onClick={() => inspect(true)}>
          <CircleDot />
          View table
        </button>
      </aside>
      <div className="roundFooter">
        {host && (
          <button
            className="exitRound"
            disabled={pending}
            onClick={() =>
              (test || confirm("Close this party for everyone?")) &&
              send({ kind: "close" })
            }
          >
            <LogOut />
            {test ? "Exit test" : "Close party"}
          </button>
        )}
        {!last ? (
          <ReadyControl {...{ b, id, send, pending }} />
        ) : host ? (
          <button
            className="btn"
            disabled={pending}
            onClick={() => send({ kind: "next" })}
          >
            {test ? "New test" : "Back to lobby"}
            <ArrowRight />
          </button>
        ) : (
          <span>Waiting for the host…</span>
        )}
      </div>
    </section>
  );
}
