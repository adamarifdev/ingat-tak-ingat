import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronsRight, RotateCcw, X } from "lucide-react";
import { act, deck, view, Rule, type Room } from "../lib/engine";
import { face, type Play } from "../lib/cards";
import {
  advancePractice,
  canForceRivalPower,
  newPractice,
  practiceVote, nextBotVote,
  canFinishPractice,
  nextDelay,
  usePracticeTool,
  type PracticeOptions,
  type PracticeTool,
  type Tester,
} from "../lib/practice";
import { Table } from "./table";
import type {GameSound} from "../lib/game-feedback";
import "./practice.css";

type Props = { me: Tester; exit: () => void; notify: (s: string) => void; feedback: () => void; turnFeedback: () => void; soundEffect: (kind: GameSound) => void };

function Setup({
  options,
  change,
  start,
  exit,
}: {
  options: PracticeOptions;
  change: (options: PracticeOptions) => void;
  start: () => void;
  exit: () => void;
}) {
  const total = options.bots + 1;
  return (
    <section className="panel testSetup">
      <div className="row heading">
        <button className="round" aria-label="Back home" onClick={exit}>
          <ArrowLeft />
        </button>
        <h2>Private test</h2>
      </div>
      <p>Play on this device. Results stay out of your stats, history and leaderboard.</p>
      <div className="row between">
        <h3>Table size</h3>
        <b className="gold">
          You + {options.bots} {options.bots === 1 ? "bot" : "bots"}
        </b>
      </div>
      <div className="testSizes" role="group" aria-label="Total players">
        {Array.from({ length: 12 }, (_, i) => (
          <button
            key={i}
            aria-label={`${i + 2} players`}
            aria-pressed={total === i + 2}
            onClick={() => change({ ...options, bots: i + 1 })}
          >
            {i + 2}
          </button>
        ))}
      </div>
      <label className="testOption">
        <input
          type="checkbox"
          checked={options.memory}
          onChange={(e) => change({ ...options, memory: e.target.checked })}
        />
        Start with memorization
      </label>
      <div className="testDeckFields">
        <label>Games per set<select aria-label="Games per set" value={options.games ?? 1} onChange={e=>change({...options,games:Number(e.target.value)})}>
          {Array.from({length:100},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}
        </select></label>
        <label>Standard decks<select value={options.decks ?? 1} onChange={e=>change({...options,decks:Number(e.target.value)})}>
          {[1,2,3,4].map(n=><option key={n} value={n}>{n}</option>)}
        </select></label>
        <label>Total Jokers<select value={options.jokers ?? 2} onChange={e=>change({...options,jokers:Number(e.target.value)})}>
          {Array.from({length:9},(_,n)=><option key={n} value={n}>{n}</option>)}
        </select></label>
      </div>
      <small>{Math.max(0,(options.decks ?? 1)*52+(options.jokers ?? 2)-total*4)} cards left after dealing · You go first</small>
      <button className="btn" disabled={(options.decks ?? 1)*52+(options.jokers ?? 2)<=total*4} onClick={start}>
        Start test <ChevronsRight />
      </button>
    </section>
  );
}

function Tools({
  room,
  apply,
  dismiss,
  restart,
  setup,
  exit,
}: {
  room: Room;
  apply: (tool: PracticeTool) => void;
  dismiss: () => void;
  restart: () => void;
  setup: () => void;
  exit: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [card, setCard] = useState("JH");
  const [player, setPlayer] = useState(room.host);
  const [rival,setRival]=useState(room.players.find(p=>p.id!==room.host)?.id||"");
  const playing = room.phase === "draw" || room.phase === "held";
  const canDraw = room.phase === "draw" && !room.turn;
  useEffect(() => {
    modal.current?.showModal();
  }, []);
  return (
    <dialog className="testDialog" ref={modal} onCancel={dismiss} aria-label="Test tools">
      <div className="row between">
        <h2>Test tools</h2>
        <small>{room.players.length} players · Local only</small>
        <button className="round" aria-label="Resume" onClick={dismiss}>
          <X />
        </button>
      </div>
      <div className="toolLine">
        <label htmlFor="forceCard">Test draw</label>
        <select id="forceCard" value={card} onChange={(e) => setCard(e.target.value)}>
          {deck().map((c) => (
            <option key={c} value={c}>
              {face(c)}
            </option>
          ))}
        </select>
        <button disabled={!canDraw} onClick={() => apply({ kind: "force", card })}>
          Draw now
        </button>
      </div>
      <div className="toolLine">
        <label htmlFor="extraCards">Penalty cards</label>
        <select id="extraCards" value={player} onChange={(e) => setPlayer(e.target.value)}>
          {room.players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id === room.host ? "You" : p.name} · {p.cards.length}
            </option>
          ))}
        </select>
        <button
          disabled={!playing || room.players.find((p) => p.id === player)!.cards.length > 52}
          onClick={() => apply({ kind: "penalty", player })}
        >
          Add 2
        </button>
      </div>
      <div className="rivalPowerTools">
        <label htmlFor="rivalPowerPlayer">Rival power on you</label>
        <div className="toolLine rivalPowerLine">
          <select id="rivalPowerPlayer" value={rival} onChange={e=>setRival(e.target.value)}>
            {room.players.filter(p=>p.id!==room.host).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button disabled={!canForceRivalPower(room,rival,"8")} onClick={()=>apply({kind:"rivalPower",player:rival,power:"8"})}>8 · Peek me</button>
          <button disabled={!canForceRivalPower(room,rival,"J")} onClick={()=>apply({kind:"rivalPower",player:rival,power:"J"})}>J · Swap me</button>
        </div>
        {!canForceRivalPower(room,rival,"8")&&<small>Finish the current move first.</small>}
      </div>
      <div className="toolButtons">
        <button
          disabled={!!room.knocker || !room.settings.minimum}
          onClick={() => apply({ kind: "unlock" })}
        >
          {room.settings.minimum ? "Unlock knock" : "Knock unlocked"}
        </button>
        {room.phase === "memory" ? (
          <button onClick={() => apply({ kind: "skipMemory" })}>Skip memory</button>
        ) : (
          <button disabled={!playing || !room.turn} onClick={() => apply({ kind: "skip" })}>
            Skip bots
          </button>
        )}
      </div>
      <button className="testFinishGame" disabled={!canFinishPractice(room)} onClick={()=>apply({kind:"finishGame"})}>Finish game · Test results</button>
      <div className="toolButtons testNavigation">
        <button onClick={setup}>Table setup</button>
        <button onClick={restart}>
          <RotateCcw /> Restart
        </button>
        <button onClick={exit}>Exit test</button>
      </div>
    </dialog>
  );
}

// Keep this state separate from the online snapshot, room ID and send queue.
export default function Practice({ me, exit, notify, feedback, turnFeedback, soundEffect }: Props) {
  const [options, change] = useState<PracticeOptions>({ bots: 4, memory: true, extraDeck: false, decks:1, jokers:2, games:1 });
  const [room, setRoom] = useState<Room>();
  const [tools, setTools] = useState<"hand" | "table">();
  const [reset, setReset] = useState(0);
  const [visualBusy,setVisualBusy]=useState(false);
  const [settled,setSettled]=useState("");
  const bot=room && room.gameId===settled ? nextBotVote(room) : undefined;
  useEffect(()=>{
    if(!bot)return;
    const timer=setTimeout(()=>setRoom(current=>{
      if(!current || current.gameId!==settled || nextBotVote(current)!==bot)return current;
      const copy=structuredClone(current);
      practiceVote(copy,bot,{kind:"roundReady",gameId:settled,ready:true},options.memory,Date.now());
      return copy;
    }),650);
    return ()=>clearTimeout(timer);
  },[bot,settled,options.memory]);
  const snap = useMemo(() => {
    if (!room) return;
    const now = Date.now();
    return {
      board: view(room, me.id, now),
      live: room.players.map((p) => p.id),
      room: "",
      version: 0,
      code: "",
      now,
      received: now,
    };
  }, [room, me.id]);
  useEffect(() => {
    if (!room || tools || (visualBusy && (room.phase === "draw" || room.phase === "held"))) return;
    const delay = nextDelay(room, Date.now());
    if (delay === undefined) return;
    const timer = setTimeout(() => {
      const next = structuredClone(room);
      advancePractice(next, Date.now());
      setRoom(next);
    }, delay);
    return () => clearTimeout(timer);
  }, [room, tools, visualBusy]);

  function start() {
    setTools(undefined);
    setVisualBusy(false);
    setRoom(newPractice(me, options, Date.now()));
  }
  function setup() {
    setTools(undefined);
    setVisualBusy(false);
    setRoom(undefined);
  }
  if (!room || !snap) return <Setup {...{ options, change, start, exit }} />;
  function update(move: (copy: Room) => void) {
    try {
      const next = structuredClone(room!);
      move(next);
      setRoom(next);
      feedback();
    } catch (e) {
      notify(e instanceof Rule ? e.message : "Could not make that move.");
    }
  }
  async function send(move: Play) {
    if (move.kind === "close") return exit();
    if (move.kind === "next") {
      if(room!.phase!=="results")return;
      if(room!.game>=room!.settings.games)return setup();
      return;
    }
    if(move.kind==="roundReady"){
      const now=Date.now();
      setRoom(current=>{
        if(!current || current.phase!=="results" || current.gameId!==move.gameId || current.game>=current.settings.games)return current;
        const copy=structuredClone(current);
        practiceVote(copy,me.id,move,options.memory,now);
        return copy;
      });
      feedback();
      return;
    }
    update((copy) => act(copy, me.id, move, Date.now()));
  }
  function apply(tool: PracticeTool) {
    if (tool.kind === "force" && tools === "table") setReset((n) => n + 1);
    setTools(undefined);
    update((copy) => usePracticeTool(copy, tool, Date.now()));
  }
  return (
    <>
      <Table
        key={room.setId + reset}
        onResults={setSettled}
        snap={snap}
        id={me.id}
        send={send}
        pending={false}
        onVisualBusy={setVisualBusy}
        notify={notify}
        turnFeedback={turnFeedback}
        soundEffect={soundEffect}
        testTools={(overview) => {if(!visualBusy)setTools(overview ? "table" : "hand");}}
      />
      {tools && (
        <Tools
          room={room}
          apply={apply}
          dismiss={() => setTools(undefined)}
          restart={start}
          setup={setup}
          exit={exit}
        />
      )}
    </>
  );
}
