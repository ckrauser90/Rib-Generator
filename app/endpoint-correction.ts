import type { Point, WorkProfileSide } from "../lib/contour";
import { getRasterSize, type RasterSource } from "../lib/perspective";
import { relocateEndpoint } from "../lib/vessel-profile/endpoint";

export function correctEndpoints(source: RasterSource, base: Point[], side: WorkProfileSide,
  top?: Point, bottom?: Point) {
  const size = getRasterSize(source);
  const scale = Math.min(1, 1200 / Math.max(size.width, size.height));
  const raster = document.createElement("canvas");
  raster.width = Math.max(1, Math.round(size.width * scale));
  raster.height = Math.max(1, Math.round(size.height * scale));
  const ctx = raster.getContext("2d");
  if (!ctx) throw new Error("Fotokontur konnte nicht gelesen werden.");
  ctx.drawImage(source, 0, 0, raster.width, raster.height);
  const image = ctx.getImageData(0, 0, raster.width, raster.height);
  const sx = raster.width / size.width, sy = raster.height / size.height;
  const toRaster = (p: Point) => [p.x * sx, p.y * sy];
  let edge: ReturnType<typeof relocateEndpoint> = {points: base.map(toRaster), sections: []};
  for (const [end, target] of [["start", top], ["end", bottom]] as const) {
    if (target) edge = relocateEndpoint(image, edge.points, edge.sections, side, end, toRaster(target));
  }
  return {base, top, bottom, points: edge.points.map(([x,y]) => ({x:x/sx, y:y/sy})),
    estimated: edge.sections.filter(s=>s.estimated).map(s=>({from:s.from/sy,to:s.to/sy}))};
}
