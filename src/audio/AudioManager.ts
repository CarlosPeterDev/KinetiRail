/** Every sound and the music loop are synthesised with Web Audio: fully original. */

type Wave = OscillatorType;

const BPM = 112;
const STEP = 60 / BPM / 4;
const BASS = [45, 45, 41, 41, 48, 48, 43, 43]; // Am F C G, two beats each
const ARP = [
  [69, 72, 76, 81],
  [65, 69, 72, 77],
  [72, 76, 79, 84],
  [67, 71, 74, 79],
];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private noise!: AudioBuffer;
  private timer = 0;
  private step = 0;
  private nextTime = 0;
  private volumes = { music: 0.5, sfx: 0.8, muted: false };
  intensity = 0;

  /** Must be called from a user gesture (autoplay rules). */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.music = this.ctx.createGain();
      this.sfx = this.ctx.createGain();
      this.music.connect(this.master);
      this.sfx.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.apply();
    }
    void this.ctx.resume();
  }

  setVolumes(music: number, sfx: number, muted: boolean): void {
    this.volumes = { music, sfx, muted };
    this.apply();
  }

  private apply(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volumes.muted ? 0 : 1, t, 0.02);
    this.music.gain.setTargetAtTime(this.volumes.music * 0.5, t, 0.02);
    this.sfx.gain.setTargetAtTime(this.volumes.sfx * 0.8, t, 0.02);
  }

  private tone(out: GainNode, freq: number, at: number, dur: number, type: Wave, vol: number, slideTo?: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  private hiss(out: GainNode, at: number, dur: number, vol: number, type: BiquadFilterType, from: number, to = from): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = this.noise;
    f.type = type;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(out);
    src.start(at, Math.random() * 0.4);
    src.stop(at + dur);
  }

  startMusic(): void {
    if (!this.ctx || this.timer) return;
    this.nextTime = this.ctx.currentTime + 0.05;
    this.timer = window.setInterval(() => this.schedule(), 60);
  }

  stopMusic(): void {
    clearInterval(this.timer);
    this.timer = 0;
  }

  private schedule(): void {
    const ctx = this.ctx!;
    // After a background tab, skip ahead instead of firing a burst of notes.
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.02;
    while (this.nextTime < ctx.currentTime + 0.25) {
      const t = this.nextTime;
      const s = this.step % 16;
      const bar = Math.floor(this.step / 16) % 4;
      if (s % 4 === 0) this.tone(this.music, 130, t, 0.18, 'sine', 0.7, 42); // kick
      if (s % 8 === 4) this.hiss(this.music, t, 0.14, 0.22, 'bandpass', 1900);
      if (s % 2 === 1 || this.intensity > 0.55) this.hiss(this.music, t, 0.035, 0.08, 'highpass', 7500);
      if (s % 2 === 0) this.tone(this.music, hz(BASS[bar * 2 + (s >= 8 ? 1 : 0)] - 12), t, STEP * 1.6, 'sawtooth', s % 4 === 2 ? 0.16 : 0.09);
      if (this.intensity > 0.2 || bar % 2) this.tone(this.music, hz(ARP[bar][(s * 3) % 4]), t, STEP * 0.9, 'triangle', 0.07);
      if (s === 0) for (const n of ARP[bar].slice(0, 3)) this.tone(this.music, hz(n - 12), t, STEP * 15, 'sine', 0.045);
      this.step++;
      this.nextTime += STEP;
    }
  }

  private play(fn: (t: number) => void): void {
    if (this.ctx?.state === 'running') fn(this.ctx.currentTime);
  }

  footstep(): void {
    this.play((t) => this.hiss(this.sfx, t, 0.07, 0.16, 'lowpass', 900, 200));
  }

  coin(): void {
    this.play((t) => {
      this.tone(this.sfx, 1318, t, 0.09, 'square', 0.09);
      this.tone(this.sfx, 1976, t + 0.06, 0.2, 'square', 0.09);
    });
  }

  jump(): void {
    this.play((t) => this.tone(this.sfx, 240, t, 0.24, 'triangle', 0.3, 720));
  }

  slide(): void {
    this.play((t) => this.hiss(this.sfx, t, 0.5, 0.35, 'bandpass', 2400, 300));
  }

  lane(): void {
    this.play((t) => this.hiss(this.sfx, t, 0.16, 0.18, 'bandpass', 600, 2200));
  }

  crash(): void {
    this.play((t) => {
      this.hiss(this.sfx, t, 0.8, 0.8, 'lowpass', 3000, 80);
      this.tone(this.sfx, 160, t, 0.6, 'sawtooth', 0.45, 30);
    });
  }

  powerUp(): void {
    this.play((t) => [72, 76, 79, 84].forEach((n, i) => this.tone(this.sfx, hz(n), t + i * 0.055, 0.18, 'square', 0.1)));
  }

  stumble(): void {
    this.play((t) => {
      this.hiss(this.sfx, t, 0.25, 0.5, 'lowpass', 1400, 150);
      this.tone(this.sfx, 520, t + 0.05, 0.35, 'sawtooth', 0.12, 260);
    });
  }

  countdown(final: boolean): void {
    this.play((t) => this.tone(this.sfx, final ? 988 : 494, t, final ? 0.45 : 0.18, 'square', 0.18));
  }

  gameOver(): void {
    this.play((t) => [69, 65, 62, 57].forEach((n, i) => this.tone(this.sfx, hz(n), t + i * 0.2, 0.4, 'triangle', 0.28)));
  }

  click(): void {
    this.play((t) => this.tone(this.sfx, 660, t, 0.06, 'triangle', 0.15, 880));
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
  }
}
