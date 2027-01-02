export function timePlayed(seconds:number|null|undefined){
 if(seconds==null||!Number.isFinite(seconds))return "—";
 const s=Math.max(0,Math.floor(seconds)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);
 return h?h+"h"+(m?" "+m+"m":""):m?m+"m"+(s%60?" "+s%60+"s":""):s+"s";
}
export type PerformanceStats={playSeconds?:number;longestSession?:number;fastestGame?:number|null;fastestWin?:number|null;fastestWinPlayers?:number|null;longestGame?:number|null;bestMatch?:number;lowestWin?:number|null;bestStreak?:number};
export function recordRows(s:PerformanceStats){return [
 ["Time played",timePlayed(s.playSeconds??0)],
 ["Fastest game",timePlayed(s.fastestGame)],
 ["Fastest win",timePlayed(s.fastestWin)+(s.fastestWinPlayers?" · "+s.fastestWinPlayers+" players":"")],
 ["Longest game",timePlayed(s.longestGame)],
 ["Longest session",timePlayed(s.longestSession??0)],
 ["Best win streak",String(s.bestStreak??0)],
 ["Most cards matched",String(s.bestMatch??0)],
 ["Lowest winning score",s.lowestWin==null?"—":String(s.lowestWin)]
 ] as const;}
