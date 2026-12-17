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
import { GuideOverlay } from './screens/guide';
import { Hud } from './screens/hud';
import { aboutScreen, scoresScreen, tutorialScreen } from './screens/info';
import { missionList, missionsScreen, reviveScreen, shopScreen, type Shop } from './screens/meta';
import { settingsScreen } from './screens/settings';
import { CalibrationScreen, modeScreen, type SetupActions } from './screens/setup';

const HANDS_HOLD_MS = 1000;
/** Ignore gestures just after a screen appears, so a flailing crash can't retry. */
const GESTURE_QUIET_MS = 700;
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
  private wideSince = 0;
  private quietUntil = 0;
  private gestureBar: HTMLElement | null = null;
  private shop: Shop | null = null;
  private guide: GuideOverlay | null = null;
  /** Ask for lane calibration once each time the game is opened. */
  private lanesOffered = false;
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
      toast: (t) => this.hud.toast(t),
    }, this.save.progress);
    this.body = new BodyControl(this.save.settings, this.input);
    this.body.onState = (s) => this.onBody(s);
    this.body.camera.onEnded = () => this.onCameraLost();
    this.applySettings();

    const playing = () => this.game.state.phase === 'running' || this.game.state.phase === 'countdown';
    this.input.add(new KeyboardController(playing));
    this.input.add(new TouchController(canvas, playing));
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
    this.hud.setPowers(this.game.powers.list(), this.save.progress.data.boards, s.multiplier);
    if (s.phase === 'revive') {
      const count = this.screen.querySelector('[data-revive-seconds]');
      if (count) count.textContent = `${this.game.reviveSecondsLeft}`;
    }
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
    this.applyQuality();
  }

  /** On phones, body tracking needs the GPU too: draw more cheaply while it runs. */
  private applyQuality(): void {
    const s = this.save.settings;
    const sharing = this.body.camera.active && matchMedia('(pointer: coarse)').matches;
    const quality = s.quality === 'auto' && sharing ? 'low' : s.quality;
    if (this.appliedQuality !== quality) {
      this.appliedQuality = quality;
      this.view.applyQuality(quality);
      this.game.applyQuality();
    }
  }
  private appliedQuality: string | null = null;

  private change = (patch: Partial<Settings>): void => {
    this.save.saveSettings(patch);
    this.applySettings();
  };

  private show(content: HTMLElement | null, kind = ''): void {
    this.closeGuide();
    this.shop?.close();
    this.shop = null;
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
    this.applyQuality();
    this.game.quit();
    const item = (label: string, fn: () => void, cls = '') => button(label, this.click(fn), cls);
    const menu = h(
      'nav',
      { class: 'menu', 'aria-label': 'Main menu' },
      h('img', { class: 'app-icon', src: './favicon.svg', alt: '' }),
      h('h1', { class: 'logo' }, h('span', {}, 'Kineti'), h('em', {}, 'Rail')),
      h('p', { class: 'tagline' }, 'Your body is the controller.'),
      item('Play', () => this.showModes(), 'primary large'),
      item('Controls & tutorial', () => this.show(tutorialScreen(this.click(this.showMenu)))),
      item('Settings', () => this.showSettings(this.showMenu)),
      item('Shop', () => this.showShop()),
      item('Missions', () =>
        this.show(missionsScreen(this.save.progress, this.click(this.showMenu), () => this.audio.click())),
      ),
      item('High scores', () => this.showScores()),
      item('About', () => this.show(aboutScreen(this.click(this.showMenu)))),
      document.fullscreenEnabled ? item('Toggle fullscreen', () => this.toggleFullscreen(), 'ghost') : null,
    );
    this.show(menu, 'menu-screen');
  };

  private showShop(): void {
    const shop = shopScreen(this.save.progress, this.click(this.showMenu), () => {
      this.audio.click();
      this.game.applyOutfit();
    });
    this.show(shop.element);
    this.shop = shop;
  }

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
    runWithBody: () => this.save.settings.runWithBody,
    setRunWithBody: (on) => this.change({ runWithBody: on }),
    calibrateLanes: () => {
      this.unlockAudio();
      this.audio.click();
      this.openGuide();
    },
    setMode: (mode) => {
      this.unlockAudio();
      this.audio.click();
      this.change({ controlMode: mode });
      if (mode === 'camera') this.showCalibration();
      else this.startRun('manual');
    },
  };

  private openGuide(): void {
    this.closeGuide();
    this.lanesOffered = true;
    this.body.recognizer.startGuide();
    this.guide = new GuideOverlay(
      this.body.preview.element,
      this.click(() => this.endGuide()),
      () => !this.save.settings.muted,
      (final) => this.audio.countdown(final),
    );
    this.screen.after(this.guide.element);
  }

  /** Skip, or finish: the setup screen gets its camera preview back. */
  private endGuide(): void {
    this.body.recognizer.cancelGuide();
    this.closeGuide();
    this.calibration?.restorePreview();
    this.quietUntil = performance.now() + GESTURE_QUIET_MS;
    this.handsSince = 0;
  }

  private closeGuide(): void {
    if (!this.guide) return;
    if (this.body.recognizer.guiding) this.body.recognizer.cancelGuide();
    this.guide.remove();
    this.guide = null;
  }

  private onGuide(s: RecognitionState, now: number): void {
    if (s.guide) this.guide!.update(s.guide);
    if (!this.body.recognizer.guiding) {
      // Finished: say so, then hand the screen back.
      this.guide!.update({ step: 'done', count: null, problem: 'none' });
      this.audio.powerUp();
      this.endGuide();
      return;
    }
    if (!s.handsUp || now < this.quietUntil) this.handsSince = 0;
    else if (!this.handsSince) this.handsSince = now;
    const held = this.handsSince ? now - this.handsSince : 0;
    this.guide!.showSkipProgress(held / HANDS_HOLD_MS);
    if (held > HANDS_HOLD_MS) {
      this.handsUsed = true;
      this.endGuide();
    }
  }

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
    this.closeGuide();
    this.game.runWithBody = this.save.settings.runWithBody;
    if (mode === 'manual') this.body.stop();
    else {
      this.body.recognizer.resetGestures();
      this.body.recognizer.recentre();
    }
    this.applyQuality();
    // Ignored by browsers when the run was started hands-free.
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined);
    this.game.start(mode);
  }

  private onPhase(phase: Phase): void {
    const inRun = phase === 'countdown' || phase === 'running' || phase === 'paused' || phase === 'crashing' || phase === 'revive';
    this.hud.element.hidden = !inRun;
    const touch = matchMedia('(pointer: coarse)').matches;
    this.hud.showHint(
      phase !== 'countdown'
        ? null
        : this.mode === 'camera'
          ? 'Hands up = Glide Board · big fast step = leap'
          : touch
            ? 'Swipe to move · diagonal = jump + turn · long swipe = leap · double-tap = board'
            : 'Arrows / WASD · Shift + side = leap · B = board',
    );
    if (!inRun) this.countdown.hidden = true;
    this.gestureBar = null;
    this.handsSince = this.wideSince = 0;
    this.quietUntil = performance.now() + GESTURE_QUIET_MS;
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
    } else if (phase === 'revive') {
      this.show(
        reviveScreen(
          this.game.reviveSecondsLeft,
          this.click(() => void this.game.revive()),
          this.click(() => this.game.giveUp()),
          this.mode === 'camera'
            ? this.gesturePrompt('Raise BOTH hands: play again', 'Arms straight out (T shape): continue')
            : null,
        ),
        'dim',
      );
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

  /** Camera runs: show the player themselves and the move that restarts. */
  private gesturePrompt(main: string, extra?: string): HTMLElement {
    const bar = h('i');
    const box = h(
      'div',
      { class: 'gesture' },
      h('strong', {}, `🙌 ${main}`),
      h('span', {}, 'Hold for one second. No need to touch the screen.'),
      h('div', { class: 'progress' }, bar),
      extra ? h('span', {}, `↔️ ${extra}`) : null,
      this.body.preview.element,
    );
    this.gestureBar = bar;
    return box;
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
    const note = h('p', { class: 'hint', role: 'status' });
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
        this.mode === 'camera' ? this.gesturePrompt('Raise BOTH hands to play again') : null,
        h(
          'div',
          { class: 'stats' },
          stat('Distance', `${distance} m`),
          stat('Coins', `${s.coins}`),
          stat('Personal best', this.save.best.toLocaleString()),
        ),
        this.save.progress.finished.length
          ? h('p', { class: 'status good' }, `Missions done: ${this.save.progress.finished.join(' · ')}`)
          : null,
        missionList(this.save.progress),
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
    if (this.guide) return this.onGuide(s, now);
    this.calibration?.update(s);
    // First visit since the game was opened: calibrate the lanes.
    if (this.calibration && s.calibrated && !this.lanesOffered) return this.openGuide();
    this.game.jogging = this.mode === 'camera' && s.jogging;

    this.handGestures(s, now, phase);

    if (this.mode !== 'camera') return;
    const tracked = s.status === 'tracking' && s.calibrated;
    if (phase === 'running' || phase === 'countdown') {
      this.hud.setTracking(
        !tracked
          ? 'Can’t see you — step into view'
          : this.save.settings.runWithBody
            ? s.jogging ? 'Running' : '🏃 JOG TO RUN'
            : s.jogging ? 'Jogging +50%' : 'Tracking',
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

  /**
   * Hands-free menus: both hands up starts, resumes or retries; a T shape
   * accepts the continue offer. During a run, hands up deploys the Glide Board.
   */
  private handGestures(s: RecognitionState, now: number, phase: Phase): void {
    const quiet = now < this.quietUntil;
    const wide = !quiet && s.armsWide && phase === 'revive' && this.mode === 'camera';
    this.wideSince = wide ? this.wideSince || now : 0;
    if (wide && now - this.wideSince > HANDS_HOLD_MS) {
      this.wideSince = 0;
      this.game.revive();
      return;
    }

    if (!s.handsUp || quiet) {
      this.handsSince = 0;
      this.handsUsed = false;
    } else if (!this.handsSince) this.handsSince = now;
    const held = this.handsSince ? now - this.handsSince : 0;
    if (this.gestureBar) this.gestureBar.style.width = `${Math.min(100, (held / HANDS_HOLD_MS) * 100)}%`;
    if (!held || this.handsUsed) return;

    if (phase === 'running' && this.mode === 'camera') {
      if (held > 350) {
        this.handsUsed = true;
        this.input.emit('board', 'body');
      }
      return;
    }
    if (held <= HANDS_HOLD_MS) return;
    this.handsUsed = true;
    if (this.calibration && s.calibrated) this.startRun('camera');
    else if (this.mode !== 'camera') return;
    else if (phase === 'paused') this.game.resume();
    else if (phase === 'over') this.startRun('camera');
    else if (phase === 'revive') {
      this.game.giveUp(); // records the score and banks the coins first
      this.startRun('camera');
    }
  }

  private onCameraLost(): void {
    this.body.stop();
    if (this.calibration) this.showCalibration();
    else if (this.mode === 'camera' && this.game.state.phase !== 'idle' && this.game.state.phase !== 'over') {
      // Carry the run on with manual controls.
      this.mode = 'manual';
      this.game.pause();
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
