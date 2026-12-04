import { assessProfile } from "../lib/vessel-profile/shape-profile";
import type { Point, WorkProfileSide } from "../lib/contour";
import { isE2eMockEnabled, segmentRasterFromPoint } from "../lib/interactive-segmenter";
import { segmentRasterWithBiRefNet } from "../lib/segmenters/birefnet";
import { deriveNormalizedProfileFromMask } from "../lib/profile-normalization";
import { getRasterSize, type RasterSource } from "../lib/perspective";
import { getContourReadyStatus } from "./page-copy";
import { runPhotoCheck } from "./photo-check-workflow";
import type { PhotoCheckResult } from "../lib/photo-check";
import { buildGeometryWorkProfile } from "./profile-geometry";
import {
  type ToolGeometryState,
} from "./tool-geometry";
import { buildPreparedToolGeometryState } from "./tool-geometry-workflow";
import type { ManualAnchorOverride } from "./anchor-utils";
import { BIREFNET_INPUT_SIZE_SETTING, BIREFNET_MODEL_URL, MASK_THRESHOLD, type SegmenterKind } from "./segmenter-choice";

type RunSegmentationWorkflowOptions = {
  anchorEditMode: boolean;
  anchorsConfirmedForSide: boolean;
  cropBottomRatio: number;
  currentAnchorOverride: ManualAnchorOverride | null;
  displayedAnchorOverride: ManualAnchorOverride | null;
  maskSmoothPasses: number;
  printFriendliness: number;
  segmenter: SegmenterKind;
  promptPoint: Point;
  sourceRaster: RasterSource;
  toolHeightMm: number;
  gripHolesEnabled?: boolean;
  toolWidthMm: number;
  workProfileSide: WorkProfileSide;
  curveSmoothing: number;
};

export type SegmentationWorkflowResult = {
  contour: Point[];
  leftWorkProfile: Point[];
  profileImageSize: { height: number; width: number };
  referenceBounds: { maxY: number; minY: number } | null;
  rightWorkProfile: Point[];
  status: string;
  toolGeometryState: ToolGeometryState;
  usableColumns: number;
  /** Hinweise zur Aufnahme; `null`, wenn der Check selbst scheiterte (blockiert nie). */
  photoCheck: PhotoCheckResult | null;
};

const getContourImageData = (
  sourceRaster: RasterSource,
  targetWidth: number,
  targetHeight: number,
) => {
  const contourCanvas = document.createElement("canvas");
  contourCanvas.width = targetWidth;
  contourCanvas.height = targetHeight;
  const contourContext = contourCanvas.getContext("2d");

  if (!contourContext) {
    throw new Error("Kontur-Canvas konnte nicht erstellt werden.");
  }

  contourContext.drawImage(sourceRaster, 0, 0, targetWidth, targetHeight);
  return contourContext.getImageData(0, 0, targetWidth, targetHeight);
};

export const runSegmentationWorkflow = async ({
  anchorEditMode,
  anchorsConfirmedForSide,
  cropBottomRatio,
  currentAnchorOverride,
  curveSmoothing,
  displayedAnchorOverride,
  maskSmoothPasses,
  printFriendliness,
  segmenter,
  promptPoint,
  sourceRaster,
  toolHeightMm,
  gripHolesEnabled,
  toolWidthMm,
  workProfileSide,
}: RunSegmentationWorkflowOptions): Promise<SegmentationWorkflowResult> => {
  const { width, height } = getRasterSize(sourceRaster);
  // Infer directly from the decoded photo. Read pixels only at the returned mask size,
  // avoiding an additional full-resolution RGBA allocation before inference.
  const maskThreshold = MASK_THRESHOLD[segmenter];
  // BiRefNet braucht keinen Klickpunkt; der Punkt wählt danach nur das Gefäß unter
  // mehreren freigestellten Teilen aus (seedPoint der Kontur-Strecke).
  const segmentationResult =
    segmenter === "birefnet" && !isE2eMockEnabled()
      ? await segmentRasterWithBiRefNet(sourceRaster, maskThreshold, {
          inputSize: BIREFNET_INPUT_SIZE_SETTING,
          modelUrl: BIREFNET_MODEL_URL,
        }).catch(
          (error: unknown) => {
            const reason = error instanceof Error ? error.message : String(error);
            throw new Error(`BiRefNet konnte nicht laufen (${reason}). Im Pro-Modus auf MediaPipe zurückstellen.`);
          },
        )
      : await segmentRasterFromPoint(
          sourceRaster,
          { x: promptPoint.x / width, y: promptPoint.y / height },
          maskThreshold,
        );

  const contourSeedPoint = {
    x: (promptPoint.x / width) * segmentationResult.width,
    y: (promptPoint.y / height) * segmentationResult.height,
  };

  const contourImageData = getContourImageData(
    sourceRaster,
    segmentationResult.width,
    segmentationResult.height,
  );

  const contourResult = deriveNormalizedProfileFromMask(
    segmentationResult.binaryMask,
    segmentationResult.width,
    segmentationResult.height,
    {
      smoothPasses: maskSmoothPasses,
      cropBottomRatio,
      seedPoint: contourSeedPoint,
    },
    contourImageData,
    segmentationResult.confidence,
  );

  // Fit in mask coordinates, where colour evidence and both vessel walls align.
  // Return photo coordinates for dragging, the overlay and tool construction.
  const scaleX = width / segmentationResult.width;
  const scaleY = height / segmentationResult.height;
  const toPhoto = ({x,y}: Point) => ({x: x * scaleX, y: y * scaleY});
  const fitWall = (side: WorkProfileSide) => {
    const left = side === "left";
    return assessProfile(left ? contourResult.leftWorkProfile : contourResult.rightWorkProfile,
      {side, points: left ? contourResult.rightWorkProfile : contourResult.leftWorkProfile},
      contourImageData).points.map(toPhoto);
  };
  const leftWorkProfile = fitWall("left");
  const rightWorkProfile = fitWall("right");
  const referenceBounds = {
    minY: contourResult.referenceBounds.minY * scaleY,
    maxY: contourResult.referenceBounds.maxY * scaleY,
  };
  const geometryLeftWorkProfile = buildGeometryWorkProfile(
    leftWorkProfile,
    curveSmoothing,
  );
  const geometryRightWorkProfile = buildGeometryWorkProfile(
    rightWorkProfile,
    curveSmoothing,
  );
  const geometryWorkProfile =
    workProfileSide === "left" ? geometryLeftWorkProfile : geometryRightWorkProfile;
  const toolGeometryState = buildPreparedToolGeometryState({
    anchorEditMode,
    currentAnchorOverride,
    currentAnchorsConfirmed: anchorsConfirmedForSide,
    displayedAnchorOverride,
    imageSize: {
      width, height,
    },
    printFriendliness,
    profile: geometryWorkProfile,
    referenceBounds,
    toolHeightMm,
    gripHolesEnabled,
    toolWidthMm,
    workProfileSide,
  });

  let photoCheck: PhotoCheckResult | null = null;
  try {
    photoCheck = runPhotoCheck({
      imageData: contourImageData,
      contour: contourResult.contour,
      left: contourResult.leftWorkProfile,
      right: contourResult.rightWorkProfile,
      bottomCrop: cropBottomRatio,
    });
  } catch {
    photoCheck = null;
  }

  return {
    photoCheck,
    contour: contourResult.contour.map(toPhoto),
    leftWorkProfile,
    profileImageSize: {width, height},
    referenceBounds,
    rightWorkProfile,
    status: getContourReadyStatus(
      contourResult.usableColumns,
      workProfileSide,
      anchorsConfirmedForSide,
    ),
    toolGeometryState,
    usableColumns: contourResult.usableColumns,
  };
};
