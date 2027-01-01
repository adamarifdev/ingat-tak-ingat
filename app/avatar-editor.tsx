"use client";
import {useEffect,useRef,useState} from "react";
import {Camera,ImagePlus,Trash2,Check,ArrowLeft} from "lucide-react";
import {Avatar} from "./avatar";
import type {Profile} from "../lib/cards";
import {AVATAR_MAX_BYTES} from "../lib/avatar-path";
import "./avatar.css";
export function AvatarEditor({me,save,exit}:{me:Profile;save:(image:string|null)=>Promise<void>;exit:()=>void}){
 const file=useRef<HTMLInputElement>(null),image=useRef<HTMLImageElement|null>(null),drag=useRef<{x:number;y:number;ox:number;oy:number}|null>(null),source=useRef("");
 const [photo,setPhoto]=useState(""),[size,setSize]=useState({w:1,h:1}),[zoom,setZoom]=useState(1),[position,setPosition]=useState({x:0,y:0}),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 useEffect(()=>()=>{if(source.current)URL.revokeObjectURL(source.current);},[]);
 function bounds(z=zoom){const scale=z/Math.min(size.w,size.h);return{x:Math.max(0,(size.w*scale-1)/2),y:Math.max(0,(size.h*scale-1)/2)}}
 function clamp(x:number,y:number,z=zoom){const b=bounds(z);return{x:Math.max(-b.x,Math.min(b.x,x)),y:Math.max(-b.y,Math.min(b.y,y))}}
 async function choose(selected?:File){
   if(!selected)return;
   setNotice("");
   if(selected.size>20*1024*1024){setNotice("Choose a photo smaller than 20 MB.");return;}
   const url=URL.createObjectURL(selected),img=new Image();
   try{img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>80_000_000)throw Error();
     if(source.current)URL.revokeObjectURL(source.current);source.current=url;image.current=img;setSize({w:img.naturalWidth,h:img.naturalHeight});setZoom(1);setPosition({x:0,y:0});setPhoto(url);
   }catch{URL.revokeObjectURL(url);setNotice("Could not open this photo. Try another image.");}
 }
 async function submit(remove=false){
   if(busy)return;setBusy(true);setNotice("");
   try{
     if(remove){await save(null);exit();return;}
     if(!image.current)throw Error("Choose a photo first.");
     const canvas=document.createElement("canvas");canvas.width=canvas.height=256;
     const ctx=canvas.getContext("2d");if(!ctx)throw Error("Photo editing is unavailable.");
     ctx.fillStyle="#d8c5a1";ctx.fillRect(0,0,256,256);
     const scale=256*zoom/Math.min(size.w,size.h),w=size.w*scale,h=size.h*scale;
     ctx.drawImage(image.current,(256-w)/2+position.x*256,(256-h)/2+position.y*256,w,h);
     let data="";
     for(const q of [.84,.7,.55,.4,.25,.15]){const out=canvas.toDataURL("image/webp",q);if(!out.startsWith("data:image/webp;base64,"))throw Error("Your browser cannot save WebP photos.");const b64=out.split(",")[1];if(Math.floor(b64.length*3/4)-(b64.endsWith("==")?2:b64.endsWith("=")?1:0)<=AVATAR_MAX_BYTES){data=b64;break;}}
     if(!data)throw Error("Choose a less detailed photo.");
     await save(data);exit();
   }catch(e){setNotice(e instanceof Error?e.message:"Could not save photo.");}finally{setBusy(false);}
 }
 const ratio=Math.min(size.w,size.h);
 return <section className="panel avatarEditor"><div className="row heading"><button className="round" aria-label="Back to profile" disabled={busy} onClick={exit}><ArrowLeft/></button><h2>Profile picture</h2></div>
 <input ref={file} className="avatarFile" type="file" accept="image/*" onChange={e=>{const picked=e.currentTarget.files?.[0];e.currentTarget.value="";void choose(picked);}}/>
 {photo?<><div className="avatarCrop" aria-label="Drag to reposition photo" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,ox:position.x,oy:position.y};}} onPointerMove={e=>{if(!drag.current)return;const w=e.currentTarget.getBoundingClientRect().width;setPosition(clamp(drag.current.ox+(e.clientX-drag.current.x)/w,drag.current.oy+(e.clientY-drag.current.y)/w));}} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
 <img src={photo} alt="Crop preview" draggable={false} style={{width:size.w/ratio*zoom*100+"%",height:size.h/ratio*zoom*100+"%",left:(50+position.x*100)+"%",top:(50+position.y*100)+"%"}}/></div>
 <label className="avatarZoom">Zoom <input type="range" min={1} max={3} step={.01} value={zoom} onChange={e=>{const z=Number(e.target.value);setZoom(z);setPosition(p=>clamp(p.x,p.y,z));}}/></label><button className="btn" disabled={busy} onClick={()=>void submit()}><Check/> {busy?"Saving…":"Save photo"}</button>
 <button className="ghost" disabled={busy} onClick={()=>file.current?.click()}>Choose another photo</button></>:<>
 <div className="avatarEditorPortrait"><Avatar p={me}/><span className="avatarCamera"><Camera size={19}/></span></div>
 <button className="btn" disabled={busy} onClick={()=>file.current?.click()}><ImagePlus/> Choose from gallery</button>
 {!!me.avatar&&<button className="ghost avatarRemove" disabled={busy} onClick={()=>void submit(true)}><Trash2 size={17}/> Remove photo</button>}
 <small>Photos are visible to other players. Anyone with the image link can view it.</small></>}
 {notice&&<p role="status" className="avatarNotice">{notice}</p>}</section>;
}
