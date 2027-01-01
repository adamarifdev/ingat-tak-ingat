import type {Profile} from "./cards";
export const rankingCategories={wins:"Game wins",setWins:"Set wins",winRate:"Win rate",average:"Best average score",safe:"Successful knocks",longest:"Longest streak"} as const;
export type RankingCategory=keyof typeof rankingCategories;
export type RankedPlayer=Pick<Profile,"id"|"handle"|"name"|"avatar">&Partial<Record<RankingCategory|"games"|"sets",number|null>>;
export type RankingEntry={player:RankedPlayer;rank:number|null;score:number|null;featured:boolean};
export function privateTestHandle(handle:unknown){return handle==="test"||handle==="test2";}
export function rankingValue(p:RankedPlayer,category:RankingCategory):number|null{
 const played=category==="setWins"?p.sets:p.games;
 if(typeof played!=="number"||played<=0)return null;
 const v=p[category];
 return typeof v==="number"&&Number.isFinite(v)?v:category==="average"||category==="winRate"?null:0;
}
export function rankPlayers(players:readonly RankedPlayer[],category:RankingCategory):RankingEntry[]{
 const sorted=players.filter(p=>!privateTestHandle(p.handle)).map(player=>({player,score:rankingValue(player,category)})).sort((a,b)=>{
  if(a.score===null||b.score===null){if(a.score!==b.score)return a.score===null?1:-1;}
  else if(a.score!==b.score)return (a.score-b.score)*(category==="average"?1:-1);
  return a.player.handle.localeCompare(b.player.handle)||a.player.id.localeCompare(b.player.id);
 });
 let previous:number|null=null,rank=0;
 return sorted.map(({player,score},i)=>{
  if(score===null)return {player,score,rank:null,featured:false};
  if(previous!==score||rank===0)rank=i+1;
  previous=score;
  return {player,score,rank,featured:rank<=3&&(category==="average"||score>0)};
 });
}
export function podiumEntries(entries:RankingEntry[]){return entries.filter(e=>e.featured).slice(0,3);}
export function rankingScore(entry:RankingEntry,category:RankingCategory){
 return entry.score===null?"—":String(entry.score)+(category==="winRate"?"%":"");
}
