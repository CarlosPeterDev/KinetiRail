/** Synthetic poses in normalised, unmirrored camera coordinates. */
import type { Landmark, PoseFrame } from '../src/recognition/types';

export interface Body {
  x?: number; // image x of the body centre (smaller = player's right)
  lift?: number; // upward offset in torso lengths
  drop?: number; // downward offset in torso lengths
  hands?: 'down' | 'oneUp' | 'bothUp' | 'out';
}

export const TORSO = 0.2;

export function frame(time: number, b: Body = {}): PoseFrame {
  const x = b.x ?? 0.5;
  const dy = ((b.drop ?? 0) - (b.lift ?? 0)) * TORSO;
  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x, y: 0.5 + dy, visibility: 0.99 }));
  const set = (i: number, px: number, py: number) => (lm[i] = { x: px, y: py + dy, visibility: 0.99 });
  set(0, x, 0.24);
  set(11, x + 0.07, 0.35);
  set(12, x - 0.07, 0.35);
  set(23, x + 0.045, 0.55);
  set(24, x - 0.045, 0.55);
  const wrists = (l: [number, number], r: [number, number]) => {
    set(15, x + l[0], l[1]);
    set(16, x - r[0], r[1]);
  };
  const h = b.hands ?? 'down';
  if (h === 'down') wrists([0.1, 0.55], [0.1, 0.55]);
  if (h === 'oneUp') wrists([0.1, 0.15], [0.1, 0.55]);
  if (h === 'bothUp') wrists([0.1, 0.15], [0.1, 0.15]);
  if (h === 'out') wrists([0.27, 0.35], [0.27, 0.35]);
  return { landmarks: lm, time, aspect: 1 };
}
