import { createSegmenter, segmentWithOwnedMask } from "../../lib/mediapipe-core";
import { deriveNormalizedProfileFromMask } from "../../lib/profile-normalization";
import { recognizeProfile } from "./shape-profile";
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
  const profile = deriveNormalizedProfileFromMask(mask.binaryMask, mask.width, mask.height, {
    smoothPasses: 1, cropBottomRatio: 0.04, seedPoint: {x: point.x * mask.width, y: point.y * mask.height},
  }, context.getImageData(0, 0, mask.width, mask.height), mask.confidence);
  const edge = (side: "left" | "right") => recognizeProfile(
    side === "left" ? profile.leftWorkProfile : profile.rightWorkProfile,
    {points: side === "left" ? profile.rightWorkProfile : profile.leftWorkProfile, side},
  )
    .map(p => [p.x * canvas.width / mask.width, p.y * canvas.height / mask.height]);
  return {left: edge("left"), right: edge("right"),
    side: suggestWorkProfileSide(profile.leftWorkProfile, profile.rightWorkProfile) ?? "right"};
}
