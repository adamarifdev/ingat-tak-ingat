"use client";
import {ArrowRight,BookOpen} from "lucide-react";
import "./tutorial.css";
export function TutorialWelcome({start,skip,pending=false}:{start:()=>void;skip:()=>void;pending?:boolean}){
 return <section className="panel tutorialWelcome"><img className="cat" src="/kucing.svg" alt=""/><h2>First time playing?</h2><p>Learn Ingat Tak Ingat at your own pace. Play a few guided hands with Maya, a practice opponent.</p><button className="btn" disabled={pending} onClick={start}><BookOpen/> Teach me how to play <ArrowRight/></button><button className="ghost" disabled={pending} onClick={skip}>I already know how to play</button><small>Skip whenever you like. Practice never counts toward your stats.</small></section>
}
