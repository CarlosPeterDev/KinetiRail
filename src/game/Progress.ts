/** Everything that carries over between runs: coin bank, shop and missions. Pure logic. */
import { KINDS, missionText, newHistory, nextMission, type Mission, type MissionHistory, type Stat } from './Missions';
import type { TimedKind } from './PowerUps';

export { missionText, type Mission, type Stat };

export type Upgradable = Exclude<TimedKind, 'board'>;
export type Boost = 'headstart' | 'double' | 'magnet';
export type Wardrobe = 'outfit' | 'trail' | 'deck';

export interface ProgressData {
  bank: number;
  missions: Mission[];
  history: MissionHistory;
  outfits: string[];
  outfit: string;
  trails: string[];
  trail: string;
  decks: string[];
  deck: string;
  boards: number;
  boosts: Record<Boost, number>;
  /** Which boosts are used automatically when a run starts. */
  equipped: Record<Boost, boolean>;
  /** Stations built on your own metro line: each adds 2% score, forever. */
  stations: number;
  upgrades: Record<Upgradable, number>;
  lastGift: string;
}

export const OUTFITS = [
  { id: 'nova', name: 'Nova', price: 0, jacket: 0x10b7c9, pants: 0x262a45, accent: 0x39f5ff },
  { id: 'ember', name: 'Ember', price: 3000, jacket: 0xe8503a, pants: 0x2b1d24, accent: 0xffb13d },
  { id: 'jade', name: 'Jade', price: 7500, jacket: 0x1faa6b, pants: 0x1c2f33, accent: 0x9dff7a },
  { id: 'rose', name: 'Blossom', price: 9000, jacket: 0xf078a8, pants: 0x3a2340, accent: 0xffd1e8 },
  { id: 'violet', name: 'Midnight', price: 15000, jacket: 0x5b35b5, pants: 0x14122b, accent: 0xff4d9d },
  { id: 'snow', name: 'Arctic', price: 24000, jacket: 0xeef3ff, pants: 0x3b5a8c, accent: 0x7fd4ff },
  { id: 'gold', name: 'Gold Line', price: 40000, jacket: 0xd9a520, pants: 0x2a2416, accent: 0xfff2a8 },
] as const;

export const TRAILS = [
  { id: 'none', name: 'No trail', price: 0, colors: [] as number[] },
  { id: 'spark', name: 'Sparks', price: 2500, colors: [0xffd34d, 0xff8a3d] },
  { id: 'neon', name: 'Neon', price: 6000, colors: [0x39f5ff, 0xff4d9d] },
  { id: 'leaf', name: 'Spring leaves', price: 9000, colors: [0x6dff8a, 0xd8ff6a] },
  { id: 'rainbow', name: 'Rainbow', price: 20000, colors: [0xff4d6d, 0xffc83d, 0x49ff9a, 0x39b8ff, 0xc56bff] },
];

export const DECKS = [
  { id: 'classic', name: 'Classic board', price: 0, deck: 0x2b2f55, stripe: 0xff4d9d, ring: 0x39f5ff },
  { id: 'lava', name: 'Lava board', price: 4000, deck: 0x3a1210, stripe: 0xff6a1f, ring: 0xffd34d },
  { id: 'mint', name: 'Mint board', price: 8000, deck: 0x0f4a44, stripe: 0x6dffcf, ring: 0xffffff },
  { id: 'royal', name: 'Royal board', price: 18000, deck: 0x2a0f52, stripe: 0xffd34d, ring: 0xc56bff },
];

export const BOOSTS: Record<Boost, { name: string; detail: string; price: number; power: Upgradable }> = {
  headstart: { name: 'Head Start', detail: 'Begin a run flying', price: 900, power: 'jetpack' },
  double: { name: 'Double Start', detail: 'Begin with Double Score', price: 600, power: 'double' },
  magnet: { name: 'Magnet Start', detail: 'Begin with the Flux Magnet', price: 500, power: 'magnet' },
};

const CATALOG = { outfit: OUTFITS, trail: TRAILS, deck: DECKS } as const;
const OWNED = { outfit: 'outfits', trail: 'trails', deck: 'decks' } as const;

export const BOARD_PRICE = 1200;
export const BOX_PRICE = 2000;
export const REVIVE_PRICE = 400;
export const SWAP_PRICE = 300;
export const MAX_UPGRADE = 5;
export const MAX_MULTIPLIER = 30;
export const upgradePrice = (level: number) => 2000 * (level + 1);
/** Grows 12% per station, so the line can be extended for ever. */
export const stationPrice = (built: number) => Math.round((1500 * 1.12 ** built) / 50) * 50;

export function defaultProgress(random?: () => number): ProgressData {
  const history = newHistory();
  const missions: Mission[] = [];
  for (let i = 0; i < 3; i++) missions.push(nextMission(history, missions, random));
  return {
    bank: 0,
    missions,
    history,
    outfits: ['nova'],
    outfit: 'nova',
    trails: ['none'],
    trail: 'none',
    decks: ['classic'],
    deck: 'classic',
    boards: 3,
    boosts: { headstart: 0, double: 0, magnet: 0 },
    equipped: { headstart: true, double: true, magnet: true },
    stations: 0,
    upgrades: { magnet: 0, double: 0, springs: 0, jetpack: 0 },
    lastGift: '',
  };
}

export class Progress {
  /** Missions finished during the current run, for the results screen. */
  finished: string[] = [];
  private run: Partial<Record<Stat, number>> = {};

  constructor(
    readonly data: ProgressData = defaultProgress(),
    private persist: () => void = () => {},
    private random: () => number = Math.random,
  ) {}

  save(): void {
    this.persist();
  }

  get multiplier(): number {
    return Math.min(MAX_MULTIPLIER, 1 + Math.floor(this.data.history.completed / 3));
  }

  /** Permanent bonus from the metro line. */
  get lineBonus(): number {
    return 1 + 0.02 * this.data.stations;
  }

  get outfit() {
    return OUTFITS.find((o) => o.id === this.data.outfit) ?? OUTFITS[0];
  }

  get trail() {
    return TRAILS.find((o) => o.id === this.data.trail) ?? TRAILS[0];
  }

  get deck() {
    return DECKS.find((o) => o.id === this.data.deck) ?? DECKS[0];
  }

  /** Starts counting a run and spends the equipped boosts; returns the power-ups to switch on. */
  startRun(): Upgradable[] {
    const d = this.data;
    this.finished = [];
    this.run = {};
    for (const m of d.missions) if (KINDS[m.stat].oneRun) m.have = 0;
    d.history.runs++;
    this.track('runs');
    const powers: Upgradable[] = [];
    for (const key of Object.keys(BOOSTS) as Boost[]) {
      if (!d.equipped[key] || d.boosts[key] < 1) continue;
      d.boosts[key]--;
      powers.push(BOOSTS[key].power);
    }
    this.save();
    return powers;
  }

  /** A stumble restarts "without a stumble" missions. */
  stumbled(): void {
    this.run.clean = 0;
    for (const m of this.data.missions) if (m.stat === 'clean') m.have = 0;
  }

  /** Counts towards missions; returns those just completed (already paid and replaced). */
  track(stat: Stat, amount = 1): { text: string; reward: number }[] {
    const d = this.data;
    const h = d.history;
    const inRun = (this.run[stat] = (this.run[stat] ?? 0) + amount);
    h.total[stat] = (h.total[stat] ?? 0) + amount;
    if (KINDS[stat].oneRun) h.best[stat] = Math.max(h.best[stat] ?? 0, inRun);

    const slot = d.missions.findIndex((m) => m.stat === stat);
    if (slot < 0) return [];
    const m = d.missions[slot];
    m.have = Math.min(m.goal, m.have + amount);
    if (m.have < m.goal) return [];

    const done = { text: missionText(m), reward: m.reward };
    d.bank += m.reward;
    h.completed++;
    h.tiers[stat] = (h.tiers[stat] ?? 0) + 1;
    d.missions[slot] = nextMission(h, d.missions, this.random);
    this.finished.push(`${done.text} (+${done.reward})`);
    this.save();
    return [done];
  }

  /** Pay to replace a mission you don't fancy. */
  swapMission(slot: number): boolean {
    const d = this.data;
    if (!d.missions[slot] || !this.spend(SWAP_PRICE)) return false;
    d.missions[slot] = nextMission(d.history, d.missions, this.random);
    this.save();
    return true;
  }

  spend(amount: number): boolean {
    if (this.data.bank < amount) return false;
    this.data.bank -= amount;
    this.save();
    return true;
  }

  private bought(ok: boolean, apply: () => void): boolean {
    if (ok) {
      apply();
      this.save();
    }
    return ok;
  }

  buyBoard(): boolean {
    return this.bought(this.spend(BOARD_PRICE), () => this.data.boards++);
  }

  buyBoost(key: Boost): boolean {
    return this.bought(this.spend(BOOSTS[key].price), () => this.data.boosts[key]++);
  }

  toggleBoost(key: Boost): void {
    this.data.equipped[key] = !this.data.equipped[key];
    this.save();
  }

  buyStation(): boolean {
    return this.bought(this.spend(stationPrice(this.data.stations)), () => this.data.stations++);
  }

  buyUpgrade(kind: Upgradable): boolean {
    const level = this.data.upgrades[kind];
    return this.bought(level < MAX_UPGRADE && this.spend(upgradePrice(level)), () => this.data.upgrades[kind]++);
  }

  owns(type: Wardrobe, id: string): boolean {
    return this.data[OWNED[type]].includes(id);
  }

  /** Wear an item, buying it first if needed. */
  choose(type: Wardrobe, id: string): boolean {
    const item = CATALOG[type].find((i) => i.id === id);
    if (!item) return false;
    if (!this.owns(type, id)) {
      if (!this.spend(item.price)) return false;
      this.data[OWNED[type]].push(id);
    }
    this.data[type] = id;
    this.save();
    return true;
  }

  /** Mystery boxes hold items only, never coins. */
  openBox(random: () => number = this.random): string {
    const d = this.data;
    const r = random();
    let prize: string;
    const locked = (['outfit', 'trail', 'deck'] as const).flatMap((type) =>
      CATALOG[type].filter((i) => !this.owns(type, i.id) && i.price <= 9000).map((item) => ({ type, item })),
    );
    if (r < 0.35) {
      const n = 1 + Math.floor(random() * 2);
      d.boards += n;
      prize = `${n} glide board${n > 1 ? 's' : ''}`;
    } else if (r < 0.8) {
      const keys = Object.keys(BOOSTS) as Boost[];
      const key = keys[Math.floor(random() * keys.length)];
      const n = 1 + Math.floor(random() * 2);
      d.boosts[key] += n;
      prize = `${n}× ${BOOSTS[key].name}`;
    } else if (r < 0.92 && Object.values(d.upgrades).some((l) => l < MAX_UPGRADE)) {
      const open = (Object.keys(d.upgrades) as Upgradable[]).filter((k) => d.upgrades[k] < MAX_UPGRADE);
      const kind = open[Math.floor(random() * open.length)];
      d.upgrades[kind]++;
      prize = `a free upgrade: longer ${kind === 'jetpack' ? 'Thruster Pack' : kind === 'springs' ? 'Spring Boots' : kind === 'double' ? 'Double Score' : 'Flux Magnet'}`;
    } else if (locked.length) {
      const { type, item } = locked[Math.floor(random() * locked.length)];
      d[OWNED[type]].push(item.id);
      prize = `rare find: ${item.name}!`;
    } else {
      d.boards += 4;
      prize = '4 glide boards';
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
