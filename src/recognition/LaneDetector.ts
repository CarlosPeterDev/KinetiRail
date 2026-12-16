export type Zone = -1 | 0 | 1;

const ENTER = 0.38; // torso lengths
const EXIT = 0.2; // hysteresis so the boundary never chatters
const CONFIRM_FRAMES = 2;

/**
 * Maps the player's sideways offset to a lane zone and reports zone *changes*,
 * so holding a lean can never repeat the command.
 */
export class LaneDetector {
  zone: Zone = 0;
  private candidate: Zone = 0;
  private count = 0;

  reset(): void {
    this.zone = 0;
    this.candidate = 0;
    this.count = 0;
  }

  /** offset > 0 means the player moved to their own right. Returns lane steps. */
  update(offset: number, sensitivity = 1): number {
    const enter = ENTER / sensitivity;
    const exit = EXIT / sensitivity;
    let next: Zone = this.zone;
    if (offset > enter) next = 1;
    else if (offset < -enter) next = -1;
    else if (Math.abs(offset) < exit) next = 0;
    else if (this.zone !== 0 && Math.sign(offset) !== this.zone) next = 0;

    if (next === this.zone) {
      this.count = 0;
      this.candidate = next;
      return 0;
    }
    this.count = next === this.candidate ? this.count + 1 : 1;
    this.candidate = next;
    if (this.count < CONFIRM_FRAMES) return 0;
    const steps = next - this.zone;
    this.zone = next;
    this.count = 0;
    return steps;
  }
}
