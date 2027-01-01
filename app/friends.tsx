"use client";
import {useState} from "react";
import {UserPlus,RefreshCw,Check,X,Send,Users} from "lucide-react";
import {Paged} from "./viewport";
import type {Social} from "../lib/social";
export function Friends({social,pending,lobby,inRoom,action,viewProfile}:{social:Social;pending:boolean;lobby:boolean;inRoom:boolean;action:(move:{kind:string;[key:string]:unknown})=>Promise<void>;viewProfile:(handle:string)=>void}) {
 const [handle,setHandle]=useState("");
 const [section,setSection]=useState<"friends"|"requests"|"invites">("friends");
 const friends=social.friends.filter(f=>f.status==="friend"), requests=social.friends.filter(f=>f.status!=="friend");
 return <div className="friendsPanel">
  <form className="friendSearch" onSubmit={e=>{e.preventDefault();const h=handle.trim().toLowerCase().replace(/^@/,"");if(h)void action({kind:"social",op:"request",handle:h});}}>
   <input aria-label="Friend username" placeholder="Friend username" value={handle} onChange={e=>setHandle(e.target.value)} required maxLength={21} autoCapitalize="none" autoCorrect="off"/>
   <button className="btn" disabled={pending} aria-label="Send friend request"><UserPlus size={18}/> Add</button>
   <button type="button" className="round" disabled={pending} aria-label="Refresh friends" onClick={()=>void action({kind:"social",op:"list"})}><RefreshCw/></button>
  </form>
  <div className="friendTabs">{([["friends","Friends",friends.length],["requests","Requests",requests.length],["invites","Invites",social.invites.length]] as const).map(([k,label,n])=><button key={k} aria-pressed={section===k} onClick={()=>setSection(k)}>{label} · {n}</button>)}</div>
  {section==="friends" && (friends.length?<Paged label="Friends" perPage={3} items={friends.map(f=><div className="friendLine" key={f.id}><span className="avatar">{f.name.slice(0,2).toUpperCase()}</span><div><button className="profileLink" onClick={()=>viewProfile(f.handle)}>{f.name}</button><small>@{f.handle} · {f.activity}</small></div>{lobby&&<button className="ghost" disabled={pending||f.activity==="in party"} onClick={()=>void action({kind:"social",op:"invite",handle:f.handle})}><Send size={15}/> Invite</button>}<button className="round" aria-label={"Remove "+f.name} disabled={pending} onClick={()=>{if(confirm("Remove "+f.name+" from friends?"))void action({kind:"social",op:"remove",handle:f.handle});}}><X size={15}/></button></div>)}/>:<p><Users size={20}/> Add your friends by username to invite them.</p>)}
  {section==="requests" && (requests.length?<Paged label="Requests" perPage={3} items={requests.map(f=><div className="friendLine" key={f.id}><div><b>{f.name}</b><small>@{f.handle} · {f.status==="incoming"?"Wants to be friends":"Request sent"}</small></div>{f.status==="incoming"&&<button className="btn" disabled={pending} onClick={()=>void action({kind:"social",op:"accept",handle:f.handle})}><Check size={15}/> Accept</button>}<button className="round" disabled={pending} aria-label="Decline or cancel request" onClick={()=>void action({kind:"social",op:"remove",handle:f.handle})}><X/></button></div>)}/>:<p>No pending friend requests.</p>)}
  {section==="invites" && (social.invites.length?<Paged label="Invitations" perPage={3} items={social.invites.map(i=><div className="friendLine" key={i.room}><div><b>{i.name}</b><small>Invited you to their party</small></div><button className="btn" disabled={pending||inRoom} onClick={()=>void action({kind:"join",code:i.code,invitedRoom:i.room})}>Join</button><button className="round" disabled={pending} aria-label="Dismiss invite" onClick={()=>void action({kind:"social",op:"dismiss",room:i.room})}><X/></button></div>)}/>:<p>No party invitations yet.</p>)}
  <small>{lobby?"Invite friends directly from this lobby.":"Open or refresh Friends to check new requests and invitations."} Activity reflects recent app or table activity.</small>
 </div>;
}
