import { test, expect } from "@playwright/test";
import fixtures from "../fixtures/approved-edges.json";
import { buildPreparedToolGeometryState } from "../../app/tool-geometry-workflow";
import { buildGeometryWorkProfile } from "../../app/profile-geometry";
import { interpolateX } from "../../lib/edge-edit";
import type { Point } from "../../lib/contour-base";

// Input samples and approved working lines come from the three crops in Konturvergleich.png.
// The blue cup uses a simulation height only. Its physical height is unknown.
for (const [name, fixture] of Object.entries(fixtures)) {
  test(`approved ${name} edge at two sampling resolutions and on either side`, () => {
    const [low, high] = fixture.range;
    const rows = Array.from({ length: high - low + 1 }, (_, i) => low + i);
    const approved = fixture.approved.map(([x, y]) => ({ x, y }));
    for (const step of [1, 2]) {
      for (const mirror of [false, true]) {
        const transformX = (x: number) => mirror ? fixture.width - x : x;
        const raw: Point[] = [];
        fixture.xByRow.forEach((x, i) => {
          if (i % step === 0) raw.push({ x: transformX(x) / step, y: (fixture.startRow + i) / step });
        });
        const left = (fixture.side === "left") !== mirror;
        const geometry = buildPreparedToolGeometryState({
          anchorEditMode: false, currentAnchorOverride: null, displayedAnchorOverride: null,
          currentAnchorsConfirmed: true, imageSize: { width: fixture.width / step, height: fixture.height / step },
          printFriendliness: 40, profile: buildGeometryWorkProfile(raw, 10),
          referenceBounds: { minY: 0, maxY: fixture.simulationHeightMm / fixture.mmPerPixel / step },
          toolHeightMm: fixture.simulationHeightMm, toolWidthMm: 65, workProfileSide: left ? "left" : "right",
        });
        const actual = geometry.photoEdge!.map(p => ({ x: transformX(p.x * step), y: p.y * step }));
        const a = rows.map(y => interpolateX(approved, y));
        const b = rows.map(y => interpolateX(actual, y));
        const maxMm = Math.max(...a.map((x, i) => Math.abs(x - b[i]))) * fixture.mmPerPixel;
        expect(maxMm).toBeLessThanOrEqual(0.2);
        if (name === "schulter") {
          const halfway = (a[0] + a[a.length - 1]) / 2;
          const crossing = (xs: number[]) => xs.findIndex(x => x <= halfway);
          expect(crossing(b)).toBeGreaterThan(0);
          expect(Math.abs(crossing(a) - crossing(b)) * fixture.mmPerPixel).toBeLessThanOrEqual(0.2);
        }
        if (name === "rille") {
          const tip = (xs: number[]) => xs.indexOf(Math.min(...xs));
          const depth = (xs: number[]) => (xs[0] + xs[xs.length - 1]) / 2 - Math.min(...xs);
          expect(Math.abs(tip(a) - tip(b)) * fixture.mmPerPixel).toBeLessThanOrEqual(0.2);
          expect(Math.abs(depth(a) - depth(b)) * fixture.mmPerPixel).toBeLessThanOrEqual(0.2);
        }
      }
    }
  });
}

test("a local correction leaves the neighbouring groove and untouched portions at their approved positions", () => {
  const f = fixtures.rille;
  const profile = buildGeometryWorkProfile(f.xByRow.map((x, i) => ({ x, y: f.startRow + i })), 10);
  const options = {
    anchorEditMode: false, currentAnchorOverride: null, displayedAnchorOverride: null,
    currentAnchorsConfirmed: true, imageSize: { width: f.width, height: f.height },
    printFriendliness: 40, profile, referenceBounds: { minY: 0, maxY: f.simulationHeightMm / f.mmPerPixel },
    toolHeightMm: f.simulationHeightMm, toolWidthMm: 65, workProfileSide: "right" as const,
  };
  const automatic = buildPreparedToolGeometryState(options);
  const groove = automatic.photoEdge!.filter(p => p.y > 1100 && p.y < 1175).reduce((a, b) => a.x < b.x ? a : b);
  const stroke = { samples: [{ x: -5, y: groove.y - 20 }], feather: 30, pins: [groove.y] };
  const edited = buildPreparedToolGeometryState({ ...options, strokes: [stroke] });
  let maxChange = 0;
  automatic.photoEdge!.forEach((p, index) => {
    const changed = edited.photoEdge![index];
    if (p.y >= groove.y || p.y <= groove.y - 50) {
      expect(changed).toEqual(p);
      expect(edited.toolProfile[index]).toEqual(automatic.toolProfile[index]);
    }
    maxChange = Math.max(maxChange, Math.abs(p.x - changed.x));
  });
  expect(maxChange).toBeGreaterThan(1);
});
