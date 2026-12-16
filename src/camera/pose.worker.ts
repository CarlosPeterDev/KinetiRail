/// <reference lib="webworker" />
// Pose inference runs here so it can never stall the render loop.
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { installNetworkGuard } from './networkGuard';
import type { FromWorker, ToWorker } from './protocol';

installNetworkGuard(self, self.location.href);

let landmarker: PoseLandmarker | null = null;

const post = (m: FromWorker) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

async function create(wasmBase: string, modelUrls: string[]) {
  const fileset = await FilesetResolver.forVisionTasks(wasmBase, true);
  let lastError: unknown;
  for (const modelAssetPath of modelUrls) {
    for (const delegate of ['GPU', 'CPU'] as const) {
      try {
        landmarker = await PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath, delegate },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        post({ type: 'ready', delegate });
        return;
      } catch (err) {
        lastError = err;
      }
    }
  }
  throw lastError;
}

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  if (msg.type === 'init') {
    try {
      await create(msg.wasmBase, msg.modelUrls);
    } catch (err) {
      post({ type: 'error', message: String((err as Error)?.message ?? err) });
    }
    return;
  }
  const { bitmap, time } = msg;
  const aspect = bitmap.width / bitmap.height;
  let landmarks = null;
  const t0 = performance.now();
  try {
    landmarks = landmarker?.detectForVideo(bitmap, time).landmarks[0] ?? null;
  } catch (err) {
    console.warn('pose detection failed', err);
  } finally {
    bitmap.close();
  }
  post({ type: 'result', landmarks, time, aspect, inferenceMs: performance.now() - t0 });
};
