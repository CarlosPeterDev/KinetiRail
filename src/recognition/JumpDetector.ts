export const JUMP_THRESHOLD = 0.2; // torso lengths of upward travel
const REARM = 0.08;
const COOLDOWN_MS = 550;
const CONFIRM_FRAMES = 2;
const FAST = 0.7; // torso lengths per second upward: a take-off, not a jog bounce
const EARLY = 0.55; // share of the threshold that is enough when rising fast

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

  update(hipRise: number, shoulderRise: number, time: number, sensitivity = 1, velocity = 0, jogging = false): boolean {
    // A jogging body bounces, so ask for a clearer hop and never fire early.
    const threshold = (JUMP_THRESHOLD * (jogging ? 1.25 : 1)) / sensitivity;
    // Requiring both rejects arm swings, head bobs and standing up straighter.
    const rise = Math.min(hipRise, shoulderRise);
    if (rise < REARM) this.armed = true;
    this.count = rise > threshold ? this.count + 1 : 0;
    // Fire during take-off instead of waiting for the top of the hop.
    const takingOff = !jogging && velocity > FAST && rise > threshold * EARLY;
    if (!this.armed || (!takingOff && this.count < CONFIRM_FRAMES) || time - this.lastFire < COOLDOWN_MS) return false;
    this.armed = false;
    this.lastFire = time;
    return true;
  }
}
