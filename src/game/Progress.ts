/** Everything that carries over between runs: coin bank, shop and missions. Pure logic. */
import type { TimedKind } from './PowerUps';

export type Stat = 'coins' | 'distance' | 'jumps' | 'slides' | 'roof' | 'powerups' | 'leaps';
export type Upgradable = Exclude<TimedKind, 'board'>;

export interface Mission {
  stat: Stat;
  goal: number;
  have: number;
  /** True when the goal must be reached within a single run. */
  oneRun: boolean;
  done: boolean;
}

export interface ProgressData {
  bank: number;
  level: number;
  missions: Mission[];
  outfits: string[];
  outfit: string;
  boards: number;
  upgrades: Record<Upgradable, number>;
  lastGift: string;
}

export const OUTFITS = [
  { id: 'nova', name: 'Nova', price: 0, jacket: 0x10b7c9, pants: 0x262a45, accent: 0x39f5ff },
  { id: 'ember', name: 'Ember', price: 600, jacket: 0xe8503a, pants: 0x2b1d24, accent: 0xffb13d },
  { id: 'jade', name: 'Jade', price: 1200, jacket: 0x1faa6b, pants: 0x1c2f33, accent: 0x9dff7a },
  { id: 'violet', name: 'Midnight', price: 2500, jacket: 0x5b35b5, pants: 0x14122b, accent: 0xff4d9d },
  { id: 'gold', name: 'Gold Line', price: 6000, jacket: 0xd9a520, pants: 0x2a2416, accent: 0xfff2a8 },
] as const;

export const BOARD_PRICE = 300;
export const BOX_PRICE = 500;
export const REVIVE_PRICE = 150;
export const MAX_UPGRADE = 5;
export const MAX_LEVEL = 30;
export const MISSION_REWARD = 120;
export const upgradePrice = (level: number) => 250 * (level + 1);

const TEMPLATES: { stat: Stat; base: number; step: number; oneRun: boolean; text: (n: number) => string }[] = [
  { stat: 'coins', base: 30, step: 20, oneRun: true, text: (n) => `Collect ${n} coins in one run` },
  { stat: 'distance', base: 300, step: 200, oneRun: true, text: (n) => `Run ${n} m in one run` },
  { stat: 'jumps', base: 10, step: 5, oneRun: false, text: (n) => `Jump ${n} times` },
  { stat: 'slides', base: 8, step: 4, oneRun: false, text: (n) => `Slide ${n} times` },
  { stat: 'roof', base: 40, step: 40, oneRun: false, text: (n) => `Run ${n} m on train roofs` },
  { stat: 'powerups', base: 2, step: 1, oneRun: false, text: (n) => `Grab ${n} power-ups` },
  { stat: 'leaps', base: 3, step: 2, oneRun: false, text: (n) => `Leap across two lanes ${n} times` },
];

export const missionText = (m: Mission) => TEMPLATES.find((t) => t.stat === m.stat)!.text(m.goal);

export function missionSet(level: number): Mission[] {
  return [0, 1, 2].map((i) => {
    const t = TEMPLATES[(level * 3 + i) % TEMPLATES.length];
    const tier = Math.floor((level * 3 + i) / TEMPLATES.length);
    return { stat: t.stat, goal: t.base + t.step * tier, have: 0, oneRun: t.oneRun, done: false };
  });
}

export const defaultProgress = (): ProgressData => ({
  bank: 0,
  level: 0,
  missions: missionSet(0),
  outfits: ['nova'],
  outfit: 'nova',
  boards: 3,
  upgrades: { magnet: 0, double: 0, springs: 0, jetpack: 0 },
  lastGift: '',
});

export class Progress {
  constructor(
    readonly data: ProgressData = defaultProgress(),
    private persist: () => void = () => {},
  ) {}

  save(): void {
    this.persist();
  }

  get multiplier(): number {
    return this.data.level + 1;
  }

  get outfit() {
    return OUTFITS.find((o) => o.id === this.data.outfit) ?? OUTFITS[0];
  }

  startRun(): void {
    for (const m of this.data.missions) if (m.oneRun && !m.done) m.have = 0;
  }

  /** Counts towards missions; returns the text of any just completed. */
  track(stat: Stat, amount = 1): string[] {
    const done: string[] = [];
    for (const m of this.data.missions) {
      if (m.stat !== stat || m.done) continue;
      m.have = Math.min(m.goal, m.have + amount);
      if (m.have < m.goal) continue;
      m.done = true;
      this.data.bank += MISSION_REWARD;
      done.push(missionText(m));
    }
    if (this.data.missions.every((m) => m.done) && this.data.level < MAX_LEVEL) {
      this.data.level++;
      this.data.missions = missionSet(this.data.level);
    }
    if (done.length) this.save();
    return done;
  }

  spend(amount: number): boolean {
    if (this.data.bank < amount) return false;
    this.data.bank -= amount;
    this.save();
    return true;
  }

  buyBoard(): boolean {
    if (!this.spend(BOARD_PRICE)) return false;
    this.data.boards++;
    this.save();
    return true;
  }

  buyUpgrade(kind: Upgradable): boolean {
    const level = this.data.upgrades[kind];
    if (level >= MAX_UPGRADE || !this.spend(upgradePrice(level))) return false;
    this.data.upgrades[kind]++;
    this.save();
    return true;
  }

  chooseOutfit(id: string): boolean {
    const outfit = OUTFITS.find((o) => o.id === id);
    if (!outfit) return false;
    if (!this.data.outfits.includes(id)) {
      if (!this.spend(outfit.price)) return false;
      this.data.outfits.push(id);
    }
    this.data.outfit = id;
    this.save();
    return true;
  }

  /** Opens a mystery box and returns what was inside. */
  openBox(random: () => number = Math.random): string {
    const r = random();
    let prize: string;
    if (r < 0.55) {
      const coins = 50 + Math.floor(random() * 8) * 50;
      this.data.bank += coins;
      prize = `${coins} coins`;
    } else if (r < 0.92) {
      const boards = 1 + Math.floor(random() * 2);
      this.data.boards += boards;
      prize = `${boards} glide board${boards > 1 ? 's' : ''}`;
    } else {
      this.data.bank += 1000;
      prize = 'Jackpot: 1000 coins';
    }
    this.save();
    return prize;
  }

  buyBox(random?: () => number): string | null {
    return this.spend(BOX_PRICE) ? this.openBox(random) : null;
  }

  dailyGift(today: string, random?: () => number): string | null {
    if (this.data.lastGift === today) return null;
    this.data.lastGift = today;
    return this.openBox(random);
  }
}
