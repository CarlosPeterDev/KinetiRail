import { defaultProgress, Progress, type ProgressData } from '../game/Progress';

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
  /** Body mode: the runner moves only while the player jogs. */
  runWithBody: boolean;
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
  runWithBody: false,
};

const SETTINGS_KEY = 'kinetirail.settings.v1';
const SCORES_KEY = 'kinetirail.scores.v1';
const PROGRESS_KEY = 'kinetirail.progress.v1';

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
  readonly progress: Progress;

  constructor(private store: Store | null = safeStore()) {
    this.settings = { ...DEFAULT_SETTINGS, ...this.read<Partial<Settings>>(SETTINGS_KEY, {}) };
    const s = this.read<ScoreEntry[]>(SCORES_KEY, []);
    this.scores = Array.isArray(s) ? s.filter((e) => e && Number.isFinite(e.score)) : [];
    const data = this.loadProgress();
    this.progress = new Progress(data, () => this.write(PROGRESS_KEY, data));
  }

  private read<T>(key: string, fallback: T): T {
    try {
      const raw = this.store?.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  private loadProgress(): ProgressData {
    const base = defaultProgress();
    const saved = this.read<(Partial<ProgressData> & { level?: number }) | null>(PROGRESS_KEY, null) ?? {};
    const data: ProgressData = {
      ...base,
      ...saved,
      history: { ...base.history, ...saved.history },
      boosts: { ...base.boosts, ...saved.boosts },
      equipped: { ...base.equipped, ...saved.equipped },
      upgrades: { ...base.upgrades, ...saved.upgrades },
    };
    // Older saves had levels of fixed missions: keep the multiplier they earned.
    if (!saved.history && saved.level) data.history.completed = saved.level * 3;
    const valid = Array.isArray(data.missions) && data.missions.length === 3 && data.missions.every((m) => m.reward > 0);
    if (!valid) data.missions = base.missions;
    if (!Array.isArray(data.outfits)) data.outfits = base.outfits;
    return data;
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
