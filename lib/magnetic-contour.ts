import type { Point } from "./contour-base";
import { interpolateX } from "./edge-edit";

/** Follow one connected path in the finger's corridor, using horizontal RGB contrast
 * at the vessel silhouette. Costs are measured in the sampled photo coordinates. */
export function magneticSection(image: ImageData, guide: Point[], edge: Point[], radius: number): Point[] {
  const { width, height, data } = image;
  const first = guide[0].y, last = guide[guide.length - 1].y;
  const count = Math.ceil(last - first) + 1;
  const band = 2 * radius + 1;
  const origins: number[] = [];
  const parents = new Int16Array(count * band);
  let costs = new Float64Array(band);
  for (let row = 0; row < count; row++) {
    const y = first + row * (last - first) / (count - 1);
    const finger = interpolateX(guide, y);
    const prior = interpolateX(edge, y);
    const origin = Math.round(finger) - radius;
    origins.push(origin);
    const next = new Float64Array(band);
    for (let col = 0; col < band; col++) {
      const x = origin + col;
      if (x < 0 || x >= width) { next[col] = Infinity; continue; }
      const base = Math.min(height - 1, Math.max(0, Math.round(y))) * width;
      const left = 4 * (base + Math.max(0, x - 2));
      const right = 4 * (base + Math.min(width - 1, x + 2));
      const contrast = Math.hypot(data[right]-data[left], data[right+1]-data[left+1], data[right+2]-data[left+2]);
      let cost = 0;
      if (row) {
        cost = Infinity;
        // Allow the corridor to turn steeply with the hand at lips and grooves.
        const center = Math.max(0, Math.min(band - 1, x - origins[row-1]));
        for (let prev = Math.max(0, center-4); prev <= Math.min(band-1, center+4); prev++) {
          const candidate = costs[prev] + .07 * Math.abs(x - origins[row-1] - prev);
          if (candidate < cost) { cost = candidate; parents[row*band+col] = prev; }
        }
      }
      next[col] = cost + .4*((x-finger)/radius)**2 + .75*Math.min(1, ((x-prior)/(radius*.4))**2) - Math.min(1.7,contrast/55);
    }
    costs = next;
  }
  let col = costs.indexOf(Math.min(...costs));
  const result = new Array<Point>(count);
  for (let row = count-1; row >= 0; row--) {
    const y = first + row * (last-first)/(count-1);
    result[row] = { x: origins[row]+col-interpolateX(edge,y), y };
    col = parents[row*band+col];
  }
  return result;
}
