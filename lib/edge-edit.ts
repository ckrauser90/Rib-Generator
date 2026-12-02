import type { Point } from "./contour-base";

/** Samples store horizontal displacement in original photo coordinates. */
export type EdgeStroke = { samples: Point[]; feather: number; pins: number[] };

export function interpolateX(points: Point[], y: number) {
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (points[mid].y <= y) lo = mid;
    else hi = mid;
  }
  const a = points[lo], b = points[hi];
  const fraction = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y || 1)));
  return a.x + fraction * (b.x - a.x);
}

const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function strokeOffset({ samples, feather, pins }: EdgeStroke, y: number) {
  const first = samples[0], last = samples[samples.length - 1];
  if (y <= first.y - feather || y >= last.y + feather) return 0;
  let weight = ease((y - first.y + feather) / feather) * ease((last.y + feather - y) / feather);
  for (const pin of pins) {
    if ((last.y < pin && y >= pin) || (first.y > pin && y <= pin)) return 0;
    weight *= ease(Math.abs(y - pin) / feather);
  }
  return interpolateX(samples, y) * weight;
}

export type PhotoEdgeTransform = {
  toPhoto: (point: Point) => Point;
  fromPhoto: (point: Point) => Point;
  strokes: EdgeStroke[];
};
