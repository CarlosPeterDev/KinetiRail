import type { BodyFeatures, Neutral } from './types';

const NEEDED_MS = 1500;
const MIN_SAMPLES = 12;
const MAX_WOBBLE = 0.14; // torso lengths

/** Collects a short, still window of samples and takes the median as "neutral". */
export class Calibrator {
  private samples: { t: number; f: BodyFeatures }[] = [];

  reset(): void {
    this.samples = [];
  }

  /** Returns progress 0..1, and the neutral pose once the window is complete. */
  add(f: BodyFeatures, time: number): { progress: number; neutral: Neutral | null } {
    const first = this.samples[0]?.f;
    if (first) {
      const moved =
        Math.abs(f.centerX - first.centerX) / first.torso > MAX_WOBBLE ||
        Math.abs(f.hipY - first.hipY) / first.torso > MAX_WOBBLE ||
        Math.abs(f.shoulderY - first.shoulderY) / first.torso > MAX_WOBBLE;
      if (moved) this.samples = [];
    }
    this.samples.push({ t: time, f });
    const span = time - this.samples[0].t;
    const progress = Math.min(1, Math.min(span / NEEDED_MS, this.samples.length / MIN_SAMPLES));
    if (progress < 1) return { progress, neutral: null };

    const median = (pick: (f: BodyFeatures) => number) => {
      const v = this.samples.map((s) => pick(s.f)).sort((a, b) => a - b);
      return v[Math.floor(v.length / 2)];
    };
    const neutral: Neutral = {
      centerX: median((x) => x.centerX),
      shoulderY: median((x) => x.shoulderY),
      hipY: median((x) => x.hipY),
      torso: median((x) => x.torso),
    };
    this.samples = [];
    return { progress: 1, neutral };
  }
}
