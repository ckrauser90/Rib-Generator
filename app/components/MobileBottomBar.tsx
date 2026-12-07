"use client";

import { ChangeEvent, useCallback, useEffect, useState } from "react";
import styles from "../page.module.css";
import { pageText } from "../page-copy";
import { SegmenterControl } from "./SegmenterControl";
import { ShrinkageControl } from "./ShrinkageControl";
import { SliderControl } from "./SliderControl";
import { SHAPE_BOOST_TOOLTIP, formatShapeBoost } from "../shape-boost";
import type { SegmenterKind } from "../segmenter-choice";

export type MobileTab = "foto" | "profil" | "3d";

export type MobileBottomBarProps = {
  bevelStrength: number;
  canDownload: boolean;
  canFineTune: boolean;
  curveSmoothing: number;
  hasPhoto: boolean;
  hasProfile: boolean;
  heightInput: string;
  horizontalCorrectionDeg: number;
  mobileSheetOpen: boolean;
  mobileTab: MobileTab;
  printFriendliness: number;
  shapeBoost: number;
  shrinkagePercent: number;
  segmenter: SegmenterKind;
  targetHeightMm: number;
  thicknessInput: string;
  widthInput: string;
  onBevelStrengthChange: (value: number) => void;
  onCurveSmoothingChange: (value: number) => void;
  onDownload: () => void;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onHeightBlur: (value: string) => void;
  onHeightInputChange: (value: string) => void;
  onHorizontalCorrectionChange: (value: number) => void;
  onPrintFriendlinessChange: (value: number) => void;
  onReset: () => void;
  onShapeBoostChange: (value: number) => void;
  onShrinkageChange: (percent: number) => void;
  onSegmenterChange: (value: SegmenterKind) => void;
  onTabChange: (tab: MobileTab) => void;
  onThicknessBlur: (value: string) => void;
  onThicknessInputChange: (value: string) => void;
  onToggleSheet: () => void;
  onWidthBlur: (value: string) => void;
  onWidthInputChange: (value: string) => void;
};

type SheetSection = "form" | "masse";

export function MobileBottomBar({
  bevelStrength,
  canDownload,
  canFineTune,
  curveSmoothing,
  hasPhoto,
  hasProfile,
  heightInput,
  horizontalCorrectionDeg,
  mobileSheetOpen,
  mobileTab,
  printFriendliness,
  shapeBoost,
  shrinkagePercent,
  segmenter,
  targetHeightMm,
  thicknessInput,
  widthInput,
  onBevelStrengthChange,
  onCurveSmoothingChange,
  onDownload,
  onFileChange,
  onHeightBlur,
  onHeightInputChange,
  onHorizontalCorrectionChange,
  onPrintFriendlinessChange,
  onReset,
  onShapeBoostChange,
  onShrinkageChange,
  onSegmenterChange,
  onTabChange,
  onThicknessBlur,
  onThicknessInputChange,
  onToggleSheet,
  onWidthBlur,
  onWidthInputChange,
}: MobileBottomBarProps) {
  const [sheetSection, setSheetSection] = useState<SheetSection>("form");
  const [toast, setToast] = useState<string | null>(null);
  const [openTipId, setOpenTipId] = useState<string | null>(null);

  useEffect(() => {
    const close = () => setOpenTipId(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const step = !hasPhoto ? 1 : !hasProfile ? 2 : 3;
  const steps = [
    { label: "Foto",   done: hasPhoto,   active: step === 1 },
    { label: "Profil", done: hasProfile, active: step === 2 },
    { label: "3D",     done: false,      active: step === 3 },
  ];

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  }, []);

  const handleProfilTab = () => {
    if (!hasPhoto) { showToast("Erst Foto hochladen"); return; }
    onTabChange("profil");
  };

  const handle3dTab = () => {
    if (!hasProfile) { showToast(!hasPhoto ? "Erst Foto hochladen" : "Erst Profil festlegen"); return; }
    onTabChange("3d");
  };

  const tabHandlers: Record<MobileTab, () => void> = {
    foto: () => onTabChange("foto"),
    profil: handleProfilTab,
    "3d": handle3dTab,
  };

  return (
    <div className={styles.mobileBottomBar}>
      {toast && <div className={styles.mobileToast}>{toast}</div>}

      {/* Step indicator doubles as tab navigator — replaces old tab row */}
      <nav className={styles.mobileStepNav} aria-label="Schritte">
        {steps.map((s, i) => {
          const tab = (["foto", "profil", "3d"] as MobileTab[])[i];
          const isSelected = mobileTab === tab;
          const isLocked = (tab === "profil" && !hasPhoto) || (tab === "3d" && !hasProfile);
          return (
            <span key={s.label} className={styles.mobileStepItem}>
              {i > 0 && (
                <span className={`${styles.mobileStepLine} ${steps[i - 1].done ? styles.mobileStepLineDone : ""}`} />
              )}
              <button
                type="button"
                className={`${styles.mobileStepBtn} ${s.done ? styles.mobileStepBtnDone : isSelected ? styles.mobileStepBtnActive : ""} ${isLocked ? styles.mobileStepBtnLocked : ""}`}
                onClick={tabHandlers[tab]}
                aria-current={isSelected ? "step" : undefined}
                aria-disabled={isLocked}
              >
                <span className={styles.mobileStepDot}>
                  {s.done
                    ? <svg width="9" height="9" viewBox="0 0 12 12" fill="none"><polyline points="2 6 5 9 10 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    : <span className={styles.mobileStepNum}>{i + 1}</span>}
                </span>
                <span className={`${styles.mobileStepLabel} ${isSelected ? styles.mobileStepLabelActive : ""}`}>{s.label}</span>
              </button>
            </span>
          );
        })}
      </nav>

      <div className={styles.mobileActions}>
        <label className={styles.mobileFab}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="12" cy="13" r="4" stroke="currentColor" strokeWidth="2" />
          </svg>
          <input
            type="file"
            accept="image/*"
            data-testid="upload-input-mobile"
            onChange={onFileChange}
            className={styles.hiddenInput}
          />
        </label>

        <button type="button" className={styles.mobileSheetToggle} onClick={onToggleSheet} data-testid="mobile-sheet-toggle">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden
            style={{ transform: mobileSheetOpen ? "rotate(180deg)" : undefined, transition: "transform 0.25s" }}
          >
            <polyline points="18 15 12 9 6 15" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Einstellungen
        </button>

        <button type="button" className={styles.mobileFabDownload} onClick={onDownload} disabled={!canDownload}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="7 10 12 15 17 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="12" y1="15" x2="12" y2="3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div data-testid="mobile-sheet" className={`${styles.mobileSheet} ${mobileSheetOpen ? styles.mobileSheetOpen : ""}`}>
        {/* Section switcher */}
        <div className={styles.mobileSheetTabs}>
          <button
            type="button"
            data-testid="mobile-sheet-tab-form"
            className={`${styles.mobileSheetTabBtn} ${sheetSection === "form" ? styles.mobileSheetTabActive : ""}`}
            onClick={() => setSheetSection("form")}
          >
            Form
          </button>
          <button
            type="button"
            data-testid="mobile-sheet-tab-masse"
            className={`${styles.mobileSheetTabBtn} ${sheetSection === "masse" ? styles.mobileSheetTabActive : ""}`}
            onClick={() => setSheetSection("masse")}
          >
            Maße
          </button>
        </div>

        {sheetSection === "form" && (
          <div className={styles.mobileSheetContent}>
            <SliderControl
              label="Glättung" value={curveSmoothing} min={0} max={100} step={1} defaultValue={10}
              tooltip="Glättet die erkannte Kontur. Höhere Werte erzeugen weichere Kurven."
              disabled={!canFineTune} onChange={onCurveSmoothingChange}
              tipId="smooth" openTipId={openTipId} onTipOpen={setOpenTipId} />
            <SliderControl
              label="Druckoptimierung" value={printFriendliness} min={0} max={100} step={1} defaultValue={40}
              tooltip="Optimiert das Profil für den 3D-Druck. Vermeidet Überhänge und dünne Stellen."
              disabled={!canFineTune} onChange={onPrintFriendlinessChange}
              tipId="print" openTipId={openTipId} onTipOpen={setOpenTipId} />
            <SliderControl
              label="Formverstärkung" value={shapeBoost} min={1} max={2.5} step={0.1} defaultValue={1}
              formatValue={formatShapeBoost}
              tooltip={SHAPE_BOOST_TOOLTIP}
              disabled={!canFineTune} onChange={onShapeBoostChange}
              testId="mobile-shape-boost-slider"
              tipId="boost" openTipId={openTipId} onTipOpen={setOpenTipId} />
            <SliderControl
              label="3D-Fase" value={bevelStrength} min={0} max={100} step={1} defaultValue={68}
              tooltip="Bestimmt die Fase an Außenkante und Grifflöchern auf beiden Seiten des Ribs."
              disabled={!canFineTune} onChange={onBevelStrengthChange}
              tipId="bevel" openTipId={openTipId} onTipOpen={setOpenTipId} />
            <SliderControl
              label="Horizont" value={horizontalCorrectionDeg} min={-8} max={8} step={0.25} defaultValue={0}
              unit="°" formatValue={(v) => `${v.toFixed(1)}°`}
              tooltip="Korrigiert leicht gekippte Aufnahmen für die Rib-Geometrie. Doppeltippen setzt zurück."
              disabled={!canFineTune} onChange={onHorizontalCorrectionChange}
              tipId="horizon" openTipId={openTipId} onTipOpen={setOpenTipId} />
          </div>
        )}

        {sheetSection === "masse" && (
          <div className={styles.mobileSheetContent}>
            <div className={styles.mobileDimRow}>
              <label className={styles.mobileDimGroup}>
                <span className={styles.mobileSliderLabel}>Höhe gebrannt</span>
                <input type="number" className={styles.mobileNumInputLarge} min="60" max="180" step="1"
                  data-testid="mobile-height-input"
                  value={heightInput}
                  onChange={(e) => onHeightInputChange(e.target.value)}
                  onBlur={(e) => onHeightBlur(e.target.value)}
                  disabled={!canFineTune} />
              </label>
              <label className={styles.mobileDimGroup}>
                <span className={styles.mobileSliderLabel}>Breite (mm)</span>
                <input type="number" className={styles.mobileNumInputLarge} min="35" max="120" step="1"
                  data-testid="mobile-width-input"
                  value={widthInput}
                  onChange={(e) => onWidthInputChange(e.target.value)}
                  onBlur={(e) => onWidthBlur(e.target.value)}
                  disabled={!canFineTune} />
              </label>
              <label className={styles.mobileDimGroup}>
                <span className={styles.mobileSliderLabel}>Dicke (mm)</span>
                <input type="number" className={styles.mobileNumInputLarge} min="2" max="10" step="0.1"
                  data-testid="mobile-thickness-input"
                  value={thicknessInput}
                  onChange={(e) => onThicknessInputChange(e.target.value)}
                  onBlur={(e) => onThicknessBlur(e.target.value)}
                  disabled={!canFineTune} />
              </label>
            </div>
            <ShrinkageControl
              percent={shrinkagePercent}
              targetHeightMm={targetHeightMm}
              variant="mobile"
              onChange={onShrinkageChange}
            />
            <SegmenterControl value={segmenter} variant="mobile" onChange={onSegmenterChange} />
            <button type="button" className={styles.mobileResetBtn} onClick={onReset}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M3 12a9 9 0 109-9M3 12V6m0 6H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {pageText.anchorResetLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
