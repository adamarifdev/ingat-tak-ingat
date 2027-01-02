"use client";
import {createContext,useContext,useEffect,useMemo,useRef,useState,useSyncExternalStore,type ReactNode,type CSSProperties} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
import {Smile,MessageCircleOff,MessageCircle,FlaskConical} from "lucide-react";
import type {Snapshot} from "./page";
import {Avatar} from "./avatar";
import {eligibleReactionPhase,reactionTopic,reactions,ReactionStore,REACTION_COOLDOWN,validReaction,type ReactionId} from "../lib/reactions";

type Player=Snapshot["board"]["players"][number];
type Ctx={store:ReactionStore;self:string;players:Player[];game:string;visible:boolean;canSend:boolean;test:boolean;send:(k:ReactionId)=>void;simulate:(k:ReactionId)=>void;toggleMute:()=>void};
const Context=createContext<Ctx|null>(null);
const empty:ReturnType<ReactionStore["snapshot"]>=[];
const noSub=()=>()=>{};
const emptySnapshot=()=>empty;
const mutedSnapshot=()=>false;
export function ReactionProvider({snap,id,client,online,test,children}:{snap:Snapshot;id:string;client?:SupabaseClient;online:boolean;test:boolean;children:ReactNode}){
 const game=snap.board.gameId,room=snap.room,eligible=eligibleReactionPhase(snap.board.phase),visible=eligible&&snap.board.phase!=="peek";
 const store=useMemo(()=>new ReactionStore(id),[room,game,id]);
 const [joined,setJoined]=useState("");
 const [until,setUntil]=useState(0);
 const cooldown=useRef(0),latest=useRef(snap);
 latest.current=snap;
 const topic=reactionTopic(room,game);
 useEffect(()=>{
   try{store.setMute(localStorage.getItem("iti-reactions-muted")==="yes");}catch{}
   const hidden=()=>{if(document.hidden||!navigator.onLine)store.clear();};
   window.addEventListener("offline",hidden);
   document.addEventListener("visibilitychange",hidden);
   return()=>{window.removeEventListener("offline",hidden);document.removeEventListener("visibilitychange",hidden);store.dispose();};
 },[store]);
 useEffect(()=>{
  if(!eligible||!client||test)return;
  let active=true;
  const channel=client.channel(topic,{config:{private:true}})
    .on("broadcast",{event:"reaction"},({payload})=>{
      if(!active||document.hidden||!navigator.onLine)return;
      const current=latest.current;
      const humans=new Set(current.board.players.filter(p=>!p.bot).map(p=>p.id));
      const serverNow=current.now+Date.now()-current.received;
      if(eligibleReactionPhase(current.board.phase)&&validReaction(payload,game,humans,serverNow)&&payload.u!==id)store.receive(payload,Date.now(),Math.max(0,serverNow-payload.t));
    }).subscribe(status=>{
      if(!active)return;
      if(status!=="SUBSCRIBED")store.clear();
      setJoined(status==="SUBSCRIBED"?topic:"");
    });
  return()=>{active=false;void client.removeChannel(channel);};
 },[client,test,eligible,topic,game,id,store]);
 useEffect(()=>{if(!eligible||!online)store.clear();},[eligible,online,store]);
 useEffect(()=>{
   if(!until)return;
   const timer=setTimeout(()=>setUntil(0),Math.max(0,until-Date.now()));
   return()=>clearTimeout(timer);
 },[until]);
 const canSend=visible&&(test||!!client&&online&&joined===topic)&&!until;
 const send=(k:ReactionId)=>{
   const now=Date.now();
   if(!canSend||document.hidden||now<cooldown.current)return;
   cooldown.current=now+REACTION_COOLDOWN;setUntil(cooldown.current);
   const event={i:crypto.randomUUID(),g:game,u:id,k,t:now};
   store.receive(event,now);
   if(test||!client)return;
   // Intentionally independent of gameplay request queue, timeout and recovery.
   void (async()=>{
     try{
       const token=(await client.auth.getSession()).data.session?.access_token;
       if(!token||latest.current.board.gameId!==game||document.hidden||!navigator.onLine)return;
       await fetch("/api/reaction",{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({room,game,kind:k,id:event.i}),signal:AbortSignal.timeout(5000)});
     }catch{/* Reactions are best-effort and are never retried. */}
   })();
 };
 const simulate=(k:ReactionId)=>{
   if(!test)return;
   const now=Date.now();
   for(const p of latest.current.board.players.filter(p=>p.id!==id).slice(0,3))
     store.receive({i:crypto.randomUUID(),g:game,u:p.id,k,t:now});
 };
 const toggleMute=()=>{const v=!store.isMuted();store.setMute(v);try{localStorage.setItem("iti-reactions-muted",v?"yes":"no");}catch{}};
 return <Context.Provider value={{store,self:id,players:snap.board.players,game,visible,canSend,test,send,simulate,toggleMute}}>{children}</Context.Provider>;
}
function useEvents(c:Ctx|null){return useSyncExternalStore(c?.store.subscribe??noSub,c?.store.snapshot??emptySnapshot,emptySnapshot);}
function Emoji({kind}:{kind:ReactionId}){const item=reactions.find(r=>r.id===kind)!;return <span role="img" aria-label={item.label}>{item.emoji}</span>;}
export function SeatReaction({id}:{id:string}){
 const c=useContext(Context);
 const event=useSyncExternalStore(c?.store.subscribe??noSub,()=>c?.store.forSeat(id),()=>undefined);
 if(!event||!c?.visible)return null;
 return <span className="seatReaction" key={event.i} style={{"--reaction-age":Math.max(0,Date.now()-event.t)+"ms"} as CSSProperties}><Emoji kind={event.k}/></span>;
}
export function ReactionDock({fallback=false}:{fallback?:boolean}){
 const c=useContext(Context),[open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null);
 const events=useEvents(c);
 const muted=useSyncExternalStore(c?.store.subscribe??noSub,c?.store.isMuted??mutedSnapshot,mutedSnapshot);
 useEffect(()=>{setOpen(false);},[c?.game]);
 useEffect(()=>{
   if(!open)return;
   const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};
   const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpen(false);};
   const hide=()=>{if(document.hidden)setOpen(false);};
   document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);document.addEventListener("visibilitychange",hide);
   return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);document.removeEventListener("visibilitychange",hide);};
 },[open]);
 if(!c?.visible)return null;
 return <div className="reactionDock" ref={root} onClick={e=>e.stopPropagation()}>
   <button type="button" className="reactionToggle" aria-label="Reactions" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Smile aria-hidden="true"/></button>
   {open&&<div className="reactionTray" role="group" aria-label="Choose a reaction">
     {reactions.map(r=><button type="button" key={r.id} aria-label={r.label} disabled={!c.canSend} onClick={()=>{c.send(r.id);setOpen(false);}}><Emoji kind={r.id}/></button>)}
     <button type="button" className="reactionMute" aria-label={muted?"Unmute reactions":"Mute reactions"} aria-pressed={muted} onClick={c.toggleMute}>{muted?<MessageCircleOff/>:<MessageCircle/>}</button>
     {c.test&&<button type="button" aria-label="Simulate incoming reactions" onClick={()=>{c.simulate("l");setOpen(false);}}><FlaskConical/></button>}
   </div>}
   {fallback&&events.length>0&&<div className="reactionFallback" aria-live="polite">
     {events.slice(-4).map(e=>{const p=c.players.find(p=>p.id===e.u);return p&&<span className="reactionChip" key={e.i} style={{"--reaction-age":Math.max(0,Date.now()-e.t)+"ms"} as CSSProperties}><Avatar p={p} localOnly/><b>{p.id===c.self?"You":p.name}</b><Emoji kind={e.k}/></span>;})}
   </div>}
 </div>;
}
