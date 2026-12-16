export type Zone = -1 | 0 | 1;

const ENTER = 0.32; // torso lengths
const EXIT = 0.18; // hysteresis so the boundary never chatters
const CONFIRM_FRAMES = 2;
const FAST = 0.8; // torso lengths per second: clearly a deliberate move
const LEAD_S = 0.12; // look this far ahead along the current motion
const MAX_LEAD = 0.22;

/**
 * Maps the player's sideways offset to a lane zone and reports zone *changes*,
 * so holding a lean can never repeat the command. A quick move is predicted
 * from its speed and accepted on the first frame, to cut latency.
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
  update(offset: number, sensitivity = 1, velocity = 0): number {
    const enter = ENTER / sensitivity;
    const exit = EXIT / sensitivity;
    let ahead = offset + Math.max(-MAX_LEAD, Math.min(MAX_LEAD, velocity * LEAD_S));
    // Prediction may reach the middle early but never invent the opposite side.
    if (Math.sign(ahead) !== Math.sign(offset)) ahead = 0;
    let next: Zone = this.zone;
    if (ahead > enter) next = 1;
    else if (ahead < -enter) next = -1;
    else if (Math.abs(ahead) < exit) next = 0;
    else if (this.zone !== 0 && Math.sign(ahead) !== this.zone) next = 0;

    if (next === this.zone) {
      this.count = 0;
      this.candidate = next;
      return 0;
    }
    this.count = next === this.candidate ? this.count + 1 : 1;
    this.candidate = next;
    const fast = Math.abs(velocity) > FAST && Math.sign(velocity) === Math.sign(next - this.zone);
    if (this.count < (fast ? 1 : CONFIRM_FRAMES)) return 0;
    const steps = next - this.zone;
    this.zone = next;
    this.count = 0;
    return steps;
  }
}
