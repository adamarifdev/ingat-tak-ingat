"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {ArrowRight,BookOpen,Check,SkipForward} from "lucide-react";
import {act,Rule,type Room} from "../lib/engine";
import type {Play,Profile} from "../lib/cards";
import {lessons,tutorialFinalTurn,tutorialMoveAllowed,tutorialRoom,tutorialSnapshot,tutorialTick,tutorialWait,type TutorialStatus} from "../lib/tutorial";
import type {GameSound} from "../lib/game-feedback";
import {Table} from "./table";
import "./tutorial.css";
export function TutorialWelcome({start,skip,pending=false}:{start:()=>void;skip:()=>void;pending?:boolean}){
 return <section className="panel tutorialWelcome"><img className="cat" src="/kucing.svg" alt=""/><h2>First time playing?</h2><p>Learn Ingat Tak Ingat at your own pace. Play a few guided hands with Maya, a practice opponent.</p><button className="btn" disabled={pending} onClick={start}><BookOpen/> Teach me how to play <ArrowRight/></button><button className="ghost" disabled={pending} onClick={skip}>I already know how to play</button><small>Skip whenever you like. Practice never counts toward your stats.</small></section>
}
export default function Tutorial({me,finish,notify,feedback,turnFeedback,soundEffect}:{me:Profile;finish:(status:TutorialStatus)=>void;notify:(s:string)=>void;feedback:()=>void;turnFeedback:()=>void;soundEffect:(s:GameSound)=>void}){
 const [index,setIndex]=useState(0),[goal,setGoal]=useState(0),[room,setRoom]=useState<Room>(()=>tutorialRoom(me,0,Date.now())),[visualBusy,setVisualBusy]=useState(false),[summary,setSummary]=useState(false);
 const moving=useRef(false),lesson=lessons[index],step=lesson.goals[goal];
 const snap=useMemo(()=>tutorialSnapshot(room,Date.now()),[room]);
 const waiting=!!tutorialWait(room)||(lesson.knock&&!!room.knocker&&room.phase!=="results");
 const done=!step&&!waiting;
 useEffect(()=>{
   const deadline=tutorialWait(room);
   if(deadline){const timer=setTimeout(()=>setRoom(tutorialTick(room,Date.now())),Math.max(0,deadline-Date.now()+25));return()=>clearTimeout(timer);}
   if(lesson.knock&&room.knocker&&room.phase!=="results"&&!visualBusy){const timer=setTimeout(()=>setRoom(tutorialFinalTurn(room,Date.now())),750);return()=>clearTimeout(timer);}
 },[room,lesson.knock,visualBusy]);
 function next(){
   if(!done||visualBusy)return;
   if(index===lessons.length-1){setSummary(true);return;}
   const i=index+1;setGoal(0);setVisualBusy(false);setRoom(tutorialRoom(me,i,Date.now()));setIndex(i);feedback();
 }
 async function send(move:Play){
   if(move.kind==="close"){finish("skipped");return;}
   if(move.kind==="next"){next();return;}
   if(moving.current||waiting||done)return;
   if(!tutorialMoveAllowed(index,goal,move)){notify(step?.instruction||"Follow the highlighted step.");return;}
   moving.current=true;
   try{const copy=structuredClone(room);act(copy,me.id,move,Date.now());setRoom(copy);setGoal(g=>g+1);feedback();}
   catch(e){notify(e instanceof Rule?e.message:"Try the highlighted move.");}
   finally{moving.current=false;}
 }
 if(summary)return <section className="panel tutorialSummary"><Check size={40} className="gold"/><h2>You're ready to play!</h2><p>Remember positions, keep your total low, and use powers wisely.</p><div className="tutorialScores"><span><b>−1</b> Joker</span><span><b>0</b> Red Queen</span><span><b>1</b> Ace</span><span><b>2–10</b> Number cards</span><span><b>10</b> J, K, black Q</span><span><b>−2</b> Clear your hand</span></div><small>Lowest total wins. Ties share places. No tutorial results are saved.</small><button className="btn" onClick={()=>finish("completed")}>Finish tutorial <ArrowRight/></button></section>;
 const instruction=done?lesson.success:waiting?room.phase==="memory"?"Remember the positions before your cards flip back.":room.phase==="peek"?"Look closely — the card will hide again.":"Maya gets her final turn. Watch the score.":step?.instruction;
 const target=done?"done":waiting?"wait":step?.target;
 return <div className="tutorialPlay" data-target={target}>
   <aside className="tutorialCoach" aria-label="Tutorial instructions"><div className="tutorialCoachTop"><span>LESSON {index+1}/{lessons.length}</span><strong>{lesson.title}</strong><button className="ghost tutorialSkip" onClick={()=>finish("skipped")}><SkipForward size={15}/> Skip tutorial</button></div><div className="tutorialProgress" aria-hidden="true">{lessons.map((_,i)=><i className={i<=index?"current":""} key={i}/>)}</div><p aria-live="polite">{instruction}</p>{done&&room.phase!=="results"&&<button className="btn tutorialNext" disabled={visualBusy} onClick={next}>Next lesson <ArrowRight size={15}/></button>}{!done&&!waiting&&goal===0&&<small>{lesson.description}</small>}</aside>
   <Table key={room.gameId} snap={snap} id={me.id} send={send} pending={done&&room.phase!=="results"} notify={notify} onVisualBusy={setVisualBusy} turnFeedback={turnFeedback} soundEffect={soundEffect} tutorial/>
 </div>
}
