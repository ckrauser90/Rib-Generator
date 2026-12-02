"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Point } from "../../lib/contour-base";
import { interpolateX, strokeOffset, type EdgeStroke } from "../../lib/edge-edit";
import { magneticSection } from "../../lib/magnetic-contour";
import { ThumbEditor } from "./ThumbEditor";
import styles from "./edge-review.module.css";

type Props = {
  url: string;
  width: number;
  height: number;
  raw: Point[];
  edge: Point[];
  manualActive: boolean;
  canUndo: boolean;
  pins: number[];
  onPins: (pins: number[]) => void;
  onApply: (stroke: EdgeStroke) => void;
  onUndo: () => void;
  onReset: () => void;
  onClose: () => void;
};

export function EdgeReview(props: Props) {
  const [detail, setDetail] = useState(false);
  return detail ? <DetailEditor {...props} /> : <ThumbEditor {...props} onDetails={() => setDetail(true)} />;
}

function DetailEditor({ url, width, height, raw, edge, manualActive, canUndo, pins, onPins, onApply, onUndo, onReset, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<{ start: Point; path: Point[]; live: Point[]; id: number } | null>(null);
  const [mode, setMode] = useState<"point" | "trace" | "pin">("trace");
  const [before, setBefore] = useState(false);
  const [draft, setDraft] = useState<EdgeStroke | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [lensPosition, setLensPosition] = useState({ left: 4, top: 4 });
  const [showRaw, setShowRaw] = useState(false);
  const [zoom, setZoom] = useState(1.3);
  const [position, setPosition] = useState(50);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const [pixels, setPixels] = useState<ImageData | null>(null);
  useEffect(() => {
    let active = true;
    const image = new Image();
    image.onload = () => {
      if (!active) return;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(image, 0, 0, width, height);
      setPixels(ctx.getImageData(0, 0, width, height));
    };
    image.src = url;
    return () => { active = false; };
  }, [url, width, height]);
  const top = edge[0].y, bottom = edge[edge.length - 1].y;
  const span = Math.max(1, bottom - top);
  const y = top + span * position / 100;
  const x = interpolateX(edge, y);
  const size = span / zoom;
  const feather = Math.max(2, span * 0.045);
  const preview = draft ? edge.map(p => ({ x: p.x + strokeOffset(draft, p.y), y: p.y })) : edge;
  const line = (showRaw ? raw : before ? edge : preview).map(p => `${p.x},${p.y}`).join(" ");
  function photoPoint(event: PointerEvent<SVGSVGElement>) {
    const matrix = svg.current!.getScreenCTM()!;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: Math.max(0, Math.min(width, p.x)), y: Math.min(bottom, Math.max(top, p.y)) };
  }

  function start(event: PointerEvent<SVGSVGElement>) {
    if (showRaw || gesture.current || event.button !== 0) return;
    const p = photoPoint(event);
    setBefore(false);
    if (mode === "pin") {
      const row = edge.reduce((a, b) => Math.abs(a.y - p.y) < Math.abs(b.y - p.y) ? a : b).y;
      onPins(pins.includes(row) ? pins.filter(v => v !== row) : [...pins, row]);
      setDraft(null); setBefore(false);
      return;
    }
    const startX = interpolateX(edge, p.y);
    const tolerance = 24 * size / Math.max(1, svg.current!.getBoundingClientRect().height);
    if (mode === "point" && Math.abs(startX - p.x) > tolerance) return;
    if (mode === "trace" && !pixels) return;
    gesture.current = { start: { x: startX, y: p.y }, path: [p], live: [], id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraft(null); setBefore(false);
    positionLoupe(event, p);
  }

  function positionLoupe(event: PointerEvent<SVGSVGElement>, p: Point) {
    const frame = event.currentTarget.getBoundingClientRect();
    const lensSize = Math.min(110, frame.width * 0.24);
    setLensPosition({
      left: Math.max(0, Math.min(frame.width - lensSize, event.clientX - frame.left - lensSize / 2)),
      top: Math.max(0, Math.min(frame.height - lensSize, event.clientY - frame.top >= lensSize + 18
        ? event.clientY - frame.top - lensSize - 18 : event.clientY - frame.top + 24)),
    });
    setPointer(p);
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    const p = photoPoint(event);
    positionLoupe(event, p);
    if (mode === "point") {
      setDraft({ samples: [{ x: p.x - drag.start.x, y: drag.start.y }], pins, feather });
      return;
    }
    const last = drag.path[drag.path.length - 1];
    const direction = Math.sign(last.y - drag.start.y);
    if (Math.abs(p.y - last.y) < 0.5 || (direction && direction * (p.y - last.y) <= 0)) return;
    drag.path.push(p);
    if (!pixels) return;
    const down = p.y > last.y;
    const samples = magneticSection(pixels, down ? [last, p] : [p, last], edge, searchRadius());
    if (!down) samples.reverse();
    drag.live.push(...(drag.live.length ? samples.slice(1) : samples));
    setDraft({ samples: down ? drag.live.slice() : drag.live.slice().reverse(), pins, feather });
  }

  function searchRadius() {
    return Math.max(3, Math.min(40, Math.round(14 / (svg.current!.getScreenCTM()?.a || 1))));
  }

  function finish(event: PointerEvent<SVGSVGElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    move(event);
    if (mode === "trace" && pixels && drag.path.length > 1) {
      // Reconcile all guide points once on release and join the existing edge
      // inside the marked interval. During movement only solve the new rows.
      const path = drag.path[0].y < drag.path[1].y ? drag.path : drag.path.slice().reverse();
      const samples = magneticSection(pixels, path, edge, searchRadius());
      const first = path[0].y, last = path[path.length-1].y;
      const blend = Math.min(feather, (last-first)/3);
      for (const sample of samples) {
        sample.x *= Math.max(0, Math.min(1, (sample.y-first)/blend, (last-sample.y)/blend));
      }
      samples[0].x = samples[samples.length-1].x = 0;
      setDraft({ samples, pins, feather });
    }
    gesture.current = null;
    setPointer(null);
  }

  function compare(previous: boolean) {
    setBefore(previous);
    setShowRaw(false);
  }

  const targetX = pointer ? interpolateX(preview, pointer.y) : 0;
  const lensSpan = pointer ? Math.max(size / 8, Math.abs(pointer.x - targetX) * 1.65) : size / 8;
  const photo = <image href={url} x="0" y="0" width={width} height={height} preserveAspectRatio="none" />;
  const curve = <polyline points={line} fill="none" stroke={showRaw ? "#fc7747" : "#00e6cc"} strokeWidth="2" vectorEffect="non-scaling-stroke" />;
  return <dialog ref={dialog} className={styles.dialog} onCancel={onClose} aria-label="Arbeitskante am Foto">
    <header><h2>Kontur von Hand verfeinern</h2><button onClick={onClose} aria-label="Schließen">Schließen</button></header>
    <div className={styles.row}>
      <button aria-pressed={showRaw} onClick={() => setShowRaw(true)}>{manualActive ? "Gesetzte Kante" : "Erkannte Kante"}</button>
      <button aria-pressed={!showRaw && !before} onPointerUp={event => { if (event.pointerType === "touch") compare(false); }} onClick={() => compare(false)}>Arbeitskante</button>
      <button disabled={!draft} aria-pressed={before && !showRaw} onPointerUp={event => { if (event.pointerType === "touch") compare(true); }} onClick={() => compare(true)}>Vor Änderung</button>
    </div>
    <div className={styles.frame}>
      <svg ref={svg} aria-label="Vergrößerter Fotoausschnitt" data-testid="edge-editor-image" viewBox={`${x - size / 2} ${y - size / 2} ${size} ${size}`}
        onPointerDown={start} onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={() => { gesture.current = null; setDraft(null); setBefore(false); setPointer(null); }}>
        {photo}{curve}
        {pins.map(row => <circle key={row} cx={interpolateX(edge, row)} cy={row} r={size / 100} fill="#ffda40" />)}
      </svg>
      {pointer && <svg className={styles.loupe} style={lensPosition} aria-hidden="true" viewBox={`${(pointer.x + targetX - lensSpan) / 2} ${pointer.y - lensSpan / 2} ${lensSpan} ${lensSpan}`}>{photo}{curve}
        <circle cx={targetX} cy={pointer.y} r={lensSpan*.05} fill="none" stroke="#00e6cc" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <path d={`M ${pointer.x-lensSpan*.08} ${pointer.y} h ${lensSpan*.16} M ${pointer.x} ${pointer.y-lensSpan*.08} v ${lensSpan*.16}`} stroke="#ffcc58" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>}
    </div>
    <div className={styles.row}>
      <label>Zoom <input type="range" min="1" max="10" step=".1" value={zoom} onChange={e => setZoom(Number(e.target.value))} /></label>
      <label>Bildausschnitt <input type="range" min="0" max="100" value={position} onChange={e => setPosition(Number(e.target.value))} /></label>
    </div>
    <div className={styles.row}>
      {([["point","Punkt ziehen"],["trace","Abschnitt nachzeichnen"],["pin","Rille fixieren"]] as const).map(([id,label]) =>
        <button key={id} aria-pressed={mode === id} onClick={() => { setMode(id); setShowRaw(false); setDraft(null); setBefore(false); }}>{label}</button>)}
    </div>
    <p>{mode === "trace" && !pixels ? "Foto für die Kantensuche wird geladen …" : mode === "point" ? "Greife die Linie und ziehe sie seitlich an die Gefäßkante." : mode === "trace" ? "Streiche grob an der Gefäßwand entlang. Das gelbe Kreuz zeigt deinen Finger, der türkise Ring den Vorschlag." : "Tippe auf die Höhe der Rille. Erneutes Tippen löst die Fixierung."}</p>
    <div className={styles.row}>
      <button disabled={!draft} onClick={() => { if (draft) onApply(draft); setDraft(null); setBefore(false); setShowRaw(false); }}>Übernehmen</button>
      <button disabled={!draft} onClick={() => { setDraft(null); setBefore(false); }}>Verwerfen</button>
      <button disabled={!canUndo || !!draft} onClick={onUndo}>Rückgängig</button>
      <button disabled={!canUndo && !draft && !pins.length} onClick={() => { setDraft(null); setBefore(false); onReset(); }}>{manualActive ? "Gesetzte Linie wiederherstellen" : "Automatische Linie wiederherstellen"}</button>
    </div>
  </dialog>;
}
