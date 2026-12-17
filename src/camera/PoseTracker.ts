import type { PoseFrame } from '../recognition/types';
import type { FromWorker, ToWorker } from './protocol';

const MODEL_CDN =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const INPUT_WIDTH = 320;
const MIN_INTERVAL = 1000 / 60;

/**
 * Feeds camera frames to the worker, one in flight at a time, so a slow device
 * simply gets a lower tracking rate instead of a growing backlog.
 */
export class PoseTracker {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private timer = 0;
  private busy = false;
  private lastSent = 0;
  private lastVideoTime = -1;
  private tick: (() => void) | null = null;
  inferenceMs = 0;
  delegate: 'GPU' | 'CPU' | null = null;
  onFrame: ((frame: PoseFrame) => void) | null = null;

  load(): Promise<void> {
    if (this.ready) return this.ready;
    const worker = new Worker(new URL('./pose.worker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;
    this.ready = new Promise<void>((resolve, reject) => {
      const fail = (message: string) => {
        this.dispose();
        reject(new Error(message));
      };
      const timeout = window.setTimeout(() => fail('Loading the pose model timed out.'), 60_000);
      worker.onerror = (e) => fail(e.message || 'The tracking worker failed to start.');
      worker.onmessage = (e: MessageEvent<FromWorker>) => {
        const m = e.data;
        if (m.type === 'ready') {
          clearTimeout(timeout);
          this.delegate = m.delegate;
          resolve();
        } else if (m.type === 'error') {
          clearTimeout(timeout);
          fail(m.message);
        } else {
          this.busy = false;
          this.inferenceMs = m.inferenceMs;
          this.onFrame?.({ landmarks: m.landmarks, time: m.time, aspect: m.aspect });
          // Send the next frame right away instead of waiting for the timer.
          this.tick?.();
        }
      };
      const base = new URL('./mediapipe/', document.baseURI);
      this.send({
        type: 'init',
        wasmBase: new URL('wasm', base).href,
        modelUrls: [new URL('pose_landmarker_lite.task', base).href, MODEL_CDN],
      });
    });
    return this.ready;
  }

  private send(msg: ToWorker, transfer: Transferable[] = []): void {
    this.worker?.postMessage(msg, transfer);
  }

  start(video: HTMLVideoElement): void {
    this.stop();
    const tick = () => {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(tick, MIN_INTERVAL / 2);
      const now = performance.now();
      // Recover if a result never came back.
      if (this.busy && now - this.lastSent > 3000) this.busy = false;
      if (this.busy || now - this.lastSent < MIN_INTERVAL) return;
      if (video.readyState < 2 || !video.videoWidth || video.currentTime === this.lastVideoTime) return;
      this.lastVideoTime = video.currentTime;
      this.busy = true;
      this.lastSent = now;
      createImageBitmap(video, {
        resizeWidth: INPUT_WIDTH,
        resizeHeight: Math.round((INPUT_WIDTH * video.videoHeight) / video.videoWidth),
      })
        .then((bitmap) => this.send({ type: 'frame', bitmap, time: now }, [bitmap]))
        .catch(() => (this.busy = false));
    };
    this.tick = tick;
    // Pick frames up the moment the camera delivers them.
    if ('requestVideoFrameCallback' in video) {
      const onFrame = () => {
        if (this.tick !== tick) return;
        tick();
        video.requestVideoFrameCallback(onFrame);
      };
      video.requestVideoFrameCallback(onFrame);
    }
    tick();
  }

  stop(): void {
    this.tick = null;
    clearTimeout(this.timer);
    this.timer = 0;
    this.lastVideoTime = -1;
  }

  dispose(): void {
    this.stop();
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.busy = false;
  }
}
