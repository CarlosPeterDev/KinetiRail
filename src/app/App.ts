/** Screen flow and wiring between input, game, camera and UI. */
import { AudioManager } from '../audio/AudioManager';
import { InputManager } from '../controls/InputManager';
import { KeyboardController } from '../controls/KeyboardController';
import { TouchController } from '../controls/TouchController';
import { Game } from '../game/Game';
import type { Phase } from '../game/GameState';
import type { RecognitionState } from '../recognition/MovementRecognizer';
import { SceneManager } from '../rendering/SceneManager';
import { SaveManager, type ControlMode, type Settings } from '../storage/SaveManager';
import { BodyControl } from './BodyControl';
import { button, h, panel } from './dom';
import { Hud } from './screens/hud';
import { aboutScreen, scoresScreen, tutorialScreen } from './screens/info';
import { settingsScreen } from './screens/settings';
import { CalibrationScreen, modeScreen, type SetupActions } from './screens/setup';

const HANDS_HOLD_MS = 1400;
const LOST_PAUSE_MS = 1200;
const BACK_RESUME_MS = 1000;

export class App {
  private save = new SaveManager();
  private audio = new AudioManager();
  private input = new InputManager();
  private view: SceneManager;
  private game: Game;
  private body: BodyControl;
  private hud: Hud;
  private screen = h('div', { class: 'screen' });
  private countdown = h('div', { class: 'countdown', hidden: true, 'aria-live': 'assertive' });
  private calibration: CalibrationScreen | null = null;
  private mode: ControlMode = 'manual';
  private handsSince = 0;
  private handsUsed = false;
  private lostSince = 0;
  private backSince = 0;
  private pausedForTracking = false;
  private wakeLock: { release(): Promise<void> } | null = null;
  private lastFrame = 0;

  constructor(root: HTMLElement) {
    const canvas = h('canvas', { class: 'world', 'aria-hidden': 'true' });
    this.hud = new Hud(() => this.input.emit('pause', 'touch'));
    root.append(canvas, this.hud.element, this.countdown, this.screen);

    this.view = new SceneManager(canvas);
    this.game = new Game(this.view, this.audio, {
      countdown: (n) => this.showCountdown(n),
      phase: (p) => this.onPhase(p),
    });
    this.body = new BodyControl(this.save.settings, this.input);
    this.body.onState = (s) => this.onBody(s);
    this.body.camera.onEnded = () => this.onCameraLost();
    this.applySettings();

    const playing = () => this.game.state.phase === 'running' || this.game.state.phase === 'countdown';
    this.input.add(new KeyboardController(playing));
    this.input.add(new TouchController(canvas, this.hud.pad, playing));
    this.input.subscribe((command, source) => {
      // Body gestures only steer body runs.
      if (source === 'body' && this.mode !== 'camera') return;
      if (command === 'pause') this.pausedForTracking = false;
      this.game.handle(command);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.game.pause();
        this.audio.suspend();
      } else {
        this.audio.resume();
        if (this.wakeLock) void this.keepAwake(true);
      }
    });
    window.addEventListener('pagehide', () => {
      this.body.stop();
      this.body.tracker.dispose();
    });
    window.addEventListener('pointerdown', () => this.unlockAudio(), { once: true });
    window.addEventListener('keydown', () => this.unlockAudio(), { once: true });

    this.showMenu();
    requestAnimationFrame(this.frame);
    // Read-only hook used by the automated browser tests.
    (window as unknown as { __kinetirail: unknown }).__kinetirail = {
      snapshot: () => ({ ...this.game.snapshot(), mode: this.mode, fps: this.view.fps, tier: this.view.tier }),
      body: () => this.body.state && { ...this.body.state, inferenceMs: this.body.tracker.inferenceMs, delegate: this.body.tracker.delegate },
    };
  }

  private frame = (time: number): void => {
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (time - (this.lastFrame || time)) / 1000));
    this.lastFrame = time;
    this.game.update(dt);
    const s = this.game.state;
    this.hud.update(s.score, s.distance, s.coins, s.speed);
    this.view.render(dt);
  };

  private unlockAudio(): void {
    this.audio.unlock();
    this.audio.startMusic();
  }

  private applySettings(): void {
    const s = this.save.settings;
    this.audio.setVolumes(s.musicVolume, s.sfxVolume, s.muted);
    this.game.reducedMotion = s.reducedMotion;
    if (this.appliedQuality !== s.quality) {
      this.appliedQuality = s.quality;
      this.view.applyQuality(s.quality);
      this.game.applyQuality();
    }
  }
  private appliedQuality: string | null = null;

  private change = (patch: Partial<Settings>): void => {
    this.save.saveSettings(patch);
    this.applySettings();
  };

  private show(content: HTMLElement | null, kind = ''): void {
    this.calibration?.close();
    this.calibration = null;
    this.screen.className = `screen ${kind}`;
    this.screen.replaceChildren(...(content ? [content] : []));
    this.screen.hidden = !content;
    content?.querySelector<HTMLElement>('button:not([disabled])')?.focus({ preventScroll: true });
  }

  private click(fn: () => void): () => void {
    return () => {
      this.unlockAudio();
      this.audio.click();
      fn();
    };
  }

  private showMenu = (): void => {
    this.body.stop();
    this.game.quit();
    const item = (label: string, fn: () => void, cls = '') => button(label, this.click(fn), cls);
    const menu = h(
      'nav',
      { class: 'menu', 'aria-label': 'Main menu' },
      h('h1', { class: 'logo' }, h('span', {}, 'Kineti'), h('em', {}, 'Rail')),
      h('p', { class: 'tagline' }, 'Your body is the controller.'),
      item('Play', () => this.showModes(), 'primary large'),
      item('Controls & tutorial', () => this.show(tutorialScreen(this.click(this.showMenu)))),
      item('Settings', () => this.showSettings(this.showMenu)),
      item('High scores', () => this.showScores()),
      item('About', () => this.show(aboutScreen(this.click(this.showMenu)))),
      document.fullscreenEnabled ? item('Toggle fullscreen', () => this.toggleFullscreen(), 'ghost') : null,
    );
    this.show(menu, 'menu-screen');
  };

  private showScores(): void {
    this.show(scoresScreen(this.save, this.click(this.showMenu), () => this.showScores()));
  }

  private showSettings(back: () => void): void {
    this.show(settingsScreen(this.save.settings, this.change, this.click(back)));
  }

  private setupActions: SetupActions = {
    start: (mode) => this.startRun(mode),
    back: () => this.showMenu(),
    settings: () => this.showSettings(() => this.showCalibration()),
    setMode: (mode) => {
      this.unlockAudio();
      this.audio.click();
      this.change({ controlMode: mode });
      if (mode === 'camera') this.showCalibration();
      else this.startRun('manual');
    },
  };

  private showModes(): void {
    this.show(modeScreen(this.setupActions, this.save.settings.controlMode));
  }

  private showCalibration(): void {
    const screen = new CalibrationScreen(this.body, this.setupActions);
    this.show(screen.element, 'setup-screen');
    this.calibration = screen;
  }

  private toggleFullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }

  private startRun(mode: ControlMode): void {
    this.unlockAudio();
    this.mode = mode;
    this.pausedForTracking = false;
    if (mode === 'manual') this.body.stop();
    else this.body.recognizer.resetGestures();
    // Ignored by browsers when the run was started hands-free.
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined);
    this.game.start(mode);
  }

  private onPhase(phase: Phase): void {
    const inRun = phase === 'countdown' || phase === 'running' || phase === 'paused' || phase === 'crashing';
    this.hud.element.hidden = !inRun;
    this.hud.pad.hidden = this.mode === 'camera';
    if (!inRun) this.countdown.hidden = true;
    this.hud.setTracking(null);
    if (this.mode === 'camera' && inRun) {
      if (this.save.settings.showPreview) this.hud.previewSlot.append(this.body.preview.element);
      else this.body.preview.element.remove();
      this.hud.previewSlot.hidden = !this.save.settings.showPreview;
      void this.body.camera.video.play().catch(() => undefined);
    } else this.hud.previewSlot.hidden = true;

    void this.keepAwake(phase === 'countdown' || phase === 'running' || phase === 'paused');
    if (phase === 'countdown') {
      if (this.mode === 'camera' && this.body.state) this.game.alignLane(this.body.state.zone + 1);
      this.show(null);
    } else if (phase === 'paused') {
      this.countdown.hidden = true;
      this.showPause();
    } else if (phase === 'over') {
      this.showGameOver();
    }
  }

  private showCountdown(n: number): void {
    this.countdown.hidden = false;
    this.countdown.textContent = n > 0 ? `${n}` : 'GO!';
    this.countdown.classList.remove('pop');
    void this.countdown.offsetWidth; // restart the animation
    this.countdown.classList.add('pop');
    if (n <= 0) setTimeout(() => (this.countdown.hidden = true), 700);
  }

  private showPause(): void {
    const reason = this.pausedForTracking
      ? 'Lost sight of you. Step back into view and the run resumes by itself.'
      : this.mode === 'camera'
        ? 'Press Resume, or hold both hands above your head.'
        : 'Press Escape or Resume to carry on.';
    this.show(
      panel(
        'Paused',
        h('p', {}, reason),
        h(
          'div',
          { class: 'stack' },
          button('Resume', this.click(() => this.game.resume()), 'primary'),
          button('Restart', this.click(() => this.startRun(this.mode))),
          button('Main menu', this.click(this.showMenu)),
        ),
      ),
      'dim',
    );
  }

  private showGameOver(): void {
    const s = this.game.state;
    const distance = Math.floor(s.distance);
    const previousBest = this.save.best;
    const isBest = this.save.addScore({
      score: s.score,
      distance,
      coins: s.coins,
      mode: this.mode,
      date: new Date().toISOString(),
    });
    const note = h('p', { class: 'hint', role: 'status' }, this.mode === 'camera' ? 'Hold both hands up to run again.' : '');
    const stat = (label: string, value: string) => h('div', { class: 'stat' }, h('span', {}, label), h('b', {}, value));
    const share = async () => {
      const text = `I scored ${s.score.toLocaleString()} and ran ${distance} m in KinetiRail!`;
      try {
        if (navigator.share) await navigator.share({ title: 'KinetiRail', text, url: location.href });
        else {
          await navigator.clipboard.writeText(`${text} ${location.href}`);
          note.textContent = 'Score copied to the clipboard.';
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') note.textContent = `${text} ${location.href}`;
      }
    };
    this.show(
      panel(
        isBest && previousBest > 0 ? 'New personal best!' : 'Run over',
        h('div', { class: 'final' }, s.score.toLocaleString()),
        h(
          'div',
          { class: 'stats' },
          stat('Distance', `${distance} m`),
          stat('Coins', `${s.coins}`),
          stat('Personal best', this.save.best.toLocaleString()),
        ),
        h(
          'div',
          { class: 'stack' },
          button('Restart', this.click(() => this.startRun(this.mode)), 'primary'),
          button('Share score', () => void share()),
          button('Main menu', this.click(this.showMenu)),
        ),
        note,
      ),
      'dim',
    );
  }

  private onBody(s: RecognitionState): void {
    const now = performance.now();
    const phase = this.game.state.phase;
    this.calibration?.update(s);
    this.game.jogging = this.mode === 'camera' && s.jogging;

    // Hands-free confirm: hold both hands up on setup, pause or game over.
    if (!s.handsUp) {
      this.handsSince = 0;
      this.handsUsed = false;
    } else if (!this.handsSince) this.handsSince = now;
    else if (!this.handsUsed && now - this.handsSince > HANDS_HOLD_MS) {
      this.handsUsed = true;
      if (this.calibration && s.calibrated) this.startRun('camera');
      else if (this.mode === 'camera' && phase === 'paused') this.game.resume();
      else if (this.mode === 'camera' && phase === 'over') this.startRun('camera');
    }

    if (this.mode !== 'camera') return;
    const tracked = s.status === 'tracking' && s.calibrated;
    if (phase === 'running' || phase === 'countdown') {
      this.hud.setTracking(
        tracked ? (s.jogging ? 'Jogging +50%' : 'Tracking') : 'Can’t see you — step into view',
        tracked,
      );
      if (tracked) this.lostSince = 0;
      else if (!this.lostSince) this.lostSince = now;
      else if (now - this.lostSince > LOST_PAUSE_MS) {
        this.lostSince = 0;
        this.backSince = 0;
        this.pausedForTracking = true;
        this.game.pause();
      }
    } else if (phase === 'paused' && this.pausedForTracking) {
      if (!tracked) this.backSince = 0;
      else if (!this.backSince) this.backSince = now;
      else if (now - this.backSince > BACK_RESUME_MS) {
        this.pausedForTracking = false;
        this.game.resume();
      }
    }
  }

  private onCameraLost(): void {
    this.body.stop();
    if (this.calibration) this.showCalibration();
    else if (this.mode === 'camera' && this.game.state.phase !== 'idle' && this.game.state.phase !== 'over') {
      // Carry the run on with manual controls.
      this.mode = 'manual';
      this.game.pause();
      this.hud.pad.hidden = false;
    }
  }

  private async keepAwake(on: boolean): Promise<void> {
    try {
      await this.wakeLock?.release();
      this.wakeLock = null;
      const api = (navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
      if (on && api && !document.hidden) this.wakeLock = await api.request('screen');
    } catch {
      /* not supported or refused: harmless */
    }
  }
}
