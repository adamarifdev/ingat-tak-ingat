export type Friend = {id:string;handle:string;name:string;avatar?:string;sessionSeconds?:number;playing?:boolean;online?:boolean;status:"friend"|"sent"|"incoming";activity:"in party"|"recently active"|"away"|"unknown"};
export type PartyInvite = {room:string;code:string;name:string;handle:string;avatar?:string};
export type Social = {friends:Friend[];invites:PartyInvite[]};
export const emptySocial:Social={friends:[],invites:[]};
