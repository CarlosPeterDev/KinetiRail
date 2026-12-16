import { describe, expect, it } from 'vitest';
import type { Command } from '../src/controls/InputManager';
import { MovementRecognizer, type RecognizerOptions } from '../src/recognition/MovementRecognizer';
import { frame, type Body } from './body';

const options: RecognizerOptions = {
  laneSensitivity: 1,
  jumpSensitivity: 1,
  slideSensitivity: 1,
  jumpWithHand: false,
  slideWithArms: false,
  swapSides: false,
};

function rig(overrides: Partial<RecognizerOptions> = {}) {
  const r = new MovementRecognizer({ ...options, ...overrides });
  let t = 0;
  /** Hold a pose (or a time-varying one) for `ms`, at 30 fps. */
  const hold = (ms: number, body: Body | ((elapsed: number) => Body) = {}) => {
    const commands: Command[] = [];
    let last!: ReturnType<MovementRecognizer['process']>;
    let jogged = false;
    for (let e = 0; e < ms; e += 33) {
      last = r.process(frame((t += 33), typeof body === 'function' ? body(e) : body));
      commands.push(...last.commands);
      jogged ||= last.jogging;
    }
    return { commands, last, jogged };
  };
  const calibrated = () => {
    expect(hold(2000).last.calibrated).toBe(true);
    return { r, hold, lose: (ms: number) => {
      let status = '';
      for (let e = 0; e < ms; e += 33) status = r.process({ landmarks: null, time: (t += 33), aspect: 1 }).status;
      return status;
    } };
  };
  return { r, hold, calibrated };
}

describe('calibration and tracking', () => {
  it('needs a still pose before calibrating', () => {
    const { hold } = rig();
    expect(hold(2000, (e) => ({ x: 0.3 + ((e / 33) % 2) * 0.2 })).last.calibrated).toBe(false);
    expect(hold(2000).last.calibrated).toBe(true);
  });

  it('reports partial view and loss without emitting commands', () => {
    const { r, calibrated } = rig();
    const { lose } = calibrated();
    const half = frame(5000);
    half.landmarks![23].visibility = 0.1;
    expect(r.process(half).status).toBe('partial');
    expect(lose(1500)).toBe('lost');
  });
});

describe('gestures', () => {
  it('emits nothing while standing still', () => {
    const { hold } = rig().calibrated();
    expect(hold(5000).commands).toEqual([]);
  });

  it('changes lane once per lean and back again on return', () => {
    const { hold } = rig().calibrated();
    // Player moves to their own left = image right.
    expect(hold(1500, { x: 0.62 }).commands).toEqual(['left']);
    expect(hold(1500).commands).toEqual(['right']);
    expect(hold(1500, { x: 0.38 }).commands).toEqual(['right']);
  });

  it('can swap sides for mirrored cameras', () => {
    const { hold } = rig({ swapSides: true }).calibrated();
    expect(hold(800, { x: 0.62 }).commands).toEqual(['right']);
  });

  it('detects a small hop exactly once', () => {
    const { hold } = rig().calibrated();
    expect(hold(400, { lift: 0.35 }).commands).toEqual(['jump']);
    expect(hold(1000).commands).toEqual([]); // no slide from the landing
  });

  it('detects a crouch once, and standing up is not a jump', () => {
    const { hold } = rig().calibrated();
    expect(hold(2000, { drop: 0.55 }).commands).toEqual(['slide']);
    expect(hold(300, { lift: 0.25 }).commands).toEqual([]);
    expect(hold(1500).commands).toEqual([]);
  });

  it('reads gentle jogging as running, not jumping', () => {
    const { hold } = rig().calibrated();
    const jog = hold(4000, (e) => ({ lift: Math.sin((e / 1000) * Math.PI * 2 * 2.6) * 0.07 }));
    expect(jog.jogged).toBe(true);
    expect(jog.commands).toEqual([]);
    expect(hold(2500).last.jogging).toBe(false);
  });

  it('offers a hand raise instead of hopping', () => {
    const { hold } = rig({ jumpWithHand: true }).calibrated();
    expect(hold(600, { lift: 0.35 }).commands).toEqual([]);
    expect(hold(800, { hands: 'oneUp' }).commands).toEqual(['jump']);
  });

  it('offers arms out instead of squatting', () => {
    const { hold } = rig({ slideWithArms: true }).calibrated();
    expect(hold(800, { drop: 0.55 }).commands).toEqual([]);
    expect(hold(400).commands).toEqual([]);
    expect(hold(800, { hands: 'out' }).commands).toEqual(['slide']);
  });

  it('flags both hands up for hands-free confirm', () => {
    const { hold } = rig().calibrated();
    expect(hold(500, { hands: 'bothUp' }).last.handsUp).toBe(true);
    expect(hold(200, { hands: 'oneUp' }).last.handsUp).toBe(false);
  });
});
