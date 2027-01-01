import {act,deck,join,lobby,tick,view,type Room} from "./engine";
import type {Play,Profile} from "./cards";
export type TutorialStatus="completed"|"skipped";
export type LessonTarget="remember"|"stock"|"pile"|"replace"|"discard"|"match"|"power"|"knock"|"wait"|"done";
type Goal={move:Play;target:LessonTarget;instruction:string};
type Lesson={title:string;description:string;success:string;cards:string[];rival:string[];draws:string[];pile?:string;memory?:boolean;knock?:boolean;goals:Goal[]};
const stock=(instruction="Tap the Deck to draw a hidden card."):Goal=>({move:{kind:"draw",source:"stock"},target:"stock",instruction});
const usual=["10C","3D","6H","2S"], rival=["9C","4H","6D","10S"];
export const lessons:Lesson[]=[
 {title:"Remember your cards",description:"Choose any two of your four cards. Their positions matter.",success:"Your cards are hidden again. Remember the positions of the cards you saw.",cards:usual,rival,draws:["AH"],memory:true,goals:[{move:{kind:"remember"},target:"remember",instruction:"Select any two cards, then tap Ready up."}]},
 {title:"Draw and replace",description:"Aim for the lowest total score.",success:"The new card stays in the same slot. Your old card goes to the main pile.",cards:usual,rival,draws:["AH"],goals:[stock(),{move:{kind:"replace",slots:[0]},target:"replace",instruction:"Select slot 1 (a known 10), then Replace it with the Ace, worth 1 point."}]},
 {title:"Use the main pile",description:"You may take the visible top discard instead of a hidden card.",success:"Discarding ends your turn. Cards taken from the main pile cannot activate powers.",cards:usual,rival,draws:["AH"],pile:"KS",goals:[{move:{kind:"draw",source:"pile"},target:"pile",instruction:"Tap the Main pile to take the visible King."},{move:{kind:"discard"},target:"discard",instruction:"Notice there is no power button. Tap Discard."}]},
 {title:"Match cards",description:"In this practice hand, slots 1 and 2 are both 5s.",success:"All three matching 5s go to the main pile. Empty positions remain fixed.",cards:["5H","5S","6H","2S"],rival,draws:["5C"],goals:[stock(),{move:{kind:"match",slots:[0,1]},target:"match",instruction:"Select slots 1 and 2 (both 5s), then tap Match. Suits do not matter."}]},
 {title:"Failed match",description:"Try a deliberate mistake. Slot 1 is a 10, not a 4.",success:"A wrong match discards the draw and all selected cards, then gives you two unknown penalty cards.",cards:usual,rival,draws:["4S","AS","2D"],goals:[stock(),{move:{kind:"match",slots:[0]},target:"match",instruction:"Select slot 1 and tap Match to see the two-card penalty."}]},
 {title:"7 — Peek at your own card",description:"Only cards drawn from the hidden deck can use powers.",success:"The card is private and flips back after 3 seconds. Remember its position.",cards:usual,rival,draws:["7H"],goals:[stock(),{move:{kind:"power"},target:"power",instruction:"Tap Peek own, select any occupied card, then Discard & peek."}]},
 {title:"8 — Peek at a rival",description:"See one opponent card without revealing it to others.",success:"Only you saw the rival's card. Remember its position for future swaps.",cards:usual,rival,draws:["8H"],goals:[stock(),{move:{kind:"power",other:"tutorial-rival"},target:"power",instruction:"Tap Maya's hand on the table, select a card, then Discard & peek."}]},
 {title:"Jack — Swap blindly",description:"Trade one of your cards with an opponent. Neither card is revealed.",success:"Both cards changed owners without revealing their faces.",cards:usual,rival,draws:["JH"],goals:[stock(),{move:{kind:"power",other:"tutorial-rival"},target:"power",instruction:"Tap Maya's hand, select a rival card, select one of yours, then Discard & swap."}]},
 {title:"King — Draw again",description:"Discard a hidden-draw King to take another draw in the same turn.",success:"You can chain Kings. Replacing with a King or taking one from the main pile does not grant another draw.",cards:usual,rival,draws:["KH","9S"],goals:[stock(),{move:{kind:"power"},target:"power",instruction:"Tap Draw again to discard the King without ending your turn."},stock("Tap the Deck again. It's still your turn."),{move:{kind:"discard"},target:"discard",instruction:"Discard this 9 to end your turn."}]},
 {title:"Knock and score",description:"Everyone has already completed 5 turns in this practice hand.",success:"Everyone else gets one final turn. Lowest score wins. Third place or worse means a failed knock.",cards:["AH","QD","X1","2S"],rival,draws:["3H","4D"],knock:true,goals:[{move:{kind:"knock"},target:"knock",instruction:"Your hand is low. Tap Knock to start the final round."}]}
];
export function tutorialRoom(me:Profile,index:number,now:number){
 const lesson=lessons[index];const r=lobby({...me,avatar:"",ready:true});
 r.settings.games=1;r.settings.decks=1;r.settings.jokers=2;r.settings.minimum=5;r.settings.seconds=5;
 join(r,{id:"tutorial-rival",name:"Maya",handle:"maya",avatar:"",ready:true});
 act(r,me.id,{kind:"start"},now);
 r.players[0].cards=[...lesson.cards];r.players[1].cards=[...lesson.rival];
 r.pile=lesson.pile?[lesson.pile]:[];
 const used=new Set([...lesson.cards,...lesson.rival,...lesson.draws,...r.pile]);
 r.stock=[...deck().filter(c=>!used.has(c)),...lesson.draws.slice().reverse()];
 if(lesson.memory)act(r,"tutorial-rival",{kind:"remember",slots:[0,1]},now);
 else{r.phase="draw";r.memoryStart=undefined;r.deadline=0;r.turn=0;}
 if(lesson.knock)for(const p of r.players)p.turns=5;
 return r;
}
export function tutorialMoveAllowed(index:number,goal:number,move:Play){
 const expected=lessons[index]?.goals[goal]?.move;
 if(!expected||move.kind!==expected.kind)return false;
 if(expected.source!==undefined&&move.source!==expected.source)return false;
 if(expected.other!==undefined&&move.other!==expected.other)return false;
 if(expected.slots&&(!move.slots||move.slots.length!==expected.slots.length||!expected.slots.every(s=>move.slots!.includes(s))))return false;
 return true;
}
export function tutorialWait(r:Room){
 if((r.phase==="memory"&&r.memoryStart)||r.phase==="peek")return r.deadline;
 return 0;
}
export function tutorialTick(r:Room,now:number){const next=structuredClone(r);const memory=next.phase==="memory";tick(next,now);if(memory&&next.phase==="draw")next.turn=0;return next;}
export function tutorialFinalTurn(r:Room,now:number){
 const next=structuredClone(r);
 if(next.knocker&&next.phase==="draw"&&next.turn!==0)act(next,next.players[next.turn].id,{kind:"draw",source:"stock"},now);
 else if(next.knocker&&next.phase==="held"&&next.turn!==0)act(next,next.players[next.turn].id,{kind:"discard"},now);
 return next;
}
export const tutorialSnapshot=(room:Room,now:number)=>({board:view(room,room.host,now),room:"",version:0,code:"",live:room.players.map(p=>p.id),now,received:now});
export const tutorialPendingKey=(id:string)=>"iti.tutorial-pending."+id;
