/**
 * Endless missions. Three are always active; a finished one is replaced at once.
 * The next goal adapts to the player: how often that kind has been beaten, their
 * best single run, their usual per-run total, and what they haven't done lately.
 */
export type Stat =
  | 'coins' | 'distance' | 'jumps' | 'slides' | 'roof' | 'powerups'
  | 'leaps' | 'score' | 'clean' | 'runs' | 'boards';

export interface Mission {
  stat: Stat;
  goal: number;
  have: number;
  reward: number;
}

export interface MissionHistory {
  completed: number;
  runs: number;
  /** Times each kind has been completed: the difficulty tier. */
  tiers: Partial<Record<Stat, number>>;
  /** Best single-run value per kind. */
  best: Partial<Record<Stat, number>>;
  /** Lifetime totals, for the per-run average. */
  total: Partial<Record<Stat, number>>;
  /** When (in missions created) each kind was last offered. */
  seen: Partial<Record<Stat, number>>;
  created: number;
}

interface Kind {
  base: number;
  step: number;
  cap: number;
  oneRun: boolean;
  /** Relative effort, used for the reward. */
  worth: number;
  text: (n: string, oneRun: boolean) => string;
}

export const KINDS: Record<Stat, Kind> = {
  coins: { base: 30, step: 15, cap: 500, oneRun: true, worth: 1.1, text: (n) => `Collect ${n} coins in one run` },
  distance: { base: 300, step: 150, cap: 6000, oneRun: true, worth: 1.2, text: (n) => `Run ${n} m in one run` },
  score: { base: 600, step: 500, cap: 60000, oneRun: true, worth: 1.2, text: (n) => `Score ${n} in one run` },
  clean: { base: 200, step: 80, cap: 2500, oneRun: true, worth: 1.3, text: (n) => `Run ${n} m without a stumble` },
  jumps: { base: 10, step: 5, cap: 150, oneRun: false, worth: 0.8, text: (n) => `Jump ${n} times` },
  slides: { base: 8, step: 4, cap: 120, oneRun: false, worth: 0.8, text: (n) => `Slide ${n} times` },
  roof: { base: 40, step: 40, cap: 2000, oneRun: false, worth: 1.4, text: (n) => `Run ${n} m on train roofs` },
  powerups: { base: 2, step: 1, cap: 20, oneRun: false, worth: 1.1, text: (n) => `Grab ${n} power-ups` },
  leaps: { base: 3, step: 2, cap: 60, oneRun: false, worth: 1, text: (n) => `Leap across two lanes ${n} times` },
  runs: { base: 3, step: 1, cap: 10, oneRun: false, worth: 0.7, text: (n) => `Play ${n} runs` },
  boards: { base: 1, step: 1, cap: 5, oneRun: false, worth: 1, text: (n) => `Ride ${n} glide boards` },
};

const STATS = Object.keys(KINDS) as Stat[];

export const newHistory = (): MissionHistory => ({
  completed: 0, runs: 0, tiers: {}, best: {}, total: {}, seen: {}, created: 0,
});

export const missionText = (m: Mission): string => KINDS[m.stat].text(m.goal.toLocaleString('en-US'), KINDS[m.stat].oneRun);

/** 37 -> 35, 437 -> 450, 1234 -> 1200: goals people can read. */
const tidy = (n: number) => {
  const unit = n < 20 ? 1 : n < 200 ? 5 : n < 1000 ? 50 : n < 10000 ? 100 : 500;
  return Math.max(1, Math.round(n / unit) * unit);
};

export function nextMission(history: MissionHistory, active: Mission[], random: () => number = Math.random): Mission {
  const taken = new Set(active.map((m) => m.stat));
  const singles = active.filter((m) => KINDS[m.stat].oneRun).length;
  const options = STATS.filter((s) => !taken.has(s)).map((stat) => {
    // Long-unseen kinds are favoured, and the set stays a mix of one-run and lifetime goals.
    let weight = 1 + Math.min(12, history.created - (history.seen[stat] ?? -6));
    if (singles >= 2 && KINDS[stat].oneRun) weight *= 0.05;
    if (singles === 0 && KINDS[stat].oneRun) weight *= 4;
    return { stat, weight };
  });
  let roll = random() * options.reduce((sum, o) => sum + o.weight, 0);
  const stat = (options.find((o) => (roll -= o.weight) <= 0) ?? options[options.length - 1]).stat;

  const kind = KINDS[stat];
  const tier = history.tiers[stat] ?? 0;
  let target = kind.base + kind.step * tier;
  if (kind.oneRun) {
    // A step beyond the player's best, once they have one.
    target = Math.max(target, (history.best[stat] ?? 0) * 1.08);
  } else if (history.runs > 3) {
    // About three typical runs' worth.
    target = Math.max(target, ((history.total[stat] ?? 0) / history.runs) * 3);
  }
  const goal = tidy(Math.min(kind.cap, target) * (0.9 + random() * 0.2));
  const effort = goal / kind.base;
  const reward = Math.round(((60 + 40 * Math.min(8, Math.sqrt(effort) - 1) + 8 * Math.min(tier, 20)) * kind.worth) / 10) * 10;

  history.seen[stat] = history.created++;
  return { stat, goal, have: 0, reward: Math.max(50, reward) };
}
