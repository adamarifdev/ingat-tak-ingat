"use client";
import {useEffect,useState} from "react";
import {RecoveryForm} from "../recovery-form";
import "../recovery.css";
export default function Recover(){
 const [link,setLink]=useState<{mode:"verify"|"reset";token:string}|null|undefined>();
 useEffect(()=>{
  const m=location.hash.match(/^#(verify|reset)\.([A-Za-z0-9_-]{43})$/);
  history.replaceState(null,"",location.pathname);
  setLink(m?{mode:m[1] as "verify"|"reset",token:m[2]}:null);
 },[]);
 return <main className="recoveryPage"><section className="panel"><h2>{link?.mode==="verify"?"Verify recovery email":"Reset password"}</h2>{link?<RecoveryForm mode={link.mode} token={link.token} exit={()=>location.replace("/")}/>:<><p>{link===undefined?"Loading…":"Invalid or expired link. Request another from the game."}</p><a className="ghost" href="/">Return to game</a></>}</section></main>
}
