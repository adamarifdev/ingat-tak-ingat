"use client";
import {useState} from "react";
import {cardBacks,tableThemes,playerTitles,isOwned,unlockLabel,type Cosmetics,type Progress,type CosmeticItem} from "../lib/cosmetics";
import {achievements} from "../lib/achievements";
import {Lock,Check} from "lucide-react";
type Category=keyof Cosmetics|"badges";
type Filter="All"|"Owned"|"Locked"|"Equipped";
const categories=[["back","Cards"],["theme","Tables"],["title","Titles"],["badges","Badges"]] as const;
const lists={back:cardBacks,theme:tableThemes,title:playerTitles};
function BackArt({id}:{id:string}){return <span data-back={id} className="collectionCard"><span className="card hiddenCard"><b/></span></span>}
function TableArt({id}:{id:string}){return <span data-theme={id} className="collectionTable"><span className="collectionFelt"/></span>}
function TitleArt({name}:{name:string}){return <span className="collectionTitleArt"><span aria-hidden="true">♔</span><b>{name}</b></span>}
export function Customize({selected,progress,change,loaded,pending,name,badges,published}:{selected:Cosmetics;progress:Progress;change:(value:Cosmetics)=>void;loaded:boolean;pending:boolean;name:string;badges:string[];published:boolean}) {
 const [category,setCategory]=useState<Category>("back"),[filter,setFilter]=useState<Filter>("All"),[preview,setPreview]=useState("");
 const badgeMode=category==="badges";
 const items:readonly CosmeticItem[]=category==="badges"?[]:lists[category];
 const equipped=category==="badges"?"":selected[category];
 const owned=(i:CosmeticItem)=>isOwned(i,progress);
 const filtered=items.filter(i=>filter==="All"||filter==="Owned"&&owned(i)||filter==="Locked"&&!owned(i)||filter==="Equipped"&&i.id===equipped);
 const focus=filtered.find(i=>i.id===preview)||filtered.find(i=>i.id===equipped)||filtered[0];
 const badgeItems=achievements.filter(a=>filter==="All"||filter==="Owned"&&badges.includes(a.id)||filter==="Locked"&&!badges.includes(a.id));
 const badge=badgeItems.find(a=>a.id===preview)||badgeItems[0];
 const isEquipped=!!focus&&focus.id===equipped, canEquip=!!focus&&owned(focus)&&loaded&&!pending;
 const displayBack=category==="back"&&focus?focus.id:selected.back;
 const displayTheme=category==="theme"&&focus?focus.id:selected.theme;
 const title=category==="title"&&focus?focus.name:playerTitles.find(t=>t.id===selected.title)?.name;
 const ownedCount=badgeMode?badges.length:items.filter(owned).length;
 function selectTab(k:Category){setCategory(k);setPreview("");setFilter("All");}
 return <div className="collection">
  <div className="collectionTabs" role="group" aria-label="Collection category">{categories.map(([k,label])=><button key={k} aria-pressed={category===k} onClick={()=>selectTab(k)}>{label}</button>)}</div>
  <div className="collectionShowcase" data-theme={displayTheme}>
   <div className="collectionHeroTable"><span className="collectionFelt"/></div>
   <div className="collectionHeroArt" key={category+":"+(badgeMode?badge?.id:focus?.id)}>
    {badgeMode? <span className="collectionBadgeHero">{badge?.symbol||"✦"}</span>:category==="title"?<div className="collectionIdentity"><span className="avatar">{name.slice(0,2).toUpperCase()}</span><b>@{name}</b><small>{title}</small></div>:<div className="collectionFan">{[-15,0,15].map((a,i)=><span key={i} style={{transform:"rotate("+a+"deg) translateY("+Math.abs(i-1)*7+"px)"}}><BackArt id={displayBack}/></span>)}</div>}
   </div>
  </div>
  <div className="collectionDetail">
   <div><h3>{badgeMode?badge?.name||"No badges":focus?.name||"No items"}</h3><small>{badgeMode?badge?.description:focus?focus.set+" Collection":""}</small></div>
   <div className="collectionAction">
    {badgeMode? <span>{badge&&badges.includes(badge.id)?<><Check size={14}/> Earned</>:<><Lock size={14}/> Locked</>}</span>:focus?isEquipped?<button className="ghost" disabled={pending||!loaded||published} onClick={()=>change(selected)}><Check size={15}/>{published?"Equipped":"Save equipped"}</button>:owned(focus)?<button className="btn collectionEquip" disabled={!canEquip} onClick={()=>change({...selected,[category]:focus.id})}>Equip</button>:<span><Lock size={14}/>{unlockLabel(focus)}</span>:null}
   </div>
  </div>
  <div className="collectionToolbar"><div className="collectionFilters" role="group" aria-label="Filter collection">{(["All","Owned","Locked",...(badgeMode?[]:["Equipped"])] as Filter[]).map(k=><button key={k} aria-pressed={filter===k} onClick={()=>{setFilter(k);setPreview("");}}>{k}</button>)}</div><small>{loaded?ownedCount+"/"+(badgeMode?achievements.length:items.length):"…"} owned</small></div>
  {badgeMode?<div className="collectionGrid badgeCollection">{badgeItems.map(a=><button key={a.id} className="collectionItem" aria-pressed={badge?.id===a.id} onClick={()=>setPreview(a.id)}><span className="collectionBadge">{a.symbol}</span><b>{a.name}</b><small>{badges.includes(a.id)?<Check size={13}/>:<Lock size={13}/>}</small></button>)}</div>:<div className={"collectionGrid "+(category==="title"?"collectionTitles":"")}>{filtered.map(i=><button key={i.id} className="collectionItem" aria-pressed={focus?.id===i.id} onClick={()=>setPreview(i.id)}><span className="collectionItemArt">{category==="back"?<BackArt id={i.id}/>:category==="theme"?<TableArt id={i.id}/>:<TitleArt name={i.name}/>}</span><b>{i.name}</b><small>{equipped===i.id?<><Check size={12}/> Equipped</>:owned(i)?"Owned":<><Lock size={12}/>{unlockLabel(i)}</>}</small></button>)}</div>}
  {(badgeMode?!badgeItems.length:!filtered.length)&&<p className="collectionEmpty">No items here yet.</p>}
 </div>
}
