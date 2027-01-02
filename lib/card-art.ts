import {standardFaces,blackJoker} from "./card-face-assets";
// All static and animated faces use these same approved SVGs. Joker variants
// share one illustration and two inks; no separate assets or network requests.
const cache=new Map<string,string>();
export function faceArtwork(card:string):string {
 const joker=/^X[1-8]$/.test(card);
 if(!joker&&!Object.hasOwn(standardFaces,card))return "";
 const key=joker?(Number(card.slice(1))%2===0?"X2":"X1"):card;
 const cached=cache.get(key);if(cached)return cached;
 const svg=joker?(key==="X2"?blackJoker.replaceAll("#202421","#a12432"):blackJoker):standardFaces[key];
 const result='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
 cache.set(key,result);return result;
}
