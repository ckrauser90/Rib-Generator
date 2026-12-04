import { createSegmenter, segmentWithOwnedMask } from "../../lib/mediapipe-core";
import { deriveNormalizedProfileFromMask } from "../../lib/profile-normalization";
import { assessProfile } from "./shape-profile";
import { getAutoPromptPoint, suggestWorkProfileSide } from "../../app/easy-flow";
import { MASK_THRESHOLD } from "../../app/segmenter-choice";

let model: ReturnType<typeof createSegmenter> | undefined;

export async function detect(canvas: HTMLCanvasElement, seed = getAutoPromptPoint(canvas)) {
  model ??= createSegmenter({ wasmRoot: "/runtime/wasm", modelUrl: "/runtime/magic_touch.tflite" })
    .catch(error => { model = undefined; throw error; });
  const point = {x: seed.x / canvas.width, y: seed.y / canvas.height};
  const mask = segmentWithOwnedMask(await model, canvas, point, MASK_THRESHOLD.mediapipe);
  const raster = document.createElement("canvas");
  raster.width = mask.width;
  raster.height = mask.height;
  const context = raster.getContext("2d")!;
  context.drawImage(canvas, 0, 0, raster.width, raster.height);
  const pixels = context.getImageData(0, 0, mask.width, mask.height);
  const profile = deriveNormalizedProfileFromMask(mask.binaryMask, mask.width, mask.height, {
    smoothPasses: 1, cropBottomRatio: 0.04, seedPoint: {x: point.x * mask.width, y: point.y * mask.height},
  }, pixels, mask.confidence);
  const edge = (side: "left" | "right") => {
    const fit = assessProfile(
      side === "left" ? profile.leftWorkProfile : profile.rightWorkProfile,
      {points: side === "left" ? profile.rightWorkProfile : profile.leftWorkProfile, side}, pixels,
    );
    const sx = canvas.width / mask.width, sy = canvas.height / mask.height;
    return {
      points:fit.points.map(p=>[p.x*sx,p.y*sy]),
      sections:fit.sections.map(s=>({...s, from:s.from*sy, to:s.to*sy, bend:s.bend*sx, arc:s.arc*sx})),
    };
  };
  return {left: edge("left"), right: edge("right"),
    side: suggestWorkProfileSide(profile.leftWorkProfile, profile.rightWorkProfile) ?? "right"};
}

export { relocateEndpoint } from "./endpoint";
