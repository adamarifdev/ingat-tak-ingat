export const reactions=[{id:"l",emoji:"😂",label:"Laugh"},{id:"c",emoji:"😭",label:"Cry"},{id:"w",emoji:"😮",label:"Shocked"},{id:"n",emoji:"👍",label:"Nice"},{id:"a",emoji:"👏",label:"Clap"}] as const;
export type ReactionId=typeof reactions[number]["id"];
export type Reaction={i:string;g:string;u:string;k:ReactionId;t:number};
export const REACTION_COOLDOWN=2500, REACTION_LIFE=2000;
export const reactionTopic=(room:string,game:string)=>"iti-react:"+room+":"+game;
export const eligibleReactionPhase=(p:string)=>["draw","held","peek","results"].includes(p);
export const isReactionId=(id:unknown):id is ReactionId=>reactions.some(r=>r.id===id);
export const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function validReaction(v:unknown,game:string,players:ReadonlySet<string>,now:number):v is Reaction{
 if(!v||typeof v!=="object")return false;
 const x=v as Partial<Reaction>;
 return Object.keys(x).length===5&&uuid(x.i)&&x.g===game&&typeof x.u==="string"&&players.has(x.u)&&isReactionId(x.k)&&typeof x.t==="number"&&Number.isSafeInteger(x.t)&&x.t<=now+1000&&x.t>now-REACTION_LIFE;
}
export function validReactionRequest(v:unknown):v is {room:string;game:string;kind:ReactionId;id:string}{
 if(!v||typeof v!=="object")return false;
 const x=v as Record<string,unknown>;
 return Object.keys(x).length===4&&uuid(x.room)&&uuid(x.game)&&isReactionId(x.kind)&&uuid(x.id);
}
// One bounded event per sender. Timestamps/IDs reject old, duplicate broadcasts.
export class ReactionStore{
 private events:Reaction[]=[];
 private latest=new Map<string,Reaction>();
 private listeners=new Set<()=>void>();
 private timer:ReturnType<typeof setTimeout>|undefined;
 private muted=false;
 constructor(readonly self:string){}
 subscribe=(f:()=>void)=>{this.listeners.add(f);return()=>{this.listeners.delete(f);};};
 snapshot=()=>this.events;
 forSeat=(id:string)=>this.events.find(e=>e.u===id);
 isMuted=()=>this.muted;
 private publish(events:Reaction[]){this.events=events;for(const f of this.listeners)f();}
 receive(e:Reaction,now=Date.now(),age=0){
  if(age>=REACTION_LIFE)return false;
  if(this.muted&&e.u!==this.self)return false;
  const prior=this.latest.get(e.u);
  if(prior&&(prior.i===e.i||prior.t>=e.t))return false;
  this.latest.set(e.u,e);
  // Local display timestamps use local monotonic wall-clock time; server
  // timestamps remain in latest for ordering.
  this.publish([...this.events.filter(x=>x.u!==e.u&&x.t+REACTION_LIFE>now),{...e,t:now-Math.max(0,age)}]);
  this.schedule(now);return true;
 }
 private schedule(now=Date.now()){
  clearTimeout(this.timer);
  if(!this.events.length)return;
  const next=Math.min(...this.events.map(x=>x.t+REACTION_LIFE));
  this.timer=setTimeout(()=>{const now=Date.now();this.publish(this.events.filter(x=>x.t+REACTION_LIFE>now));this.schedule(now);},Math.max(1,next-now));
 }
 setMute(value:boolean){this.muted=value;this.publish(value?this.events.filter(x=>x.u===this.self):[...this.events]);}
 clear(){clearTimeout(this.timer);this.publish([]);}
 dispose(){this.clear();this.latest.clear();}
}
