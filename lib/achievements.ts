export const achievements = [
 {id:"first_win",name:"First Victory",description:"Win an online round.",symbol:"♔"},
 {id:"triple_match",name:"Photographic Memory",description:"Match at least three cards in one move, including the draw.",symbol:"♣"},
 {id:"perfect_knock",name:"Perfect Knock",description:"Knock, finish safely and score zero points.",symbol:"◎"},
 {id:"five_streak",name:"Unstoppable",description:"Win five consecutive rounds.",symbol:"★"},
 {id:"ghost_hand",name:"Ghost Hand",description:"Win by clearing your entire hand.",symbol:"♠"},
 {id:"king_chain",name:"King of Kings",description:"Draw three Kings in one turn.",symbol:"♚"},
 {id:"survivor",name:"Survivor",description:"Win after receiving at least six penalty cards in that round.",symbol:"♦"},
 {id:"veteran",name:"Table Veteran",description:"Complete 25 online rounds.",symbol:"✦"},
] as const;
export type RoundFeats={maxMatch:number;kingChain:number;kingDraws:number;penalties:number};
export function emptyFeats():RoundFeats{return {maxMatch:0,kingChain:0,kingDraws:0,penalties:0};}
export function trackKing(f:RoundFeats){f.kingDraws++;f.kingChain=Math.max(f.kingChain,f.kingDraws);}
export function trackMatch(f:RoundFeats,count:number){f.maxMatch=Math.max(f.maxMatch,count);}
