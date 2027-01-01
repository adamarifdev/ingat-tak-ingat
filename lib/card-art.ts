import {rank,red,suits} from "./cards";
type Point = readonly [number,number];
const col = (ys:number[]):Point[] => ys.flatMap(y=>[[30,y],[70,y]] as Point[]);
const pips:Record<string,Point[]> = {
 A:[[50,70]],"2":[[50,36],[50,104]],"3":[[50,36],[50,70],[50,104]],
 "4":col([36,104]),"5":[...col([36,104]),[50,70]],"6":col([36,70,104]),
 "7":[...col([36,70,104]),[50,53]],"8":[...col([36,70,104]),[50,53],[50,87]],
 "9":[...col([34,58,82,106]),[50,70]],"10":[...col([34,58,82,106]),[50,46],[50,94]]
};
export function pipPositions(r:string):Point[] {return pips[r]||[];}
const pipPath:Record<string,string> = {
 H:'M0 8C-4 3-10-1-10-6c0-6 7-7 10-2 3-5 10-4 10 2 0 5-6 9-10 14Z',
 D:'M0-11 8 0 0 11-8 0Z',
 S:'M0-11C-3-6-10-2-10 4c0 5 6 7 9 2l-2 5h6L1 6c3 5 9 3 9-2 0-6-7-10-10-15Z',
 C:'M0-10c6 0 7 6 3 9 5-4 10-1 10 4 0 5-6 7-10 3l1 5h-8l1-5c-4 4-10 2-10-3 0-5 5-8 10-4-4-3-3-9 3-9Z'
};
function court(r:string,ink:string) {
 const crown=r==="K"?'<path d="M-12-10l-3-12 8 6 7-10 7 10 8-6-3 12Z" fill="#bf9144"/>':r==="Q"?'<path d="M-13-10l-1-14 7 6 7-8 7 8 7-6-1 14Z" fill="#bf9144"/><circle cy="-26" r="2" fill="#bf9144"/>':'<path d="M-14-12q-2-12 12-12 13 0 16 13l-12-4Z" fill="#38586a"/><path d="M-15-12h30" stroke="#bf9144" stroke-width="3"/>';
 const tool=r==="Q"?'<path d="M17 19 21-9m-4 8 7-4" stroke="#98713a" stroke-width="2"/><circle cx="21" cy="-10" r="4" fill="#a53439"/>':'<path d="M19 19 19-21m-5 22h10" stroke="#98713a" stroke-width="2"/><path d="M19-24l-3 8h6Z" fill="#d9b86c"/>';
 const half='<g transform="translate(50 49)" stroke="#283c39" stroke-width=".8" stroke-linejoin="round">'+
 '<path d="M-23 21V9l14-8H9l14 8v12Z" fill="#365466"/><path d="M-22 21-7 1 7 1 22 21Z" fill="'+ink+'"/><path d="M-12 4 0 16 12 4M-18 21 0 7 18 21" fill="none" stroke="#dfb768" stroke-width="3"/><path d="M-11-13Q0-20 11-13L9-2 0 5-9-2Z" fill="#ead8b6"/><path d="M-8-8h4m8 0h4M-2-2h4" fill="none"/>'+crown+tool+'</g>';
 return '<rect x="23" y="26" width="54" height="88" rx="1" fill="#e9e0c8" stroke="#967f55" stroke-width=".7"/>'+half+'<g transform="rotate(180 50 70)">'+half+'</g>';
}
// Every character emitted here is selected from fixed ranks, suits and geometry.
// No account names, arbitrary SVG or external resources enter the artwork.
export function faceArtwork(card:string):string {
 const r=rank(card),s=card.at(-1)||"";
 if(!Object.hasOwn(pipPath,s) || (!Object.hasOwn(pips,r)&&!["J","Q","K"].includes(r)))return "";
 const ink=red(card)?"#ad2936":"#202b2c",symbol=suits[s],path=pipPath[s];
 const corner='<g fill="'+ink+'" text-anchor="middle"><text x="12" y="19" font-family="Georgia,serif" font-weight="bold" font-size="'+(r==="10"?14:19)+'">'+r+'</text><path d="'+path+'" transform="translate(12 28) scale(.43)"/></g>';
 const body= ["J","Q","K"].includes(r)?court(r,red(card)?"#ad2936":"#334c57"):pipPositions(r).map(([x,y])=>'<path d="'+path+'" fill="'+ink+'" transform="translate('+x+' '+y+') '+(y>70?'rotate(180) ':'')+'scale('+(r==="A"?2.15:Number(r)>=9?.65:.82)+')"/>').join("");
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140">'+corner+'<g transform="rotate(180 50 70)">'+corner+'</g>'+body+'</svg>';
 return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}
