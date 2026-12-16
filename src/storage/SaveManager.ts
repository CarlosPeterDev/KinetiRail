export type Quality = 'auto' | 'low' | 'medium' | 'high';
export type ControlMode = 'camera' | 'manual';

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  quality: Quality;
  reducedMotion: boolean;
  /** 0.6 (needs bigger movements) .. 1.4 (very sensitive) */
  laneSensitivity: number;
  jumpSensitivity: number;
  slideSensitivity: number;
  /** Accessibility alternative: raise one hand instead of hopping. */
  jumpWithHand: boolean;
  /** Accessibility alternative: arms out wide instead of crouching. */
  slideWithArms: boolean;
  swapSides: boolean;
  showPreview: boolean;
  controlMode: ControlMode;
}

export interface ScoreEntry {
  score: number;
  distance: number;
  coins: number;
  mode: ControlMode;
  date: string;
}

export const DEFAULT_SETTINGS: Settings = {
  musicVolume: 0.5,
  sfxVolume: 0.8,
  muted: false,
  quality: 'auto',
  reducedMotion: false,
  laneSensitivity: 1,
  jumpSensitivity: 1,
  slideSensitivity: 1,
  jumpWithHand: false,
  slideWithArms: false,
  swapSides: false,
  showPreview: true,
  controlMode: 'camera',
};

const SETTINGS_KEY = 'kinetirail.settings.v1';
const SCORES_KEY = 'kinetirail.scores.v1';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function safeStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // private mode / blocked storage
  }
}

export class SaveManager {
  settings: Settings;
  private scores: ScoreEntry[];

  constructor(private store: Store | null = safeStore()) {
    this.settings = { ...DEFAULT_SETTINGS, ...this.read<Partial<Settings>>(SETTINGS_KEY, {}) };
    const s = this.read<ScoreEntry[]>(SCORES_KEY, []);
    this.scores = Array.isArray(s) ? s.filter((e) => e && Number.isFinite(e.score)) : [];
  }

  private read<T>(key: string, fallback: T): T {
    try {
      const raw = this.store?.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      this.store?.setItem(key, JSON.stringify(value));
    } catch {
      /* quota or blocked storage: keep playing */
    }
  }

  saveSettings(patch: Partial<Settings>): void {
    Object.assign(this.settings, patch);
    this.write(SETTINGS_KEY, this.settings);
  }

  get highScores(): readonly ScoreEntry[] {
    return this.scores;
  }

  get best(): number {
    return this.scores[0]?.score ?? 0;
  }

  /** Records a run; returns true when it is a new personal best. */
  addScore(entry: ScoreEntry): boolean {
    const isBest = entry.score > this.best;
    this.scores = [...this.scores, entry].sort((a, b) => b.score - a.score).slice(0, 8);
    this.write(SCORES_KEY, this.scores);
    return isBest;
  }

  clearScores(): void {
    this.scores = [];
    this.write(SCORES_KEY, this.scores);
  }
}
