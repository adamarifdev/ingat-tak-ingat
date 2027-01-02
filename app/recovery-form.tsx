"use client";
import {useEffect,useState} from "react";
import {Verification} from "./verification";
import {Eye,EyeOff} from "lucide-react";
type Mode="request"|"link"|"verify"|"reset";
export function RecoveryForm({mode,accessToken,token,exit,exitLabel,onStatus}:{mode:Mode;onStatus?:(verified:boolean)=>void;exitLabel?:string;accessToken?:string;token?:string;exit:()=>void}){
 const [pending,setPending]=useState(false),[notice,setNotice]=useState(""),[done,setDone]=useState(false),[enabled,setEnabled]=useState<boolean|null>(mode==="link"?null:true),[masked,setMasked]=useState<string|null>(null),[challenge,setChallenge]=useState(0),[visible,setVisible]=useState(false);
 useEffect(()=>{
  if(mode!=="link")return;
  const controller=new AbortController();
  fetch("/api/recovery",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},body:JSON.stringify({action:"status"}),signal:controller.signal}).then(async res=>{const data=await res.json();if(!res.ok)throw Error();if(controller.signal.aborted)return;onStatus?.(!!data.masked);setMasked(data.masked);setEnabled(data.enabled);}).catch(()=>{if(!controller.signal.aborted){setEnabled(false);setNotice("Could not load recovery settings.");}});
  return()=>controller.abort();
 },[mode,accessToken,onStatus]);
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(pending)return;
  const fields=new FormData(e.currentTarget),verification=fields.get("verification"),password=fields.get("password");
  if(!verification){setNotice("Complete verification first.");return;}
  if(mode==="reset"&&password!==fields.get("confirm")){setNotice("Passwords do not match.");return;}
  setPending(true);setNotice("");
  try{
    const response=await fetch("/api/recovery",{method:"POST",headers:{"Content-Type":"application/json",...(accessToken?{Authorization:"Bearer "+accessToken}:{})},body:JSON.stringify({action:mode,email:fields.get("email"),password,token,verification})});
    const data=await response.json();
    setNotice(data.message||data.error||"Please try again.");
    if(response.ok)setDone(true);
  }catch{setNotice("Could not connect. Try again.");}finally{setPending(false);setChallenge(n=>n+1);}
 }
 return <div className="recoveryForm">
  {mode==="link"&&enabled!==null&&<p>{masked?"Verified: "+masked:"No verified recovery email"}</p>}
  {enabled===null?<p>Loading…</p>:enabled===false?<p>Email recovery is temporarily unavailable.</p>:done?null:
  <form className="account" onSubmit={submit}>
    {(mode==="request"||mode==="link")&&<label>Recovery email<input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="name@example.com"/></label>}
    {(mode==="link"||mode==="reset")&&<label>{mode==="link"?"Current password":"New password"}<span className="passwordField"><input name="password" type={visible?"text":"password"} required minLength={8} maxLength={72} autoComplete={mode==="link"?"current-password":"new-password"}/><button type="button" className="passwordToggle" aria-label={visible?"Hide password":"Show password"} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff/>:<Eye/>}</button></span></label>}
    {mode==="reset"&&<label>Confirm new password<input type="password" name="confirm" autoComplete="new-password" required minLength={8} maxLength={72}/></label>}
    {mode==="verify"&&<p>Confirm that you requested to link this email to your Ingat Tak Ingat account.</p>}
    <Verification recovery key={challenge}/>
    <button className="btn" disabled={pending||!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}>{pending?"Please wait…":mode==="request"?"Send reset link":mode==="link"?"Send verification link":mode==="verify"?"Verify email":"Reset password"}</button>
  </form>}
  {notice&&<p role="status">{notice}</p>}
  <button className="ghost" type="button" onClick={exit}>{exitLabel ?? (mode==="link"?"Back to Settings":"Back to sign in")}</button>
 </div>
}
