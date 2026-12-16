import { laneX, type Tuning } from './config';

const LANE_CHANGE_SPEED = 15; // m/s sideways

/** Pure movement physics; the 3D character only mirrors this state. */
export class Player {
  lane = 1;
  x = 0;
  y = 0;
  private vy = 0;
  private slideTime = 0;
  private slideQueued = false;

  constructor(private tuning: Tuning) {}

  get airborne(): boolean {
    return this.y > 0 || this.vy > 0;
  }

  get sliding(): boolean {
    return this.slideTime > 0;
  }

  /** 0..1 through the current slide, for animation. */
  get slideProgress(): number {
    return this.sliding ? 1 - this.slideTime / this.tuning.slideDuration : 0;
  }

  get height(): number {
    return this.sliding ? 0.75 : 1.75;
  }

  private get gravity(): number {
    return (8 * this.tuning.jumpHeight) / this.tuning.jumpDuration ** 2;
  }

  move(direction: -1 | 1): boolean {
    const next = Math.min(2, Math.max(0, this.lane + direction));
    if (next === this.lane) return false;
    this.lane = next;
    return true;
  }

  jump(): boolean {
    if (this.airborne) return false;
    this.slideTime = 0;
    this.vy = (4 * this.tuning.jumpHeight) / this.tuning.jumpDuration;
    return true;
  }

  slide(): boolean {
    if (this.airborne) {
      // Dive: drop quickly and slide on landing.
      this.vy = Math.min(this.vy, -14);
      this.slideQueued = true;
      return true;
    }
    if (this.sliding) return false;
    this.slideTime = this.tuning.slideDuration;
    return true;
  }

  update(dt: number): void {
    const target = laneX(this.lane);
    const step = LANE_CHANGE_SPEED * dt;
    this.x += Math.max(-step, Math.min(step, target - this.x));

    if (this.airborne) {
      this.y += this.vy * dt - 0.5 * this.gravity * dt * dt;
      this.vy -= this.gravity * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        if (this.slideQueued) {
          this.slideQueued = false;
          this.slideTime = this.tuning.slideDuration;
        }
      }
    } else if (this.slideTime > 0) {
      this.slideTime = Math.max(0, this.slideTime - dt);
    }
  }

  reset(tuning: Tuning = this.tuning): void {
    this.tuning = tuning;
    this.lane = 1;
    this.x = this.y = this.vy = this.slideTime = 0;
    this.slideQueued = false;
  }
}
