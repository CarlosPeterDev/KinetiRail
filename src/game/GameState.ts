export type Phase = 'idle' | 'countdown' | 'running' | 'paused' | 'crashing' | 'revive' | 'over';

export class GameState {
  phase: Phase = 'idle';
  distance = 0;
  coins = 0;
  speed = 0;
  /** Permanent score multiplier earned from missions. */
  multiplier = 1;
  private points = 0;

  get score(): number {
    return Math.floor(this.points) + this.coins * 10;
  }

  /** Jogging in place earns 50% extra; the Double Score power-up doubles it all. */
  advance(metres: number, jogging: boolean, boost = 1): void {
    this.distance += metres;
    this.points += metres * (jogging ? 1.5 : 1) * this.multiplier * boost;
  }

  reset(): void {
    this.distance = 0;
    this.coins = 0;
    this.speed = 0;
    this.points = 0;
  }
}
