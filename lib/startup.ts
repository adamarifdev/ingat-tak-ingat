import type {Profile} from "./cards";
export type HomePreview = {profile:Profile;practice:boolean};
export function readHomePreview(raw:string|null,user:string):HomePreview|undefined {
 try {
  const d=JSON.parse(raw||"null");
  const p=d?.profile;
  if(!p||p.id!==user||typeof p.handle!=="string"||!/^[a-z0-9_]{3,20}$/.test(p.handle)||typeof p.name!=="string"||typeof p.avatar!=="string")return;
  return {profile:{id:p.id,handle:p.handle,name:p.name,avatar:p.avatar,ready:false},practice:d.practice===true};
 } catch{return undefined;}
}
export const homePreviewKey=(user:string)=>"iti.home-preview."+user;
