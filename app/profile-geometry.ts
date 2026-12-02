import { type Point } from "../lib/contour";
import { DEFAULT_NOTCH_OPTIONS, findNotchIndices, whittakerLambdaForPeriod, whittakerSmooth } from "../lib/curve-fitting";
import { smoothWorkProfileCurve } from "../lib/profile-normalization";

const DISPLAY_PROFILE_MAX_DRIFT_PX = 0.9;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const smoothstep = (t: number) => {
  const clamped = clamp(t, 0, 1);
  return clamped * clamped * (3 - 2 * clamped);
};

/**
 * Geometrieprofil für Rib und STL: die erkannte Kante, geglättet nach dem Regler
 * „Glättung“. Die Stärke ist relativ zur Profilhöhe festgelegt, damit sie nicht von
 * der Fotoauflösung abhängt: 0 entfernt nur Wellen unter 0,5 % der Höhe (Pixelreste),
 * 10 (Standard) Wellen unter gut 1 %, 100 Wellen unter 6 %. Anders als früher wird
 * das Ergebnis nicht wieder mit der Rohkante gemischt – sonst blieben die Zacken.
 * Anfang und Ende sind stärker gewichtet, damit Rand und Fuß an ihrer Stelle bleiben.
 * Deutliche lokale Wölbungen und Rillen werden vorab auf einer Referenzhöhe von
 * 120 mm erkannt und stärker gewichtet; Pixelrauschen wird dabei vorgeglättet.
 * Die Rohkante selbst bleibt unverändert die Quelle (siehe CLAUDE.md).
 */
export const buildGeometryWorkProfile = (profile: Point[], smoothingStrength: number) => {
  if (profile.length < 7) {
    return profile.slice();
  }

  const heightPx = Math.abs(profile[profile.length - 1].y - profile[0].y);
  if (heightPx < 1) {
    return profile.slice();
  }

  const samplesPerPx = (profile.length - 1) / heightPx;
  const periodFraction = 0.005 + clamp(smoothingStrength / 100, 0, 1) * 0.055;
  const periodSamples = Math.max(2, periodFraction * heightPx * samplesPerPx);
  const edgeZone = Math.max(2, Math.round(periodSamples / 2));
  // Detect persistent shape features before stronger smoothing. Look on both
  // reflected sides: a vessel bulge must be protected just like the groove beside it.
  // Canonical millimetres keep feature thresholds independent of photo resolution.
  const toMm = 120 / heightPx;
  const originX = profile[0].x;
  const canonical = profile.map((point) => ({ x: (point.x - originX) * toMm, y: (point.y - profile[0].y) * toMm }));
  // A round lobe needs no sharp corner. Keep the existing depth, neighbourhood
  // and noise thresholds, but do not require the turn angle used for sharp notches.
  const featureOptions = { ...DEFAULT_NOTCH_OPTIONS, minAngleDeg: 0 };
  const features = [...new Set([
    ...findNotchIndices(canonical, featureOptions),
    ...findNotchIndices(canonical.map((point) => ({ x: -point.x, y: point.y })), featureOptions),
  ])];
  const featureRadius = Math.max(2, periodSamples / 3);
  // Near persistent features keep the effective filter at the pixel-cleanup
  // wavelength (0.5% of profile height), even when global smoothing is stronger.
  const featureGain = Math.pow(periodFraction / 0.005, 4) - 1;
  const weights = profile.map((_, index) => {
    const distanceToEdge = Math.min(index, profile.length - 1 - index);
    const featureWeight = features.reduce((weight, feature) => {
      const distance = (index - feature) / featureRadius;
      return Math.max(weight, featureGain * Math.exp(-distance * distance));
    }, 0);
    return 1 + (1 - smoothstep(distanceToEdge / edgeZone)) * 5.5 + featureWeight;
  });
  const smoothedXs = whittakerSmooth(
    profile.map((point) => point.x),
    whittakerLambdaForPeriod(periodSamples),
    weights,
  );

  return profile.map((point, index) => ({ x: smoothedXs[index], y: point.y }));
};

export const buildDisplayWorkProfile = (profile: Point[], smoothingStrength: number) => {
  if (profile.length < 2) {
    return profile.slice();
  }

  if (profile.length < 7) {
    return profile.map((point) => ({ ...point }));
  }

  const windowRadius = 3 + Math.round(smoothingStrength / 28);
  const blend = Math.min(0.18 + (smoothingStrength / 100) * 0.36, 0.54);
  const smoothed = smoothWorkProfileCurve(profile, {
    windowRadius,
    blend,
  });

  return smoothed.map((point, index) => ({
    x: clamp(
      point.x,
      profile[index].x - DISPLAY_PROFILE_MAX_DRIFT_PX,
      profile[index].x + DISPLAY_PROFILE_MAX_DRIFT_PX,
    ),
    y: profile[index].y,
  }));
};

export const buildDisplayContour = (leftProfile: Point[], rightProfile: Point[]) => {
  if (leftProfile.length === 0 || rightProfile.length === 0) {
    return [];
  }

  return [...leftProfile, ...rightProfile.slice().reverse()];
};

export const getProfileBounds = (profile: Point[]) => {
  if (profile.length === 0) {
    return null;
  }

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const point of profile) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }

  return { minX, maxX, minY, maxY };
};

export function profileRotation(profile: Point[], angleDeg: number) {
  const bounds = getProfileBounds(profile);
  const cx = bounds ? (bounds.minX + bounds.maxX) / 2 : 0;
  const cy = bounds ? (bounds.minY + bounds.maxY) / 2 : 0;
  const radians = (Math.abs(angleDeg) < 0.01 ? 0 : angleDeg) * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  const rotate = (p: Point, s: number) => radians === 0 ? p : ({
    x: cx + (p.x - cx) * cos - (p.y - cy) * s,
    y: cy + (p.x - cx) * s + (p.y - cy) * cos,
  });
  return { fromPhoto: (p: Point) => rotate(p, sin), toPhoto: (p: Point) => rotate(p, -sin) };
}

export const applyHorizontalCorrection = (profile: Point[], angleDeg: number) =>
  profile.map(profileRotation(profile, angleDeg).fromPhoto);

export const buildSvgPath = (points: Point[]) => {
  if (points.length === 0) return "";
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(" ")
    .concat(" Z");
};

export const buildSvgPolylinePath = (points: Point[]) => {
  if (points.length === 0) return "";
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(" ");
};

export const getOutlineBounds = (outline: Point[]) => {
  if (outline.length === 0) return null;
  const xs = outline.map((point) => point.x);
  const ys = outline.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const padding = Math.max((maxX - minX) * 0.08, (maxY - minY) * 0.05, 4);

  return {
    minX: minX - padding,
    minY: minY - padding,
    width: Math.max(1, maxX - minX + padding * 2),
    height: Math.max(1, maxY - minY + padding * 2),
  };
};

export const getProfileReferenceBounds = (profile: Point[]) => {
  if (profile.length === 0) {
    return null;
  }

  return {
    minY: profile[0].y,
    maxY: profile[profile.length - 1].y,
  };
};
