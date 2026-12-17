/**
 * Turns pose frames into game commands. Knows nothing about rendering, the DOM
 * or MediaPipe, so it can be unit tested with synthetic frames.
 */
import type { Command } from '../controls/InputManager';
import { Calibrator } from './Calibration';
import { extractFeatures } from './features';
import { GuidedCalibration, type GuideState, type LaneSpots } from './GuidedCalibration';
import { JumpDetector } from './JumpDetector';
import { LaneDetector, type Zone } from './LaneDetector';
import { RunDetector } from './RunDetector';
import { SlideDetector } from './SlideDetector';
import { OneEuro } from './Smoothing';
import type { BodyFeatures, Neutral, PoseFrame, TrackingStatus } from './types';

export interface RecognizerOptions {
  laneSensitivity: number;
  jumpSensitivity: number;
  slideSensitivity: number;
  jumpWithHand: boolean;
  slideWithArms: boolean;
  swapSides: boolean;
}

export interface RecognitionState {
  status: TrackingStatus;
  calibrated: boolean;
  calibrationProgress: number;
  jogging: boolean;
  zone: Zone;
  crouching: boolean;
  /** Both wrists above the head: a hands-free "OK" on menu screens. */
  handsUp: boolean;
  /** Arms straight out to the sides (a T shape). */
  armsWide: boolean;
  /** Present while the guided lane calibration is running. */
  guide: GuideState | null;
  commands: Command[];
}

const LOST_AFTER_MS = 600;

export class MovementRecognizer {
  private calibrator = new Calibrator();
  private neutral: Neutral | null = null;
  private lane = new LaneDetector();
  private jump = new JumpDetector();
  private slide = new SlideDetector();
  private run = new RunDetector();
  private fx = new OneEuro();
  private fShoulder = new OneEuro();
  private fHip = new OneEuro();
  private lastSeen = -Infinity;
  private everSeen = false;
  private jumpBlockedUntil = 0;
  private slideBlockedUntil = 0;
  private handUpFrames = 0;
  private handUpArmed = true;
  private armsOutFrames = 0;
  private armsOutArmed = true;
  private previous: { x: number; rise: number; time: number } | null = null;
  private recentreNext = false;
  private guide: GuidedCalibration | null = null;
  private guideState: GuideState | null = null;
  private jogging = false;
  /** Lane spots from the guided calibration. Kept only while the page is open. */
  spots: LaneSpots | null = null;
  /** Measured camera-to-result delay, used to predict lane moves. */
  latencyMs = 80;

  constructor(public options: RecognizerOptions) {}

  get isCalibrated(): boolean {
    return this.neutral !== null;
  }

  /** Forget the neutral pose (e.g. after switching camera). */
  recalibrate(): void {
    this.neutral = null;
    this.calibrator.reset();
    this.resetGestures();
  }

  get guiding(): boolean {
    return this.guide !== null;
  }

  startGuide(): void {
    this.spots = this.lane.spots = null;
    this.guide = new GuidedCalibration();
    this.guideState = { step: 'center', count: null, problem: 'none' };
  }

  /** Leave the guide and use the standard lane distances. */
  cancelGuide(): void {
    this.guide = null;
    this.guideState = null;
    this.resetGestures();
  }

  /** Forget calibrated lanes (another camera sees them elsewhere). */
  clearSpots(): void {
    this.spots = this.lane.spots = null;
    this.cancelGuide();
  }

  /** Treat where the player now stands as the middle lane (used on retry). */
  recentre(): void {
    this.recentreNext = true;
  }

  /** Clear gesture state but keep calibration (call when a run starts). */
  resetGestures(): void {
    this.lane.reset();
    this.jump.reset();
    this.slide.reset();
    this.run.reset();
    this.jogging = false;
    if (!this.guide) this.guideState = null;
    this.fx.reset();
    this.fShoulder.reset();
    this.fHip.reset();
    this.previous = null;
    this.handUpFrames = this.armsOutFrames = 0;
    this.handUpArmed = this.armsOutArmed = true;
    this.jumpBlockedUntil = this.slideBlockedUntil = 0;
  }

  process(frame: PoseFrame): RecognitionState {
    const result = extractFeatures(frame.landmarks, frame.aspect);
    const commands: Command[] = [];
    let jogging = false;
    let progress = this.neutral ? 1 : 0;
    let status: TrackingStatus;

    if (this.guide) {
      this.guideState = this.guide.update(result.kind === 'ok' ? result.features : null, frame.time);
      if (this.guide.result) {
        this.spots = this.guide.result;
        this.neutral = { ...this.spots.neutral };
        this.guide = null;
        this.resetGestures();
      }
    }

    if (result.kind !== 'ok') {
      const gone = frame.time - this.lastSeen > LOST_AFTER_MS;
      status = result.kind === 'partial' ? 'partial' : this.everSeen ? (gone ? 'lost' : 'tracking') : 'searching';
      if (gone) {
        this.calibrator.reset();
        this.fx.reset();
        this.fShoulder.reset();
        this.fHip.reset();
        this.previous = null;
      }
      return this.state(status, progress, jogging, commands);
    }

    status = 'tracking';
    this.everSeen = true;
    this.lastSeen = frame.time;
    const f = result.features;

    if (!this.neutral) {
      const c = this.calibrator.add(f, frame.time);
      progress = c.progress;
      if (c.neutral) {
        this.neutral = c.neutral;
        // After a camera restart, keep the calibrated centre of the room.
        if (this.spots) this.neutral.centerX = this.spots.neutral.centerX;
        this.resetGestures();
      }
      return this.state(status, progress, jogging, commands);
    }

    const n = this.neutral;
    if (this.guide) {
      return this.state(status, progress, jogging, commands, f.armsUp[0] && f.armsUp[1]);
    }
    if (this.recentreNext) {
      this.recentreNext = false;
      // Calibrated spots are fixed places; otherwise take the player's position.
      if (!this.spots) n.centerX = f.centerX;
      this.fx.reset();
      this.previous = null;
    }
    const x = this.fx.filter((f.centerX - n.centerX) / n.torso, frame.time);
    const shoulderRise = this.fShoulder.filter((n.shoulderY - f.shoulderY) / n.torso, frame.time);
    const hipRise = this.fHip.filter((n.hipY - f.hipY) / n.torso, frame.time);

    // Speed from raw frames, so early triggers are not delayed by smoothing.
    const rawX = (f.centerX - n.centerX) / n.torso;
    const rawRise = Math.min(n.shoulderY - f.shoulderY, n.hipY - f.hipY) / n.torso;
    const dt = this.previous ? (frame.time - this.previous.time) / 1000 : 0;
    const usable = dt > 0.005 && dt < 0.4;
    const vx = usable ? (rawX - this.previous!.x) / dt : 0;
    const vRise = usable ? (rawRise - this.previous!.rise) / dt : 0;
    this.previous = { x: rawX, rise: rawRise, time: frame.time };

    // Camera images are unmirrored: the player's right is image-left. A guided
    // calibration measures the direction, so it also works with mirrored feeds.
    const sign = this.spots ? Math.sign(this.spots.right) || -1 : this.options.swapSides ? 1 : -1;
    this.lane.spots = this.spots && { left: Math.abs(this.spots.left), right: Math.abs(this.spots.right) };
    this.lane.lead = Math.max(0.1, Math.min(0.24, (this.latencyMs + 60) / 1000));
    const steps = this.lane.update(x * sign, this.options.laneSensitivity, vx * sign);
    for (let i = 0; i < Math.abs(steps); i++) commands.push(steps > 0 ? 'right' : 'left');

    if (
      !this.options.slideWithArms &&
      frame.time >= this.slideBlockedUntil &&
      this.slide.update(-hipRise, -shoulderRise, frame.time, this.options.slideSensitivity, -vRise)
    ) {
      commands.push('slide');
    }
    // Standing up out of a crouch overshoots; don't read that as a jump.
    if (this.slide.crouching) this.jumpBlockedUntil = frame.time + 400;

    if (
      !this.options.jumpWithHand &&
      frame.time >= this.jumpBlockedUntil &&
      this.jump.update(hipRise, shoulderRise, frame.time, this.options.jumpSensitivity, vRise, this.jogging)
    ) {
      commands.push('jump');
      this.slideBlockedUntil = frame.time + 600; // ignore the landing dip
    }

    if (this.options.jumpWithHand && this.handRaised(f)) commands.push('jump');
    if (this.options.slideWithArms && this.armsOut(f)) commands.push('slide');

    if (!this.slide.crouching) jogging = this.run.update((hipRise + shoulderRise) / 2, frame.time);
    this.jogging = jogging;

    this.adaptNeutral(f, x, hipRise, shoulderRise);
    return this.state(status, progress, jogging, commands, f.armsUp[0] && f.armsUp[1], this.wideArms(f));
  }

  private handRaised(f: BodyFeatures): boolean {
    const up = [f.leftWrist, f.rightWrist].some((w) => w.visible && w.y < f.noseY - f.torso * 0.1);
    this.handUpFrames = up ? this.handUpFrames + 1 : 0;
    if (!up) this.handUpArmed = true;
    if (!this.handUpArmed || this.handUpFrames < 2) return false;
    this.handUpArmed = false;
    return true;
  }

  private wideArms(f: BodyFeatures): boolean {
    const wide = (w: BodyFeatures['leftWrist']) =>
      w.visible &&
      Math.abs(w.x - f.centerX) > f.shoulderWidth * 1.15 &&
      Math.abs(w.y - f.shoulderY) < f.torso * 0.45;
    return wide(f.leftWrist) && wide(f.rightWrist);
  }

  private armsOut(f: BodyFeatures): boolean {
    const out = this.wideArms(f);
    this.armsOutFrames = out ? this.armsOutFrames + 1 : 0;
    if (!out) this.armsOutArmed = true;
    if (!this.armsOutArmed || this.armsOutFrames < 3) return false;
    this.armsOutArmed = false;
    return true;
  }

  /** Slowly follow posture drift while the player is clearly standing neutral. */
  private adaptNeutral(f: BodyFeatures, x: number, hipRise: number, shoulderRise: number): void {
    const n = this.neutral!;
    const centre = this.spots?.neutral.centerX;
    if (Math.abs(x) > 0.15 || Math.abs(hipRise) > 0.08 || Math.abs(shoulderRise) > 0.08) return;
    const k = 0.01;
    n.centerX += (f.centerX - n.centerX) * k;
    n.shoulderY += (f.shoulderY - n.shoulderY) * k;
    n.hipY += (f.hipY - n.hipY) * k;
    n.torso += (f.torso - n.torso) * k;
    if (centre !== undefined) n.centerX = centre;
  }

  private state(
    status: TrackingStatus,
    calibrationProgress: number,
    jogging: boolean,
    commands: Command[],
    handsUp = false,
    armsWide = false,
  ): RecognitionState {
    return {
      status,
      calibrated: this.neutral !== null,
      calibrationProgress,
      jogging,
      zone: this.lane.zone,
      crouching: this.slide.crouching,
      handsUp,
      armsWide,
      guide: this.guideState && { ...this.guideState },
      commands,
    };
  }
}
