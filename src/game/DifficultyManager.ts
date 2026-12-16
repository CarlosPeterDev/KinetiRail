import type { Tuning } from './config';

export class DifficultyManager {
  constructor(private tuning: Tuning) {}

  /** 0 at the start, approaching 1 after a couple of kilometres. */
  level(distance: number): number {
    return 1 - Math.exp(-distance / 1100);
  }

  speed(distance: number): number {
    const t = this.tuning;
    return t.startSpeed + (t.maxSpeed - t.startSpeed) * this.level(distance);
  }

  /** Clear metres between rows, expressed as reaction time at current speed. */
  gap(distance: number): number {
    const t = this.tuning;
    const seconds = t.reactionStart + (t.reactionEnd - t.reactionStart) * this.level(distance);
    return seconds * this.speed(distance);
  }
}
