/**
 * Swipe-only touch controls. Every finger is tracked on its own and each axis
 * fires independently, so a diagonal swipe (or two thumbs) jumps and changes
 * lane at the same moment. A long sideways swipe crosses two lanes. Double tap
 * deploys the glide board.
 */
import type { Command, Controller, InputManager } from './InputManager';

const SWIPE_PX = 26;
const LONG_FRACTION = 0.4; // of the screen width
const TAP_PX = 14;
const TAP_MS = 300;
const DOUBLE_TAP_MS = 420;

export interface SwipeTrack {
  x: number;
  y: number;
  at: number;
  moved: boolean;
  lanes: number;
  vertical: boolean;
}

export const startSwipe = (x: number, y: number, at: number): SwipeTrack => ({ x, y, at, moved: false, lanes: 0, vertical: false });

/** Commands newly earned by the finger now being at (x, y). */
export function swipeCommands(t: SwipeTrack, x: number, y: number, width: number): Command[] {
  const dx = x - t.x;
  const dy = y - t.y;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const out: Command[] = [];
  if (Math.max(ax, ay) > TAP_PX) t.moved = true;
  if (!t.vertical && ay >= SWIPE_PX && ay > ax * 0.55) {
    t.vertical = true;
    out.push(dy < 0 ? 'jump' : 'slide');
  }
  if (ax >= SWIPE_PX && ax > ay * 0.55) {
    const wanted = ax >= Math.max(SWIPE_PX * 4, width * LONG_FRACTION) ? 2 : 1;
    for (; t.lanes < wanted; t.lanes++) out.push(dx < 0 ? 'left' : 'right');
  }
  return out;
}

export class TouchController implements Controller {
  private input?: InputManager;
  private fingers = new Map<number, SwipeTrack>();
  private lastTap = -Infinity;

  constructor(
    private surface: HTMLElement,
    private isPlaying: () => boolean,
  ) {}

  private onDown = (e: PointerEvent): void => {
    this.fingers.set(e.pointerId, startSwipe(e.clientX, e.clientY, e.timeStamp));
  };

  private onMove = (e: PointerEvent): void => {
    const t = this.fingers.get(e.pointerId);
    if (!t || !this.isPlaying()) return;
    for (const c of swipeCommands(t, e.clientX, e.clientY, window.innerWidth)) this.input?.emit(c, 'touch');
  };

  private onUp = (e: PointerEvent): void => {
    const t = this.fingers.get(e.pointerId);
    this.fingers.delete(e.pointerId);
    if (!t || t.moved || e.type === 'pointercancel' || !this.isPlaying()) return;
    if (e.timeStamp - t.at > TAP_MS) return;
    if (e.timeStamp - this.lastTap < DOUBLE_TAP_MS) {
      this.lastTap = -Infinity;
      this.input?.emit('board', 'touch');
    } else this.lastTap = e.timeStamp;
  };

  attach(input: InputManager): void {
    this.input = input;
    this.surface.addEventListener('pointerdown', this.onDown);
    this.surface.addEventListener('pointermove', this.onMove);
    this.surface.addEventListener('pointerup', this.onUp);
    this.surface.addEventListener('pointercancel', this.onUp);
  }

  detach(): void {
    this.surface.removeEventListener('pointerdown', this.onDown);
    this.surface.removeEventListener('pointermove', this.onMove);
    this.surface.removeEventListener('pointerup', this.onUp);
    this.surface.removeEventListener('pointercancel', this.onUp);
  }
}
