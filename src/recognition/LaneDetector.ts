export type Zone = -1 | 0 | 1;

const ENTER = 0.3; // torso lengths, when the lanes were not calibrated
const EXIT = 0.17; // hysteresis so the boundary never chatters
const CONFIRM_FRAMES = 2;
const FAST = 0.5; // torso lengths per second: clearly a deliberate move
const MAX_LEAD = 0.28;
/** Share of the way to a calibrated spot that enters, and leaves, that lane. */
const SPOT_ENTER = 0.5;
const SPOT_EXIT = 0.3;
/** Prediction may add at most this share of the lane boundary. */
const LEAD_SHARE = 0.35;

/**
 * Maps the player's sideways offset to a lane zone and reports zone *changes*,
 * so holding a lean can never repeat the command. A quick move is predicted
 * from its speed and accepted on the first frame, to cut latency.
 */
export class LaneDetector {
  zone: Zone = 0;
  /** Distance to the player's own left and right spots, if calibrated. */
  spots: { left: number; right: number } | null = null;
  /** How far ahead to predict: roughly the camera-plus-model delay. */
  lead = 0.14;
  private candidate: Zone = 0;
  private count = 0;

  reset(): void {
    this.zone = 0;
    this.candidate = 0;
    this.count = 0;
  }

  /** offset > 0 means the player moved to their own right. Returns lane steps. */
  update(offset: number, sensitivity = 1, velocity = 0): number {
    const side = Math.sign(offset) || this.zone;
    const spot = this.spots && (side < 0 ? this.spots.left : this.spots.right);
    const enter = (spot ? spot * SPOT_ENTER : ENTER) / sensitivity;
    const exit = (spot ? spot * SPOT_EXIT : EXIT) / sensitivity;
    // With calibrated spots, stay close to them; otherwise predict freely.
    const cap = spot ? Math.min(MAX_LEAD, enter * LEAD_SHARE) : MAX_LEAD;
    let ahead = offset + Math.max(-cap, Math.min(cap, velocity * this.lead));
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
