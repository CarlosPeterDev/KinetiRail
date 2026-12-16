import type { Command, Controller, InputManager } from './InputManager';

const KEYS: Record<string, Command> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'jump',
  KeyW: 'jump',
  Space: 'jump',
  KeyB: 'board',
  KeyE: 'board',
  ArrowDown: 'slide',
  KeyS: 'slide',
  Escape: 'pause',
  KeyP: 'pause',
};

export class KeyboardController implements Controller {
  private input?: InputManager;

  constructor(private isPlaying: () => boolean) {}

  private onKey = (e: KeyboardEvent): void => {
    const command = KEYS[e.code];
    if (!command || e.repeat) return;
    // Outside gameplay the arrows and space must keep working in menus.
    if (command !== 'pause' && !this.isPlaying()) return;
    e.preventDefault();
    this.input?.emit(command, 'keyboard');
    // Shift + left/right leaps straight across two lanes.
    if (e.shiftKey && (command === 'left' || command === 'right')) this.input?.emit(command, 'keyboard');
  };

  attach(input: InputManager): void {
    this.input = input;
    window.addEventListener('keydown', this.onKey);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKey);
  }
}
