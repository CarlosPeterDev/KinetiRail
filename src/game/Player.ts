import { FLY_HEIGHT, laneX, SPRING_JUMP_HEIGHT, type Tuning } from './config';

const LANE_CHANGE_SPEED = 15; // m/s sideways
const LEAP_SPEED = 22;
/** Two steps the same way within this time become one leap. */
const LEAP_WINDOW = 0.25;
const LEAP_TIME = 0.42;

/** Pure movement physics; the 3D character only mirrors this state. */
export class Player {
  lane = 1;
  x = 0;
  y = 0;
  /** Height of whatever is under the player: track, ramp or train roof. */
  ground = 0;
  springs = false;
  flying = false;
  private vy = 0;
  private slideTime = 0;
  private slideQueued = false;
  private leapTime = 0;
  private sinceMove = Infinity;
  private lastDirection = 0;

  constructor(private tuning: Tuning) {}

  get airborne(): boolean {
    return this.flying || this.y > this.ground + 0.001 || this.vy > 0;
  }

  get sliding(): boolean {
    return this.slideTime > 0;
  }

  /** Crossing two lanes at once: whatever is in the middle is cleared. */
  get leaping(): boolean {
    return this.leapTime > 0;
  }

  get height(): number {
    return this.sliding ? 0.75 : 1.75;
  }

  private get gravity(): number {
    return (8 * this.tuning.jumpHeight) / this.tuning.jumpDuration ** 2;
  }

  private launch(height: number): void {
    this.vy = Math.sqrt(2 * this.gravity * height);
  }

  move(direction: -1 | 1): boolean {
    const next = Math.min(2, Math.max(0, this.lane + direction));
    if (next === this.lane) return false;
    this.lane = next;
    if (direction === this.lastDirection && this.sinceMove <= LEAP_WINDOW) {
      this.leapTime = LEAP_TIME;
      if (!this.airborne) {
        this.slideTime = 0;
        this.launch(1.1);
      }
      this.lastDirection = 0;
    } else this.lastDirection = direction;
    this.sinceMove = 0;
    return true;
  }

  /** Bounce back after clipping the side of a train. */
  bounce(lane: number): void {
    this.lane = lane;
    this.lastDirection = 0;
    this.leapTime = 0;
  }

  jump(): boolean {
    if (this.airborne) return false;
    this.slideTime = 0;
    this.launch(this.springs ? SPRING_JUMP_HEIGHT : this.tuning.jumpHeight);
    return true;
  }

  slide(): boolean {
    if (this.flying) return false;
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

  update(dt: number, ground = 0): void {
    this.sinceMove += dt;
    this.leapTime = Math.max(0, this.leapTime - dt);
    const target = laneX(this.lane);
    const step = (this.leaping ? LEAP_SPEED : LANE_CHANGE_SPEED) * dt;
    this.x += Math.max(-step, Math.min(step, target - this.x));
    this.ground = ground;

    if (this.flying) {
      this.y += (FLY_HEIGHT - this.y) * Math.min(1, dt * 7);
      this.vy = 0;
      this.slideTime = 0;
      return;
    }
    if (this.y < ground) this.y = ground; // running up a ramp
    if (this.airborne) {
      this.y += this.vy * dt - 0.5 * this.gravity * dt * dt;
      this.vy -= this.gravity * dt;
      if (this.y <= ground) {
        this.y = ground;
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
    this.x = this.y = this.ground = this.vy = this.slideTime = this.leapTime = this.lastDirection = 0;
    this.sinceMove = Infinity;
    this.slideQueued = this.springs = this.flying = false;
  }
}
