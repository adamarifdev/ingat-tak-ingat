"use client";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { ArrowRight, Check, CircleHelp, RotateCw, Trophy } from "lucide-react";
import { act } from "../lib/engine";
import { face, value, type Profile, type Play } from "../lib/cards";
import {
  guidance,
  lessons,
  slotAllowed,
  tutorialFinalTurn,
  tutorialMoveAllowed,
  tutorialRoom,
  tutorialSnapshot,
  tutorialTick,
  tutorialWait,
  type Selection,
} from "../lib/tutorial";
import type { TutorialStatus } from "../lib/tutorial-status";
import { eventSound, powerSounds, deckEmptyResult, resultCelebration, type GameSound } from "../lib/game-feedback";
import { usePrivateFlipSound } from "./private-flip-audio";
import {useMemoryAudio} from "./memory-audio";
import { Card, PileStack, StockCard } from "./table";
import { useTableMotion } from "./table-motion";
import { useTableCamera } from "./table-camera";
import "./tutorial.css";

type Props = {
  me: Profile;
  save: (status: TutorialStatus) => void;
  leave: () => void;
  feedback: () => void;
  soundEffect: (s: GameSound) => void;
  returnLabel: string;
};
const motionLabel: Record<string, string> = {
  draw: "Drawing…",
  replace: "Replacing the 10…",
  match: "Matching cards…",
  miss: "Watch the penalty",
  swap: "Swapping cards…",
  king: "Discarding the King…",
  discard: "Discarding…",
};
const empty: Selection = { own: [] };
const reduce = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const help = {
  stock: "Tap the face-down pile marked Deck.",
  pile: "Tap the face-up King.",
  held: "Tap the card above Your draw.",
  maya: "Tap the group of cards marked Maya.",
  rival: "Pick any one of the four cards.",
  button: "Tap the gold button below.",
  own: "Tap a card outlined in gold.",
  watch: "",
  done: "",
};

// Only lesson time pauses. Real matches continue to use server deadlines.
function useLessonClock() {
  const clock = useRef({ paused: 0, offset: 0 });
  const [live, setLive] = useState(false);
  useLayoutEffect(() => {
    const wide = matchMedia("(orientation: landscape)");
    const update = () => {
      const on = wide.matches && !document.hidden,
        c = clock.current;
      if (!on && !c.paused) c.paused = Date.now();
      if (on && c.paused) {
        c.offset += Date.now() - c.paused;
        c.paused = 0;
      }
      setLive(on);
    };
    update();
    wide.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      wide.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return {
    live,
    time: () => (clock.current.paused || Date.now()) - clock.current.offset,
  };
}

function Lesson({
  index,
  me,
  feedback,
  soundEffect,
  next,
}: { index: number; next: () => void } & Pick<
  Props,
  "me" | "feedback" | "soundEffect"
>) {
  const { live, time } = useLessonClock();
  const [room, setRoom] = useState(() => tutorialRoom(me, index, Date.now()));
  const [now, setNow] = useState(Date.now);
  const [goal, setGoal] = useState(0);
  const [selection, select] = useState<Selection>(empty);
  const [hint, setHint] = useState(false);
  const [settling, setSettling] = useState(false);
  const [scored, setScored] = useState(false);
  const [zoom, setZoom] = useState(false);
  const lock = useRef(false);
  const camera = useTableCamera(true, room.gameId);
  const snapshot = useMemo(() => tutorialSnapshot(room, now), [room, now]);
  const board = snapshot.board;
  usePrivateFlipSound(board, me.id, now, soundEffect);
  useMemoryAudio(board,me.id,now,soundEffect);
  // Keep the final discard on the felt until its flight lands.
  const motion = useTableMotion(
    board.phase === "results" ? { ...board, phase: "draw" } : board,
    me.id,
    camera.scene,
    camera.view,
    true, undefined, false, soundEffect,
  );
  const timer = tutorialWait(room);
  const rivalPeek = room.phase === "peek" && index === 6;
  const cue = guidance(
    index,
    goal,
    room,
    { ...selection, table: camera.visible },
    now,
  );
  const moving =
    motion.busy ||
    camera.view === "opening" ||
    camera.view === "closing" ||
    zoom;
  const locked = !live || moving || settling;
  const done = cue.target === "done";
  const spot = locked ? "wait" : cue.target;
  const memory = index === 0;
  const outcome = board.phase === "results";
  const rival = board.players[1],
    own = board.players[0];
  const focus = selection.focus;
  const active =
    selection.using || selection.rival !== undefined || camera.visible;
  const canCancel = index >= 5 && index <= 7 && active && room.phase === "held";
  const remaining = Math.max(
    0,
    Math.ceil(
      ((room.memoryStart && now < room.memoryStart ? room.memoryStart : timer) -
        now) /
        1000,
    ),
  );
  const focusSide =
    memory || done || camera.visible || cue.target === "watch"
      ? "center"
      : cue.target === "own"
        ? "left"
        : "right";

  useLayoutEffect(() => {
    lock.current = false;
  }, [room, selection, camera.view, goal, scored]);
  useEffect(() => {
    if (!live || !timer) return;
    const at = time(),
      edge =
        room.memoryStart && room.memoryStart > at ? room.memoryStart : timer;
    const delay = Math.max(1, Math.min(edge - at, (edge - at) % 1000 || 1000));
    let id = setTimeout(function advance() {
      const t = time();
      // A coarsened device clock can return the same value twice. Make
      // sure an unchanged React state never stops the countdown.
      if (t <= now) {
        id = setTimeout(advance, 32);
        return;
      }
      setNow(t);
      if (t >= timer) {
        setRoom(tutorialTick(room, t));
        select(empty);
        setSettling(true);
      }
    }, delay + 3);
    return () => clearTimeout(id);
  }, [room, timer, now, live]);
  useEffect(() => {
    if (!live || moving || !room.knocker || outcome) return;
    const id = setTimeout(
      () => {
        const t = time();
        motion.capture();
        const nextRoom = tutorialFinalTurn(room, t);
        setRoom(nextRoom);
        setNow(t);
        if (nextRoom.last && nextRoom.last.id !== room.last?.id) {
          const sound = eventSound(nextRoom.last.kind, nextRoom.last.source);
          if (sound && ["peek","swap","king"].includes(sound)) { for(const cue of powerSounds(nextRoom.last)) soundEffect(cue); }
          else if (sound && sound !== "discard" && sound !== "replace" && sound !== "match" && sound !== "miss") soundEffect(sound);
        }
      },
      room.phase === "draw" ? 1400 : 1100,
    );
    return () => clearTimeout(id);
  }, [live, moving, room, outcome]);
  useEffect(() => {
    if (!outcome || moving || scored || !live) return;
    const id = setTimeout(() => {
      setScored(true);
      setSettling(true);
      if(deckEmptyResult(board))soundEffect("deckEmpty");
      soundEffect("resultReveal");
      const celebration=resultCelebration(board.outcome,me.id);
      if(celebration)soundEffect(celebration);
    }, 200);
    return () => clearTimeout(id);
  }, [outcome, moving, live, scored]);
  useEffect(() => {
    if (!settling || moving || !live) return;
    const id = setTimeout(
      () => setSettling(false),
      reduce() ? 0 : scored ? 560 : 320,
    );
    return () => clearTimeout(id);
  }, [settling, moving, live, scored]);
  useEffect(() => {
    if (!zoom) return;
    const id = setTimeout(() => setZoom(false), reduce() ? 0 : 290);
    return () => clearTimeout(id);
  }, [zoom]);
  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => setHint(false), 2800);
    return () => clearTimeout(id);
  }, [hint]);
  const last = room.last?.kind;
  function redirect() {
    if (!locked && !done && cue.target !== "watch") setHint(true);
  }
  function tap(allowed: boolean, go: () => void) {
    if (lock.current || locked) return;
    if (!allowed) {
      redirect();
      return;
    }
    lock.current = true;
    setHint(false);
    feedback();
    go();
  }
  function commit() {
    const step = lessons[index].goals[goal]?.move;
    if (!step) return;
    const move: Play = { ...step };
    if (
      ["remember", "replace", "match"].includes(move.kind) ||
      (index === 7 && move.kind === "power")
    )
      move.slots = selection.own;
    if (move.kind === "power" && index !== 8)
      move.slot = selection.rival ?? selection.own[0];
    try {
      if (!tutorialMoveAllowed(index, goal, move)) throw Error();
      const t = time(),
        copy = structuredClone(room);
      act(copy, me.id, move, t);
      motion.capture();
      setNow(t);
      setRoom(copy);
      setGoal(goal + 1);
      if (
        move.kind !== "remember" &&
        copy.phase !== "peek" &&
        copy.last?.kind !== "swap"
      )
        select(empty);
      const sound = eventSound(copy.last?.kind,copy.last?.source);
      if (sound && ["peek","swap","king"].includes(sound)) { for(const cue of powerSounds(copy.last)) soundEffect(cue); }
      else if(sound==="knock"){soundEffect("knock");if(copy.knocker&&copy.phase!=="results")soundEffect("finalRound");}
      else if (sound && sound !== "match" && sound !== "miss" && sound !== "discard" && sound !== "replace") soundEffect(sound);
    } catch {
      lock.current = false;
      select(empty);
      if (camera.visible) camera.back();
      setHint(true);
    }
  }
  function action() {
    if (done) {
      next();
      return;
    }
    if (index === 5 && !selection.using) {
      select({ own: [], using: true });
      return;
    }
    if ((index === 6 || index === 7) && selection.rival === undefined) {
      camera.open();
      return;
    }
    commit();
  }
  function cancel() {
    if (camera.visible) camera.back();
    select({ ...empty });
    setHint(false);
  }
  const resultReady = outcome && scored;
  const pending = locked || (outcome && !scored);
  const showPrompt = !pending || (settling && scored) || !!timer;
  const slots = rivalPeek ? rival : own;
  const showRival = index === 7 && selection.rival !== undefined;
  const timerText = timer ? remaining + "s" : "";
  const message = showPrompt
    ? cue.title
    : outcome
      ? "Maya discards"
      : motion.busy && last
        ? motionLabel[last]
        : "";
  return (
    <>
      <div className="learnRotate">
        <RotateCw />
        <strong>Turn your phone sideways</strong>
        <span>We’ll keep your place.</span>
      </div>
      <div
        className="learnStage"
        data-spot={spot}
        data-side={focusSide}
        data-wide={memory || rivalPeek || resultReady || undefined}
      >
        <div
          className="learnPrompt"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <strong key={message}>
            {showPrompt && done && index !== 4 && index !== 10 && <Check aria-hidden />}
            {message} {timerText && <b>{timerText}</b>}
          </strong>
          {showPrompt && (hint || cue.hint) && (
            <span>{hint ? help[cue.target] : cue.hint}</span>
          )}
        </div>
        <div className="learnScene" ref={camera.scene} data-view={camera.view}>
          <div
            className="fanGame learnPersonal"
            data-swap={showRival || undefined}
            inert={camera.visible || pending}
          >
            {resultReady ? (
              <div className="learnScores">
                {board.players.map((p, i) => (
                  <div key={p.id}>
                    <strong>
                      {i ? "Maya" : "You"}{" "}
                      <b>
                        {board.outcome.find((o) => o.id === p.id)?.score} pts
                      </b>
                    </strong>
                    <div>
                      {p.cards.map((c, j) => (
                        <span key={j}>
                          <Card c={c} />
                          <small>{c && value(c)}</small>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div
                  className="myhand learnHand"
                  data-flip={memory || index === 5 || index === 6 || undefined}
                  data-count={slots.cards.length}
                >
                  {slots.cards.map((card, j) => {
                    const chosen = selection.own.includes(j) && !rivalPeek;
                    const active =
                      spot === "own" && slotAllowed(cue, selection.own, j);
                    const shown = outcome ? "?" : card;
                    const angle =
                      (j - (slots.cards.length - 1) / 2) * (memory ? 6 : 4);
                    return (
                      <button
                        type="button"
                        key={slots.id + j}
                        className="slot learnSlot"
                        data-card-anchor={"slot:" + slots.id + ":" + j}
                        style={
                          {
                            "--fan-angle": angle + "deg",
                            "--drop": Math.abs(angle) * 0.85 + "px",
                          } as CSSProperties
                        }
                        data-lit={active || undefined}
                        data-chosen={chosen || undefined}
                        aria-label={
                          (rivalPeek ? "Maya’s card " : "Card ") +
                          (j + 1) +
                          (shown && shown !== "?" ? " " + face(shown) : "")
                        }
                        aria-pressed={chosen}
                        aria-disabled={!active}
                        tabIndex={active ? 0 : -1}
                        onClick={() =>
                          tap(active, () => {
                            if (!selection.own.includes(j)) soundEffect("select");
                            select({
                              ...selection,
                              own: [...selection.own, j],
                            });
                          })
                        }
                      >
                        <span className="learnFlip" key={shown || "empty"}>
                          <Card c={shown} />
                        </span>
                        <small>{j + 1}</small>
                      </button>
                    );
                  })}
                </div>
                {!memory && (
                  <div
                    className="learnPiles"
                    data-muted={rivalPeek || undefined}
                  >
                    {(["stock", "pile", "held"] as const).map((key, j) => {
                      const lit = spot === key;
                      return (
                        <button
                          key={key}
                          data-card-anchor={key}
                          data-lit={lit || undefined}
                          aria-disabled={!lit}
                          tabIndex={lit ? 0 : -1}
                          data-face={
                            (key === "held" && !!board.held) || undefined
                          }
                          onClick={() =>
                            tap(lit, () => {
                              if (key === "held")
                                select({ ...selection, using: true });
                              else commit();
                            })
                          }
                        >
                          {key === "held" ? (
                            <Card c={board.held} />
                          ) : (
                            <PileStack
                              count={j ? board.pileCount : board.stock}
                              stock={!j}
                            >
                              {j ? (
                                <Card c={board.top} />
                              ) : (
                                <StockCard count={board.stock} />
                              )}
                            </PileStack>
                          )}
                          <span>
                            {
                              [
                                "Deck",
                                "Main pile",
                                room.knocker ? "Maya’s draw" : "Your draw",
                              ][j]
                            }
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {showRival && (
                  <span
                    className="learnSwap"
                    data-card-anchor={
                      "slot:" + rival.id + ":" + selection.rival
                    }
                  >
                    <Card c="?" />
                    Maya
                  </span>
                )}
              </>
            )}
          </div>
          {camera.visible && (
            <div className="learnTable" inert={pending}>
              <div className="overviewSurface" aria-hidden />
              <div className="overviewSelf">
                <div className="seatSlots">
                  {own.cards.map((_, j) => (
                    <span key={j} data-slot={j}>
                      <Card c="?" />
                    </span>
                  ))}
                </div>
                <span>You</span>
              </div>
              <div
                className="overviewSeat learnMaya"
                data-focus={focus || undefined}
              >
                {focus ? (
                  <div className="learnChoices">
                    {rival.cards.map((_, j) => (
                      <button
                        key={j}
                        data-lit={spot === "rival" || undefined}
                        aria-label={"Maya’s card " + (j + 1)}
                        onClick={() =>
                          tap(spot === "rival", () => {
                            if (selection.rival !== j) soundEffect("select");
                            select({ own: [], rival: j });
                            camera.back();
                          })
                        }
                      >
                        <Card c="?" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    className="learnSeat"
                    data-lit={spot === "maya" || undefined}
                    aria-label="Maya’s hand"
                    onClick={() =>
                      tap(spot === "maya", () => {
                        setZoom(true);
                        select({ own: [], focus: true });
                      })
                    }
                  >
                    {rival.cards.map((_, j) => (
                      <Card c="?" key={j} />
                    ))}
                  </button>
                )}
                Maya
              </div>
            </div>
          )}
        </div>
        <div className="learnActions">
          {!pending && canCancel && (
            <button className="ghost" onClick={() => tap(true, cancel)}>
              Cancel
            </button>
          )}
          {!pending && cue.button && (
            <button
              key={cue.button}
              className="btn"
              data-lit
              data-tutorial-action={
                done ? "continue" : lessons[index].goals[goal]?.move.kind
              }
              onClick={() => tap(true, action)}
            >
              {cue.button}
              {done && <ArrowRight />}
            </button>
          )}
          {!pending && !done && cue.target !== "watch" && (
            <button className="learnHelp" aria-label="Hint" onClick={redirect}>
              <CircleHelp />
            </button>
          )}
        </div>
      </div>
    </>
  );
}

export default function Tutorial({
  me,
  save,
  leave,
  feedback,
  soundEffect,
  returnLabel,
}: Props) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const o = screen.orientation as ScreenOrientation & {
      lock?: (v: string) => Promise<void>;
    };
    let gone = false,
      locked = false;
    o?.lock?.("landscape")
      .then(() => {
        if (gone) o.unlock();
        else locked = true;
      })
      .catch(() => {});
    return () => {
      gone = true;
      if (locked) o.unlock();
    };
  }, []);
  if (index === lessons.length)
    return (
      <section className="learnFinish">
        <Trophy aria-hidden />
        <h2>You’re ready to play!</h2>
        <div className="learnValues">
          {[
            ["−1", "Joker"],
            ["0", "Red Queen"],
            ["1", "Ace"],
            ["2–10", "Number cards"],
            ["10", "Jack, King, black Queen"],
            ["−2", "Clear your hand"],
          ].map(([v, name]) => (
            <span key={v}>
              <b>{v}</b>
              {name}
            </span>
          ))}
        </div>
        <button className="btn" onClick={leave}>
          {returnLabel}
          <ArrowRight />
        </button>
      </section>
    );
  return (
    <section className="learnGame">
      <div className="learnTop">
        <span>
          {index + 1}/{lessons.length}
        </span>
        <div aria-hidden>
          {lessons.map((_, i) => (
            <i key={i} data-past={i <= index || undefined} />
          ))}
        </div>
        <button
          className="ghost"
          onClick={() => {
            save("skipped");
            leave();
          }}
        >
          Skip
        </button>
      </div>
      <Lesson
        key={index}
        index={index}
        me={me}
        feedback={feedback}
        soundEffect={soundEffect}
        next={() => {
          if (index + 1 === lessons.length) save("completed");
          soundEffect("tap");
          setIndex(index + 1);
        }}
      />
    </section>
  );
}
