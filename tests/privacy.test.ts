import { describe, expect, it } from 'vitest';
import { isAllowed } from '../src/camera/networkGuard';

const base = 'https://example.github.io/kinetirail/assets/worker.js';

describe('pose worker network guard', () => {
  it('allows own files and the model, blocks telemetry and everything else', () => {
    expect(isAllowed('../mediapipe/wasm/x.wasm', base)).toBe(true);
    expect(isAllowed('https://storage.googleapis.com/mediapipe-models/x.task', base)).toBe(true);
    expect(isAllowed('https://odml.pa.googleapis.com/v1/log', base)).toBe(false);
    expect(isAllowed('https://evil.example/upload', base)).toBe(false);
  });
});
