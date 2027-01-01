export type Past = {
  game: string;
  ended: string;
  place: number;
  n: number;
  total: number;
  score: number;
  punished: boolean;
  dare: string;
  last_game: boolean;
  set_place: number;
};

export function placement(n:number){
 const ending=n%100;
 return n+((ending>=11&&ending<=13)?"th":n%10===1?"st":n%10===2?"nd":n%10===3?"rd":"th");
}
export function historyDate(value:string){
 const d=new Date(value);
 if(!Number.isFinite(d.getTime()))return "Date unavailable";
 return new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric"}).format(d);
}
export const HISTORY_PAGE_SIZE=3;
export function historyPage(games:readonly Past[],page:number){
 const count=Math.max(1,Math.ceil(games.length/HISTORY_PAGE_SIZE));
 const current=Math.min(Math.max(0,page),count-1);
 return {count,current,visible:games.slice(current*HISTORY_PAGE_SIZE,(current+1)*HISTORY_PAGE_SIZE)};
}
