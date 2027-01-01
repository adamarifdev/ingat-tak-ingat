"use client";
import {useState} from "react";
import type {Profile} from "../lib/cards";
import {avatarUrl} from "../lib/avatar-path";
export function Avatar({p,localOnly=false,className=""}:{p:Pick<Profile,"name"|"avatar">;localOnly?:boolean;className?:string}){
 const src=avatarUrl(p.avatar);
 const [failed,setFailed]=useState("");
 // Only our own bucket can be fetched, including in table view.
 // No arbitrary remote URLs, embedded images, or external trackers.
 const cls="avatar"+(className?" "+className:"");
 return src&&failed!==src?<img className={cls} src={src} loading={localOnly?"lazy":undefined} decoding="async" referrerPolicy="no-referrer" alt="" onError={()=>setFailed(src)}/>:<span className={cls}>{(p.name||"Player").slice(0,2).toUpperCase()}</span>;
}
