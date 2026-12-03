import { median, type Point } from "../../lib/contour-base";
import { interpolateX } from "../../lib/edge-edit";

type Section = { start: number; end: number; bend: number };

/** Fit continuous lines and quadratic arcs at the scale of the whole vessel.
 * A notch is a shared endpoint where the fitted flanks change direction. */
export function recognizeProfile(points: Point[]): Point[] {
  if (points.length < 8) return points;
  const top = points[0].y;
  const height = points[points.length - 1].y - top;
  if (height <= 0) return points;

  // Equal spacing makes costs independent of camera resolution and bounds the search.
  const count = Math.min(points.length, 129);
  const step = height / (count - 1);
  const samples = Array.from({length: count}, (_, i) => interpolateX(points, top + i * step));
  const tolerance = Math.max(0.65, height * 0.003);
  const x = samples.map((value, i) => {
    if (i < 2 || i >= count - 2) return value;
    // A real corner is supported by a slope on either side. Keep its tip.
    const leftPrediction = 2*samples[i-1] - samples[i-2];
    const rightPrediction = 2*samples[i+1] - samples[i+2];
    if (Math.min(Math.abs(value-leftPrediction), Math.abs(value-rightPrediction)) < 2*tolerance) return value;
    // Median of three local line predictions rejects isolated pixel spikes
    // while leaving slopes unchanged.
    return median([value, (samples[i-1]+samples[i+1])/2, (samples[i-2]+samples[i+2])/2]);
  });

  // Dynamic programming chooses the least total error including a cost for each
  // extra section and each bend. All joins pass through a shared sample.
  const cost = Array<number>(count).fill(Infinity);
  const previous: Section[] = [];
  cost[0] = 0;
  for (let end = 3; end < count; end++) {
    for (let start = 0; start <= end - 3; start++) {
      if (!Number.isFinite(cost[start])) continue;
      const span = end - start;
      let squared = 0, projection = 0, basisNorm = 0;
      for (let i = 1; i < span; i++) {
        const t = i / span;
        const residual = x[start+i] - (x[start] + t * (x[end]-x[start]));
        const basis = 4*t*(1-t);
        squared += residual*residual;
        projection += residual*basis;
        basisNorm += basis*basis;
      }
      const improvement = projection*projection/basisNorm;
      const bendCost = 8*tolerance*tolerance;
      const curved = improvement > bendCost && Math.abs(projection/basisNorm) > tolerance;
      const total = cost[start] + 16*tolerance*tolerance + squared + (curved ? bendCost-improvement : 0);
      if (total < cost[end]) {
        cost[end] = total;
        previous[end] = {start,end,bend:curved ? projection/basisNorm : 0};
      }
    }
  }
  const sections: Section[] = [];
  for (let end=count-1; end>0; end=previous[end].start) sections.push(previous[end]);
  sections.reverse();
  let active = 0;
  return points.map(({y}) => {
    const row = (y-top)/step;
    while (active+1 < sections.length && row > sections[active].end) active++;
    const {start,end,bend} = sections[active];
    const t = Math.max(0,Math.min(1,(row-start)/(end-start)));
    return {y,x:x[start]+t*(x[end]-x[start])+4*t*(1-t)*bend};
  });
}
