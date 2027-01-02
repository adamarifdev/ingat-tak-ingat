import {rank,red} from "./cards";
type Point = readonly [number,number];
// Every numbered face shares the same pip width and the same protected index gutters.
const columns=(ys:number[]):Point[]=>ys.flatMap(y=>[[37,y],[63,y]] as Point[]);
const pips:Record<string,Point[]>={
 A:[[50,70]],"2":[[50,28],[50,112]],"3":[[50,28],[50,70],[50,112]],
 "4":columns([28,112]),"5":[...columns([28,112]),[50,70]],"6":columns([28,70,112]),
 "7":[...columns([28,70,112]),[50,49]],"8":[...columns([28,70,112]),[50,49],[50,91]],
 "9":[...columns([25,55,85,115]),[50,70]],"10":[...columns([25,55,85,115]),[50,40],[50,100]]
};
export function pipPositions(r:string):Point[]{return pips[r]||[];}
export const PIP_SCALE=.65;
// Symmetric, normalized suit silhouettes, drawn in the same coordinate system.
const pipPath:Record<string,string>={
 H:'M0 10C-2 7-10 1-10-5C-10-11-3-13 0-7C3-13 10-11 10-5C10 1 2 7 0 10Z',
 D:'M0-11 8.5 0 0 11-8.5 0Z',
 S:'M0-11C2-8 10-2 10 4C10 10 3 11 0 5C-3 11-10 10-10 4C-10-2-2-8 0-11Z M-2 4H2L4 11H-4Z',
 C:'M0-11A6 6 0 1 1 0 1A6 6 0 1 1 0-11Z M-6-4A6 6 0 1 1-6 8A6 6 0 1 1-6-4Z M6-4A6 6 0 1 1 6 8A6 6 0 1 1 6-4Z M-2 3H2L4 11H-4Z'
};
const redInk="#a52435",blackInk="#202b2c",brass="#b38a4c";
const star='M0-10 2.9-3 10-3 4.5 2 6 9 0 5-6 9-4.5 2-10-3-2.9-3Z';
// All ranks have the same cap height, including the two-character indices.
function indices(r:string,ink:string,symbol:string){
 const label=r==="X"?"JK":r;
 const squeeze=label.length===2?' textLength="24" lengthAdjust="spacingAndGlyphs"':'';
 const index='<g data-card-index="true" fill="'+ink+'" text-anchor="middle">'+
 '<text x="15" y="27" font-family="Arial,sans-serif" font-weight="bold" font-size="28"'+squeeze+'>'+label+'</text><path d="'+symbol+'" transform="translate(15 39) scale(.51)"/></g>';
 return index+'<g transform="rotate(180 50 70)">'+index+'</g>';
}
// Traditional double-ended court portraits, in a common reserved central area.
function court(r:string,ink:string){
 const hat=r==="K"?'<path d="M-12-13l-3-12 8 6 7-9 7 9 8-6-3 12Z" fill="'+brass+'"/>':r==="Q"?'<path d="M-12-13l-2-12 7 6 7-8 7 8 7-6-2 12Z" fill="'+brass+'"/><circle cy="-29" r="1.6" fill="'+brass+'"/>':'<path d="M-14-13q0-14 14-14 12 0 15 12l-13-3Z" fill="'+ink+'"/><path d="M-14-13h28" stroke="'+brass+'" stroke-width="2.5"/>';
 const tool=r==="Q"?'<path d="M18 19V-8m-4 0 4-6 4 6" stroke="'+brass+'" stroke-width="2" fill="none"/><circle cx="18" cy="-13" r="3" fill="'+ink+'"/>':'<path d="M18 19V-22m-5 20h10" stroke="'+brass+'" stroke-width="2" fill="none"/>';
 const half='<g transform="translate(50 50) scale(.91 .81)" stroke="'+ink+'" stroke-width="1.1" stroke-linejoin="round">'+
 '<path d="M-23 24V10l15-9H8l15 9v14Z" fill="'+ink+'"/><path d="M-19 24-7 2 0 10 7 2 19 24M-9 24 0 11 9 24" stroke="'+brass+'" stroke-width="2.3" fill="none"/>'+
 '<path d="M-11-13Q0-19 11-13L9-2 0 5-9-2Z" fill="#f3e8d2"/><path d="M-8-8h4m8 0h4M-2-2h4" fill="none"/>'+hat+tool+'</g>';
 return '<g data-court="true">'+half+'<g transform="rotate(180 50 70)">'+half+'</g></g>';
}
function jokerArt(ink:string){
 const half='<g transform="translate(50 50) scale(.87 .8)" stroke="'+ink+'" stroke-width="1.1" stroke-linejoin="round">'+
 '<path d="M-13-8Q-23-20-18-27Q-14-16-6-19Q0-31 9-29Q5-20 12-17Q20-19 22-26Q25-13 13-8Z" fill="'+ink+'"/><circle cx="-18" cy="-27" r="2.5" fill="'+brass+'"/><circle cx="9" cy="-29" r="2.5" fill="'+brass+'"/><circle cx="22" cy="-26" r="2.5" fill="'+brass+'"/>'+
 '<path d="M-12-8Q0-14 12-8L10 5Q0 13-10 5Z" fill="#f3e8d2"/><path d="M-7-4h4m6 0h4M-4 3Q0 6 4 3" fill="none" stroke-linecap="round"/>'+
 '<path d="M-21 25l6-16 15 6 15-6 6 16Z" fill="'+ink+'"/><path d="M-15 9 0 25 15 9" fill="none" stroke="'+brass+'" stroke-width="2.4"/></g>';
 return '<g data-jester="true">'+half+'<g transform="rotate(180 50 70)">'+half+'</g></g><text x="50" y="15" fill="'+ink+'" text-anchor="middle" font-family="Arial,sans-serif" font-weight="bold" font-size="6.5" letter-spacing=".5">JOKER</text><g transform="rotate(180 50 70)"><text x="50" y="15" fill="'+ink+'" text-anchor="middle" font-family="Arial,sans-serif" font-weight="bold" font-size="6.5" letter-spacing=".5">JOKER</text></g>';
}
// Validated local SVG, shared by every static card and moving card.
const cache=new Map<string,string>();
export function faceArtwork(card:string):string{
 const r=rank(card),s=card.at(-1)||"",joker=/^X[1-8]$/.test(card);
 if(!joker&&(!Object.hasOwn(pipPath,s)||(!Object.hasOwn(pips,r)&&!["J","Q","K"].includes(r))))return "";
 const cached=cache.get(card);if(cached)return cached;
 const ink=(joker?Number(s)%2===0:red(card))?redInk:blackInk;
 const symbol=joker?star:pipPath[s];
 const center=joker?jokerArt(ink):["J","Q","K"].includes(r)?court(r,ink):
 pipPositions(r).map(([x,y])=>'<path data-pip="true" d="'+symbol+'" fill="'+ink+'" transform="translate('+x+' '+y+') '+(y>70?'rotate(180) ':'')+'scale('+(r==="A"?1.9:PIP_SCALE)+')"/>').join("");
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140">'+indices(r,ink,symbol)+center+'</svg>';
 const result='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';cache.set(card,result);return result;
}
