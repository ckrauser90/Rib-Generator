"use client";

import { useCallback, useRef, useState } from "react";
import { correctEndpoints } from "./endpoint-correction";
import { stlFileName } from "./stl-file-name";
import type {
  ChangeEvent,
  Dispatch,
  DragEvent,
  MouseEvent,
  PointerEvent,
  RefObject,
  SetStateAction,
} from "react";
import {

  type Point,
  type ProfileAnchors,
  type ToolGeometryValidation,
  type WorkProfileSide,
} from "../lib/contour";
import { getRasterSize, type RasterSource } from "../lib/perspective";
import {
  getClosestProfilePointToPoint,
  mapGestureToImagePoint,
  moveDraftAnchorOverride,
  pickAnchorHandle,
  resolveDraftAnchorOverride,
  type AnchorHandle,
  type ManualAnchorOverride,
} from "./anchor-utils";
import {
  applyAnchorEditingForSide,
  beginAnchorEditingForSide,
  cancelAnchorEditingForSide,
  confirmAnchorsForSide,
  resetCurrentAnchorsForSide,
  type AnchorConfirmationState,
  type AnchorOverrideState,
} from "./anchor-edit-workflow";
import { triggerBrowserDownload } from "./browser-download";
import {
  copyDiagnosticsSnapshot,
  downloadDiagnosticsSnapshot,
} from "./diagnostics-workflow";
import { exportRibOutline } from "../lib/rib-tool-geometry";
import {
  findFirstImageFile,
  prepareImageUpload,
} from "./image-input-workflow";
import {
  buildDiagnosticsSnapshot,
} from "./page-helpers";
import {
  getDraggingAnchorStatus,
  getLoadedImageStatus,
  getSideSelectedStatus,
  pageText,
} from "./page-copy";
import { loadImageFromUrl } from "./preview-canvas";

type UsePageHandlersOptions = {
  automaticBase: Point[] | null;
  anchorEditMode: boolean;
  anchorsConfirmed: AnchorConfirmationState;
  applyUploadedImageState: (nextState: {
    image: RasterSource;
    status: string;
    url: string;
  }) => void;
  bevelStrength: number;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  clearToolGeometry: (resolvedWidthMm?: number) => void;
  contour: Point[];
  currentAnchorOverride: ManualAnchorOverride | null;
  currentAnchorsConfirmed: boolean;
  currentDraftAnchorOverride: ManualAnchorOverride | null;
  currentStepLabel: string;
  curveSmoothing: number;
  draftAnchorOverrides: AnchorOverrideState;
  draggingAnchor: AnchorHandle | null;
  geometryValidation: ToolGeometryValidation;
  geometryWorkProfile: Point[];
  horizontalCorrectionDeg: number;
  imageAnchors: ProfileAnchors | null;
  manualAnchorOverrides: AnchorOverrideState;
  markerConfirmed: boolean;
  markerPlacementMode: boolean;
  printFriendliness: number;
  promptPoint: Point | null;
  referenceBounds: { minY: number; maxY: number } | null;
  resetAnchorWorkflow: () => void;
  resetSelection: () => void;
  resolvedToolWidthMm: number;
  segmenterState: "loading" | "ready" | "error";
  segmenting: boolean;
  setAnchorEditMode: Dispatch<SetStateAction<boolean>>;
  setAnchorsConfirmed: Dispatch<SetStateAction<AnchorConfirmationState>>;
  setDraftAnchorOverrides: Dispatch<SetStateAction<AnchorOverrideState>>;
  setDragActive: Dispatch<SetStateAction<boolean>>;
  setDraggingAnchor: Dispatch<SetStateAction<AnchorHandle | null>>;
  setLensPoint: Dispatch<SetStateAction<Point | null>>;
  setManualAnchorOverrides: Dispatch<SetStateAction<AnchorOverrideState>>;
  setMarkerConfirmed: Dispatch<SetStateAction<boolean>>;
  setMarkerPlacementMode: Dispatch<SetStateAction<boolean>>;
  setPromptPoint: (point: Point | null) => void;
  setStatus: Dispatch<SetStateAction<string>>;
  setWorkProfileSide: Dispatch<SetStateAction<WorkProfileSide>>;
  sourceRaster: RasterSource | null;
  status: string;
  thicknessMm: number;
  toolAutoWidened: boolean;
  toolHeightMm: number;
  toolHoles: { center: Point; radius: number }[];
  toolOutline: Point[];
  toolProfile: Point[];
  toolWidthMm: number;
  usableColumns: number;
  workProfile: Point[];
  workProfileSide: WorkProfileSide;
};

export const usePageHandlers = ({
  automaticBase,
  anchorEditMode,
  anchorsConfirmed,
  applyUploadedImageState,
  bevelStrength,
  canvasRef,
  clearToolGeometry,
  contour,
  currentAnchorOverride,
  currentAnchorsConfirmed,
  currentDraftAnchorOverride,
  currentStepLabel,
  curveSmoothing,
  draftAnchorOverrides,
  draggingAnchor,
  geometryValidation,
  geometryWorkProfile,
  horizontalCorrectionDeg,
  imageAnchors,
  manualAnchorOverrides,
  markerConfirmed,
  markerPlacementMode,
  printFriendliness,
  promptPoint,
  referenceBounds,
  resetAnchorWorkflow,
  resetSelection,
  resolvedToolWidthMm,
  segmenterState,
  segmenting,
  setAnchorEditMode,
  setAnchorsConfirmed,
  setDraftAnchorOverrides,
  setDragActive,
  setDraggingAnchor,
  setLensPoint,
  setManualAnchorOverrides,
  setMarkerConfirmed,
  setMarkerPlacementMode,
  setPromptPoint,
  setStatus,
  setWorkProfileSide,
  sourceRaster,
  status,
  thicknessMm,
  toolAutoWidened,
  toolHeightMm,
  toolHoles,
  toolOutline,
  toolProfile,
  toolWidthMm,
  usableColumns,
  workProfile,
  workProfileSide,
}: UsePageHandlersOptions) => {
  // Guards against a click event firing immediately after a pointer drag ends.
  // Browsers synthesize a click on pointerup even when the pointer moved significantly.
  const lastDragEndTimeRef = useRef(0);
  const lastPointer = useRef<Point | null>(null);
  const dragMovedRef = useRef(false);

  const uploadSequence = useRef(0);
  const [uploadMessage, setUploadMessage] = useState("");
  const handleImageUpload = useCallback(async (file: File) => {
    const sequence = ++uploadSequence.current;
    setUploadMessage("Foto wird geöffnet …");
    try {
      const prepared = await prepareImageUpload({
        createObjectUrl: (blob) => URL.createObjectURL(blob),
        file,
        getLoadedImageStatus,
        loadImageFromUrl,
        maxAspectRatio: 3.2,
        convertHeic: async (blob) => {
          const { heicTo } = await import("heic-to/csp");
          return heicTo({ blob, type: "image/png" });
        },
        revokeObjectUrl: (url) => URL.revokeObjectURL(url),
      });
      if (sequence !== uploadSequence.current) {
        URL.revokeObjectURL(prepared.url);
        return;
      }
      // Keep the original for zooming. Bound mask and canvas memory on phone photos.
      const { width, height } = getRasterSize(prepared.image);
      const scale = Math.min(1, 2048 / Math.max(width, height));
      let raster: RasterSource = prepared.image;
      if (scale < 1) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext("2d");
        if (context) {
          context.drawImage(prepared.image, 0, 0, canvas.width, canvas.height);
          raster = canvas;
        }
      }
      setUploadMessage("");
      applyUploadedImageState({ ...prepared, image: raster });
    } catch {
      if (sequence === uploadSequence.current) {
        setUploadMessage(`„${file.name}“ konnte nicht geöffnet werden. Wähle ein anderes Foto oder speichere es als JPEG oder PNG.`);
      }
    }
  }, [applyUploadedImageState]);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) await handleImageUpload(file);
  };

  const handleCanvasClick = (event: MouseEvent<HTMLCanvasElement>) => {
    if (anchorEditMode) return;
    if (!canvasRef.current || !sourceRaster || segmenterState !== "ready") return;
    // Ignore synthetic click that follows a pointer drag (fires within 150 ms of drag end).
    if (Date.now() - lastDragEndTimeRef.current < 150) return;

    resetAnchorWorkflow();
    setMarkerConfirmed(true);
    clearToolGeometry(toolWidthMm);
    setPromptPoint(
      mapGestureToImagePoint(event, canvasRef.current, sourceRaster),
    );
    setStatus(pageText.segmentationInProgress);
  };

  // Einfacher Ablauf: „Falsch erkannt? Tippe ins Gefäß“ setzt den Klickpunkt neu,
  // auch wenn Start/Ende gerade gezogen wurden (dann gilt die alte Kontur nicht mehr).
  const retargetPrompt = (event: MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || !sourceRaster || segmenterState !== "ready") return false;
    resetAnchorWorkflow();
    setMarkerConfirmed(true);
    clearToolGeometry(toolWidthMm);
    setPromptPoint(mapGestureToImagePoint(event, canvasRef.current, sourceRaster));
    setStatus(pageText.segmentationInProgress);
    return true;
  };

  const activateMarkerPlacement = () => {
    setMarkerPlacementMode(true);
  };

  const confirmMarker = () => {
    if (promptPoint) {
      setMarkerConfirmed(true);
    }
  };

  const selectSide = (side: WorkProfileSide) => {
    setWorkProfileSide(side);
    setAnchorsConfirmed((previous) => confirmAnchorsForSide(previous, side));
    setStatus(getSideSelectedStatus(side));
  };

  const handleCanvasPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || !sourceRaster) return;
    if (!anchorEditMode && workProfile.length < 2) return;

    const handle = pickAnchorHandle(
      event,
      canvasRef.current,
      sourceRaster,
      imageAnchors,
    );

    if (!handle) return;

    if (!anchorEditMode) {
      setDraftAnchorOverrides((previous) => ({
        ...previous,
        [workProfileSide]: resolveDraftAnchorOverride(
          workProfile,
          previous[workProfileSide],
          currentAnchorOverride,
        ),
      }));
      setAnchorEditMode(true);
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    lastPointer.current = null;
    dragMovedRef.current = false;
    setDraggingAnchor(handle);
    setLensPoint(handle === "top" ? imageAnchors?.top ?? null : imageAnchors?.bottom ?? null);
    setStatus(getDraggingAnchorStatus(handle));
  };

  const handleCanvasPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!draggingAnchor || !canvasRef.current || !sourceRaster || workProfile.length < 2) {
      return;
    }

    event.preventDefault();
    const point = mapGestureToImagePoint(event, canvasRef.current, sourceRaster);
    lastPointer.current = point;
    const snappedPoint = getClosestProfilePointToPoint(workProfile, point);

    if (!snappedPoint) return;

    dragMovedRef.current = true;
    setDraftAnchorOverrides((previous) => {
      const nextState = { ...previous };
      nextState[workProfileSide] = moveDraftAnchorOverride({
        confirmedOverride: currentAnchorOverride,
        draftOverride: previous[workProfileSide],
        draggingAnchor,
        profile: workProfile,
        snappedPoint,
      });
      return nextState;
    });
    setLensPoint(automaticBase ? point : snappedPoint);
  };

  const finishAnchorDrag = (event?: PointerEvent<HTMLCanvasElement>) => {
    if (event && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!draggingAnchor) return;
    if (dragMovedRef.current) {
      lastDragEndTimeRef.current = Date.now();
    }

    let message: string = pageText.anchorDraftMoved;
    if (lastPointer.current && sourceRaster && automaticBase?.length && currentDraftAnchorOverride) {
      const draft = currentDraftAnchorOverride;
      const previous = draft.correction?.base === automaticBase ? draft.correction : undefined;
      const size = getRasterSize(sourceRaster);
      const gap = Math.max(6, (workProfile[workProfile.length-1].y-workProfile[0].y)*.04);
      const top = draggingAnchor === "top";
      const pointer = lastPointer.current;
      const target = {x: Math.max(0, Math.min(size.width-1, pointer.x)), y: top
        ? Math.max(0, Math.min(pointer.y, draft.bottomY-gap))
        : Math.min(size.height-1, Math.max(pointer.y, draft.topY+gap))};
      try {
        const correction = correctEndpoints(sourceRaster, automaticBase, workProfileSide,
          top ? target : previous?.top, top ? previous?.bottom : target);
        setDraftAnchorOverrides(state => ({...state, [workProfileSide]: {
          ...draft, [top ? "topY" : "bottomY"]: target.y, correction,
        }}));
      } catch (error) {
        message = error instanceof Error ? error.message : "Endpunkt konnte nicht gesetzt werden.";
      }
    }
    lastPointer.current = null;
    setDraggingAnchor(null);
    setLensPoint(null);
    setStatus(message);
  };

  const resetCurrentAnchors = () => {
    const nextState = resetCurrentAnchorsForSide({
      anchorsConfirmed,
      draftOverrides: draftAnchorOverrides,
      manualOverrides: manualAnchorOverrides,
      side: workProfileSide,
    });

    setManualAnchorOverrides(nextState.manualOverrides);
    setDraftAnchorOverrides(nextState.draftOverrides);
    setAnchorsConfirmed(nextState.anchorsConfirmed);
    setStatus(pageText.anchorsReset);
  };

  const beginAnchorEditing = () => {
    setDraftAnchorOverrides((previous) =>
      beginAnchorEditingForSide({
        currentAnchorOverride,
        draftOverrides: previous,
        profile: workProfile,
        side: workProfileSide,
      }),
    );
    setAnchorEditMode(true);
    setDraggingAnchor(null);
    setLensPoint(null);
    setStatus(pageText.anchorEditActive);
  };

  const cancelAnchorEditing = () => {
    setDraftAnchorOverrides((previous) =>
      cancelAnchorEditingForSide({
        currentAnchorOverride,
        draftOverrides: previous,
        side: workProfileSide,
      }),
    );
    setAnchorEditMode(false);
    setDraggingAnchor(null);
    setLensPoint(null);
    setStatus(pageText.anchorEditCancelled);
  };

  const applyAnchorEditing = () => {
    const nextState = applyAnchorEditingForSide({
      anchorsConfirmed,
      draftOverrides: draftAnchorOverrides,
      imageAnchors,
      manualOverrides: manualAnchorOverrides,
      side: workProfileSide,
    });

    setManualAnchorOverrides(nextState.manualOverrides);
    setAnchorsConfirmed(nextState.anchorsConfirmed);
    setAnchorEditMode(false);
    setDraggingAnchor(null);
    setLensPoint(null);
    setStatus(pageText.anchorsApplied);
  };

  const confirmAutomaticAnchors = () => {
    setAnchorsConfirmed((previous) =>
      confirmAnchorsForSide(previous, workProfileSide),
    );
    setStatus(pageText.anchorsConfirmed);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragActive(false);
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);

    const file = findFirstImageFile(event.dataTransfer.files);
    if (!file) {
      setUploadMessage(pageText.dropImagePrompt);
      return;
    }

    await handleImageUpload(file);
  };

  const handleDownload = () => {
    if (!sourceRaster || !currentAnchorsConfirmed || anchorEditMode || toolOutline.length < 3) {
      setStatus(pageText.downloadNeedsContour);
      return false;
    }
    if (!geometryValidation.valid) {
      setStatus(geometryValidation.errors[0]?.message ?? pageText.geometryNotExportable);
      return false;
    }

    let stl;
    try {
      stl = exportRibOutline(toolOutline, toolHoles, thicknessMm, bevelStrength);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : pageText.geometryNotExportable);
      return false;
    }
    const { buffer, dimensions } = stl;
    triggerBrowserDownload({
      blob: new Blob([buffer], { type: "model/stl" }),
      fileName: stlFileName(dimensions.height, dimensions.width, dimensions.thickness),
    });
    setStatus(pageText.stlExported);
    return true;
  };

  const createDiagnosticsSnapshot = () =>
    buildDiagnosticsSnapshot({
      anchorEditMode,
      bevelStrength,
      contourPoints: contour.length,
      currentAnchorOverride,
      currentAnchorsConfirmed,
      currentDraftAnchorOverride,
      currentStep: currentStepLabel,
      curveSmoothing,
      geometryProfilePoints: geometryWorkProfile.length,
      geometryValidation,
      horizontalCorrectionDeg,
      imageAnchors,
      markerConfirmed,
      markerPlacementMode,
      outlinePoints: toolOutline.length,
      printFriendliness,
      promptPoint,
      referenceBounds,
      requestedHeightMm: toolHeightMm,
      requestedWidthMm: toolWidthMm,
      resolvedToolWidthMm,
      segmenterState,
      segmenting,
      sourceImage: sourceRaster ? getRasterSize(sourceRaster) : null,
      status,
      thicknessMm,
      toolAutoWidened,
      toolHoles: toolHoles.length,
      toolProfilePoints: toolProfile.length,
      usableColumns,
      activeProfilePoints: workProfile.length,
      workProfileSide,
    });

  const copyDiagnostics = async () => {
    try {
      await copyDiagnosticsSnapshot(createDiagnosticsSnapshot());
      setStatus(pageText.diagnosticsCopied);
    } catch {
      setStatus(pageText.diagnosticsCopyFailed);
    }
  };

  const downloadDiagnostics = () => {
    downloadDiagnosticsSnapshot(createDiagnosticsSnapshot());
    setStatus(pageText.diagnosticsDownloaded);
  };

  return {
    activateMarkerPlacement,
    applyAnchorEditing,
    beginAnchorEditing,
    cancelAnchorEditing,
    confirmAutomaticAnchors,
    confirmMarker,
    copyDiagnostics,
    downloadDiagnostics,
    finishAnchorDrag,
    handleCanvasClick,
    handleCanvasPointerDown,
    handleCanvasPointerMove,
    handleDownload,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    handleFile,
    handleImageUpload,
    uploadMessage,
    resetCurrentAnchors,
    resetSelection,
    retargetPrompt,
    selectSide,
  };
};
