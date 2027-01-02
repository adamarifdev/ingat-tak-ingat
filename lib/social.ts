export type Friend = {id:string;handle:string;name:string;avatar?:string;lastOnlineAt?:number|null;sessionSeconds?:number;playing?:boolean;online?:boolean;status:"friend"|"sent"|"incoming";activity:"in party"|"recently active"|"away"|"unknown"};
export type PartyInvite = {room:string;code:string;name:string;handle:string;avatar?:string};
export type Social = {friends:Friend[];invites:PartyInvite[]};
export const emptySocial:Social={friends:[],invites:[]};

// Relative to the last server-observed foreground/social activity; never fabricate missing dates.
export function lastOnlineLabel(at:number|null|undefined,now=Date.now()):string{
 if(typeof at!=="number"||!Number.isFinite(at)||at<=0)return "Last online unavailable";
 const seconds=Math.max(0,Math.floor((now-at)/1000));
 if(seconds<60)return "Last online just now";
 const minutes=Math.floor(seconds/60),hours=Math.floor(seconds/3600),days=Math.floor(seconds/86400);
 const age=days>=365?Math.floor(days/365)+"y":days>=7?Math.floor(days/7)+"w":days?days+"d":hours?hours+"h":minutes+"m";
 return "Last online "+age+" ago";
}
