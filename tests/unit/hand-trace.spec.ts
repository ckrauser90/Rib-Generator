import { expect, test } from "@playwright/test";
import { smoothHandTrace } from "../../lib/edge-edit";

test("drawing suppresses alternating jitter but retains the slope and broad curve", () => {
  const shape = (y: number) => y / 3 + 15 * Math.sin(Math.PI * y / 100);
  const input = Array.from({length: 101}, (_, y) => ({
    y, x: shape(y) + (y === 0 || y === 100 ? 0 : (y % 2 ? 2 : -2)),
  }));
  const result = smoothHandTrace(input, 100);
  expect(result[0]).toEqual(input[0]);
  expect(result.at(-1)).toEqual(input.at(-1));
  for (const p of result.filter(p => p.y > 4 && p.y < 96)) {
    expect(Math.abs(p.x - shape(p.y))).toBeLessThan(0.5);
  }
});
