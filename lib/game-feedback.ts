import type {Social} from "./social";
export type GameSound = "achievement" | "cosmeticReward" | "partyJoin" | "partyLeave" | "partyInvite" | "friendRequest" | "punishment" | "memoryTick" | "gameStart" | "finalRound" | "deckEmpty" | "resultReveal" | "scoreTick" | "peekEight" | "powerAnnouncement" | "multiMatch" | "penalty" | "deselect" | "select" | "pickup" | "shuffle" | "deal" | "tap" | "turn" | "draw" | "flip" | "discard" | "replace" | "match" | "miss" | "swap" | "knock" | "peek" | "king" | "win" | "finish";
export function eventSound(kind?: string, source?: string): GameSound | undefined {
  switch(kind) {
    case "draw": return source === "stock" ? "draw" : source === "pile" ? "pickup" : undefined;
    case "discard": case "replace": case "match": case "miss": case "swap": case "knock": case "peek": case "king": return kind;
    default: return undefined;
  }
}
// Never replay old sounds after a reconnect or on mounting a table.
export function freshSound(last: string | undefined, events: {id?:string;kind:string;source?:string}[]) {
  const e = events.at(-1);
  if (!e?.id || !last || e.id === last) return undefined;
  return eventSound(e.kind,e.source);
}
export function scoreAt(score: number, progress: number) {
  const p = Math.max(0,Math.min(1,progress));
  return p === 1 ? score : Math.trunc(score * (1 - (1-p)**3));
}

// Only the viewer's already-authorized private faces can produce this cue.
// Selection, public action logs, opponent peeks, results and reconnect mounts
// are deliberately not flip triggers.
type PrivateFlipBoard = {
  gameId: string;
  phase: string;
  actor?: string | null;
  deadline: number;
  memoryStart?: number;
  last?: {kind:string;powerRank?:string;target?:string} | null;
  memoryPreview?: (string | null)[];
  players: {id: string; chosen: boolean; until: number; cards: (string | null)[]}[];
};
export type PrivateFlipState = {game: string; visible: "memory" | "peek" | "peekEight" | undefined};
export function privateFlipState(board: PrivateFlipBoard, id: string, now: number): PrivateFlipState {
  const result: PrivateFlipState = {game: board.gameId, visible: undefined};
  const hasFace = (cards: (string | null)[]) => cards.some(c => !!c && c !== "?");
  if (board.phase === "memory") {
    const me = board.players.find(p => p.id === id);
    if (me?.chosen && me.until > now &&
        (board.memoryStart === undefined || (board.memoryStart > 0 && now >= board.memoryStart)) &&
        hasFace(board.memoryStart === undefined ? me.cards : board.memoryPreview || [])) result.visible = "memory";
  } else if (board.phase === "peek" && board.actor === id && now < board.deadline &&
             board.players.some(p => hasFace(p.cards))) result.visible = board.last?.kind==="peek" && (board.last.powerRank==="8" || (!!board.last.target && board.last.target!==id)) ? "peekEight" : "peek";
  return result;
}
export function privateFlipChanged(previous: PrivateFlipState | undefined, current: PrivateFlipState): boolean {
  return !!previous && previous.game === current.game && previous.visible !== current.visible;
}

// Distinguish one selected hand card from multiple selected hand cards.
// The comparison card is not counted as an additional selected card.
export function matchOutcomeSound(event?: {kind:string;slots?:number[]}): GameSound|undefined {
 if(event?.kind==="miss")return "miss";
 if(event?.kind==="match")return (event.slots?.length??0)>1?"multiMatch":"match";
}

// Public cues are only based on committed power events, never on the drawn rank.
export function powerSounds(event?: {kind:string;powerRank?:string} | null): GameSound[] {
 if(event?.kind==="peek")return ["powerAnnouncement"];
 if(event?.kind==="swap")return ["powerAnnouncement","swap"];
 if(event?.kind==="king")return ["powerAnnouncement","king"];
 return [];
}
export function privateFlipCue(previous: PrivateFlipState|undefined,current: PrivateFlipState): GameSound|undefined {
 if(!privateFlipChanged(previous,current))return;
 return (current.visible??previous?.visible)==="peekEight"?"peekEight":"flip";
}

export function deckEmptyResult(board:{phase:string;stock:number;outcome:{zero?:boolean}[]}) {
 return board.phase==="results"&&board.stock===0&&!board.outcome.some(q=>q.zero);
}
// The score counter animation is 650ms; limit audio to three quiet ticks.
export const RESULT_SCORE_TICKS = [100,300,500] as const;

export type MemoryAudioState={game:string;phase:string;until:number;second:number};
export function memoryAudioState(board:PrivateFlipBoard,id:string,now:number):MemoryAudioState {
 const me=board.players.find(p=>p.id===id);
 const active=board.phase==="memory"&&me?.chosen&&me.until>now&&(board.memoryStart===undefined||(board.memoryStart>0&&now>=board.memoryStart));
 return {game:board.gameId,phase:board.phase,until:active?me!.until:0,second:active?Math.ceil((me!.until-now)/1000):0};
}
export function memoryAudioCue(previous:MemoryAudioState|undefined,current:MemoryAudioState):GameSound|undefined {
 if(!previous||previous.game!==current.game)return;
 if(previous.phase==="memory"&&["draw","held","peek"].includes(current.phase))return "gameStart";
 if(current.until>0&&current.until===previous.until&&current.second>0&&current.second===previous.second-1)return "memoryTick";
}
export function resultCelebration(outcome:{id:string;place:number;punished?:boolean}[],id:string):GameSound|undefined {
 const me=outcome.find(q=>q.id===id);
 return me?.place===1?"win":me?.punished?"punishment":undefined;
}

// Only compare actual lobby membership, never connection presence or a new room.
export function lobbySounds(previous:{room:string;board:{phase:string;players:{id:string}[]}}|undefined,current:{room:string;board:{phase:string;players:{id:string}[]}},id:string):GameSound[] {
 if(!previous||previous.room!==current.room||previous.board.phase!=="lobby"||current.board.phase!=="lobby")return [];
 const old=new Set(previous.board.players.map(p=>p.id)), next=new Set(current.board.players.map(p=>p.id));
 const cues:GameSound[]=[];
 if([...next].some(p=>p!==id&&!old.has(p)))cues.push("partyJoin");
 if([...old].some(p=>p!==id&&!next.has(p)))cues.push("partyLeave");
 return cues;
}
export function socialSounds(previous:Social|undefined,current:Social):GameSound[] {
 if(!previous)return [];
 const oldInvites=new Set(previous.invites.map(i=>i.room)),oldRequests=new Set(previous.friends.filter(f=>f.status==="incoming").map(f=>f.id));
 const cues:GameSound[]=[];
 if(current.invites.some(i=>!oldInvites.has(i.room)))cues.push("partyInvite");
 if(current.friends.some(f=>f.status==="incoming"&&!oldRequests.has(f.id)))cues.push("friendRequest");
 return cues;
}

// A reveal is a server-authorized reward, not a collection preview.
export function rewardSound(code:string):GameSound|undefined {
 const [category,item]=code.split(":");
 if(!item)return undefined;
 if(category==="badges")return "achievement";
 if(["back","theme","title"].includes(category))return "cosmeticReward";
}
export function rewardAudioKey(user:string,game:string,code:string){return JSON.stringify([user,game,code]);}
