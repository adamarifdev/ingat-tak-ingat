"use client";

import {useEffect,useRef,useState} from "react";
import {ArrowLeft,Check,LockKeyhole,X} from "lucide-react";
import {achievements} from "../lib/achievements";
import {MedalArt} from "./insignia";

type Achievement=(typeof achievements)[number];

export function AchievementDetailContent({item,unlocked,close}:{item:Achievement;unlocked:boolean;close:()=>void}){
  return <div className="achievementDetailInner" data-unlocked={unlocked}>
    <button type="button" className="achievementDetailClose" onClick={close} aria-label="Close achievement"><X size={22}/></button>
    <div className="achievementDetailMedal"><MedalArt id={item.id}/></div>
    <div className="achievementDetailCopy">
      <h3>{item.name}</h3>
      <p>{item.description}</p>
      <span className="achievementDetailState">{unlocked?<Check size={16}/>:<LockKeyhole size={16}/>} {unlocked?"Unlocked":"Locked"}</span>
    </div>
  </div>;
}

function AchievementDetail({item,unlocked,close}:{item:Achievement;unlocked:boolean;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const modal=dialog.current;
    if(!modal)return;
    modal.showModal();
    return ()=>{if(modal.open)modal.close();};
  },[]);
  return <dialog ref={dialog} className="achievementDetailDialog" aria-label={item.name}
    onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <AchievementDetailContent item={item} unlocked={unlocked} close={close}/>
  </dialog>;
}

export function AchievementGallery({earned,pending,back,refresh}:{earned:readonly string[]|undefined;pending:boolean;back:()=>void;refresh:()=>void}){
  const [selected,setSelected]=useState<Achievement|null>(null);
  const [category,setCategory]=useState("Original");
  const visible=achievements.filter((a,i)=>category==="Original"?i<8:category==="Skill"?i>=8&&!a.id.startsWith("loyal_"):a.id.startsWith("loyal_"));
  const unlocked=achievements.filter(item=>earned?.includes(item.id)).length;
  return <section className="achievementGalleryScreen" aria-label="Achievements" aria-busy={pending&&earned===undefined}>
    <div className="achievementGalleryHeading">
      <button type="button" aria-label="Back" onClick={back}><ArrowLeft size={22}/></button>
      <h2>Achievements</h2>
    </div>
    {earned===undefined?<div className="achievementGalleryMessage" role="status">
      <p>{pending?"Loading achievements…":"Could not load achievements."}</p>
      {!pending&&<button type="button" className="ghost" onClick={refresh}>Retry</button>}
    </div>:<>
      <div className="achievementGalleryProgress">
        <p><strong>{unlocked} of {achievements.length}</strong> unlocked</p>
        <div className="achievementProgressTrack" role="progressbar" aria-label="Achievements unlocked" aria-valuemin={0} aria-valuemax={achievements.length} aria-valuenow={unlocked}>
          <span style={{width:(unlocked/achievements.length*100)+"%"}}/>
        </div>
      </div>
      <div className="achievementCategories" role="group" aria-label="Achievement categories">{["Original","Skill","Loyalty"].map(c=><button key={c} aria-pressed={c===category} onClick={()=>setCategory(c)}>{c}</button>)}</div>
      <div className="achievementGalleryGrid">
        {visible.map(item=>{
          const isUnlocked=earned.includes(item.id);
          return <button type="button" className="achievementMedalTile" key={item.id} data-unlocked={isUnlocked}
            aria-label={item.name+", "+(isUnlocked?"unlocked":"locked")} aria-haspopup="dialog" onClick={()=>setSelected(item)}>
            <span className="achievementMedalDisplay">
              <MedalArt id={item.id}/>
              <span className="achievementMedalState" aria-hidden="true">{isUnlocked?<Check size={15}/>:<LockKeyhole size={14}/>}</span>
            </span>
            <span className="achievementMedalName">{item.name}</span>
          </button>;
        })}
      </div>
    </>}
    {selected&&earned!==undefined&&<AchievementDetail item={selected} unlocked={earned.includes(selected.id)} close={()=>setSelected(null)}/>}
  </section>;
}
