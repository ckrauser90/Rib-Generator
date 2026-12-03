import {build} from 'esbuild';
import {cp, mkdir, writeFile, access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const runtime='public/runtime';
await mkdir(runtime,{recursive:true});
await cp('../../node_modules/@mediapipe/tasks-vision/wasm',runtime+'/wasm',{recursive:true});
try {
  await access(runtime+'/magic_touch.tflite');
} catch {
  const response=await fetch('https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite');
  if (!response.ok) throw new Error('MediaPipe-Download: '+response.status);
  await writeFile(runtime+'/magic_touch.tflite',new Uint8Array(await response.arrayBuffer()));
}
await build({absWorkingDir:process.cwd(),entryPoints:['detect.ts'],bundle:true,format:'esm',minify:true,outfile:runtime+'/detect.js',
  define:{'process.env.NEXT_PUBLIC_BIREFNET_MODEL_URL':'undefined','process.env.NEXT_PUBLIC_BIREFNET_INPUT_SIZE':'undefined'}});
