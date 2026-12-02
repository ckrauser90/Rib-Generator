"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { Point, WorkProfileSide } from "../../lib/contour";
import styles from "./edge-review.module.css";

type Props = {
  url: string;
  width: number;
  height: number;
  initialSide: WorkProfileSide;
  onApply: (points: Point[], side: WorkProfileSide) => void;
  onClose: () => void;
};

export function ManualContour({ url, width, height, initialSide, onApply, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [side, setSide] = useState(initialSide);
  const [points, setPoints] = useState<Point[]>([]);
  const [hint, setHint] = useState("");
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  const addPoint = (event: MouseEvent<SVGSVGElement>) => {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    if (x < 0 || x > width || y < 0 || y > height) return;
    if (points.length && y <= points[points.length - 1].y) {
      setHint("Setze den nächsten Punkt unterhalb des letzten Punkts.");
      return;
    }
    setHint("");
    setPoints([...points, { x, y }]);
  };

  const apply = () => {
    // Match the row sampling of a detected profile for smoothing and draggable anchors.
    const profile = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const start = points[i - 1], end = points[i];
      const steps = Math.ceil(end.y - start.y);
      for (let j = 1; j <= steps; j++) {
        const t = j / steps;
        profile.push({ x: start.x + t * (end.x - start.x), y: start.y + t * (end.y - start.y) });
      }
    }
    onApply(profile, side);
  };

  return <dialog ref={dialog} className={styles.dialog} onCancel={onClose} aria-label="Kontur von Hand setzen">
    <header><h2>Kontur von Hand setzen</h2><button onClick={onClose}>Schließen</button></header>
    <div className={styles.row}>
      <label>Gefäßseite <select value={side} onChange={event => setSide(event.target.value as WorkProfileSide)}>
        <option value="left">Links</option><option value="right">Rechts</option>
      </select></label>
    </div>
    <p>Tippe vom oberen Rand bis zum Fuß entlang einer Gefäßseite. Erster und letzter Punkt entsprechen der gemessenen Gefäßhöhe.</p>
    <div className={styles.frame}>
      <svg viewBox={`0 0 ${width} ${height}`} onClick={addPoint} aria-label="Gefäßkante im Foto setzen">
        <image href={url} width={width} height={height} preserveAspectRatio="none" />
        <polyline points={points.map(p => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#00e6cc" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {points.map(p => <circle key={p.y} cx={p.x} cy={p.y} r={Math.max(width,height) / 160} fill="#00e6cc" />)}
      </svg>
    </div>
    <p role="status">{hint || `${points.length} Punkte gesetzt`}</p>
    <div className={styles.row}>
      <button disabled={!points.length} onClick={() => { setPoints(points.slice(0, -1)); setHint(""); }}>Letzten Punkt entfernen</button>
      <button disabled={points.length < 3 || points[points.length - 1].y - points[0].y < 6} onClick={apply}>Kontur übernehmen</button>
    </div>
  </dialog>;
}
