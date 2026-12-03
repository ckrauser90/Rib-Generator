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

/** Sample at equal height intervals so slow finger movements do not get extra weight.
 * The short symmetric filter preserves straight slopes and fixes both end points. */
export function smoothHandTrace(points: Point[], profileHeight: number): Point[] {
  const first = points[0], last = points[points.length - 1];
  if (points.length <= 2 || last.y <= first.y) return points;
  const span = last.y - first.y;
  const radius = Math.min(span / 4, profileHeight * 0.035);
  const steps = Math.max(2, Math.ceil(span / Math.max(0.5, radius / 4)));
  return Array.from({ length: steps + 1 }, (_, index) => {
    if (index === 0) return first;
    if (index === steps) return last;
    const y = first.y + span * index / steps;
    const step = Math.min(radius, y - first.y, last.y - y) / 4;
    let x = 0;
    for (let k = -4; k <= 4; k++) x += (5 - Math.abs(k)) * interpolateX(points, y + k * step);
    return { x: x / 25, y };
  });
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
