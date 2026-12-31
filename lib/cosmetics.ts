export const cardBacks = [
 {id:"classic",name:"Classic red",wins:0},
 {id:"sapphire",name:"Sapphire",wins:1},
 {id:"midnight",name:"Midnight",wins:3},
 {id:"royal",name:"Royal gold",wins:10},
] as const;
export const tableThemes = [
 {id:"emerald",name:"Emerald felt",games:0},
 {id:"ocean",name:"Ocean blue",games:3},
 {id:"plum",name:"Velvet plum",games:10},
 {id:"noir",name:"Midnight felt",games:25},
] as const;
export const playerTitles = [
 {id:"rookie",name:"Rookie",wins:0},
 {id:"sharp",name:"Sharp Memory",wins:1},
 {id:"master",name:"Memory Master",wins:5},
 {id:"legend",name:"Table Legend",wins:20},
] as const;
export type Cosmetics = {back:string;theme:string;title:string};
export type Progress = {games:number;wins:number};
export const defaultCosmetics: Cosmetics = {back:"classic",theme:"emerald",title:"rookie"};
export function validCosmetics(value:Partial<Cosmetics>, progress:Progress):Cosmetics {
 return {
  back:cardBacks.find(x=>x.id===value.back && x.wins<=progress.wins)?.id || "classic",
  theme:tableThemes.find(x=>x.id===value.theme && x.games<=progress.games)?.id || "emerald",
  title:playerTitles.find(x=>x.id===value.title && x.wins<=progress.wins)?.id || "rookie",
 };
}
// Keep four/five/six cards on a consistent scale; extra cards use overlapping slots.
export function fanOverlap(count:number) {return count<=4 ? .08 : count===5 ? .24 : .38;}
