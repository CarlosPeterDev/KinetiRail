export const SLIDE_THRESHOLD = 0.32; // torso lengths of downward travel
const REARM = 0.16;
const COOLDOWN_MS = 500;
const CONFIRM_FRAMES = 2;
const FAST = 0.7; // torso lengths per second downward
const EARLY = 0.62;

/** Fires once per crouch; the player must stand up again to re-arm it. */
export class SlideDetector {
  crouching = false;
  private count = 0;
  private lastFire = -Infinity;

  reset(): void {
    this.crouching = false;
    this.count = 0;
    this.lastFire = -Infinity;
  }

  update(hipDrop: number, shoulderDrop: number, time: number, sensitivity = 1, velocity = 0): boolean {
    const threshold = SLIDE_THRESHOLD / sensitivity;
    const drop = Math.min(hipDrop, shoulderDrop);
    if (this.crouching) {
      if (drop < REARM / sensitivity) this.crouching = false;
      return false;
    }
    this.count = drop > threshold ? this.count + 1 : 0;
    const dropping = velocity > FAST && drop > threshold * EARLY;
    if ((!dropping && this.count < CONFIRM_FRAMES) || time - this.lastFire < COOLDOWN_MS) return false;
    this.crouching = true;
    this.count = 0;
    this.lastFire = time;
    return true;
  }
}
