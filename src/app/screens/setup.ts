/** Mode choice, camera permission, calibration and movement test. */
import { cameraAlreadyAllowed } from '../../camera/CameraManager';
import type { RecognitionState } from '../../recognition/MovementRecognizer';
import type { ControlMode } from '../../storage/SaveManager';
import type { BodyControl } from '../BodyControl';
import { button, h, panel } from '../dom';

export interface SetupActions {
  start(mode: ControlMode): void;
  back(): void;
  settings(): void;
  runWithBody(): boolean;
  setRunWithBody(on: boolean): void;
  calibrateLanes(): void;
  setMode(mode: ControlMode): void;
}

export function modeScreen(actions: SetupActions, preferred: ControlMode): HTMLElement {
  const card = (mode: ControlMode, title: string, text: string) =>
    h(
      'button',
      { type: 'button', class: `mode-card ${preferred === mode ? 'preferred' : ''}`, onClick: () => actions.setMode(mode) },
      h('strong', {}, title),
      h('span', {}, text),
    );
  return panel(
    'Choose your controls',
    h(
      'div',
      { class: 'modes' },
      card('camera', 'Body control', 'Your camera watches you jog, lean, hop and duck. Video never leaves this device.'),
      card('manual', 'Keys or touch', 'Arrows / WASD on a computer, swipes on a phone. No camera needed.'),
    ),
    button('Back', actions.back),
  );
}

type Move = 'jog' | 'left' | 'right' | 'jump' | 'slide';

export class CalibrationScreen {
  readonly element: HTMLElement;
  private status = h('p', { class: 'status', role: 'status' }, 'The camera is off.');
  private bar = h('i');
  private checks: Record<Move, HTMLElement>;
  private enableBtn: HTMLButtonElement;
  private startBtn: HTMLButtonElement;
  private tools: HTMLElement;
  private stage = h('div', { class: 'stage' });
  private closed = false;
  private noticeUntil = 0;

  constructor(
    private body: BodyControl,
    actions: SetupActions,
  ) {
    const check = (label: string) => h('li', {}, label);
    this.checks = {
      jog: check('Jog gently'),
      left: check('Lean left'),
      right: check('Lean right'),
      jump: check(body.recognizer.options.jumpWithHand ? 'Raise one hand (jump)' : 'Small hop'),
      slide: check(body.recognizer.options.slideWithArms ? 'Arms out wide (slide)' : 'Half-squat'),
    };
    this.enableBtn = button('Enable camera', () => void this.enable(), 'primary');
    this.startBtn = button('Start run', () => actions.start('camera'), 'primary', { disabled: true });
    const runToggle = h('input', {
      type: 'checkbox',
      checked: actions.runWithBody(),
      onChange: () => actions.setRunWithBody(runToggle.checked),
    });
    this.tools = h(
      'div',
      { class: 'row', hidden: true },
      button('Calibrate lanes (center, left, right)', () => actions.calibrateLanes()),
      button('Recalibrate', () => {
        body.recognizer.recalibrate();
        this.startBtn.disabled = true;
        Object.values(this.checks).forEach((c) => c.classList.remove('done'));
      }),
      button('Switch camera', () => {
        this.startBtn.disabled = true;
        body.switchCamera().catch((e: Error) => {
          this.status.textContent = e.message;
          this.noticeUntil = performance.now() + 3000; // don't let the next frame erase it
        });
      }),
    );

    this.element = panel(
      'Set up body control',
      h('p', {}, 'Clear some space, stand 2–3 m back with head to hips visible, relax in the middle and hold still.'),
      this.stage,
      this.status,
      h('div', { class: 'progress' }, this.bar),
      h('ul', { class: 'checks' }, ...Object.values(this.checks)),
      h('p', { class: 'hint' }, 'Try each move, then press Start — or hold both hands above your head.'),
      h('div', { class: 'row' }, this.enableBtn, this.startBtn),
      this.tools,
      h('label', { class: 'field toggle run-option' }, h('span', {}, '🏃 Run with my body: move only while I jog'), runToggle),
      h(
        'div',
        { class: 'row' },
        button('Back', actions.back),
        button('Adjust moves', actions.settings),
        button('Use keys / touch', () => actions.setMode('manual')),
      ),
    );
    if (body.running) this.ready();
    else void this.autoEnable();
  }

  /** Permission given earlier: show the camera without another button press. */
  private async autoEnable(): Promise<void> {
    if (!(await cameraAlreadyAllowed()) || this.closed || this.enableBtn.disabled) return;
    this.enableBtn.hidden = true;
    await this.enable();
  }

  private ready(): void {
    this.stage.append(this.body.preview.element);
    void this.body.camera.video.play().catch(() => undefined);
    this.enableBtn.hidden = true;
    this.tools.hidden = false;
    this.status.textContent = 'Looking for you…';
  }

  private async enable(): Promise<void> {
    this.enableBtn.disabled = true;
    this.status.textContent = 'Starting the camera and loading the pose model (first time can take a moment)…';
    this.stage.append(this.body.preview.element);
    try {
      await this.body.enable();
      if (this.closed) {
        this.body.stop();
        return;
      }
      if (!this.body.camera.active) return;
      this.ready();
    } catch (err) {
      this.body.stop();
      this.body.preview.element.remove();
      this.status.textContent = `${(err as Error).message} You can still play with keys or touch.`;
      this.status.classList.add('bad');
      this.enableBtn.disabled = false;
      this.enableBtn.hidden = false;
    }
  }

  /** The calibration overlay borrows the preview; take it back. */
  restorePreview(): void {
    this.stage.append(this.body.preview.element);
    void this.body.camera.video.play().catch(() => undefined);
  }

  /** Called once the player leaves this screen. */
  close(): void {
    this.closed = true;
  }

  update(s: RecognitionState): void {
    const message =
      s.status === 'partial'
        ? 'Step back a little: I need to see your shoulders and hips.'
        : s.status === 'lost' || s.status === 'searching'
          ? 'I can’t see you. Stand in front of the camera in good light.'
          : !s.calibrated
            ? 'Hold still to calibrate…'
            : this.body.recognizer.spots
              ? 'Calibrated to your center, left and right spots. ✓'
              : 'Tracking you. Calibrated (default lanes).';
    if (performance.now() > this.noticeUntil && this.status.textContent !== message) this.status.textContent = message;
    this.status.classList.toggle('bad', s.status !== 'tracking');
    this.status.classList.toggle('good', s.status === 'tracking' && s.calibrated);
    this.bar.style.width = `${Math.round(s.calibrationProgress * 100)}%`;
    this.startBtn.disabled = !s.calibrated;
    if (s.jogging) this.checks.jog.classList.add('done');
    for (const c of s.commands) if (c !== 'pause' && c !== 'board') this.checks[c].classList.add('done');
  }
}
