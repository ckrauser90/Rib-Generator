"use client";
import {useEffect,useId,useRef,useState} from "react";
import type {Point, ToolHole} from "../../lib/contour-base";
import {interpolateX,type EdgeStroke} from "../../lib/edge-edit";
import {workshopPreview,workshopStroke,workshopWidths,type WorkshopTool} from "../../lib/workshop-profile";
import styles from "./workshop.module.css";

const tools: [WorkshopTool,string,string][]=[
  ["smooth","Glätten","M2 14 Q21 -4 40 14"],["straight","Gerade ziehen","M2 15 L40 2"],
  ["bow","Wölbung betonen","M2 3 C9 3 10 15 21 15 S33 3 40 3"],["tip","Spitze betonen","M2 15 Q13 15 21 2 Q29 15 40 15"]
];
const presets=(Object.keys(workshopWidths) as (keyof typeof workshopWidths)[]);
const coordinates=(pts:Point[])=>pts.map(p=>p.x+","+p.y).join(" ");
type Props={profile:Point[];outline:Point[];holes:ToolHole[];photo:Point[];side:"left"|"right";angle:number;
  canUndo:boolean;onApply:(s:EdgeStroke)=>void;onUndo:()=>void;onClose:()=>void};

export function Workshop({profile,outline,holes,photo,side,angle,canUndo,onApply,onUndo,onClose}:Props){
  const dialog=useRef<HTMLDialogElement>(null), svg=useRef<SVGSVGElement>(null);
  const drawing=useId().replace(/:/g,"");
  const [tool,setTool]=useState<WorkshopTool>("smooth"),[active,setActive]=useState(false);
  const [y,setY]=useState(profile[Math.floor(profile.length/2)].y);
  const [strength,setStrength]=useState(8),[preset,setPreset]=useState<keyof typeof workshopWidths>("Mittel");
  const [custom,setCustom]=useState<number|null>(null),[depth,setDepth]=useState(0),[pro,setPro]=useState(false);
  const [frameScale,setFrameScale]=useState(1);
  const gesture=useRef<{id:number;start:number;depth:number;pull:boolean}|null>(null);
  useEffect(()=>{const d=dialog.current!;d.showModal();return ()=>d.close()},[]);
  useEffect(()=>{const node=svg.current!;const update=()=>setFrameScale(node.getScreenCTM()?.a||1);
    const observer=new ResizeObserver(update);observer.observe(node);update();return ()=>observer.disconnect()},[profile]);
  const {profile:next,from,to,center,hasBasin}=workshopPreview(profile,y,tool,strength,preset,custom,depth);
  const shown=active?next:profile;
  const stroke=active&&photo.length===profile.length?workshopStroke(profile,next,photo,side,angle):null;
  const x=interpolateX(shown,center.y);
  const minX=Math.min(...outline.map(p=>p.x)), maxX=Math.max(...outline.map(p=>p.x));
  const top=profile[0].y, height=profile[profile.length-1].y-top;
  const knobX=x+(x>(maxX+minX)/2?-1:1)*30/frameScale;
  const knobY=center.y+(center.y>top+height/2?-1:1)*45/frameScale;
  const outlinePoints=[outline[0],...shown,...outline.slice(profile.length+1)];
  const changed=active?shown.filter(p=>p.y>=from&&p.y<=to):[];
  function choose(clientX:number,clientY:number){
    const matrix=svg.current?.getScreenCTM();if(!matrix)return;
    const point=new DOMPoint(clientX,clientY).matrixTransform(matrix.inverse());
    setY(Math.max(top,Math.min(top+height,point.y)));
  }
  function clear(){setActive(false);setDepth(0)}
  return <dialog ref={dialog} className={styles.dialog} aria-label="Kante bearbeiten" onCancel={onClose}>
    <header><h2>Kante bearbeiten</h2><button onClick={onClose}>Schließen</button></header>
    <p aria-live="polite">{active?(tool==="bow"&&!hasBasin?"An dieser Kante wurde keine Wölbung zwischen zwei Spitzen erkannt.":"Orange gestrichelt zeigt die bisherige Kante."):"Tippe auf die Höhe der Stelle und wähle ein Werkzeug."}</p>
    <div className={styles.board}>
      <svg ref={svg} aria-label="Arbeitskante auswählen" viewBox={`${minX-8} ${top-6} ${maxX-minX+16} ${height+12}`}
        onPointerDown={e=>{if(gesture.current||e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);
          const pull=(e.target as Element).hasAttribute("data-griff");gesture.current={id:e.pointerId,start:e.clientX,depth,pull};
          if(!pull)choose(e.clientX,e.clientY)}}
        onPointerMove={e=>{const g=gesture.current;if(g?.id!==e.pointerId)return;
          if(g.pull){setDepth(Math.min(4,Math.max(-4,Math.round((g.depth+(e.clientX-g.start)/frameScale)*10)/10)));setActive(true)}
          else choose(e.clientX,e.clientY)}}
        onPointerUp={()=>{gesture.current=null}} onPointerCancel={()=>{gesture.current=null}}>
        <g id={drawing}><polygon points={coordinates(outlinePoints)} fill="#627551"/>
          {holes.map((h,i)=><circle key={i} cx={h.center.x} cy={h.center.y} r={h.radius} fill="#fffef8"/>)}
          {active&&<><polyline points={coordinates(profile.filter(p=>p.y>=from&&p.y<=to))} className={styles.old}/>
            <polyline points={coordinates(changed)} className={styles.line}/>
            {[from,to].map((v,i)=><circle key={i} cx={interpolateX(shown,v)} cy={v} r={height*.009} fill="white" stroke="#345843"/>)}</>}
          <path d={`M${x-1.6} ${center.y}h3.2 M${x} ${center.y-1.6}v3.2`} stroke="#af510a" strokeWidth="2"/>
        </g>
        {pro&&<circle data-griff="" cx={knobX} cy={knobY} r={22/frameScale} fill="#cedcc5" stroke="#667957"/>}
      </svg>
      <figure><figcaption>Lupe</figcaption><svg viewBox={`${x-9} ${center.y-9} 18 18`}><use href={"#"+drawing}/></svg></figure>
    </div>
    <div className={styles.tools}>{tools.map(([id,label,icon])=><button key={id} aria-pressed={active&&tool===id}
      onClick={()=>{setTool(id);setActive(true);setDepth(0);setStrength(8)}}><svg viewBox="0 0 42 17"><path d={icon}/></svg>{label}</button>)}</div>
    {active&&<><fieldset><legend>Bereich</legend><div>{presets.map(w=><button key={w} aria-pressed={custom===null&&preset===w} onClick={()=>{setCustom(null);setPreset(w)}}>{w}</button>)}</div></fieldset>
      <div className={styles.amount}><button disabled={strength===1} onClick={()=>setStrength(strength-1)}>− Weniger</button><output>{strength} / 20</output>
      <button disabled={strength===20} onClick={()=>setStrength(strength+1)}>Mehr +</button></div></>}
    <details onToggle={e=>setPro(e.currentTarget.open)}><summary>Profi-Modus</summary>
      <label>Bereich <input type="range" min="2" max={Math.max(36,to-from)} step=".1" value={custom??to-from}
        onChange={e=>{setCustom(+e.target.value);setActive(true)}}/>{(to-from).toFixed(1)} mm</label>
      <label>Tiefe <input type="range" min="-4" max="4" step=".1" value={depth}
        onChange={e=>{setDepth(+e.target.value);setActive(true)}}/>{depth.toFixed(1)} mm</label>
    </details>
    <footer><button disabled={!canUndo} onClick={()=>{onUndo();clear()}}>Zurücknehmen</button>
    <button disabled={!stroke} onClick={()=>{if(stroke){onApply(stroke);clear()}}}>Übernehmen</button></footer>
  </dialog>;
}
