const WINDOW_MS = 1300;
const STILL_MS = 500; // no bounce for this long means the player stopped
const SWING = 0.028; // torso lengths, peak-to-trough
const MIN_REVERSALS = 3;

/** Detects gentle jogging from rhythmic vertical oscillation of the body. */
export class RunDetector {
  private reversals: number[] = [];
  private extreme: number | null = null;
  private direction = 0;

  reset(): void {
    this.reversals = [];
    this.extreme = null;
    this.direction = 0;
  }

  /** `height` is the body's vertical position in torso lengths. */
  update(height: number, time: number): boolean {
    if (this.extreme === null) this.extreme = height;
    const delta = height - this.extreme;
    if (this.direction >= 0 && delta < -SWING) {
      this.direction = -1;
      this.extreme = height;
      this.reversals.push(time);
    } else if (this.direction <= 0 && delta > SWING) {
      this.direction = 1;
      this.extreme = height;
      this.reversals.push(time);
    } else if ((this.direction > 0 && delta > 0) || (this.direction < 0 && delta < 0)) {
      this.extreme = height;
    }
    while (this.reversals.length && time - this.reversals[0] > WINDOW_MS) this.reversals.shift();
    const last = this.reversals[this.reversals.length - 1];
    return this.reversals.length >= MIN_REVERSALS && time - last < STILL_MS;
  }
}
