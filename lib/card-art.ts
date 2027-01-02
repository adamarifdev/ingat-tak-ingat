import {rank,red} from "./cards";
type Point = readonly [number,number];
const col = (ys:number[]):Point[] => ys.flatMap(y=>[[34,y],[66,y]] as Point[]);
const pips:Record<string,Point[]> = {
 A:[[50,70]],"2":[[50,37],[50,103]],"3":[[50,37],[50,70],[50,103]],
 "4":col([37,103]),"5":[...col([37,103]),[50,70]],"6":col([37,70,103]),
 "7":[...col([37,70,103]),[50,53]],"8":[...col([37,70,103]),[50,53],[50,87]],
 "9":[...col([37,59,81,103]),[50,70]],"10":[...col([37,59,81,103]),[50,48],[50,92]]
};
export function pipPositions(r:string):Point[] {return pips[r]||[];}
const pipPath:Record<string,string> = {
 H:'M0 8C-4 3-10-1-10-6c0-6 7-7 10-2 3-5 10-4 10 2 0 5-6 9-10 14Z',
 D:'M0-11 8 0 0 11-8 0Z',
 S:'M0-11C-3-6-10-2-10 4c0 5 6 7 9 2l-2 5h6L1 6c3 5 9 3 9-2 0-6-7-10-10-15Z',
 C:'M0-10c6 0 7 6 3 9 5-4 10-1 10 4 0 5-6 7-10 3l1 5h-8l1-5c-4 4-10 2-10-3 0-5 5-8 10-4-4-3-3-9 3-9Z'
};
// One index system for every card. Larger bold numerals remain readable in
// the small table, guide and animation views, not only the full hand.
const redInk="#a52435",blackInk="#202b2c";
const star='M0-10 2.9-3 10-3 4.5 2 6 9 0 5-6 9-4.5 2-10-3-2.9-3Z';
const jester='<path d="M27 48C14 36 7 17 18 9c6 19 18 22 27 17C42 11 51 3 60 4c-4 14 5 23 13 27 9-7 11-15 10-26 15 14 14 34-7 48l-5 9H31Z"/><circle cx="17" cy="8" r="5"/><circle cx="61" cy="5" r="5"/><circle cx="84" cy="5" r="5"/><path fill-rule="evenodd" d="M27 49Q50 40 75 49v23c0 14-10 24-25 30-15-6-25-16-25-30zm9 10c-4 2-3 7 2 7s7-5 3-7zm23 0c-4 2-3 7 2 7s7-5 3-7zM37 77q13 17 26 0-13 6-26 0z"/><path d="m31 87-24 7 15 7-8 13 25-8 11 14 11-14 25 8-8-13 15-7-24-7-19 14Z"/><circle cx="9" cy="95" r="4"/><circle cx="14" cy="114" r="4"/><circle cx="50" cy="120" r="4"/><circle cx="86" cy="114" r="4"/><circle cx="91" cy="95" r="4"/>';
function indices(r:string,ink:string,symbol:string,joker=false){
 const label=joker?"JOKER":r;
 const index='<g data-card-index="true" fill="'+ink+'" text-anchor="middle">'+
 (joker?'<path d="'+star+'" transform="translate(15 17) scale(1.18)"/><text x="15" y="39" font-family="Arial,sans-serif" font-weight="bold" font-size="8.5">'+label+'</text>':
 '<text x="15.5" y="27" font-family="Arial,sans-serif" font-weight="bold" font-size="'+(r==="10"?22:28)+'">'+label+'</text><path d="'+symbol+'" transform="translate(15.5 38) scale(.57)"/>')+'</g>';
 return index+'<g transform="rotate(180 50 70)">'+index+'</g>';
}
function court(r:string,ink:string) {
 // Flat, mirrored linework in the same two inks as the pips, with one
 // restrained brass accent. The rank and suit stay outside the illustration.
 const headwear=r==="K"?'<path d="M-13-13l-3-12 9 6 7-9 7 9 9-6-3 12Z" fill="#b38a4c"/>':
 r==="Q"?'<path d="M-13-13l-2-13 8 6 7-8 7 8 8-6-2 13Z" fill="#b38a4c"/><circle cy="-28" r="2" fill="#b38a4c"/>':
 '<path d="M-15-13q1-14 14-14 12 0 17 12l-14-3Z" fill="'+ink+'"/><path d="M-15-13h30" stroke="#b38a4c" stroke-width="2.5"/>';
 const tool=r==="Q"?'<path d="M18 19V-8m-4 0 4-6 4 6" stroke="#b38a4c" stroke-width="2" fill="none"/><circle cx="18" cy="-13" r="3" fill="'+ink+'"/>':'<path d="M18 19V-22m-5 20h10" stroke="#b38a4c" stroke-width="2" fill="none"/>';
 const half='<g transform="translate(50 51) scale(.87)" stroke="'+ink+'" stroke-width="1.2" stroke-linejoin="round">'+
 '<path d="M-23 22V10l15-9H8l15 9v12Z" fill="'+ink+'"/><path d="M-19 22-7 2 0 10 7 2 19 22M-9 22 0 11 9 22" stroke="#b38a4c" stroke-width="2.3" fill="none"/>'+
 '<path d="M-11-13Q0-19 11-13L9-2 0 5-9-2Z" fill="#f3e8d2"/><path d="M-8-8h4m8 0h4M-2-2h4" fill="none"/>'+headwear+tool+'</g>';
 return '<rect x="28" y="25" width="44" height="90" rx="1" fill="none" stroke="'+ink+'" stroke-width=".65"/>'+half+'<g transform="rotate(180 50 70)">'+half+'</g>';
}
// All artwork is composed from validated ranks, suits and fixed geometry.
// The SVG is embedded locally, including Jokers, so no asset requests occur.
const cache=new Map<string,string>();
export function faceArtwork(card:string):string {
 const r=rank(card),s=card.at(-1)||"";
 const joker=/^X[1-8]$/.test(card);
 if(!joker&&(!Object.hasOwn(pipPath,s)||(!Object.hasOwn(pips,r)&&!["J","Q","K"].includes(r))))return "";
 const hit=cache.get(card);if(hit)return hit;
 const ink=(joker?Number(s)%2===0:red(card))?redInk:blackInk;
 const symbol=joker?star:pipPath[s];
 const center=joker?'<g data-jester="true" fill="'+ink+'" transform="translate(25 37) scale(.5)">'+jester+'</g><text x="50" y="108" fill="'+ink+'" text-anchor="middle" font-family="Arial,sans-serif" font-weight="bold" font-size="9" letter-spacing=".7">JOKER</text>':
 ["J","Q","K"].includes(r)?court(r,ink):
 pipPositions(r).map(([x,y])=>'<path data-pip="true" d="'+symbol+'" fill="'+ink+'" transform="translate('+x+' '+y+') '+(y>70?'rotate(180) ':'')+'scale('+(r==="A"?2.35:Number(r)>=9?.67:.85)+')"/>').join("");
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140">'+indices(r,ink,symbol,joker)+center+'</svg>';
 const result='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
 cache.set(card,result);
 return result;
}
