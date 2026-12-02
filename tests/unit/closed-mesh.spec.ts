import { expect, test } from "@playwright/test";
import { Float32BufferAttribute } from "three";
import { hasClosedSurface } from "../../lib/closed-mesh";

test("rejects missing, reversed, duplicate and collapsed facets before download", () => {
  const vertices = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const faces = [[0, 2, 1], [1, 2, 3], [0, 1, 3], [0, 3, 2]];
  const check = (triangles: number[][]) =>
    hasClosedSurface(new Float32BufferAttribute(triangles.flatMap(face => face.flatMap(i => vertices[i])), 3));
  expect(check(faces)).toBe(true);
  expect(check(faces.slice(1))).toBe(false);
  expect(check([faces[0].slice().reverse(), ...faces.slice(1)])).toBe(false);
  expect(check([...faces, faces[0]])).toBe(false);
  expect(check([...faces, [0, 0, 0]])).toBe(false);
});
