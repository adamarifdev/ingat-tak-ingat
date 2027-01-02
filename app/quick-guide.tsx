"use client";
import {useState,type ReactNode} from "react";
import {ArrowRight,BookOpen} from "lucide-react";
import {face,red,value} from "../lib/cards";

export const guideTopics=["Basics","Matching","Powers","Scoring"] as const;
export type GuideTopic=(typeof guideTopics)[number];

function MiniCard({card,large=false}:{card:string;large?:boolean}){
 return <span aria-hidden="true" className={"guideMiniCard"+(large?" guideMiniLarge":"")} data-hidden={card==="?"} data-red={card!=="?"&&red(card)}>
   {card==="?"?<span>◇</span>:<span>{face(card)}</span>}
 </span>;
}
function Step({title,children}:{title:string;children:ReactNode}){
 return <section className="guideStep"><h3>{title}</h3>{children}</section>;
}
function Note({children}:{children:ReactNode}){
 return <p className="guideNote">{children}</p>;
}
const powerExamples=[["7H","Peek at one of your own cards."],["8S","Peek at one opponent’s card."],["JC","Blindly swap one of your cards with an opponent’s."],["KD","Draw again. You can chain Kings."]] as const;
const scoreExamples=[["XH","Joker"],["QH","Red Queen"],["AS","Ace"],["5D","2–10: face value"],["JS","J, K, black Q"]] as const;

export function GuideContent({topic}:{topic:GuideTopic}){
 if(topic==="Basics")return <div className="guideTopic guideBasics">
   <Step title="Remember two">
     <div className="guideCardExample" aria-hidden="true"><MiniCard card="7H"/><MiniCard card="?"/><MiniCard card="2S"/><MiniCard card="?"/></div>
     <p>Start with four cards. Look at any two for 5 or 10 seconds, then remember their positions.</p>
   </Step>
   <Step title="Take your turn">
     <div className="guideSource"><MiniCard card="?" large/><div><h4>Deck</h4><p>Draw a hidden card. Replace, discard, match or use its power.</p></div></div>
     <div className="guideSource"><MiniCard card="3H" large/><div><h4>Main pile</h4><p>Take the top card only to replace one of your own.</p></div></div>
     <Note>Put the old card face up on the main pile. Replacing ends your turn. Keep your slots in place.</Note>
   </Step>
 </div>;
 if(topic==="Matching")return <div className="guideTopic guideMatching">
   <Step title="Same rank, not suit">
     <div className="guideCardExample" aria-hidden="true"><MiniCard card="6H"/><span className="guideEquals">=</span><MiniCard card="6S"/><MiniCard card="6D"/></div>
     <p>Match one or more of your cards by rank. Suits and colours do not matter. Face cards and Jokers can match too.</p>
   </Step>
   <Step title="Two ways to match">
     <dl className="guideDefinitions"><div><dt>Before drawing</dt><dd>Match the main pile’s top card without taking it.</dd></div><div><dt>After drawing</dt><dd>Match your hidden-deck draw with cards in your hand.</dd></div></dl>
     <p>A match ends your turn. Your last selected card goes on top. No powers activate.</p>
   </Step>
   <Step title="Wrong match?">
     <p>Discard every selected card (and your draw, if any). Take two hidden penalty cards, or what remains in the deck. Refill failed slots first, then add new slots.</p>
   </Step>
 </div>;
 if(topic==="Powers")return <div className="guideTopic guidePowers">
   <Step title="Four special cards">
     <Note>Only use a power by discarding that card from a hidden-deck draw. No powers from matches, replacements or the main pile.</Note>
     <div className="guidePowerList">{powerExamples.map(([card,description])=><div className="guideSource" key={card}><MiniCard card={card} large/><p>{description}</p></div>)}</div>
     <Note>After using a King, you must draw again before matching or knocking.</Note>
   </Step>
 </div>;
 return <div className="guideTopic guideScoring">
   <Step title="Lowest score wins">
     <dl className="guideScoreList">{scoreExamples.map(([card,label])=><div key={card}><dt><MiniCard card={card}/><span>{label}</span></dt><dd>{label.startsWith("2–")?"2–10":value(card)}</dd></div>)}</dl>
     <p>Clear your hand to win immediately with −2 points. Ties share a place.</p>
   </Step>
   <Step title="Knock to finish">
     <p>After everyone has completed the required turns (usually five), knock instead of drawing. Everyone else gets one last turn. Finish first or second to stay safe.</p>
   </Step>
   <Step title="End of the game">
     <p>Finish the last draw before scoring if the deck runs out. Highest score and failed knockers get the same punishment once. Lowest total wins the set (usually five games).</p>
     <Note>Keep punishments safe and voluntary. No extra set punishment.</Note>
   </Step>
 </div>;
}
export function QuickGuide({tutorial,pending=false}:{tutorial?:()=>void;pending?:boolean}){
 const [topic,setTopic]=useState<GuideTopic>("Basics");
 return <div className="quickGuide">
   {tutorial&&<button type="button" className="guideTutorial" disabled={pending} onClick={tutorial}><BookOpen size={21}/><span>Try the interactive tutorial</span><ArrowRight size={20}/></button>}
   <nav className="guideTopics" aria-label="Rule topics">{guideTopics.map(name=><button type="button" key={name} aria-pressed={topic===name} onClick={()=>setTopic(name)}>{name}</button>)}</nav>
   <GuideContent topic={topic}/>
 </div>;
}
