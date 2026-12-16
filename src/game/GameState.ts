export type Phase = 'idle' | 'countdown' | 'running' | 'paused' | 'crashing' | 'over';

export class GameState {
  phase: Phase = 'idle';
  distance = 0;
  coins = 0;
  speed = 0;
  private bonus = 0;

  get score(): number {
    return Math.floor(this.distance + this.bonus) + this.coins * 10;
  }

  /** Jogging in place earns 50% extra distance score. */
  advance(metres: number, jogging: boolean): void {
    this.distance += metres;
    if (jogging) this.bonus += metres * 0.5;
  }

  reset(): void {
    this.distance = 0;
    this.coins = 0;
    this.speed = 0;
    this.bonus = 0;
  }
}
