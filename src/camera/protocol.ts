import type { Landmark } from '../recognition/types';

export type ToWorker =
  | { type: 'init'; wasmBase: string; modelUrls: string[] }
  | { type: 'frame'; bitmap: ImageBitmap; time: number };

export type FromWorker =
  | { type: 'ready'; delegate: 'GPU' | 'CPU' }
  | { type: 'error'; message: string }
  | { type: 'result'; landmarks: Landmark[] | null; time: number; aspect: number; inferenceMs: number };
