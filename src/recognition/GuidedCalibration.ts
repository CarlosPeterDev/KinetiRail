/**
 * Step-by-step lane calibration: stand in the centre, then on the left and right
 * spots, holding still for three seconds at each. Pure logic, no DOM.
 */
import type { BodyFeatures, Neutral } from './types';

export type GuideStep = 'center' | 'left' | 'right' | 'done';

export interface LaneSpots {
  neutral: Neutral;
  /** Offsets from the centre in torso lengths, as seen in the camera image. */
  left: number;
  right: number;
}

export interface GuideState {
  step: GuideStep;
  /** 3, 2, 1 while holding still on the spot; null while waiting to get there. */
  count: number | null;
  problem: 'none' | 'unseen' | 'closer';
}

export const HOLD_MS = 3000;
/** A side spot must be at least this far from the centre (torso lengths). */
export const MIN_STEP = 0.35;
const WOBBLE = 0.14;

export class GuidedCalibration {
  step: GuideStep = 'center';
  result: LaneSpots | null = null;
  private samples: { t: number; f: BodyFeatures }[] = [];
  private center: Neutral | null = null;
  private left = 0;

  update(f: BodyFeatures | null, time: number): GuideState {
    if (this.step === 'done') return this.state(null, 'none');
    if (!f) {
      this.samples = [];
      return this.state(null, 'unseen');
    }
    if (this.center) {
      const offset = (f.centerX - this.center.centerX) / this.center.torso;
      // The right spot has to be on the other side from the left one.
      const wrongSide = this.step === 'right' && Math.sign(offset) === Math.sign(this.left);
      if (Math.abs(offset) < MIN_STEP || wrongSide) {
        this.samples = [];
        return this.state(null, 'closer');
      }
    }
    const first = this.samples[0]?.f;
    if (
      first &&
      (Math.abs(f.centerX - first.centerX) / first.torso > WOBBLE || Math.abs(f.hipY - first.hipY) / first.torso > WOBBLE)
    ) {
      this.samples = [];
    }
    this.samples.push({ t: time, f });
    const held = time - this.samples[0].t;
    if (held < HOLD_MS) return this.state(Math.ceil((HOLD_MS - held) / 1000), 'none');

    const median = (pick: (f: BodyFeatures) => number) => {
      const v = this.samples.map((s) => pick(s.f)).sort((a, b) => a - b);
      return v[Math.floor(v.length / 2)];
    };
    const x = median((b) => b.centerX);
    if (this.step === 'center') {
      this.center = {
        centerX: x,
        shoulderY: median((b) => b.shoulderY),
        hipY: median((b) => b.hipY),
        torso: median((b) => b.torso),
      };
      this.step = 'left';
    } else if (this.step === 'left') {
      this.left = (x - this.center!.centerX) / this.center!.torso;
      this.step = 'right';
    } else {
      this.result = { neutral: this.center!, left: this.left, right: (x - this.center!.centerX) / this.center!.torso };
      this.step = 'done';
    }
    this.samples = [];
    return this.state(null, 'none');
  }

  private state(count: number | null, problem: GuideState['problem']): GuideState {
    return { step: this.step, count, problem };
  }
}
