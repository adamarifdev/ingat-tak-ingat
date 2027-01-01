export const cardBacks = [
 {id:"classic",name:"Classic Red",set:"Classic",wins:0,games:0},
 {id:"sapphire",name:"Sapphire Tide",set:"Ocean",wins:1,games:0},
 {id:"midnight",name:"Midnight",set:"Celestial",wins:3,games:0},
 {id:"royal",name:"Royal Court",set:"Royal",wins:10,games:0},
 {id:"songket",name:"Songket",set:"Heritage",wins:0,games:15},
 {id:"kucing",name:"Kucing Club",set:"Mascot",wins:20,games:0},
] as const;
export const tableThemes = [
 {id:"emerald",name:"The Original",set:"Classic",games:0,wins:0},
 {id:"ocean",name:"Indigo Room",set:"Ocean",games:3,wins:0},
 {id:"plum",name:"Velvet Room",set:"Velvet",games:10,wins:0},
 {id:"noir",name:"Royal Lounge",set:"Royal",games:25,wins:0},
 {id:"nusantara",name:"Nusantara",set:"Heritage",games:15,wins:0},
 {id:"kucing",name:"Kucing Corner",set:"Mascot",games:40,wins:0},
] as const;
export const playerTitles = [
 {id:"rookie",name:"Rookie",wins:0,games:0,set:"Titles"},
 {id:"sharp",name:"Sharp Memory",wins:1,games:0,set:"Titles"},
 {id:"master",name:"Memory Master",wins:5,games:0,set:"Titles"},
 {id:"legend",name:"Table Legend",wins:20,games:0,set:"Titles"},
] as const;
export type Cosmetics = {back:string;theme:string;title:string};
export type Progress = {games:number;wins:number};
export type CosmeticItem={id:string;name:string;set:string;wins:number;games:number};
export const defaultCosmetics: Cosmetics = {back:"classic",theme:"emerald",title:"rookie"};
export function isOwned(item:CosmeticItem,progress:Progress){return item.wins<=progress.wins&&item.games<=progress.games;}
export function unlockLabel(item:CosmeticItem){return item.wins?"Win "+item.wins+" "+(item.wins===1?"game":"games"):item.games?"Play "+item.games+" games":"Starter";}
export function validCosmetics(value:Partial<Cosmetics>, progress:Progress):Cosmetics {
 return {
  back:cardBacks.find(x=>x.id===value.back && isOwned(x,progress))?.id || "classic",
  theme:tableThemes.find(x=>x.id===value.theme && isOwned(x,progress))?.id || "emerald",
  title:playerTitles.find(x=>x.id===value.title && isOwned(x,progress))?.id || "rookie",
 };
}
export function fanOverlap(count:number) {return count<=4 ? .08 : count===5 ? .24 : .38;}
