import type { Command, Controller, InputManager } from './InputManager';

const SWIPE_PX = 34;

/** On-screen buttons (any element with data-cmd) plus swipes on the game canvas. */
export class TouchController implements Controller {
  private input?: InputManager;
  private start: { x: number; y: number; id: number } | null = null;

  constructor(
    private surface: HTMLElement,
    private buttons: HTMLElement,
    private isPlaying: () => boolean,
  ) {}

  private onButton = (e: PointerEvent): void => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]');
    if (!el || !this.isPlaying()) return;
    e.preventDefault();
    this.input?.emit(el.dataset.cmd as Command, 'touch');
  };

  private onDown = (e: PointerEvent): void => {
    this.start = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };

  private onMove = (e: PointerEvent): void => {
    const s = this.start;
    if (!s || s.id !== e.pointerId || !this.isPlaying()) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
    this.start = null; // one command per swipe
    const cmd: Command =
      Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide';
    this.input?.emit(cmd, 'touch');
  };

  private onUp = (): void => {
    this.start = null;
  };

  attach(input: InputManager): void {
    this.input = input;
    this.buttons.addEventListener('pointerdown', this.onButton);
    this.surface.addEventListener('pointerdown', this.onDown);
    this.surface.addEventListener('pointermove', this.onMove);
    this.surface.addEventListener('pointerup', this.onUp);
    this.surface.addEventListener('pointercancel', this.onUp);
  }

  detach(): void {
    this.buttons.removeEventListener('pointerdown', this.onButton);
    this.surface.removeEventListener('pointerdown', this.onDown);
    this.surface.removeEventListener('pointermove', this.onMove);
    this.surface.removeEventListener('pointerup', this.onUp);
    this.surface.removeEventListener('pointercancel', this.onUp);
  }
}
