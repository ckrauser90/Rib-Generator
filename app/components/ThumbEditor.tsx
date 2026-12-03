"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Point } from "../../lib/contour-base";
import { interpolateX, smoothHandTrace, strokeOffset, type EdgeStroke } from "../../lib/edge-edit";
import styles from "./thumb-editor.module.css";

type Props = {
  url: string; width: number; height: number; raw: Point[]; edge: Point[]; pins: number[];
  manualActive: boolean; canUndo: boolean; onUndo: () => void; onClose: () => void;
  onApply: (stroke: EdgeStroke) => void; onDetails: () => void;
};
type Camera = { x: number; y: number; scale: number };
const preference = "rib.thumb-offset.v1";
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const coords = (points: Point[]) => points.map(p => `${p.x},${p.y}`).join(" ");
const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.y-b.y);
const midpoint = (a: Point, b: Point) => ({x: (a.x+b.x)/2, y: (a.y+b.y)/2});

export function ThumbEditor({url,width,height,edge,raw,pins,manualActive,canUndo,onApply,onUndo,onClose,onDetails}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const surface = useRef<SVGSVGElement>(null);
  const touches = useRef(new Map<number, Point>());
  const pinch = useRef<{camera: Camera; center: Point; distance: number} | null>(null);
  const path = useRef<Point[]>([]);
  const [straight, setStraight] = useState(false);
  const [lineStart, setLineStart] = useState<Point | null>(null);
  const [offset, setOffset] = useState(112);
  const [bounds, setBounds] = useState({width: 1,height: 1});
  const [custom, setCustom] = useState<Camera | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [live, setLive] = useState<Point[]>([]);
  const [draft, setDraft] = useState<EdgeStroke | null>(null);
  const [compare, setCompare] = useState(false);
  const [options, setOptions] = useState(false);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    try {
      const value = Number(localStorage.getItem(preference));
      if (value >= 48 && value <= 176) setOffset(value);
    } catch { /* Storage is optional. */ }
    const observer = new ResizeObserver(([entry]) => {
      setBounds({width: entry.contentRect.width,height: entry.contentRect.height});
      setCustom(null);
    });
    observer.observe(surface.current!);
    return () => { observer.disconnect(); modal.close(); };
  }, []);
  const top = edge[0].y, bottom = edge[edge.length-1].y;
  const gap = Math.min(offset, bounds.height * .45);
  const fit = Math.max(.001, Math.min((bounds.width-16)/width, (bounds.height-gap-16)/height));
  const camera = custom ?? {scale: fit, x: (bounds.width-fit*width)/2,
    y: (bounds.height-gap-fit*height)/2};
  function position(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {x:e.clientX-rect.left,y:e.clientY-rect.top};
  }
  function record(e: PointerEvent<SVGSVGElement>, pos: Point) {
    const p = {x: clamp((pos.x-camera.x)/camera.scale,0,width),
      y: clamp((pos.y-(e.pointerType === "touch" && !straight ? gap : 0)-camera.y)/camera.scale,top,bottom)};
    setCursor(p);
    const points = path.current;
    const last = points.at(-1);
    if (last && Math.abs(last.y-p.y)<.25) return;
    if (points.length>1 && (last!.y-points[0].y)*(p.y-last!.y)<0) return;
    points.push(p);
    if (!straight) setLive(points.slice());
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || touches.current.size >= 2 || options) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = position(e);
    touches.current.set(e.pointerId,pos);
    if (touches.current.size === 2) {
      const [a,b] = [...touches.current.values()];
      pinch.current = {camera,center:midpoint(a,b),distance:Math.max(1,distance(a,b))};
      path.current=[]; setLive([]); setCursor(null);
    } else {
      path.current=[]; record(e,pos);
    }
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!touches.current.has(e.pointerId)) return;
    const pos=position(e);
    touches.current.set(e.pointerId,pos);
    const start=pinch.current;
    if (!start) { record(e,pos); return; }
    if (touches.current.size!==2) return;
    const [a,b]=[...touches.current.values()];
    const center=midpoint(a,b);
    const scale=clamp(start.camera.scale*distance(a,b)/start.distance,fit,fit*10);
    const ratio=scale/start.camera.scale;
    setCustom({scale,x:center.x-(start.center.x-start.camera.x)*ratio,y:center.y-(start.center.y-start.camera.y)*ratio});
  }
  function propose(points: Point[]) {
    const first = points[0].y, last = points[points.length-1].y;
    const rows = new Set(points.map(p => p.y));
    for (const p of edge) if (p.y > first && p.y < last) rows.add(p.y);
    const samples = [...rows].sort((a,b) => a-b).map(y => ({
      y, x: interpolateX(points,y) - interpolateX(edge,y),
    }));
    setDraft({samples,pins,feather:Math.max(1,(bottom-top)*.015)});
    setCompare(false);
  }

  function finish(e: PointerEvent<SVGSVGElement>, cancelled=false) {
    if (!touches.current.has(e.pointerId)) return;
    if (!cancelled && !pinch.current) {
      record(e,position(e));
      const points=path.current.slice().sort((a,b)=>a.y-b.y);
      if (straight) {
        const pos = position(e);
        const point = {x: clamp((pos.x-camera.x)/camera.scale,0,width),
          y: clamp((pos.y-camera.y)/camera.scale,top,bottom)};
        if (!lineStart) { setLineStart(point); setDraft(null); }
        else if (Math.abs(point.y-lineStart.y) >= 1) {
          propose([lineStart,point].sort((a,b)=>a.y-b.y));
          setLineStart(null);
        }
      } else if (points.length>1) {
        propose(smoothHandTrace(points,bottom-top));
      }
    }
    touches.current.delete(e.pointerId);
    if (!touches.current.size) pinch.current=null;
    path.current=[]; setLive([]); setCursor(null);
  }
  const visible = live.length ? live : draft ? edge.map(p=>({x:p.x+strokeOffset(draft,p.y),y:p.y})) : edge;
  return <dialog ref={dialog} className={styles.editor} aria-label="Arbeitskante am Foto" onCancel={onClose}>
    <header><button onClick={onClose} aria-label="Schließen">Schließen</button><strong>Kontur zeichnen</strong>
      <button aria-expanded={options} onClick={()=>setOptions(!options)}>Optionen</button></header>
    {options && <section className={styles.options}>
      <label>Daumenversatz · {offset} px<input aria-label="Daumenversatz" type="range" min="48" max="176" step="8" value={offset} onChange={e=>{
        const value=Number(e.target.value); setOffset(value); setCustom(null);
        try { localStorage.setItem(preference,String(value)); } catch {}
      }} /></label>
      <button onClick={()=>{setCustom(null);setOptions(false);}}>Ganze Kante zeigen</button>
      <button disabled={!!draft} onClick={onDetails}>Detailwerkzeuge</button>
    </section>}
    <svg ref={surface} className={styles.canvas} aria-label="Zeichenfläche" onPointerDown={down} onPointerMove={move}
      onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)}>
      <g transform={`translate(${camera.x} ${camera.y}) scale(${camera.scale})`}>
        <image href={url} width={width} height={height} preserveAspectRatio="none" />
        <polyline points={coords(visible)} fill="none" stroke="#00e6cc" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        {compare && !cursor && <polyline points={coords(raw)} fill="none" stroke="#ffb751" strokeDasharray="5 5" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
        {lineStart && <circle cx={lineStart.x} cy={lineStart.y} r={5/camera.scale} fill="#ffda59" />}
      </g>
      {[edge[0],edge[edge.length-1]].map((p,i)=><g key={i} transform={`translate(${camera.x+p.x*camera.scale} ${camera.y+p.y*camera.scale})`}>
        <circle r="3" fill="white"/><text dx="7" dy={i ? 16 : -6}>{i ? "Ende" : "Start"}</text></g>)}
      {cursor && <g data-testid="drawing-cursor" transform={`translate(${camera.x+cursor.x*camera.scale} ${camera.y+cursor.y*camera.scale})`}>
        <path d="M-14 0h11m6 0h11M0 -14v11m0 6v11" stroke="#161b18" strokeWidth="5"/>
        <path d="M-14 0h11m6 0h11M0 -14v11m0 6v11" stroke="#ffda59" strokeWidth="2.5"/>
      </g>}
    </svg>
    <footer><div aria-label="Zeichenwerkzeug">{[false,true].map(line =>
      <button key={String(line)} aria-pressed={straight===line} onClick={()=>{
        if(straight!==line){setStraight(line);setLineStart(null);setDraft(null);setCompare(false);}
      }}>{line ? "Gerade setzen" : "Frei zeichnen"}</button>)}</div><p>{compare ? (manualActive ? "Gestrichelt: gesetzte Kontur" : "Gestrichelt: automatische Erkennung") : straight ? (lineStart ? "Tippe auf das Ende der Geraden." : "Tippe direkt auf den Anfang der Geraden.") : "Mit einem Finger zeichnen · Mit zwei Fingern zoomen und verschieben"}</p>
      <div><button disabled={!draft} aria-pressed={compare} onClick={()=>setCompare(!compare)}>Vergleichen</button>
      <button disabled={!draft && !canUndo} onClick={()=>{if(draft){setDraft(null);setCompare(false);}else onUndo();}}>Rückgängig</button>
      <button disabled={!draft} className={styles.apply} onClick={()=>{if(draft){onApply(draft);onClose();}}}>Übernehmen</button></div>
    </footer>
  </dialog>;
}
