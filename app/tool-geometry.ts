import type { PhotoEdgeTransform } from "../lib/edge-edit";
import {
  buildRibToolOutline,
  type Point,
  type ProfileAnchors,
  type ToolHole,
  type ToolOutlineResult,
  type WorkProfileSide,
} from "../lib/contour";

export type ToolGeometryState = {
  photoEdge?: Point[];
  toolProfile: Point[];
  toolOutline: Point[];
  toolHoles: ToolHole[];
  toolAnchors: ProfileAnchors | null;
  resolvedToolWidthMm: number;
  toolAutoWidened: boolean;
};

type BuildToolGeometryStateOptions = {
  photoTransform?: PhotoEdgeTransform;
  activeAnchors?: ProfileAnchors | null;
  imageHeight: number;
  imageWidth: number;
  printFriendliness: number;
  shapeBoost?: number;
  referenceBounds?: { minY: number; maxY: number } | null;
  showAnchors: boolean;
  toolHeightMm: number;
  gripHolesEnabled?: boolean;
  toolWidthMm: number;
  workProfile: Point[];
  workProfileSide: WorkProfileSide;
};

export const createEmptyToolGeometryState = (
  resolvedToolWidthMm: number,
): ToolGeometryState => ({
  toolProfile: [],
  toolOutline: [],
  toolHoles: [],
  toolAnchors: null,
  resolvedToolWidthMm,
  toolAutoWidened: false,
});

export const mapToolOutlineResultToState = (
  ribGeometry: ToolOutlineResult,
  showAnchors: boolean,
): ToolGeometryState => ({
  ...(ribGeometry.photoEdge && { photoEdge: ribGeometry.photoEdge }),
  toolProfile: ribGeometry.workEdge,
  toolOutline: ribGeometry.outline,
  toolHoles: ribGeometry.holes,
  toolAnchors: showAnchors ? ribGeometry.anchors : null,
  resolvedToolWidthMm: ribGeometry.resolvedWidthMm,
  toolAutoWidened: ribGeometry.autoWidened,
});

export const buildToolGeometryState = ({
  photoTransform,
  activeAnchors = null,
  imageHeight,
  imageWidth,
  printFriendliness,
  referenceBounds,
  shapeBoost = 1,
  showAnchors,
  toolHeightMm,
  gripHolesEnabled,
  toolWidthMm,
  workProfile,
  workProfileSide,
}: BuildToolGeometryStateOptions): ToolGeometryState => {
  const ribGeometry = buildRibToolOutline(
    workProfile,
    imageWidth,
    imageHeight,
    toolWidthMm,
    toolHeightMm,
    workProfileSide,
    referenceBounds ?? undefined,
    printFriendliness,
    activeAnchors,
    shapeBoost,
    photoTransform,
    gripHolesEnabled,
  );

  return mapToolOutlineResultToState(ribGeometry, showAnchors);
};
