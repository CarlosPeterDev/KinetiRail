export const JUMP_THRESHOLD = 0.2; // torso lengths of upward travel
const REARM = 0.08;
const COOLDOWN_MS = 550;
const CONFIRM_FRAMES = 2;

/** Fires once when both shoulders and hips rise clearly above neutral. */
export class JumpDetector {
  private count = 0;
  private armed = true;
  private lastFire = -Infinity;

  reset(): void {
    this.count = 0;
    this.armed = true;
    this.lastFire = -Infinity;
  }

  update(hipRise: number, shoulderRise: number, time: number, sensitivity = 1): boolean {
    const threshold = JUMP_THRESHOLD / sensitivity;
    // Requiring both rejects arm swings, head bobs and standing up straighter.
    const rise = Math.min(hipRise, shoulderRise);
    if (rise < REARM) this.armed = true;
    this.count = rise > threshold ? this.count + 1 : 0;
    if (!this.armed || this.count < CONFIRM_FRAMES || time - this.lastFire < COOLDOWN_MS) return false;
    this.armed = false;
    this.lastFire = time;
    return true;
  }
}
