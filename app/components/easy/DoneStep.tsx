"use client";

// Schritt 3: Die fertige Rib als 3D-Modell, Maße und STL-Download (Entwurf A3).
//
// Alles Weitere (Glättung, Fase, Dicke, Formverstärkung) liegt im Pro-Modus.
// Kann die STL nicht erzeugt werden, steht der Grund direkt über dem Knopf.

import { useMemo, useState } from "react";
import { createRibExtrudeGeometry, measureRibGeometry } from "../../../lib/rib-tool-geometry";
import { stlFileName } from "../../stl-file-name";
import { PhotoComparison, type PhotoComparisonData } from "./PhotoComparison";
import type { Point, ToolHole, WorkProfileSide } from "../../../lib/contour";
import { Rib3DPreview } from "../../rib-3d-preview";
import { formatMm } from "../../shrinkage";
import styles from "./easy.module.css";

export type DoneStepProps = {
  review: React.ReactNode;
  gripControl: React.ReactNode;
  widthInput: string;
  onWidthInput: (width: string) => void;
  onWidthCommit: (width: string) => void;
  toolAutoWidened: boolean;
  comparison: PhotoComparisonData;
  bevelStrength: number;
  blockedReason: string | null;
  canDownload: boolean;
  ribHeightMm: number;
  shrinkagePercent: number;
  targetHeightMm: number;
  thicknessMm: number;
  toolHoles: ToolHole[];
  toolOutline: Point[];
  workProfileSide: WorkProfileSide;
  onDownload: () => boolean;
  downloadStatus: string;
  onNewPhoto: () => void;
  onOpenPro: () => void;
};

export function DoneStep({
  review,
  gripControl,
  widthInput,
  onWidthInput,
  onWidthCommit,
  toolAutoWidened,
  comparison,
  bevelStrength,
  blockedReason,
  canDownload,
  ribHeightMm,
  shrinkagePercent,
  targetHeightMm,
  thicknessMm,
  toolHoles,
  toolOutline,
  workProfileSide,
  onDownload,
  downloadStatus,
  onNewPhoto,
  onOpenPro,
}: DoneStepProps) {
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [view, setView] = useState<"photo" | "3d">("3d");
  const dimensions = useMemo(() => {
    if (toolOutline.length < 3) return null;
    const geometry = createRibExtrudeGeometry(toolOutline, toolHoles, thicknessMm, bevelStrength);
    const measured = measureRibGeometry(geometry);
    geometry.dispose();
    return measured;
  }, [toolOutline, toolHoles, thicknessMm, bevelStrength]);

  return (
    <>
      <div className={styles.intro}>
        <h1 className={styles.title}>Deine Rib ist bereit</h1>
        <p className={styles.lead}>
          Aus der {workProfileSide === "left" ? "linken" : "rechten"} Kontur deines Gefäßes. Gefäßhöhe gebrannt {formatMm(targetHeightMm)}, nass {formatMm(ribHeightMm)} bei {shrinkagePercent.toLocaleString("de-DE")} % Schwindung.
        </p>
      </div>

      <div className={`${styles.visual} ${styles.previewFrame}`} data-testid="easy-3d">
        <div className={styles.previewChoice} role="group" aria-label="Ansicht wählen">
          <button type="button" aria-pressed={view === "photo"} onClick={() => setView("photo")} data-testid="easy-view-photo">Am Foto</button>
          <button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")} data-testid="easy-view-3d">3D</button>
        </div>
        {view === "photo" ? <PhotoComparison {...comparison} /> : toolOutline.length > 1 ? (
          <Rib3DPreview outline={toolOutline} holes={toolHoles} thicknessMm={thicknessMm} bevelStrength={bevelStrength} className={styles.preview3d} />
        ) : (
          <p className={styles.muted}>Noch keine Rib – geh einen Schritt zurück.</p>
        )}
        <span className={styles.chipBottom}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M21 12a9 9 0 1 1-3-6.7" /><polyline points="21 3 21 9 15 9" />
          </svg>
          {view === "3d" ? "Wischen zum Drehen" : "Gestrichelt: Kontur · Grün: gewählte Kante"}
        </span>
      </div>

      <div className={styles.controls}>
        <div className={styles.card}>
          <div className={styles.heightRow}>
            <label htmlFor="easy-width">Gewünschte Breite</label>
            <div className={styles.heightValue}>
              <input id="easy-width" type="number" inputMode="decimal" min="35" max="120" step="0.5"
                value={widthInput} onChange={event => onWidthInput(event.target.value)}
                onBlur={event => onWidthCommit(event.currentTarget.value)}
                onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} /> mm
            </div>
          </div>
          {gripControl}
          {toolAutoWidened && <span className={styles.muted}>Die Gefäßkontur und der nötige Materialrand ergeben eine größere Breite.</span>}
        </div>
        {dimensions && <dl className={styles.tiles} aria-label="Werkzeugaußenmaße">
          <div><dt>Werkzeughöhe</dt><dd data-testid="easy-rib-height">{formatMm(dimensions.height)}</dd></div>
          <div><dt>Breite</dt><dd>{formatMm(dimensions.width)}</dd></div>
          <div><dt>Dicke</dt><dd>{formatMm(dimensions.thickness)}</dd></div>
        </dl>}

        {(blockedReason || downloadFailed) && <p role="alert" className={styles.errorNote}>{blockedReason ?? downloadStatus}</p>}

        <button type="button" className={styles.primaryButton} disabled={!canDownload} onClick={() => setDownloadFailed(!onDownload())} data-testid="easy-download-button">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          STL herunterladen
        </button>

        {dimensions && <p className={styles.downloadHint} data-testid="easy-download-name">{stlFileName(dimensions.height, dimensions.width, dimensions.thickness)}<br /><span>Im Slicer: Millimeter · 100 % Größe</span></p>}

        {review}
        <button type="button" className={styles.proCard} onClick={onOpenPro} data-testid="easy-pro-button">
          <span className={styles.proIcon} aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" />
            </svg>
          </span>
          <span className={styles.proText}>
            <strong>Details anpassen</strong>
            <span className={styles.muted}>Glättung, Fase, Dicke, Formverstärkung</span>
          </span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><polyline points="9 18 15 12 9 6" /></svg>
        </button>

        <button type="button" className={styles.textButton} onClick={onNewPhoto}>Neues Foto</button>
      </div>
    </>
  );
}
