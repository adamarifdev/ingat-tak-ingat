import { Results, Points, ReadyControl, winners, useFinale, type Finale } from "./results";
import {ReactionProvider,ReactionDock,SeatReaction} from "./reactions";
import type {SupabaseClient} from "@supabase/supabase-js";
import { Gather } from "./gather";
import { Avatar } from "./avatar";
export { Avatar } from "./avatar";
import { StandingsButton } from "./standings";
import { SetClock } from "./set-clock";
import { PartyLobby } from "./party-lobby";
import { memo, useMemo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { pileDepth, publicTableAction } from "../lib/card-motion";
import { useTableMotion, eventLabel } from "./table-motion";
import {
  RotateCw,
  Users,
  Check,
  LogOut,
  Hand,
  Pointer,

  Shuffle,
  Eye,
  Repeat2,
  Layers,

  CircleDot,
  ArrowLeft,
} from "lucide-react";
import type { Snapshot } from "./page";
import { Paged } from "./viewport";
import { useTableCamera } from "./table-camera";
import {privateEight,sameEight,acknowledgedSwap,swapFrames,SWAP_PREVIEW_MS,SWAP_TRAVEL_MS,SWAP_SETTLE_MS,SWAP_TOTAL_MS,swapSlotSummary,RECEIVED_PEEK_MS,type ReceivedPeek,type PowerTarget,type PeekIntent,type SwapIntent} from "../lib/power-presentation";
import { turnCueKey } from "../lib/turn-feedback";
import { fanOverlap } from "../lib/cosmetics";
import { faceArtwork } from "../lib/card-art";
import { DealIntro } from "./deal-intro";
import { freshSound, powerSounds, type GameSound } from "../lib/game-feedback";
import { usePrivateFlipSound } from "./private-flip-audio";
import {useMemoryAudio} from "./memory-audio";
import { hiddenSlots, visibleCardSlots, rivalPowerDraw, seatedPlayers, slotGrid, overviewLayout, seatFocusCamera } from "../lib/table-overview";
import {
  rank,
  face,
  red,
  value,
  power,
  type Play,
} from "../lib/cards";
import type { Board } from "../lib/engine";
type Seat = Board["players"][number];
type Props = {
  reactionClient?: SupabaseClient;
  reactionOnline?: boolean;
  onResults?: (game:string)=>void;
  inviteFriends?: () => void;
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
export function Card({ c, show = false, peekLabel }: { c: string | null; show?: boolean; peekLabel?: string }) {
  const peekClass=peekLabel?" peekFaceCard":"";
  const peekStyle:CSSProperties|undefined=peekLabel?{width:"1em",height:"1.4em",fontSize:"inherit",minWidth:"1em",minHeight:"1.4em",position:"relative",display:"grid",margin:0,transform:"none"}:undefined;
  if (!c) return <span className="card empty" aria-label="Empty slot" />;
  if (c === "?")
    return (
      <span className="card hiddenCard" aria-label="Hidden card">
        <b aria-hidden="true" />
      </span>
    );
  const joker=rank(c)==="X";
  return (
    <span className={"card shown classicFace " + (joker?"jokerFace"+(Number(c.slice(1))%2===0?" redJoker":""):red(c)?"red":"")+peekClass} style={peekStyle} aria-label={peekLabel||(joker?"Joker, minus one point":face(c))}>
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
export function OverviewSeat({ p, self, online, active, knocked, x, y, choose, featured=false, final, result, reactions=false }: {
  final?: Finale; result?: Board["outcome"][number]; reactions?:boolean;
  choose?: () => void;
  p: Seat; self: boolean; online: boolean; active: boolean; knocked: boolean;
  x: number; y: number; featured?:boolean;
}) {
  const cards=visibleCardSlots(hiddenSlots(p.cards));
  const { columns, size } = slotGrid(cards.length, 1.34, .50);
  const name = self ? "You" : p.name+(p.bot?" · Bot":"");
  const showing=!!result && !!final && final.phase!=="waiting";
  const scored=showing && final.phase!=="flip";
  const winner=scored && final.phase!=="score" && result.place===1;
  const status = online ? "Connected" : "Disconnected";
  return <article
    className={"overviewSeat" + (self ? " overviewSelf" : "") + (active ? " overviewActive" : "")+(featured?" overviewActionSeat":"")}
    data-first={winner||undefined}
    data-back={p.back}
    data-south={y >= 100 || undefined}
    data-card-anchor={"player:"+p.id}
    aria-label={name + (active ? ", current turn" : "")}
    style={{
      left: 50 + x / 16 + "%", top: 50 + y / 10 + "%",
    }}>
    <div className="seatPlate" />
    <div className="seatInfo">
      <span className="seatPortrait" aria-label={status} title={status}>
        <Avatar p={p} localOnly />
        {final?.inspect && p.ready ? <Check className="seatVote" aria-label="Ready"/> : <i className={online ? "connected" : "disconnected"} />}
      </span>
      <div className="seatDetails">
        <b title={name}>{name}</b>
      </div>
      {reactions&&<SeatReaction id={p.id}/>}
      {scored && <Points score={result.score} count={final.phase==="score"}/>}

      {knocked && <Hand className="seatKnock" aria-label="Knocked" />}
    </div>
    <div className="seatSlots" style={{ fontSize: size + "em", gridTemplateColumns: `repeat(${columns}, 1em)` }}>
      {cards.map((card, i) => (
        <span key={i} style={showing?{"--stagger":Math.min(i*145,680)+"ms"} as CSSProperties:undefined} data-slot={i} data-card-anchor={"slot:"+p.id+":"+i} className={"overviewSlot" + (card ? "" : " vacant")}
          aria-label={`Slot ${i + 1}, ${card ? showing ? face(p.cards[i]!) : "hidden card" : "empty"}`}>
          {showing && card && <span className="finalFace"><Card c={p.cards[i]}/></span>}
        </span>
      ))}
    </div>
    {final?.inspect && choose && <button className="inspectSeat" aria-label={"Inspect "+name} onClick={choose}/>}
    {!final && choose && (self || p.cards.some(Boolean)) && (
      <button className={"chooseSeat" + (self ? " returnSeat" : "")}
        aria-label={self ? "Back to My Cards" : "Choose " + p.name + "’s hand"}
        title={self ? "Back to My Cards" : undefined} onClick={choose} />
    )}
  </article>;
}

type TargetAction = (target: PowerTarget) => void;

// Keep every slot in its original location. Even a stale private value from
// a reconnected client can only produce an unmarked cosmetic back here.
export function PowerHand({ player, select, disabled, reveal, watching=false }: {
  player: Seat; select: TargetAction; disabled: boolean; reveal?: {slot:number;card:string}; watching?:boolean;
}) {
  const cards=visibleCardSlots(hiddenSlots(player.cards));
  const { columns, size } = slotGrid(cards.length, 1.48, .72);
  return <div className="powerHand" data-back={player.back} role="group" aria-label={player.name + "’s hand"}>
    <div className="powerHandTitle">
      <Avatar p={player} localOnly />
      <b>{player.name}</b>
      <span>{watching ? "Remember this card" : "Choose a card"}</span>
    </div>
    <div className="powerSlots" style={{ fontSize: size + "em", gridTemplateColumns: `repeat(${columns}, 1em)` }}>
      {cards.map((card, slot) => reveal?.slot===slot&&card
        ? <Card key={slot} c={reveal.card} peekLabel={player.name+" slot "+(slot+1)+", "+face(reveal.card)}/>
        : <button key={slot} className={"overviewSlot" + (card ? "" : " vacant")}
          disabled={disabled || !card}
          aria-label={`${player.name} slot ${slot + 1}, ${card ? "hidden card" : "empty"}`}
          onClick={() => select({ other: player.id, slot })}/>)}
    </div>
  </div>;
}

export function FinalHand({p,score}:{p:Seat;score:number}){
  const cards=visibleCardSlots(p.cards);
  const {size,columns}=slotGrid(cards.length,1.38,.55);
  return <div className="finalHand">
    <div><Avatar p={p} localOnly/><b>{p.name}</b><strong>{score} pts</strong></div>
    <div className="finalSlots" style={{fontSize:size+"em",gridTemplateColumns:`repeat(${columns},1em)`}}>
      {cards.map((c,i)=><span data-slot={i} key={i}><Card c={c}/>{c&&<small>{value(c)} pts</small>}</span>)}
    </div>
    {!cards.some(Boolean)&&<p>All cards cleared</p>}
  </div>
}

export function CameraSwitch({view,host,onHand,onTable,locked=false,standings}:{standings?:ReactNode;view:"hand"|"opening"|"table"|"closing";host:boolean;onHand:()=>void;onTable:()=>void;locked?:boolean}) {
  const table = view === "opening" || view === "table";
  const moving = view === "opening" || view === "closing";
  return <div className={"cameraSwitchDock"+(host?" cameraSwitchHost":"")}>
    {standings}
    <div className="cameraSwitch" role="group" aria-label="Camera view" data-selected={table?"table":"hand"}>
      <span className="cameraSwitchIndicator" aria-hidden="true"/>
      <button type="button" data-camera-view="hand" aria-pressed={!table} disabled={moving||locked} onClick={onHand}><Layers size={15}/> Hand</button>
      <button type="button" data-camera-view="table" aria-pressed={table} disabled={moving||locked} onClick={onTable}><CircleDot size={15}/> Table</button>
    </div>
  </div>;
}

export const TableOverview = memo(function TableOverview({snap,id,back,transitioning,select,pending,testTools,actionLabel,tutorial,peekFocus,peekReveal,peekLocked=false,publicAction,deal,final}: {
  final?:Finale;
  deal?: { gathered?:boolean; soundEffect?: Props["soundEffect"] };
  testTools?: Props["testTools"];
  tutorial?: boolean;
  select?: TargetAction; pending: boolean; actionLabel: string;
  peekFocus?: PowerTarget; peekReveal?: {slot:number;card:string}; peekLocked?:boolean;
  publicAction?: import("../lib/engine").TableEvent;
  snap: Snapshot; id: string; back: () => void; transitioning: boolean;
}) {
  const b = snap.board;
  const players = seatedPlayers(b.players, id);
  const { seats, width, height } = overviewLayout(players.length);
  const activity = publicAction ? eventLabel(publicAction,b.players,id,"table") : actionLabel;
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
  const index = select || peekFocus || final?.inspect ? players.findIndex(p => p.id === (peekFocus?.other||focusedId)) : -1;
  const focused = index >= (final?.inspect?0:1) ? players[index] : undefined;
  const busy = transitioning || returning || pending || peekLocked;
  const camera=focused?seatFocusCamera(seats[index]):undefined;
  return <div data-final={final?.phase} className={deal ? "tableOverview dealIntro" : "tableOverview"} data-public-action={publicAction?.kind} onClick={e=>{
    if (focused && !peekLocked && !returning && !transitioning && !(e.target as Element).closest(".handZoom,button")) setReturning(true);
  }}>
    {final ? <div className="finalBar">
      {focused&&<button className="returnFinal" disabled={returning} onClick={()=>setReturning(true)}><ArrowLeft/>Back to table</button>}
      {final.header}
      {!tutorial&&final.phase!=="gather"&&<SetClock snap={snap}/>}
    </div> : deal ? <div className="overviewHeader dealHeading">
      <b>Game {b.game} of {b.settings.games}{!tutorial&&<> <SetClock snap={snap}/></>}</b>
      <button type="button" className="ghost" onClick={back} aria-label="Skip dealing">Skip</button>
    </div> : <div className="overviewHeader">
      <div className="overviewMeta reactionHeaderLeft">{!deal&&!select&&!peekLocked&&!tutorial&&!transitioning&&<ReactionDock fallback={!!focused}/>} {focused ? <button className="ghost overviewFocusBack" disabled={transitioning || returning || peekLocked} onClick={()=>setReturning(true)}><ArrowLeft size={16}/> Back to Table</button> : testTools ? <button className="badge testTools" onClick={() => testTools(true)}>Test tools</button> : tutorial ? "Practice" : "Party " + snap.code}</div>
      <b>{peekLocked ? "Private peek" : select && b.held
        ? <span className="powerBadge">
            <span className={red(b.held) ? "red" : ""}>{face(b.held)}</span>
            Your draw
          </span>
        : <><span>Game {b.game} of {b.settings.games}</span>
            <span className="overviewCount" aria-label={players.length+" players"}><Users aria-hidden="true"/>{players.length}</span>{!tutorial&&<SetClock snap={snap}/>}</>}</b>
      <div className="gameMetaActions" aria-hidden="true">
        {b.host === id && <span className="gameCloseParty overviewExitSpacer" />}
      </div>
    </div>}
    <div className="overviewBoard">
      <div className="seatRing" style={{
        "--seat-height": `min(${height}cqh, ${width / 1.82}cqw)`,
        "--focus-x": (camera?.x??0)+"%", "--focus-y": (camera?.y??0)+"%", "--focus-scale": camera?.scale??1,
      } as CSSProperties}>
        <div className={"tableSeats" + (focused && !returning ? " zoomed" : "")} inert={!!focused}>
          <div className="overviewSurface">
            {deal ? <DealIntro gathered={deal.gathered} count={players.length} firstSeat={players.indexOf(b.players[0])}
              stock={b.stock} game={b.game} soundEffect={deal.soundEffect} done={back} shuffleCard={<Card c="?"/>}>
              <PileStack count={b.stock + 4 * players.length} stock><Card c="?"/></PileStack>
            </DealIntro> : <div className="overviewCenter">
              <b aria-live="polite">{final ? final.phase==="win" ? final.winner : null : b.phase==="results" ? null : select ? "Tap a hand" : b.actor === id ? "Your turn" : <><span>{actor?.name}</span>’s turn</>}</b>
              <div className="overviewPiles">
                <div data-card-anchor="stock"><small>Deck</small><PileStack count={b.stock} stock><StockCard count={b.stock}/></PileStack></div>
                <div data-card-anchor="pile"><small>Main pile</small><PileStack count={b.pileCount ?? (b.top?1:0)}><Card c={b.top}/></PileStack></div>
                {/* A shared, separate draw position never shifts a player's memory slots. */}
                <div className={"overviewDraw"+(b.held?" overviewDrawVisible":"")} data-card-anchor="held" data-back={actor?.back} aria-hidden={!b.held}>
                  <small title={b.actor===id?"Your draw":(actor?.name||"Player")+"’s draw"}>{b.actor===id?"Your draw":(actor?.name||"Player")+"’s draw"}</small>
                  <Card c={b.held}/>
                </div>
              </div>
              <div className="tableActivity" role="status">
                {!final && b.phase!=="results" && b.knocker && <strong>Final turns ({b.finalTurns})</strong>}
                {!final && activity && <span title={activity}>{activity}</span>}
              </div>
            </div>}
          </div>
          {players.map((p, i) => <OverviewSeat key={p.id} p={p} self={p.id === id}
            reactions={!deal&&!focused&&!select&&!peekLocked&&!transitioning&&(!final||final.inspect)&&!tutorial} final={final} result={final?b.outcome.find(q=>q.id===p.id):undefined}
            online={!!p.bot||snap.live.includes(p.id)} active={!deal && !final && p.id === b.actor} knocked={!deal && !final && p.id === b.knocker} featured={!!publicAction&&(p.id===publicAction.actor||p.id===publicAction.target)}
            choose={final ? final.inspect?()=>setFocusedId(p.id):undefined : deal ? undefined : p.id === id ? (!busy ? back : undefined)
              : select && !busy ? () => setFocusedId(p.id) : undefined}
            {...seats[i]} />)}
        </div>
        {focused && (select||final?.inspect) && !peekLocked && !returning && <button type="button" className="handBackdrop" aria-label="Return to table" onClick={()=>setReturning(true)}/>}
        {focused && (select || peekFocus || final?.inspect) && (
          <div ref={zoom} className={"handZoom" + (returning ? " zoomBack" : "")}
            style={{
              "--seat-x": seats[index].x / 16 / .84 + "%",
              "--seat-y": seats[index].y / 10 / .78 + "%",
              "--seat-scale": height / 90,
            } as CSSProperties}>
            {final ? <FinalHand p={focused} score={b.outcome.find(q=>q.id===focused.id)!.score}/> : <PowerHand player={focused} select={select||(()=>{})} disabled={busy} reveal={peekReveal} watching={peekLocked}/>}
          </div>
        )}
      </div>
    </div>
  </div>;
});

// This is the target's own private notification, not the peeker's reveal.
// Keep the recipient in the normal hand view. The notice starts its
// timer only after the camera has finished returning to that hand.
export function ReceivedPeekNotice({peek,done}:{peek:ReceivedPeek;done:()=>void}){
 const finish=useRef(done);finish.current=done;
 useEffect(()=>{
   const timer=setTimeout(()=>finish.current(),RECEIVED_PEEK_MS);
   const hidden=()=>{if(document.hidden)finish.current();};
   document.addEventListener("visibilitychange",hidden);
   return()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",hidden);};
 },[peek.eventId]);
 return <span className="receivedPeekNotice" role="status" aria-label={peek.actorName+" is peeking at your card "+(peek.slot+1)}>{peek.actorName} is peeking at your card.</span>;
}

export function SwapStage({me,rival,target,own,choose,confirm,change,cancel,locked,eventId,done,receiving=false}:{
 me:Seat;rival:Seat;target:number;own:number|undefined;choose:(i:number)=>void;confirm:()=>void;change:()=>void;cancel:()=>void;locked:boolean;eventId?:string;done:()=>void;receiving?:boolean;
}){
 const root=useRef<HTMLDivElement>(null),onDone=useRef(done);
 const [landed,setLanded]=useState(false);
 onDone.current=done;
 useLayoutEffect(()=>{
   if(!eventId)return;
   const el=root.current;
   const a=el?.querySelector<HTMLElement>('[data-swap-side="own"] [data-swap-selected="true"] .card');
   const b=el?.querySelector<HTMLElement>('[data-swap-side="rival"] [data-swap-selected="true"] .card');
   if(document.hidden){onDone.current();return;}
   setLanded(false);
   let finished=false;
   function finish(){
     if(finished)return;finished=true;onDone.current();
   }
   const copies:HTMLElement[]=[],animations:Animation[]=[];
   const bounds=el?.getBoundingClientRect(),scale=bounds&&el?bounds.width/el.offsetWidth:0;
   const ar=a?.getBoundingClientRect(),br=b?.getBoundingClientRect();
   const pause=SWAP_PREVIEW_MS;
   // Keep the highlighted positions and textual summary readable even if
   // the browser cannot animate, or the device requests reduced motion.
   const settle=setTimeout(()=>setLanded(true),SWAP_PREVIEW_MS+SWAP_TRAVEL_MS);
   const timer=setTimeout(finish,SWAP_TOTAL_MS);
   function clearFlights(){
     animations.forEach(x=>x.cancel());copies.forEach(x=>x.remove());
     a?.classList.remove("cardInFlight");b?.classList.remove("cardInFlight");
   }
   const resize=()=>clearFlights();
   const visibility=()=>{if(document.hidden)finish();};
   window.addEventListener("resize",resize);document.addEventListener("visibilitychange",visibility);
   const cleanup=()=>{finished=true;clearTimeout(timer);clearTimeout(settle);window.removeEventListener("resize",resize);document.removeEventListener("visibilitychange",visibility);clearFlights();};
   if(!el||!a||!b||!bounds||!ar?.width||!br?.width||!scale||matchMedia("(prefers-reduced-motion: reduce)").matches||!el.animate)return cleanup;
   for(const [source,from,to,side] of [[a,ar,br,-1],[b,br,ar,1]] as const){
     const clone=source.cloneNode(true) as HTMLElement;
     const back=source.closest<HTMLElement>("[data-back]")?.dataset.back;
     const layer=document.createElement("div");
     layer.className="swapTravel";layer.setAttribute("aria-hidden","true");if(back)layer.dataset.back=back;
     Object.assign(layer.style,{left:(from.left-bounds.left)/scale+"px",top:(from.top-bounds.top)/scale+"px",width:from.width/scale+"px",height:from.height/scale+"px",fontSize:from.width/scale+"px"});
     layer.appendChild(clone);el.appendChild(layer);copies.push(layer);
     source.classList.add("cardInFlight");
     animations.push(layer.animate(swapFrames((to.left+to.width/2-from.left-from.width/2)/scale,(to.top+to.height/2-from.top-from.height/2)/scale,to.width/from.width,to.height/from.height,side),{duration:SWAP_TRAVEL_MS,delay:pause,easing:"cubic-bezier(.42,0,.28,1)",fill:"both"}));
   }
   // The clones stay at their destination through the entire settling
   // interval. A resize restores static cards but does not cut the view short.
   return cleanup;
 },[eventId]);
 function row(p:Seat,side:"own"|"rival",selected:number|undefined){
   const cards=visibleCardSlots(hiddenSlots(p.cards));
   const {columns,size}=slotGrid(cards.length,1.8,.29);
   return <div className="swapRow" data-swap-side={side} data-back={p.back}><div className="swapIdentity"><Avatar p={p} localOnly/><b>{side==="own"?"Your hand":p.name}</b></div><div className="swapSlots" style={{"--swap-card":size*100+"cqh",gridTemplateColumns:`repeat(${columns},1em)`} as CSSProperties}>{cards.map((c,i)=><button type="button" key={i} className="swapSlot" data-swap-selected={selected===i} disabled={receiving||locked||side!=="own"||!c} aria-label={(side==="own"?"Your":p.name+"'s")+" slot "+(i+1)+(c?", hidden card":", empty")} aria-pressed={selected===i} onClick={()=>choose(i)}><Card c={c}/></button>)}</div></div>;
 }
 return <div className="swapStage" data-receiving={receiving} data-committed={!!eventId} data-landed={!!eventId&&landed} ref={root} role="dialog" aria-modal="true" aria-label={"Blind swap with "+rival.name}>
   <div className="swapHeader">{receiving?<b>{rival.name+" is swapping with you"}</b>:<><button type="button" className="ghost" disabled={locked} onClick={change}><ArrowLeft size={17}/> Change target</button><b>{eventId?"Swapping cards…":locked?"Confirming…":"Swap with "+rival.name}</b><button type="button" className="ghost" disabled={locked} onClick={cancel}>Cancel</button></>}</div>
   {row(rival,"rival",target)}{row(me,"own",own)}
   <div className="swapFooter">{eventId&&own!==undefined?<div className="swapConfirmedStatus" role="status"><span className="receivedSwapStatus">{landed?<Check size={18}/>:<Shuffle size={18}/>} {landed?"Swap complete":"Swapping cards…"}</span><small>{swapSlotSummary(own,rival.name,target)}</small></div>:<><button className="btn" data-tutorial-action="power" disabled={locked||own===undefined} onClick={confirm}><Shuffle size={18}/> Discard & swap</button><small>{locked?"Both cards stay hidden":own===undefined?"Choose one of your cards":"Both cards stay hidden"}</small></>}</div>
 </div>;
}

export function Table(props: Props) {
  if(props.tutorial||(!props.reactionClient&&!props.testTools))return <TableBody {...props}/>;
  return <ReactionProvider snap={props.snap} id={props.id} client={props.reactionClient} online={props.reactionOnline!==false} test={!!props.testTools}><TableBody {...props}/></ReactionProvider>;
}
function TableBody(props: Props) {
  const { id, send, pending: serverPending, testTools, turnFeedback, tutorial } = props;
  // The results RPC intentionally omits the wardrobe lookup. Retain only
  // backs from the live game, never its card values, timers or selections.
  const skins = useRef<{game:string; backs:Map<string, Seat["back"]>}>(undefined);
  useLayoutEffect(()=>{
    const current=props.snap.board;
    if(current.phase!=="results")skins.current={game:current.gameId,backs:new Map(current.players.map(p=>[p.id,p.back]))};
  },[props.snap.board]);
  const snap=useMemo(()=>{
    const live=skins.current, {board}=props.snap;
    if(board.phase!=="results"||live?.game!==board.gameId)return props.snap;
    return {...props.snap,board:{...board,players:board.players.map(p=>({...p,back:live.backs.get(p.id)}))}};
  },[props.snap]);
  const b=snap.board;
  const soundRef = useRef(props.soundEffect);
  soundRef.current = props.soundEffect;
  const audioSeen = useRef<{game:string;event?:string;phase:string} | undefined>(undefined);
  const ended=b.phase==="results";
  useEffect(() => {
    const prior=audioSeen.current, events=b.events || [], newest=events.at(-1)?.id;
    audioSeen.current={game:b.gameId,event:newest,phase:b.phase};
    if (document.hidden || !prior || prior.game!==b.gameId) return;
    const kind = prior.event ? freshSound(prior.event,events) : newest ? freshSound("first",events) : undefined;
    if(kind && ["peek","swap","king"].includes(kind)) for(const cue of powerSounds(events.at(-1))) soundRef.current?.(cue);
    if(kind==="knock"){soundRef.current?.("knock");if(b.knocker&&b.phase!=="results")soundRef.current?.("finalRound");}
    if (b.phase==="results" && prior.phase!=="results") {

      return;
    }
    if (b.phase==="memory" && prior.phase==="memory") {
      // Private reveals are already authorized in the local snapshot.
      return;
    }
    if(kind && !["match","miss","discard","replace","peek","swap","king","knock"].includes(kind)) soundRef.current?.(kind);
  },[b.gameId,b.phase,b.events?.at(-1)?.id,id]);
  const [dealGame,setDealGame]=useState("");
  const dealtGame=useRef("");
  const previousResult=useRef<Snapshot|undefined>(undefined);
  const [gather,setGather]=useState<Snapshot>();
  const gatheredGame=useRef("");
  useLayoutEffect(()=>{
    if(ended)previousResult.current=snap;
    else if(b.phase==="lobby"||b.phase==="closed")previousResult.current=undefined;
  },[snap,ended]);
  const [own, setOwn] = useState<number[]>([]),
    [target, setTarget] = useState<PowerTarget>(),
    [using, setUsing] = useState(false);
  const [peekIntent,setPeekIntent]=useState<PeekIntent>();
  const [swapIntent,setSwapIntent]=useState<SwapIntent>();
  const [powerSending,setPowerSending]=useState(false);
  const powerLock=useRef(false);
  const [now, setNow] = useState(() => snap.now + Date.now() - snap.received);
  usePrivateFlipSound(b, id, now, props.soundEffect);
  useMemoryAudio(b,id,now,props.soundEffect);
  const me = b.players.find((p) => p.id === id)!,
    mine = b.actor === id,
    remember = b.phase === "memory",
    held = b.phase === "held" && mine,
    draw = b.phase === "draw" && mine;
  const directMatch=draw && !!b.top && b.last?.kind!=="king";
  const pileReplacement=held&&!b.fromStock;
  useLayoutEffect(()=>{
    const repeat=previousResult.current?.board.game===b.game-1 && previousResult.current.room===snap.room;
    const quick=repeat && testTools && b.phase==="draw";
    if((!remember&&!quick)||(!quick&&me.chosen)||b.memoryStart||!b.gameId||tutorial)return;
    const landscape=matchMedia("(orientation: landscape)");
    const play=()=>{
      if(!landscape.matches||dealtGame.current===b.gameId)return;
      const key="iti.dealt."+b.gameId;
      dealtGame.current=b.gameId;
      try{if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,"1");}catch{}
      // A late arrival should go straight to their hand. Practice bots
      // select their cards before the tester even sees the table.
      if(document.hidden || (!repeat && !testTools && b.players.some(p=>p.chosen)))return;
      if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
        if(repeat){setGather(previousResult.current);gatheredGame.current=b.gameId;}
        setDealGame(b.gameId);
      }
      previousResult.current=undefined;
    };
    play();
    landscape.addEventListener("change",play);
    return()=>landscape.removeEventListener("change",play);
  },[b.gameId,remember,me.chosen,b.memoryStart]);
  const dealing=((remember&&!me.chosen&&!b.memoryStart)||!!testTools&&b.phase==="draw") && dealGame===b.gameId;
  const gathering=dealing && gather?.board.game===b.game-1;
  // A discarded King grants another draw without incrementing turns.
  const knockRounds = Math.max(0, b.settings.minimum - Math.min(...b.players.map(p=>p.turns)));
  const guideDraw = draw && !own.length && me.turns === 0 && b.last?.kind !== "king" && !!b.stock && !serverPending;
  const v = held && b.held ? rank(b.held) : "",
    powerName = b.fromStock ? power[v] : undefined;
  const actor = b.players.find((q) => q.id === b.actor);
  const cue = dealing ? undefined : turnCueKey(b, id);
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
  const powerDraw = rivalPowerDraw(b, id);
  const peekingInPlace=sameEight(b,id,peekIntent);
  const peekLocked=!!peekIntent&&peekIntent.gameId===b.gameId&&(powerSending||serverPending||peekingInPlace);
  const peekReveal=privateEight(b,id,peekIntent,Math.max(now,snap.now+Date.now()-snap.received));
  const activeSwap=swapIntent?.gameId===b.gameId?swapIntent:undefined;
  const swapEvent=acknowledgedSwap(b,id,activeSwap);
  const swapTarget=activeSwap||((held&&v==="J"&&using)?target:undefined);
  const swapRival=swapTarget?b.players.find(p=>p.id===swapTarget.other):undefined;
  const overviewAllowed = b.phase === "draw" || b.phase === "held" || (b.phase === "peek" && !mine) || peekingInPlace || b.phase==="results";
  const camera = useTableCamera(overviewAllowed, b.gameId, powerDraw||(peekingInPlace?peekIntent?.drawKey:undefined),ended);
  const showSwap=!!swapRival&&!!swapTarget&&camera.view==="hand";
  const motion = useTableMotion(b,id,camera.scene,camera.view,!dealing,peekingInPlace?b.last?.id:swapEvent?.id,true,props.soundEffect);
  const finale=useFinale(b,id,motion.busy||!!activeSwap,camera,props.soundEffect,props.onResults);
  const reviewing=ended && finale.phase==="review";
  useLayoutEffect(()=>{if(motion.wantsTable&&camera.view==="hand"&&!peekLocked&&!activeSwap&&!showSwap&&!document.hidden){camera.open();}},[motion.wantsTable,camera.view,peekLocked,activeSwap,showSwap]);
  const receivedSwap=motion.receivedSwap;
  const receivedPeek=motion.receivedPeek;
  const highlightingPeek=!!receivedPeek&&camera.view==="hand";
  useLayoutEffect(()=>{
    if(receivedPeek&&camera.view==="table"){camera.cancelAuto();camera.back();}
  },[receivedPeek,camera.view,camera.back]);
  const pending = serverPending || motion.busy || powerSending;
  const visualBusy=dealing||motion.busy||camera.view==="opening"||camera.view==="closing"||!!activeSwap;
  useEffect(()=>{
    if(peekIntent&&(peekIntent.gameId!==b.gameId||(!powerSending&&!serverPending&&!peekingInPlace)))setPeekIntent(undefined);
    if(swapIntent&&(swapIntent.gameId!==b.gameId||(!powerSending&&!serverPending&&!swapEvent)))setSwapIntent(undefined);
  },[peekIntent,swapIntent,b.gameId,powerSending,serverPending,peekingInPlace,swapEvent]);
  useLayoutEffect(()=>{props.onVisualBusy?.(visualBusy);},[visualBusy,props.onVisualBusy]);
  // One automatic camera choice per turn. Manual camera selection stays
  // available until the next actor changes. Finish the current card flight
  // before zooming so the last action remains visible to every player.
  const autoCameraKey=overviewAllowed && !ended && !dealing ? b.gameId+":"+b.actor : "";
  const autoCameraSeen=useRef("");
  useEffect(()=>{
    if(!autoCameraKey){autoCameraSeen.current="";return;}
    if(pending||peekLocked||activeSwap||showSwap||autoCameraSeen.current===autoCameraKey||camera.view==="opening"||camera.view==="closing")return;
    const frame=requestAnimationFrame(()=>{
      autoCameraSeen.current=autoCameraKey;
      if(mine&&camera.view==="table")camera.back();
      else if(!mine&&camera.view==="hand"){motion.capture();camera.open();}
    });
    return()=>cancelAnimationFrame(frame);
  },[autoCameraKey,mine,pending,camera.view,peekLocked,activeSwap,showSwap]);
  const motionRivals = [...new Set([b.last?.actor,b.last?.target,b.actor].filter((p):p is string=>!!p&&p!==id))].slice(0,2).map(p=>b.players.find(q=>q.id===p)).filter((p):p is Seat=>!!p);
  const event = b.last?.kind==="draw"&&publicTableAction(b.last)?b.last:[...(b.events || [])].reverse().find(e => e.kind !== "draw") || b.last;
  // A previous power notice must not carry over to a new, undecided draw.
  const actionLabel = motion.publicAction?eventLabel(motion.publicAction,b.players,id):!motion.busy && event && !(event.powerRank && b.phase === "held")
    ? eventLabel(event, b.players, id, camera.visible ? "table" : "hand") : "";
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
  const playing = b.phase!=="lobby";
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
  if (b.phase === "lobby") return <PartyLobby key={snap.room + JSON.stringify(b.settings)} {...props} />;
  const controls={b,id,send,pending,test:!!testTools,inspect:finale.setInspect};
  const final:Finale|undefined=ended&&!motion.busy&&!activeSwap ? {
    phase:finale.phase,inspect:finale.inspect,winner:winners(b,id),
    header:reviewing ? <>
      <ReactionDock fallback/>
      <button onClick={()=>finale.setInspect(false)}>Game results</button>
      {b.game<b.settings.games&&<ReadyControl {...controls}/>}
    </>:<button className="skipFinal" onClick={()=>{camera.settle();finale.skip();}}>Skip</button>
  }:undefined;
  const countdown = (t: number) => Math.max(0, Math.ceil((t - now) / 1000));
  const synchronizedMemory = remember && b.memoryStart !== undefined;
  const readyCount = b.players.filter(p=>p.chosen).length;
  const startingMemory = synchronizedMemory && !!b.memoryStart && now < b.memoryStart;
  const memorizingNow = remember && me.chosen && !!me.until && now < me.until &&
    (!synchronizedMemory || (!!b.memoryStart && now >= b.memoryStart));
  const chooseSelf =
    (remember && !me.chosen) || directMatch || (held && (!using || v !== "8"));
  function select(i: number) {
    if (own.includes(i)) { soundRef.current?.("deselect"); setOwn(own.filter((x) => x !== i)); }
    else if (using || pileReplacement) { soundRef.current?.("select"); setOwn([i]); }
    else if (!remember || own.length < 2) { soundRef.current?.("select"); setOwn([...own, i]); }
  }
  function hand(p: Seat) {
    const self = p.id === id,
      can = self && chooseSelf;
    const action = b.last;
    const cards=visibleCardSlots(p.cards);
    const pageSize = self && cards.length > 4 ? 6 : 4;
    return (
      <div data-back={p.back} className={"hand pagedHand" + (self && cards.length > 4 ? " wideHand" : "")}>
        <Paged label="Card slots" perPage={pageSize} focusIndex={self&&receivedPeek?receivedPeek.slot:b.phase === "peek" && mine ? p.cards.findIndex(c => !!c && c !== "?") : undefined} items={cards.map((c, i) => {
          const count = Math.min(pageSize, cards.length - Math.floor(i / pageSize) * pageSize);
          const offset = count > 1 ? (i % pageSize) / (count - 1) * 2 - 1 : 0;
          const chosen = ended ? false : self
            ? (can && own.includes(i)) || (synchronizedMemory && me.chosen && !memorizingNow && !me.until && !!b.memorySelected?.includes(i))
            : target?.other === p.id && target.slot === i;
          const isPeeked=!!c&&self&&highlightingPeek&&receivedPeek?.slot===i;
          const shown = ended || self&&receivedPeek ? c&&"?" : synchronizedMemory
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
              data-received-peek={isPeeked?"true":undefined}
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
                (!shown ? "empty" : shown === "?" ? "hidden" : face(shown)) +
                (isPeeked ? ", being peeked at" : "")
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
  const revealedRival = !receivedPeek && !peekingInPlace && b.phase === "peek" && mine && now < b.deadline ? rivals.find(p => p.cards.some(c => c && c !== "?")) : undefined;
  async function commitPower(move:Play){
    if(powerLock.current)return;
    powerLock.current=true;setPowerSending(true);
    try{await send(move);}finally{powerLock.current=false;setPowerSending(false);}
  }
  function chooseTarget(next: PowerTarget) {
    if (!powerDraw || pending || powerLock.current) return;
    soundRef.current?.("select");
    if(v==="8"){
      setPeekIntent({...next,gameId:b.gameId,drawKey:powerDraw});
      void commitPower({kind:"power",...next});
      return;
    }
    setOwn([]);
    setTarget(next);
    setUsing(true);
    camera.back();
  }
  function confirmSwap(){
    if(pending||powerLock.current||!held||v!=="J"||!target||own.length!==1)return;
    setSwapIntent({...target,own:own[0],gameId:b.gameId,after:b.events?.at(-1)?.id||b.last?.id});
    void commitPower({kind:"power",slots:own,...target});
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
    if (draw) return directMatch ? own.length ? "Match the main pile" : "Draw or match" : guideDraw ? "Tap the deck to draw" : "Draw a card";
    if (!held) return b.phase === "held" ? "Choosing a move…" : "Waiting for their move";
    if (pileReplacement) return "Choose one card to replace";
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
      <div className="matchScene" ref={camera.scene} data-ended={ended||undefined} data-view={reviewing?"table":dealing ? "dealing" : camera.view}>
      <section inert={ended || camera.visible || dealing || showSwap || !!receivedSwap} onClickCapture={e => {
        if (!(e.target as Element).closest(".reactionDock") && (e.target as Element).closest("button:enabled, summary")) {motion.capture();camera.cancelAuto();}
      }} className={"game fanGame " + (remember ? "memorizing" : "") + (mine ? " myTurn" : "") + (held ? " hasHeldControls" : "") + (held && powerName && !using ? " hasPowerControls" : "") + (held && using ? " confirmingPower" : "")}>
        <div className="row between">
          <div className="reactionHeaderLeft">{!remember&&!using&&!showSwap&&!receivedSwap&&!receivedPeek&&b.phase!=="peek"&&!tutorial&&<ReactionDock fallback/>}<b>
            {testTools && b.knocker ? "Final turns · " + b.finalTurns : `Game ${b.game} / ${b.settings.games}`}
          </b></div>
          {testTools ? <button className="badge testTools" onClick={() => testTools(false)}>Test tools</button> : <span className="badge">
            {b.knocker ? "Final turns · " + b.finalTurns : tutorial ? "Practice" : "Party " + snap.code}
          </span>}
          <div className="gameMetaActions">
           {!tutorial&&<SetClock snap={snap}/>}
           {b.host === id && (
            <button className="ghost gameCloseParty" aria-label={tutorial ? "Skip tutorial" : testTools ? "Exit test" : "Close party"} title={tutorial ? "Skip tutorial" : testTools ? "Exit test" : "Close party"} disabled={pending} onClick={() => (tutorial || testTools || confirm("End this unfinished game and close the party for everyone?")) && send({ kind: "close" })}>
              <LogOut size={18} />
            </button>
          )}
          </div>
        </div>
        {/* Retain the motion fallback anchor without a visible stats panel. */}
        <div className="handStats handMotionAnchor" data-card-anchor={"player:"+id} aria-hidden="true" />
        <div className={"turnPanel" + (cue && turnPulse === cue ? " turnArrival" : "")} aria-live="polite">
          <h2 className={mine && !remember ? "turnMine" : ""}>
            {remember ? startingMemory ? String(countdown(b.memoryStart!)) : memorizingNow ? "Memorize" : "Ready up" : mine ? "Your turn" : (actor?.name || "Player") + "’s turn"}
          </h2>
          <p>{turnInstruction()}</p>
          {!remember && <div className="actionSpace">{highlightingPeek&&receivedPeek?<ReceivedPeekNotice key={receivedPeek.eventId} peek={receivedPeek} done={motion.finishReceivedPeek}/>:actionLabel && <div key={event?.id || actionLabel} className={"actionNotice " + (event?.kind === "miss" ? "actionMiss" : event?.kind === "match" ? "actionMatch" : "")}>{actionLabel}</div>}</div>}
        </div>
        {!remember && motionRivals.length>0 && <div className="motionRivals" aria-hidden="true">{motionRivals.map(p=><div className="motionRival rivalMotionAnchor" data-back={p.back} key={p.id} data-card-anchor={"player:"+p.id}/>)}</div>}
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
          {hand(receivedPeek?.player??me)}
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
          {directMatch && own.length>0 && (
            <button className="btn light" disabled={pending} data-tutorial-action="match" onClick={()=>send({kind:"match",slots:own})}>
              <Layers/> Match {own.length}
            </button>
          )}
          {draw && !b.knocker && b.last?.kind !== "king" && !(directMatch && own.length) && (
            <button
              className="btn"
              disabled={pending || !b.canKnock}
              data-tutorial-action="knock" onClick={() => send({ kind: "knock" })}
            >
              <Hand />
              {b.canKnock ? "Knock" : `Knock in ${knockRounds} ${knockRounds===1?"round":"rounds"}`}
            </button>
          )}
          {held &&
            (!using ? (
              <>
                {!pileReplacement&&<>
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
                </>}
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
      </section>
      {receivedSwap&&<SwapStage key={"received:"+receivedSwap.eventId} me={receivedSwap.me} rival={receivedSwap.rival} target={receivedSwap.target} own={receivedSwap.own} choose={()=>{}} confirm={()=>{}} change={()=>{}} cancel={()=>{}} locked eventId={receivedSwap.eventId} done={motion.finishReceivedSwap} receiving/>}
      {!receivedSwap&&!receivedPeek&&showSwap&&swapRival&&swapTarget&&<SwapStage me={me} rival={swapRival} target={swapTarget.slot} own={activeSwap?.own??own[0]} choose={i=>{if(own[0]!==i){soundRef.current?.("select");setOwn([i]);}}} confirm={confirmSwap} change={()=>{setOwn([]);camera.open();}} cancel={()=>{setOwn([]);setUsing(false);setTarget(undefined);}} locked={!!activeSwap||pending} eventId={swapEvent?.id} done={()=>setSwapIntent(undefined)}/>}
      {gathering && <Gather done={()=>setGather(undefined)}>
        <TableOverview snap={gather} id={id} back={()=>{}} pending={false} transitioning={false} actionLabel=""
          final={{phase:"gather",inspect:false,winner:"",header:null}}/>
      </Gather>}
      {dealing && !gathering && <TableOverview key={b.gameId} snap={snap} id={id} back={()=>setDealGame("")}
        pending={false} transitioning={false} actionLabel="" tutorial={tutorial} deal={{soundEffect:props.soundEffect,gathered:gatheredGame.current===b.gameId}}/>}
      {reviewing && <div className="rankView" hidden={finale.inspect}><Results key={b.gameId} {...controls} setTime={!tutorial&&<SetClock snap={snap} label average={b.game===b.settings.games}/>}/></div>}
      {(reviewing ? finale.inspect : camera.visible) && !receivedSwap && <TableOverview final={final} snap={snap} id={id} back={camera.back} transitioning={camera.view !== "table"}
        pending={pending} actionLabel={actionLabel} testTools={testTools} tutorial={tutorial} select={camera.targeting ? chooseTarget : undefined} peekFocus={peekLocked?peekIntent:undefined} peekReveal={peekReveal} peekLocked={peekLocked} publicAction={motion.publicAction}/>}
      {overviewAllowed && !ended && !dealing && !showSwap && !receivedSwap && <CameraSwitch view={camera.view} host={b.host===id} locked={pending||peekLocked||!!activeSwap}
        standings={!tutorial && b.phase !== "results" && <StandingsButton key={b.gameId+":"+b.actor} players={b.players}
          game={b.game} games={b.settings.games} id={id}
          disabled={pending || !!receivedPeek || !!powerDraw || peekLocked || camera.view==="opening" || camera.view==="closing"}/>}
        onHand={()=>{if(pending)return;camera.cancelAuto();if(camera.view==="table")camera.back();}}
        onTable={()=>{if(!pending&&camera.view==="hand"){motion.capture();camera.open();}}}/>}
      </div>
    </>
  );
}
