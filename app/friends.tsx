"use client";
import {useState} from "react";
import {UserPlus,RefreshCw,Check,X,Send,Users,UserMinus,Inbox,Mail,AtSign} from "lucide-react";
import {Paged} from "./viewport";
import {Avatar} from "./avatar";
import {lastOnlineLabel,type Social,type Friend} from "../lib/social";
import {timePlayed} from "../lib/activity";

type Props={social:Social;pending:boolean;lobby:boolean;inRoom:boolean;action:(move:{kind:string;[key:string]:unknown})=>Promise<void>;viewProfile:(handle:string)=>void};
const presence=(f:Friend):Friend["activity"]=>f.activity==="in party"?"in party":f.online?"recently active":"away";
function FriendAvatar({name,avatar,activity}:{name:string;avatar?:string;activity?:Friend["activity"]}){
 return <span className="friendAvatarWrap"><Avatar p={{name,avatar:avatar||""}} className="friendAvatar"/>{activity&&<span className="friendPresence" data-activity={activity} aria-hidden="true"/>}</span>;
}
function EmptyFriends({section}:{section:"friends"|"requests"|"invites"}){
 const Icon=section==="friends"?Users:section==="requests"?Inbox:Mail;
 return <div className="friendEmpty"><Icon size={25} aria-hidden="true"/><b>{section==="friends"?"No friends yet":section==="requests"?"No pending requests":"No invitations"}</b>{section==="friends"&&<span>Add a friend by username.</span>}</div>;
}
export function Friends({social,pending,lobby,inRoom,action,viewProfile}:Props) {
 const [handle,setHandle]=useState("");
 const [section,setSection]=useState<"friends"|"requests"|"invites">("friends");
 const friends=social.friends.filter(f=>f.status==="friend"), requests=social.friends.filter(f=>f.status!=="friend").sort((a,b)=>Number(b.status==="incoming")-Number(a.status==="incoming"));
 const normalized=handle.trim().toLowerCase().replace(/^@/,"");
 const items=section==="friends"?friends.map(f=><div className="friendLine" key={f.id}>
  <button type="button" className="friendIdentity" onClick={()=>viewProfile(f.handle)} aria-label={"View profile of "+f.name}>
   <FriendAvatar name={f.name} avatar={f.avatar} activity={presence(f)}/>
   <span className="friendDetails"><b>{f.name}</b><small>@{f.handle}</small><span className="friendStatus" data-activity={presence(f)}>{f.online?(f.playing?"Playing · ":"Online · ")+timePlayed(f.sessionSeconds??0):f.activity==="in party"?"In party":lastOnlineLabel(f.lastOnlineAt)}</span></span>
  </button>
  <div className="friendActions">
   {lobby&&<button type="button" className="friendPrimary" disabled={pending||f.activity==="in party"} onClick={()=>void action({kind:"social",op:"invite",handle:f.handle})}><Send size={14}/>Invite</button>}
   <button type="button" className="friendQuiet friendRemove" aria-label={"Remove "+f.name} disabled={pending} onClick={()=>{if(confirm("Remove "+f.name+" from friends?"))void action({kind:"social",op:"remove",handle:f.handle});}}><UserMinus size={18}/></button>
  </div>
 </div>):section==="requests"?requests.map(f=><div className="friendLine" key={f.id}>
  <button type="button" className="friendIdentity" onClick={()=>viewProfile(f.handle)} aria-label={"View profile of "+f.name}>
   <FriendAvatar name={f.name} avatar={f.avatar}/>
   <span className="friendDetails"><b>{f.name}</b><small>@{f.handle}</small><span className="friendStatus" data-activity={f.status}>{f.status==="incoming"?"Incoming request":"Request sent"}</span></span>
  </button>
  <div className="friendActions">
   {f.status==="incoming"&&<button type="button" className="friendPrimary" disabled={pending} onClick={()=>void action({kind:"social",op:"accept",handle:f.handle})}><Check size={15}/>Accept</button>}
   <button type="button" className="friendQuiet" disabled={pending} aria-label={(f.status==="incoming"?"Decline request from ":"Cancel request to ")+f.name} onClick={()=>void action({kind:"social",op:"remove",handle:f.handle})}><X size={18}/></button>
  </div>
 </div>):social.invites.map(i=><div className="friendLine" key={i.room}>
  <button type="button" className="friendIdentity" onClick={()=>viewProfile(i.handle)} aria-label={"View profile of "+i.name}>
   <FriendAvatar name={i.name} avatar={i.avatar}/>
   <span className="friendDetails"><b>{i.name}</b><small>@{i.handle}</small><span className="friendStatus">Party invitation</span></span>
  </button>
  <div className="friendActions">
   <button type="button" className="friendPrimary" disabled={pending||inRoom} onClick={()=>void action({kind:"join",code:i.code,invitedRoom:i.room})}>Join</button>
   <button type="button" className="friendQuiet" disabled={pending} aria-label={"Dismiss invite from "+i.name} onClick={()=>void action({kind:"social",op:"dismiss",room:i.room})}><X size={18}/></button>
  </div>
 </div>);
 return <div className="friendsPanel">
  <form className="friendSearch" onSubmit={e=>{e.preventDefault();if(!pending&&normalized)void action({kind:"social",op:"request",handle:normalized});}}>
   <div className="friendUsername"><AtSign size={17} aria-hidden="true"/><input aria-label="Friend username" placeholder="Username" value={handle} onChange={e=>setHandle(e.target.value)} required maxLength={21} autoCapitalize="none" autoCorrect="off" spellCheck={false}/></div>
   <button className="btn" disabled={pending||!normalized} aria-label="Send friend request"><UserPlus size={17}/>Add</button>
   <button type="button" className="friendQuiet friendRefresh" disabled={pending} aria-label="Refresh friends" onClick={()=>void action({kind:"social",op:"list"})}><RefreshCw size={18}/></button>
  </form>
  <div className="friendTabs" aria-label="Friend categories">{([["friends","Friends",friends.length],["requests","Requests",requests.length],["invites","Invites",social.invites.length]] as const).map(([k,label,n])=><button type="button" key={k} aria-pressed={section===k} onClick={()=>setSection(k)}>{label}<span className="friendCount">{n}</span></button>)}</div>
  <div className="friendList" aria-label={section==="friends"?"Friends":section==="requests"?"Friend requests":"Party invitations"}>
   {items.length?<Paged key={section} label={section==="friends"?"Friends":section==="requests"?"Requests":"Invitations"} perPage={3} items={items}/>:<EmptyFriends section={section}/>}
  </div>
 </div>;
}
