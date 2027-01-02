import type { Board } from "./engine";

// Opt-in wire protocol. The authoritative board is always filtered by view()
// before packing. Only public metadata and already-public events are reused;
// card slots, held card, previews, timers and every other game field are fresh.
export const BOARD_WIRE="1";
type Player=Board["players"][number];
type SeatMeta=Pick<Player,"id"|"handle"|"name"|"avatar"|"back"|"bot">;
type SeatState=Omit<Player,keyof SeatMeta>;
type Meta={settings:Board["settings"];players:SeatMeta[]};
export type CompactBoard=Omit<Board,"players"|"settings"|"log"|"events"> & {
  tag:string; meta?:Meta; seats:SeatState[];
  after?:string; events:Board["events"];
};
export type WireBase={room:string;board:Board;wireTag?:string};
export function boardMeta(b:Board):Meta {
  return {settings:b.settings,players:b.players.map(({id,handle,name,avatar,back,bot})=>({id,handle,name,avatar,back,...(bot?{bot}:{})}))};
}
export function wireHeaders(base?:WireBase):Record<string,string>{
  const headers:Record<string,string>={"X-Game-Wire":BOARD_WIRE};
  if(base?.wireTag)headers["X-Game-Meta"]=base.wireTag;
  if(base?.board.phase==="results" && base.wireTag)headers["X-Game-Result"]=base.board.gameId;
  const last=base?.board.events?.at(-1)?.id;
  if(base?.board.gameId&&last)headers["X-Game-Events"]=base.board.gameId+":"+last;
  return headers;
}
export function packBoard(b:Board,tag:string,baseTag?:string|null,cursor?:string|null):CompactBoard {
  const {players,settings,log,events,...rest}=b;
  const meta=boardMeta(b);
  const [gameId,eventId]=cursor?.split(":")||[];
  const index=gameId===b.gameId&&eventId?events.findIndex(e=>e.id===eventId):-1;
  const seats=players.map(({id,handle,name,avatar,back,bot,...state})=>state);
  return {...rest,tag,...(tag===baseTag?{}:{meta}),seats,
    ...(index>=0?{after:eventId,events:events.slice(index+1)}:{events})};
}
export function unpackBoard(w:CompactBoard,room:string,base?:WireBase):Board {
  const sameRoom=base?.room===room;
  const meta=w.meta??(sameRoom&&base?.wireTag===w.tag?boardMeta(base.board):undefined);
  if(!meta||meta.players.length!==w.seats.length)throw Error("Missing board metadata");
  let events=w.events;
  if(w.after!==undefined){
    if(!sameRoom||base?.board.gameId!==w.gameId||base.board.events.at(-1)?.id!==w.after)
      throw Error("Missing board events");
    events=[...base.board.events,...w.events].slice(-8);
  }
  const {tag,meta:ignored,seats,after,events:ignoredEvents,...rest}=w;
  return {...rest,settings:meta.settings,players:meta.players.map((p,i)=>({...p,...seats[i]})),log:[],events};
}

export function applyReadyState(base:WireBase|undefined, room:string, flags:boolean[]):Board {
  if(!base || base.room!==room || base.board.phase!=="results" ||
    flags.length!==base.board.players.length || flags.some(v=>typeof v!=="boolean"))
    throw Error("Missing game results");
  return {...base.board,players:base.board.players.map((p,i)=>p.ready===flags[i]?p:{...p,ready:flags[i]})};
}
