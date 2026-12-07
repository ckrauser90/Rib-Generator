import { expect, test } from "@playwright/test";
import * as THREE from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { buildRibToolOutline, createExtrudedStl, createRibExtrudeGeometry } from "../../lib/rib-tool-geometry";

for (const side of ["left", "right"] as const) {
  test(`binary STL preserves the previous ASCII mesh and print orientation (${side})`, () => {
    const profile = Array.from({ length: 96 }, (_, index) => ({
      x: 35 + Math.sin(index / 95 * Math.PI * 1.4) * 12,
      y: index * 2,
    }));
    const buffer = createExtrudedStl(profile, 240, 240, 55, 110, 3, side);
    const binary = new DataView(buffer);
    const triangleCount = binary.getUint32(80, true);
    expect(buffer.byteLength).toBe(84 + 50 * triangleCount);

    // Reference the existing ASCII exporter path so changing file encoding cannot
    // silently change triangulation, winding, bevels, holes or standing orientation.
    const outline = buildRibToolOutline(profile, 240, 240, 55, 110, side);
    const area = outline.outline.reduce((sum, point, index, points) => {
      const next = points[(index + 1) % points.length];
      return sum + point.x * next.y - next.x * point.y;
    }, 0);
    const geometry = createRibExtrudeGeometry(area < 0 ? outline.outline.slice().reverse() : outline.outline, outline.holes, 3);
    geometry.rotateX(-Math.PI / 2);
    geometry.rotateZ(Math.PI);
    geometry.rotateY(Math.PI);
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!;
    geometry.translate(-bounds.min.x, -bounds.min.y, -bounds.min.z);
    const material = new THREE.MeshNormalMaterial();
    const ascii = new STLExporter().parse(new THREE.Mesh(geometry, material));
    const loader = new STLLoader();
    const previousMesh = loader.parse(ascii);
    const binaryMesh = loader.parse(buffer);
    try {
      expect(triangleCount).toBe(previousMesh.getAttribute("position").count / 3);
      for (const attribute of ["position", "normal"]) {
        const actual = binaryMesh.getAttribute(attribute).array;
        const expected = previousMesh.getAttribute(attribute).array;
        expect(actual.length).toBe(expected.length);
        // ASCII prints -0 as 0; both representations describe the same vector.
        expect(actual.every((value, index) => value === expected[index]), attribute).toBe(true);
      }
      binaryMesh.computeBoundingBox();
      const box = binaryMesh.boundingBox!;
      expect(box.min.x).toBeCloseTo(0, 5);
      expect(box.min.y).toBeCloseTo(0, 5);
      expect(box.min.z).toBeCloseTo(0, 5);
      expect(box.max.z - box.min.z).toBeGreaterThan(box.max.y - box.min.y);
      expect(buffer.byteLength).toBeLessThan(Buffer.byteLength(ascii) / 3);
    } finally {
      geometry.dispose();
      material.dispose();
      previousMesh.dispose();
      binaryMesh.dispose();
    }
  });
}

test("selected edge, grip bores and outside dimensions survive bevel and shrinkage in the STL", () => {
  const vessel = Array.from({ length: 201 }, (_, y) => ({ x: 100 + 10 * Math.cos(y / 27), y }));
  for (const side of ["left", "right"] as const) {
    for (const shrinkage of [0, 0.12]) {
      const wetHeight = 71 / (1 - shrinkage);
      for (const half of [false, true]) {
        const selected = half ? vessel.slice(50, 151) : vessel;
        const bounds = { minY: 0, maxY: 200 };
        const tool = buildRibToolOutline(selected, 240, 240, 65, wetHeight, side, bounds);
        expect(tool.holes).toHaveLength(2);
        for (const bevel of [0, 100]) {
          const buffer = createExtrudedStl(selected, 240, 240, 65, wetHeight, 4.2, side, bounds, 58, null, bevel);
          const mesh = new STLLoader().parse(buffer);
          mesh.computeBoundingBox();
          const size = mesh.boundingBox!.getSize(new THREE.Vector3());
          expect(size.y).toBeCloseTo(4.2, 5);
          expect(size.z).toBeCloseTo(half ? wetHeight / 2 : wetHeight, 2);
          const minX = Math.min(...tool.outline.map(point => point.x));
          const maxX = Math.max(...tool.outline.map(point => point.x));
          expect(size.x).toBeCloseTo(maxX - minX, 4);

          // Inspect the straight central band between the two bevels. Its vertices
          // must contain every sample of the working side and both circular bores.
          const positions = mesh.getAttribute("position");
          const middleLayers = new Set<number>();
          for (let i = 0; i < positions.count; i++) middleLayers.add(positions.getY(i));
          const layers = [...middleLayers].sort((a, b) => a - b);
          const middle = layers.filter(y => y <= size.y / 2).at(-1)!;
          const points: { x: number; z: number }[] = [];
          for (let i = 0; i < positions.count; i++) {
            if (Math.abs(positions.getY(i) - middle) < 0.00001) {
              points.push({ x: positions.getX(i), z: positions.getZ(i) });
            }
          }
          const maxY = Math.max(...tool.outline.map(point => point.y));
          const onBand = (x: number, y: number) => points.some(point =>
            Math.hypot(point.x - (x - minX), point.z - (maxY - y)) < 0.00002
          );
          expect(tool.workEdge.every(point => onBand(point.x, point.y))).toBe(true);
          for (const hole of tool.holes) {
            for (const sign of [-1, 1]) {
              expect(onBand(hole.center.x + sign * hole.radius, hole.center.y)).toBe(true);
              expect(onBand(hole.center.x, hole.center.y + sign * hole.radius)).toBe(true);
            }
          }
          mesh.dispose();
        }
      }
    }
  }
});

test("deep relief retains its scale when the requested backing is too narrow", () => {
  const diagonal = Array.from({ length: 201 }, (_, y) => ({ x: y, y }));
  const tool = buildRibToolOutline(diagonal, 240, 240, 35, 100);
  expect(tool.autoWidened).toBe(true);
  expect(Math.abs(tool.workEdge[0].x - tool.workEdge.at(-1)!.x)).toBeCloseTo(100, 2);
});

test("both grip bores pass through the preview and STL only when enabled", () => {
  const profile = Array.from({ length: 81 }, (_, y) => ({ x: 16, y }));
  const withHoles = buildRibToolOutline(profile, 100, 100, 40, 80);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  for (const enabled of [true, false]) {
    const tool = buildRibToolOutline(profile, 100, 100, 40, 80, "right", undefined, 58, null, 1, undefined, enabled);
    expect(tool.holes.length).toBe(enabled ? 2 : 0);
    const preview = createRibExtrudeGeometry(tool.outline, tool.holes, 4.2);
    const stl = new STLLoader().parse(createExtrudedStl(profile, 100, 100, 40, 80, 4.2, "right", undefined, 58, null, 68, 1, enabled));
    const minX = Math.min(...tool.outline.map(p => p.x));
    for (const { center } of withHoles.holes) {
      const previewRay = new THREE.Raycaster(new THREE.Vector3(center.x, -center.y, 20), new THREE.Vector3(0, 0, -1));
      const printRay = new THREE.Raycaster(new THREE.Vector3(center.x - minX, 20, 80 - center.y), new THREE.Vector3(0, -1, 0));
      expect(previewRay.intersectObject(new THREE.Mesh(preview, material)).length === 0).toBe(enabled);
      expect(printRay.intersectObject(new THREE.Mesh(stl, material)).length === 0).toBe(enabled);
    }
    preview.dispose();
    stl.dispose();
  }
  material.dispose();
});

test("standard bevel matches the Bubble reference section at the rim and grip bore", () => {
  const outline = [{x:0,y:0},{x:60,y:0},{x:60,y:80},{x:0,y:80}];
  for (const thickness of [4.2, 7.3545]) {
    const mesh = createRibExtrudeGeometry(outline, [{center:{x:30,y:40},radius:6}], thickness);
    try {
      const positions = mesh.getAttribute("position");
      const rings = new Map<number, {rim:number; bore:number}>();
      for(let i=0;i<positions.count;i++){
        const z=positions.getZ(i), x=positions.getX(i), y=positions.getY(i);
        const ring=rings.get(z) ?? {rim:Infinity,bore:Infinity};
        ring.rim=Math.min(ring.rim,x);
        ring.bore=Math.min(ring.bore,Math.hypot(x-30,y+40));
        rings.set(z,ring);
      }
      const levels=[...rings.keys()].sort((a,b)=>a-b);
      expect(levels).toHaveLength(4);
      const [lower,inner0,inner1,upper]=levels;
      expect(upper-lower).toBeCloseTo(thickness,4);
      expect(inner1-inner0).toBeCloseTo(thickness*3.0002/7.3545,4);
      for(const z of [lower,upper]){
        const face=rings.get(z)!;
        expect(face.rim).toBeCloseTo(3.60*thickness/7.3545,2);
        // Polygonal bore: the radial offset differs slightly from the normal offset.
        expect(Math.abs(face.bore-6-face.rim)).toBeLessThan(.02);
      }
    } finally { mesh.dispose(); }
  }
});
