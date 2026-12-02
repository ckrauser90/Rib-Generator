import { expect, test } from "@playwright/test";
import { magneticSection } from "../../lib/magnetic-contour";

test("a coarse stroke follows the nearby silhouette even with an offset initial contour", () => {
  const width = 60, height = 60;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 30; x < width; x++) data.fill(240, 4*(y*width+x), 4*(y*width+x)+3);
  }
  const guide = [{ x: 34, y: 8 }, { x: 36, y: 48 }];
  const edge = guide.map(({ y }) => ({ x: 24, y }));
  const offsets = magneticSection({ width, height, data } as ImageData, guide, edge, 14);
  expect(offsets.length).toBe(41);
  expect(offsets.every(p => Math.abs(24 + p.x - 30) <= 2)).toBe(true);
});
