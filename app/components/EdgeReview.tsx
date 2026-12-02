"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Point } from "../../lib/contour-base";
import { interpolateX, strokeOffset, type EdgeStroke } from "../../lib/edge-edit";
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

export function EdgeReview({ url, width, height, raw, edge, manualActive, canUndo, pins, onPins, onApply, onUndo, onReset, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<{ start: Point; path: Point[]; id: number } | null>(null);
  const [mode, setMode] = useState<"point" | "trace" | "pin">("point");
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
    if (Math.abs(startX - p.x) > tolerance) return;
    gesture.current = { start: { x: startX, y: p.y }, path: [p], id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraft(null); setBefore(false);
    setPointer(p);
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    const p = photoPoint(event);
    const frame = event.currentTarget.getBoundingClientRect();
    const lensSize = Math.min(110, frame.width * 0.24);
    setLensPosition({
      left: Math.max(0, Math.min(frame.width - lensSize, event.clientX - frame.left - lensSize / 2)),
      top: event.clientY - frame.top - lensSize - 18,
    });
    setPointer(p);
    if (mode === "point") {
      setDraft({ samples: [{ x: p.x - drag.start.x, y: drag.start.y }], pins, feather });
      return;
    }
    const last = drag.path[drag.path.length - 1];
    const direction = Math.sign(last.y - drag.start.y);
    if (Math.abs(p.y - last.y) < 0.5 || (direction && direction * (p.y - last.y) <= 0)) return;
    drag.path.push(p);
    const path = drag.path[0].y < p.y ? drag.path : drag.path.slice().reverse();
    const samples = path.map((sample, index) => {
      const previous = path[Math.max(0, index - 1)];
      const next = path[Math.min(path.length - 1, index + 1)];
      // Average displacement, preserving the underlying vessel curvature.
      const offset = (v: Point) => v.x - interpolateX(edge, v.y);
      return { x: (offset(previous) + 2 * offset(sample) + offset(next)) / 4, y: sample.y };
    });
    setDraft({ samples, pins, feather });
  }

  const photo = <image href={url} x="0" y="0" width={width} height={height} preserveAspectRatio="none" />;
  const curve = <polyline points={line} fill="none" stroke={showRaw ? "#fc7747" : "#00e6cc"} strokeWidth="2" vectorEffect="non-scaling-stroke" />;
  return <dialog ref={dialog} className={styles.dialog} onCancel={onClose} aria-label="Arbeitskante am Foto">
    <header><h2>Kontur von Hand verfeinern</h2><button onClick={onClose} aria-label="Schließen">Schließen</button></header>
    <div className={styles.row}>
      <button aria-pressed={showRaw} onClick={() => setShowRaw(true)}>{manualActive ? "Gesetzte Kante" : "Erkannte Kante"}</button>
      <button aria-pressed={!showRaw && !before} onClick={() => { setBefore(false); setShowRaw(false); }}>Arbeitskante</button>
      {draft && <button aria-pressed={before && !showRaw} onClick={() => { setBefore(true); setShowRaw(false); }}>Vor Änderung</button>}
    </div>
    <div className={styles.frame}>
      <svg ref={svg} aria-label="Vergrößerter Fotoausschnitt" data-testid="edge-editor-image" viewBox={`${x - size / 2} ${y - size / 2} ${size} ${size}`}
        onPointerDown={start} onPointerMove={move}
        onPointerUp={event => { if (gesture.current?.id === event.pointerId) { move(event); gesture.current = null; setPointer(null); } }}
        onPointerCancel={() => { gesture.current = null; setDraft(null); setBefore(false); setPointer(null); }}>
        {photo}{curve}
        {pins.map(row => <circle key={row} cx={interpolateX(edge, row)} cy={row} r={size / 100} fill="#ffda40" />)}
      </svg>
      {pointer && <svg className={styles.loupe} style={lensPosition} aria-hidden="true" viewBox={`${pointer.x - size / 16} ${pointer.y - size / 16} ${size / 8} ${size / 8}`}>{photo}{curve}</svg>}
    </div>
    <div className={styles.row}>
      <label>Zoom <input type="range" min="1" max="10" step=".1" value={zoom} onChange={e => setZoom(Number(e.target.value))} /></label>
      <label>Bildausschnitt <input type="range" min="0" max="100" value={position} onChange={e => setPosition(Number(e.target.value))} /></label>
    </div>
    <div className={styles.row}>
      {([["point","Punkt ziehen"],["trace","Abschnitt nachzeichnen"],["pin","Rille fixieren"]] as const).map(([id,label]) =>
        <button key={id} aria-pressed={mode === id} onClick={() => { setMode(id); setShowRaw(false); setDraft(null); setBefore(false); }}>{label}</button>)}
    </div>
    <p>{mode === "point" ? "Greife die Linie und ziehe sie seitlich an die Gefäßkante." : mode === "trace" ? "Beginne auf der Linie und zeichne bis zum Abschnittsende nach oben oder unten." : "Tippe auf die Höhe der Rille. Erneutes Tippen löst die Fixierung."}</p>
    <div className={styles.row}>
      <button disabled={!draft} onClick={() => { if (draft) onApply(draft); setDraft(null); setBefore(false); setShowRaw(false); }}>Übernehmen</button>
      <button disabled={!draft} onClick={() => { setDraft(null); setBefore(false); }}>Verwerfen</button>
      <button disabled={!canUndo || !!draft} onClick={onUndo}>Rückgängig</button>
      <button disabled={!canUndo && !draft && !pins.length} onClick={() => { setDraft(null); setBefore(false); onReset(); }}>{manualActive ? "Gesetzte Linie wiederherstellen" : "Automatische Linie wiederherstellen"}</button>
    </div>
  </dialog>;
}
