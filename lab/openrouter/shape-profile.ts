import { median, type Point } from "../../lib/contour-base";
import { interpolateX } from "../../lib/edge-edit";

import { correctGlaze } from "./glaze";

type Section = { start: number; end: number; bend: number; arc: number; ambiguous: boolean };

/** Estimate the local wall at the middle of a window. A majority of samples
 * from the intact sloping wall outweighs a short run along a finger. */
function localWall(xs: number[], center: number, radius: number) {
  const slopes: number[] = [];
  for (let distance = 1; distance <= radius; distance++) {
    slopes.push((xs[center + distance] - xs[center - distance]) / (2 * distance));
  }
  const slope = median(slopes);
  const intercepts: number[] = [];
  for (let offset = -radius; offset <= radius; offset++) {
    intercepts.push(xs[center + offset] - slope * offset);
  }
  const x = median(intercepts);
  const scatter = median(intercepts.map(value => Math.abs(value - x)));
  return {x, scatter};
}

type OppositeWall = {points: Point[]; side: "left" | "right"};

/** Correct short outward excursions only when both surrounding walls support
 * a simple trend. An inward groove or a corresponding bulge is shape evidence. */
function correctOutwardSteps(samples: number[], opposite: OppositeWall, top: number, step: number) {
  const across = opposite.points;
  if (across.length < 8) return samples;
  const radius = Math.max(4, Math.round(samples.length * 0.12));
  const other = samples.map((_, i) => interpolateX(across, top + i * step));
  const tolerance = Math.max(0.65, (samples.length - 1) * step * 0.0025);
  const outward = opposite.side === "left" ? -1 : 1;
  return samples.map((value, i) => {
    if (i < radius || i + radius >= samples.length ||
        top + (i-radius)*step < across[0].y || top + (i+radius)*step > across[across.length-1].y) return value;
    const wall = localWall(samples, i, radius);
    const excess = outward * (value - wall.x);
    if (excess <= tolerance || wall.scatter > tolerance) return value;
    const far = localWall(other, i, radius);
    if (far.scatter > tolerance || Math.abs(other[i]-far.x) > Math.min(tolerance, excess/3)) return value;
    return wall.x;
  });
}

/** Fit continuous lines and quadratic arcs at the scale of the whole vessel.
 * A notch is a shared endpoint where the fitted flanks change direction. */
export function assessProfile(points: Point[], opposite?: OppositeWall, image?: ImageData) {
  if (points.length < 8) return {points, sections: []};
  const top = points[0].y;
  const height = points[points.length - 1].y - top;
  if (height <= 0) return {points, sections: []};

  // Equal spacing makes costs independent of camera resolution and bounds the search.
  const count = Math.min(points.length, 129);
  const step = height / (count - 1);
  const raw = Array.from({length: count}, (_, i) => interpolateX(points, top + i * step));
  const wall = image && opposite ? correctGlaze(raw, top, step, opposite.side, image) : raw;
  const samples = opposite ? correctOutwardSteps(wall, opposite, top, step) : wall;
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
        const arc = projection / basisNorm;
        // The penalized line and arc scores differ by improvement - bendCost.
        // Flag only close scores with a visibly different midpoint.
        const ambiguous = Math.abs(improvement - bendCost) < 6*tolerance*tolerance
          && Math.abs(arc) > 1.25*tolerance;
        previous[end] = {start,end,bend:curved ? arc : 0,arc,ambiguous};
      }
    }
  }
  const sections: Section[] = [];
  for (let end=count-1; end>0; end=previous[end].start) sections.push(previous[end]);
  sections.reverse();
  function value(part: Section, row: number) {
    const t = (row-part.start)/(part.end-part.start);
    return x[part.start] + t*(x[part.end]-x[part.start]) + 4*t*(1-t)*part.bend;
  }
  function slope(part: Section, row: number) {
    const span = part.end-part.start;
    return (x[part.end]-x[part.start]+4*(1-2*(row-part.start)/span)*part.bend)/span;
  }

  // Join adjacent fitted pieces with a short cubic matching both tangents.
  // Leave well-supported turning points (e.g. a groove between lobes) sharp.
  const joins = sections.slice(1).map((right,i)=>{
    const left=sections[i], center=right.start;
    const turn = Math.abs(slope(right,center)-slope(left,center));
    const radius=Math.min(count*0.045,(left.end-left.start)/2,(right.end-right.start)/2,
      6*tolerance/Math.max(turn,0.001));
    const reach=Math.max(1,Math.floor(radius));
    const rise=x[center]-x[center-reach], fall=x[center+reach]-x[center];
    if(rise*fall<0 && Math.min(Math.abs(rise),Math.abs(fall))>tolerance) return null;
    const a=center-radius,b=center+radius;
    return {a,b,start:value(left,a),end:value(right,b),m0:slope(left,a),m1:slope(right,b)};
  });
  let active = 0;
  const fitted = points.map(({y}) => {
    const row=(y-top)/step;
    while(active+1<sections.length && row>sections[active].end) active++;
    for(const join of [joins[active-1],joins[active]]) {
      if(!join || row<join.a || row>join.b) continue;
      const span=join.b-join.a,t=(row-join.a)/span,u=1-t;
      const x=u*u*(1+2*t)*join.start+t*t*(3-2*t)*join.end+
        span*t*u*(u*join.m0-t*join.m1);
      return {y,x};
    }
    return {y,x:value(sections[active],row)};
  });
  return {points:fitted, sections:sections.map(section=>({
    from:top+step*section.start, to:top+step*section.end,
    ambiguous:section.ambiguous, bend:section.bend, arc:section.arc,
  }))};
}

export function recognizeProfile(points: Point[], opposite?: OppositeWall): Point[] {
  return assessProfile(points, opposite).points;
}
