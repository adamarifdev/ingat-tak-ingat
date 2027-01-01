"use client";
import {useState} from "react";
import {ArrowLeft,ChevronLeft,ChevronRight,ChevronDown,Crown,Trophy,RefreshCw} from "lucide-react";
import {Avatar} from "./avatar";
import {rankPlayers,podiumEntries,rankingCategories,rankingScore,type RankedPlayer,type RankingCategory,type RankingEntry} from "../lib/leaderboard";
import "./leaderboard.css";
type Props={players:readonly RankedPlayer[];user?:string;category:RankingCategory;onCategory:(c:RankingCategory)=>void;back:()=>void;view:(handle:string)=>void;refresh:()=>void;loading:boolean};
const PAGE_SIZE=4;
function Portrait({entry,category,mine,view}:{entry:RankingEntry;category:RankingCategory;mine:boolean;view:()=>void}){
 return <button type="button" className="rankingPortrait" data-rank={entry.rank} data-mine={mine} onClick={view} aria-label={"Rank "+entry.rank+", @"+entry.player.handle+", "+rankingScore(entry,category)}>
   <span className="rankingMedal">{entry.rank===1?<Crown size={18} aria-hidden="true"/>:String(entry.rank)}</span>
   <span className="rankingRing"><Avatar p={entry.player}/></span>
   <span className="rankingHandle">@{entry.player.handle}</span>
   <strong className="rankingScore">{rankingScore(entry,category)}</strong>
   {mine&&<small className="rankingYou">You</small>}
 </button>
}
function RankingRow({entry,category,mine,view}:{entry:RankingEntry;category:RankingCategory;mine:boolean;view:()=>void}){
 return <button type="button" className="rankingRow" data-mine={mine} onClick={view} aria-label={(entry.rank===null?"Unranked":"Rank "+entry.rank)+", @"+entry.player.handle+(mine?", you":"")}>
   <span className="rankingNumber">{entry.rank===null?"—":String(entry.rank).padStart(2,"0")}</span><Avatar p={entry.player}/>
   <span className="rankingIdentity"><b>@{entry.player.handle}</b>{mine?<small>You</small>:entry.rank===null?<small>Not ranked yet</small>:null}</span>
   <strong>{rankingScore(entry,category)}</strong>
 </button>
}
export function Leaderboard({players,user,category,onCategory,back,view,refresh,loading}:Props){
 const [page,setPage]=useState(0);
 const ranked=rankPlayers(players,category),podium=podiumEntries(ranked);
 const featured=new Set(podium.map(e=>e.player.id)),rest=ranked.filter(e=>!featured.has(e.player.id));
 const count=Math.max(1,Math.ceil(rest.length/PAGE_SIZE)),current=Math.min(page,count-1);
 const visible=rest.slice(current*PAGE_SIZE,(current+1)*PAGE_SIZE);
 const mine=ranked.find(e=>e.player.id===user);
 const arranged=podium.length===3?[podium[1],podium[0],podium[2]]:podium;
 return <section className="rankingScreen" aria-label="Global leaderboard">
   <header className="rankingHeader"><button type="button" className="rankingNav" aria-label="Back" onClick={back}><ArrowLeft size={22}/></button><h2>Leaderboard</h2><button type="button" className="rankingNav" aria-label="Refresh rankings" disabled={loading} onClick={refresh}><RefreshCw size={18}/></button></header>
   <div className="rankingFilter"><Trophy size={17} aria-hidden="true"/><select aria-label="Leaderboard category" value={category} onChange={e=>{setPage(0);onCategory(e.target.value as RankingCategory);}}>{Object.entries(rankingCategories).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select><ChevronDown size={17} aria-hidden="true"/></div>
   {podium.length>0?<div className="rankingPodium" data-count={podium.length} aria-label="Leading players">{arranged.map(e=><Portrait key={e.player.id} entry={e} category={category} mine={e.player.id===user} view={()=>view(e.player.handle)}/>)}</div>:<div className="rankingQuiet"><Trophy size={26}/><span>{loading?"Loading rankings…":"No leaders yet"}</span></div>}
   <div className="rankingListHeading"><span>Rank</span><span>{rankingCategories[category]}</span></div>
   <div className="rankingList" aria-busy={loading}>{visible.map(e=><RankingRow key={e.player.id} entry={e} category={category} mine={e.player.id===user} view={()=>view(e.player.handle)}/>)}{!visible.length&&<p className="rankingEmpty">{ranked.length?"All ranked players are above.":loading?"Loading players…":"No public players yet."}</p>}</div>
   {count>1&&<nav className="rankingPages" aria-label="Leaderboard pages"><button type="button" aria-label="Previous page" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={21}/></button><span aria-live="polite">{current+1} / {count}</span><button type="button" aria-label="Next page" disabled={current===count-1} onClick={()=>setPage(current+1)}><ChevronRight size={21}/></button></nav>}
   {mine&&<button className="rankingPersonal" type="button" onClick={()=>view(mine.player.handle)} aria-label="Your ranking"><Avatar p={mine.player}/><span><small>Your rank</small><b>{mine.rank===null?"Not ranked yet":"#"+mine.rank}</b></span><strong>{rankingScore(mine,category)}</strong><ChevronRight size={18}/></button>}
 </section>
}
