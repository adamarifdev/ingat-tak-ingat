"use client";
import {cardBacks, tableThemes, playerTitles, type Cosmetics, type Progress} from "../lib/cosmetics";
import {Paged} from "./viewport";
import {Lock,Check} from "lucide-react";
export function Customize({selected,progress,change,loaded}:{selected:Cosmetics;progress:Progress;change:(value:Cosmetics)=>void;loaded:boolean}) {
 return <div className="customize">
  <p>{loaded ? progress.games+" games · "+progress.wins+" wins" : "Loading your game progress…"} · Unlock by playing online.</p>
  <Paged label="Customize" items={[
   <div key="backs"><h3>Card backs</h3><div className="cosmeticGrid">{cardBacks.map(x=><button key={x.id} disabled={x.wins>progress.wins} aria-pressed={selected.back===x.id} onClick={()=>change({...selected,back:x.id})}><span data-back={x.id} className="cosmeticPreview"><span className="card hiddenCard"><b/></span></span><span>{x.name}</span><small>{x.wins>progress.wins?<><Lock size={12}/> {x.wins} wins</>:selected.back===x.id?<><Check size={12}/> Selected</>:"Unlocked"}</small></button>)}</div></div>,
   <div key="themes"><h3>Table themes</h3><div className="cosmeticGrid">{tableThemes.map(x=><button key={x.id} disabled={x.games>progress.games} aria-pressed={selected.theme===x.id} onClick={()=>change({...selected,theme:x.id})}><span data-theme={x.id} className="themePreview"/><span>{x.name}</span><small>{x.games>progress.games?<><Lock size={12}/> {x.games} games</>:selected.theme===x.id?"Selected":"Unlocked"}</small></button>)}</div></div>,
   <div key="titles"><h3>Player titles</h3><div className="cosmeticGrid titleGrid">{playerTitles.map(x=><button key={x.id} disabled={x.wins>progress.wins} aria-pressed={selected.title===x.id} onClick={()=>change({...selected,title:x.id})}><b>{x.name}</b><small>{x.wins>progress.wins?<><Lock size={12}/> {x.wins} wins</>:selected.title===x.id?"Selected":"Unlocked"}</small></button>)}</div><p>Titles and appearance are saved on this device.</p></div>
  ]}/>
 </div>;
}
