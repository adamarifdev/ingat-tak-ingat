export function setElapsed(start:number|undefined,end:number|undefined,now:number){
  if(start===undefined||!Number.isFinite(start))return undefined;
  return Math.max(0,(end??now)-start);
}
export function formatSetTime(ms:number){
  const seconds=Math.max(0,Math.floor(ms/1000));
  const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;
  return (h?h+":"+String(m).padStart(2,"0"):String(m).padStart(2,"0"))+":"+String(s).padStart(2,"0");
}
