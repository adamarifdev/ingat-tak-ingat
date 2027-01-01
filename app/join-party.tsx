"use client";
import {useRef,useState,useId} from "react";
import {ArrowLeft,ArrowRight,Clipboard,LoaderCircle} from "lucide-react";
import {cleanPartyCode,pastedPartyCode,readyPartyCode} from "../lib/party-code";
type Props={code:string;pending:boolean;message?:string;onCode:(value:string)=>void;join:()=>void;back:()=>void};
const suits=["♣","♥","♠","♦"];
export function JoinParty({code,pending,message,onCode,join,back}:Props){
 const input=useRef<HTMLInputElement>(null),id=useId();
 const [focused,setFocused]=useState(false),[hint,setHint]=useState("");
 const [caret,setCaret]=useState(0);
 const complete=/^[0-9]{4}$/.test(code),canJoin=readyPartyCode(code,pending);
 function enter(value:string){
  const next=cleanPartyCode(value);onCode(next);setHint("");setCaret(next.length);
 }
 function paste(value:string){
  const next=pastedPartyCode(value);
  if(next===null){setHint("Copy a four-digit party code.");return;}
  enter(next);input.current?.focus();input.current?.setSelectionRange(4,4);
 }
 async function pasteClipboard(){
  if(pending)return;
  // Never read the clipboard automatically. Explicit tap only.
  try{if(!navigator.clipboard?.readText)throw Error();paste(await navigator.clipboard.readText());}
  catch{setHint("Touch and hold the cards to paste your code.");input.current?.focus();}
 }
 return <section className="partySheet joinParty" aria-labelledby={id+"-title"}>
  <div className="joinPartyHeading"><button type="button" className="joinBack" aria-label="Back" disabled={pending} onClick={back}><ArrowLeft size={23}/></button><h2 id={id+"-title"}>Join party</h2></div>
  <form className="joinPartyForm" onSubmit={e=>{e.preventDefault();if(!canJoin)return;input.current?.blur();setHint("");join();}}>
    <div className="joinCodeSection">
      <label htmlFor={id+"-code"} className="joinCodeLabel">Party code</label>
      <p className="joinHelp" id={id+"-help"}>Enter the 4 digits your friend shared.</p>
      <div className="joinCodeField" data-complete={complete} data-focused={focused} data-error={!!message}>
        <div className="partyDigits joinDigits" aria-hidden="true">
         {suits.map((s,i)=><span key={i} data-filled={!!code[i]} data-active={focused&&i===Math.min(caret,3)}><i>{s}</i><b>{code[i]||"–"}</b></span>)}
        </div>
        <input id={id+"-code"} ref={input} className="joinNativeCode" type="text" inputMode="numeric" enterKeyHint="go" autoComplete="off" autoCorrect="off" spellCheck={false} aria-describedby={id+"-help "+id+"-status"} aria-invalid={!!message} value={code} disabled={pending} onFocus={()=>{setFocused(true);setCaret(input.current?.selectionStart??code.length);}} onBlur={()=>setFocused(false)} onSelect={e=>setCaret(e.currentTarget.selectionStart??code.length)} onChange={e=>enter(e.target.value)} onPaste={e=>{e.preventDefault();paste(e.clipboardData.getData("text"));}} />
      </div>
      <button type="button" className="joinPaste" disabled={pending} onClick={()=>void pasteClipboard()}><Clipboard size={17}/> Paste code</button>
    </div>
    <div className="joinActions">
      <button type="submit" className="btn joinSubmit" disabled={!canJoin}>{pending?<><LoaderCircle className="joinSpinner" size={19}/> Joining…</>:<>Join party <ArrowRight size={19}/></>}</button>
      <div id={id+"-status"} className="joinStatus" role="status" aria-live="polite" data-error={!!message}>{message||hint||""}</div>
    </div>
  </form>
 </section>
}
