import type { BufferAttribute, InterleavedBufferAttribute } from "three";

/** A closed, oriented triangle surface uses each undirected edge once in each direction. */
export function hasClosedSurface(points: BufferAttribute | InterleavedBufferAttribute): boolean {
  const vertices = new Map<string, number>();
  const edges = new Map<string, number>();
  for (let i = 0; i < points.count; i += 3) {
    const triangle: number[] = [];
    for (let j = i; j < i + 3; j++) {
      const x = points.getX(j), y = points.getY(j), z = points.getZ(j);
      if (!Number.isFinite(x + y + z)) return false;
      const key = `${x},${y},${z}`;
      let id = vertices.get(key);
      if (id === undefined) {
        id = vertices.size;
        vertices.set(key, id);
      }
      triangle.push(id);
    }
    for (let j = 0; j < 3; j++) {
      const a = triangle[j], b = triangle[(j + 1) % 3];
      if (a === b) return false;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      const direction = a < b ? 1 : 2;
      const seen = edges.get(key) ?? 0;
      if (seen & direction) return false;
      edges.set(key, seen | direction);
    }
  }
  return edges.size > 0 && [...edges.values()].every(value => value === 3);
}
