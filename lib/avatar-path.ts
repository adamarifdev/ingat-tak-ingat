const uuid="[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
const pathPattern=new RegExp("^"+uuid+"/"+uuid+"\\.webp$");
export const AVATAR_BUCKET="player-avatars";
export const AVATAR_MAX_BYTES=25600;
export const validAvatarPath=(path:unknown):path is string=>typeof path==="string"&&pathPattern.test(path);
export function avatarUrl(path:unknown){
 if(!validAvatarPath(path))return "";
 const origin=process.env.NEXT_PUBLIC_SUPABASE_URL||"https://ojfbwhfcnrkdiwfjdvch.supabase.co";
 return origin+"/storage/v1/object/public/"+AVATAR_BUCKET+"/"+path;
}
