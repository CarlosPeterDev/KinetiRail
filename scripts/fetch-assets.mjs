// Puts the MediaPipe runtime and pose model under public/mediapipe so the game
// is self-hosted: no third-party requests at play time.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const MODEL_SHA256 = '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a';
const WASM_SRC = 'node_modules/@mediapipe/tasks-vision/wasm';
const OUT = 'public/mediapipe';

await mkdir(`${OUT}/wasm`, { recursive: true });
for (const f of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  await copyFile(`${WASM_SRC}/${f}`, `${OUT}/wasm/${f}`);
}

const modelPath = `${OUT}/pose_landmarker_lite.task`;
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

if (existsSync(modelPath) && sha(await readFile(modelPath)) === MODEL_SHA256) {
  console.log('[assets] pose model present');
} else {
  try {
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (sha(buf) !== MODEL_SHA256) throw new Error(`checksum mismatch: ${sha(buf)}`);
    await writeFile(modelPath, buf);
    console.log('[assets] pose model downloaded and verified');
  } catch (err) {
    const msg = `[assets] could not fetch the pose model: ${err.message}`;
    // A deployment without the model would ship broken body control: fail in CI.
    if (process.env.CI) {
      console.error(msg);
      process.exit(1);
    }
    console.warn(`${msg}\n[assets] the game will try to load it from Google's CDN at runtime.`);
  }
}
