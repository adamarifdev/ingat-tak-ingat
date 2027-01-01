"use client";
import {useEffect,useState} from "react";
import {ArrowLeft,ArrowRight,ChevronLeft,ChevronRight,RefreshCw,Trophy,History,Spade} from "lucide-react";
import {historyDate,historyPage,placement,type Past} from "../lib/game-history";
type Props={games:readonly Past[];pending:boolean;hasMore:boolean;back:()=>void;loadMore:()=>void;refresh:()=>void};
function Result({game}:{game:Past}){
 const won=game.place===1;
 return <article className="recordEntry" data-place={game.place} aria-label={placement(game.place)+" place, "+game.score+" points"}>
   <div className="recordDate"><time dateTime={game.ended}>{historyDate(game.ended)}</time><span>Game {game.n}</span></div>
   <div className="recordMain">
     <div className="recordMedal" aria-hidden="true">{won?<Trophy size={23}/>:<span>{game.place}</span>}</div>
     <div className="recordIdentity"><h3>{won?"Victory":placement(game.place)+" place"}</h3><span>Set total <b>{game.total}</b>{game.last_game&&game.set_place>0&&<> <span className="recordSetFinish"> · Set: {placement(game.set_place)}</span></>}</span></div>
     <div className="recordScore"><strong>{game.score}</strong><span>points</span></div>
   </div>
   {game.punished&&game.dare&&<p className="recordDare"><b>Punishment</b><span>{game.dare}</span></p>}
 </article>
}
export function GameHistory({games,pending,hasMore,back,loadMore,refresh}:Props){
 const [page,setPage]=useState(0);
 const {current,count,visible}=historyPage(games,page);
 useEffect(()=>{if(page!==current)setPage(current)},[page,current]);
 return <section className="recordScreen" aria-label="Game history" aria-busy={pending}>
   <div className="recordHeader"><button type="button" className="recordNav" aria-label="Back" onClick={back}><ArrowLeft size={23}/></button><h2>Game history</h2><button type="button" className="recordNav" aria-label="Refresh game history" disabled={pending} onClick={()=>{setPage(0);refresh();}}><RefreshCw size={18}/></button></div>
   <div className="recordOrnament" aria-hidden="true"><i/><Spade size={15} fill="currentColor"/><i/></div>
   <div className="recordList">
    {visible.map(game=><Result key={game.game} game={game}/>)}
    {!visible.length&&<div className="recordEmpty"><History size={37} strokeWidth={1.5}/><h3>{pending?"Loading games…":"No games yet"}</h3>{!pending&&<p>Play a game with your friends to start your history.</p>}</div>}
   </div>
   {count>1&&<nav className="recordPager" aria-label="History pages"><button className="recordNav" type="button" aria-label="Previous history page" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={23}/></button><span aria-live="polite">{current+1} / {count}</span><button className="recordNav" type="button" aria-label="Next history page" disabled={current===count-1} onClick={()=>setPage(current+1)}><ChevronRight size={23}/></button></nav>}
   {hasMore&&current===count-1&&<button className="recordOlder" type="button" disabled={pending} onClick={loadMore}>{pending?"Loading…":"Older games"} <ArrowRight size={16}/></button>}
 </section>
}
