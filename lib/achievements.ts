export const achievements = [
 {id:"first_win",name:"First Victory",description:"Win an online round.",symbol:"♔"},
 {id:"triple_match",name:"Photographic Memory",description:"Match at least three cards in one move, including the draw.",symbol:"♣"},
 {id:"perfect_knock",name:"Perfect Knock",description:"Knock, finish safely and score zero points.",symbol:"◎"},
 {id:"five_streak",name:"Unstoppable",description:"Win five consecutive rounds.",symbol:"★"},
 {id:"ghost_hand",name:"Ghost Hand",description:"Win by clearing your entire hand.",symbol:"♠"},
 {id:"king_chain",name:"King of Kings",description:"Draw three Kings in one turn.",symbol:"♚"},
 {id:"survivor",name:"Survivor",description:"Win after receiving at least six penalty cards in that round.",symbol:"♦"},
 {id:"veteran",name:"Table Veteran",description:"Complete 25 online rounds.",symbol:"✦"},
 {id:"speed_demon",name:"Speed Demon",description:"Win an all-human game in under 3 minutes.",symbol:"⚡"},
 {id:"lightning",name:"Lightning Kucing",description:"Win an all-human game in under 2 minutes.",symbol:"⚡"},
 {id:"four_match",name:"Perfect Memory",description:"Match at least four cards in one move, including the draw.",symbol:"♣"},
 {id:"untouchable",name:"Untouchable",description:"Win without receiving penalty cards.",symbol:"♢"},
 {id:"knock_win",name:"Calculated Risk",description:"Knock and win a game.",symbol:"◎"},
 {id:"comeback",name:"Comeback King",description:"Win after receiving at least four penalty cards.",symbol:"♔"},
 {id:"marathon",name:"Marathon",description:"Complete a set of at least 10 games.",symbol:"★"},
 {id:"loyal_5",name:"Familiar Face",description:"Accumulate 5 hours of verified gameplay.",symbol:"⌛"},
 {id:"loyal_10",name:"Table Regular",description:"Accumulate 10 hours of verified gameplay.",symbol:"⌛"},
 {id:"loyal_25",name:"Loyal Kucing",description:"Accumulate 25 hours of verified gameplay.",symbol:"⌛"},
 {id:"loyal_50",name:"The Veteran",description:"Accumulate 50 hours of verified gameplay.",symbol:"⌛"},
 {id:"loyal_100",name:"Nine Lives",description:"Accumulate 100 hours of verified gameplay.",symbol:"⌛"},
 {id:"loyal_250",name:"Timeless Kucing",description:"Accumulate 250 hours of verified gameplay.",symbol:"⌛"},
] as const;
export type RoundFeats={maxMatch:number;kingChain:number;kingDraws:number;penalties:number};
export function emptyFeats():RoundFeats{return {maxMatch:0,kingChain:0,kingDraws:0,penalties:0};}
export function trackKing(f:RoundFeats){f.kingDraws++;f.kingChain=Math.max(f.kingChain,f.kingDraws);}
export function trackMatch(f:RoundFeats,count:number){f.maxMatch=Math.max(f.maxMatch,count);}
