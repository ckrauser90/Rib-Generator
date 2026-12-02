import type { EdgeStroke } from "../lib/edge-edit";
import { profileRotation } from "./profile-geometry";
import type { Point, WorkProfileSide } from "../lib/contour";
import type { AnchorHandle, ManualAnchorOverride } from "./anchor-utils";
import {
  buildPreparedToolProfile,
  resolveToolAnchors,
  selectActiveAnchors,
} from "./tool-profile-workflow";
import {
  buildToolGeometryState,
  createEmptyToolGeometryState,
  type ToolGeometryState,
} from "./tool-geometry";

type BuildPreparedToolGeometryStateOptions = {
  strokes?: EdgeStroke[];
  anchorEditMode: boolean;
  currentAnchorOverride: ManualAnchorOverride | null;
  currentAnchorsConfirmed: boolean;
  displayedAnchorOverride: ManualAnchorOverride | null;
  draggingAnchor?: AnchorHandle | null;
  horizontalCorrectionDeg?: number;
  imageSize: { width: number; height: number } | null;
  lensPoint?: Point | null;
  printFriendliness: number;
  profile: Point[];
  referenceBounds?: { minY: number; maxY: number } | null;
  shapeBoost?: number;
  toolHeightMm: number;
  gripHolesEnabled?: boolean;
  toolWidthMm: number;
  workProfileSide: WorkProfileSide;
};

export const buildPreparedToolGeometryState = ({
  strokes = [],
  anchorEditMode,
  currentAnchorOverride,
  currentAnchorsConfirmed,
  displayedAnchorOverride,
  draggingAnchor = null,
  horizontalCorrectionDeg = 0,
  imageSize,
  lensPoint = null,
  printFriendliness,
  profile,
  referenceBounds,
  shapeBoost = 1,
  toolHeightMm,
  gripHolesEnabled,
  toolWidthMm,
  workProfileSide,
}: BuildPreparedToolGeometryStateOptions): ToolGeometryState => {
  if (!imageSize || profile.length === 0) {
    return createEmptyToolGeometryState(toolWidthMm);
  }

  const { displayedAnchors, confirmedAnchors } = resolveToolAnchors({
    currentAnchorOverride,
    displayedAnchorOverride,
    draggingAnchor,
    enableLivePreview: true,
    lensPoint,
    profile,
  });
  const activeAnchors = selectActiveAnchors({
    anchorEditMode,
    confirmedAnchors,
    currentAnchorsConfirmed,
    displayedAnchors,
  });
  const { correctedProfile, correctedReferenceBounds } = buildPreparedToolProfile({
    activeAnchors,
    horizontalCorrectionDeg,
    profile,
    referenceBounds,
  });

  if (correctedProfile.length === 0) {
    return createEmptyToolGeometryState(toolWidthMm);
  }

  return buildToolGeometryState({
    photoTransform: { ...profileRotation(profile, horizontalCorrectionDeg), strokes },
    activeAnchors,
    imageHeight: imageSize.height,
    imageWidth: imageSize.width,
    printFriendliness,
    referenceBounds: correctedReferenceBounds,
    shapeBoost,
    showAnchors: anchorEditMode || !currentAnchorsConfirmed,
    toolHeightMm,
    gripHolesEnabled,
    toolWidthMm,
    workProfile: correctedProfile,
    workProfileSide,
  });
};
