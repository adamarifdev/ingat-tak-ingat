import {test} from "node:test";
import assert from "node:assert/strict";
import {act} from "../lib/engine";
import {lessons,tutorialRoom,tutorialMoveAllowed,tutorialWait,tutorialTick,tutorialFinalTurn,tutorialSnapshot} from "../lib/tutorial";
const me={id:"learner",name:"You",handle:"learner",avatar:"",ready:true};
test("each lesson is playable through the real engine and never creates an online party",()=>{
 for(let i=0;i<lessons.length;i++){
   let r=tutorialRoom(me,i,1000);
   assert.equal(tutorialSnapshot(r,1000).room,"");
   const all=[...r.stock,...r.pile,...r.players.flatMap(p=>p.cards)];
   assert.equal(all.length,54);assert.equal(new Set(all).size,54);
   for(let j=0;j<lessons[i].goals.length;j++){
     const goal=lessons[i].goals[j].move;
     const move={...goal,...(goal.kind==="remember"?{slots:[0,1]}:{}),...(goal.kind==="power"&&i!==8?{slots:[0],slot:0}: {})};
     assert.ok(tutorialMoveAllowed(i,j,move));
     assert.equal(tutorialMoveAllowed(i,j,{kind:"close"}),false);
     act(r,me.id,move,1000+j*10);
     if(tutorialWait(r))r=tutorialTick(r,tutorialWait(r)+1);
   }
   if(i===3){assert.deepEqual(r.players[0].cards.slice(0,2),[null,null]);assert.equal(r.players[0].hits,1);}
   if(i===4){assert.equal(r.players[0].misses,1);assert.equal(r.players[0].cards.filter(Boolean).length,5);}
   if(i===7)assert.equal(r.players[0].cards[0],"9C");
   if(i===8)assert.equal(r.players[0].turns,1);
   if(i===9){r=tutorialFinalTurn(r,2000);r=tutorialFinalTurn(r,3000);assert.equal(r.phase,"results");assert.equal(r.outcome[0].id,me.id);}
 }
});
