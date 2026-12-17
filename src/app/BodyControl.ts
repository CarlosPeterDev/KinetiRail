/** Glues camera → pose worker → recognizer → shared input commands. */
import { CameraManager } from '../camera/CameraManager';
import { CameraPreview } from '../camera/CameraPreview';
import { PoseTracker } from '../camera/PoseTracker';
import type { InputManager } from '../controls/InputManager';
import { MovementRecognizer, type RecognitionState } from '../recognition/MovementRecognizer';
import type { Settings } from '../storage/SaveManager';

export class BodyControl {
  readonly camera = new CameraManager();
  readonly preview = new CameraPreview(this.camera.video);
  readonly tracker = new PoseTracker();
  readonly recognizer: MovementRecognizer;
  state: RecognitionState | null = null;
  onState: ((state: RecognitionState) => void) | null = null;

  constructor(settings: Settings, input: InputManager) {
    this.recognizer = new MovementRecognizer(settings);
    this.tracker.onFrame = (frame) => {
      if (!this.camera.active) return;
      this.recognizer.latencyMs = performance.now() - frame.time;
      const state = this.recognizer.process(frame);
      this.state = state;
      this.preview.draw(frame.landmarks, frame.aspect);
      for (const c of state.commands) input.emit(c, 'body');
      this.onState?.(state);
    };
  }

  private run(): void {
    this.preview.setMirrored(this.camera.facing === 'user');
    this.recognizer.recalibrate();
    void this.camera.video.play().catch(() => undefined);
    this.tracker.start(this.camera.video);
  }

  /** Opens the camera: from a button press, or straight away if already allowed. */
  async enable(): Promise<void> {
    await this.camera.start();
    await this.tracker.load();
    if (this.camera.active) this.run();
  }

  async switchCamera(): Promise<void> {
    this.tracker.stop();
    try {
      await this.camera.switchCamera();
      this.recognizer.clearSpots();
    } finally {
      // If switching failed, fall back to the default camera rather than going dark.
      if (!this.camera.active) await this.camera.start().catch(() => undefined);
      if (this.camera.active) this.run();
    }
  }

  get running(): boolean {
    return this.camera.active && this.tracker.delegate !== null;
  }

  stop(): void {
    this.tracker.stop();
    this.camera.stop();
    this.state = null;
  }
}
