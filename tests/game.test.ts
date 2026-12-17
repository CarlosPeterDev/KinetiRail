import { describe, expect, it } from 'vitest';
import { CoinManager } from '../src/game/CoinManager';
import { groundAt, hits, isSideHit } from '../src/game/CollisionSystem';
import { swipeCommands, startSwipe } from '../src/controls/TouchController';
import { PowerUps } from '../src/game/PowerUps';
import { KINDS } from '../src/game/Missions';
import { BOOSTS, defaultProgress, Progress, REVIVE_PRICE, stationPrice } from '../src/game/Progress';
import { RAMP_LENGTH, ROOF_HEIGHT, TUNING } from '../src/game/config';
import { DifficultyManager } from '../src/game/DifficultyManager';
import { GameState } from '../src/game/GameState';
import { ObstacleManager, type Obstacle, type Row } from '../src/game/ObstacleManager';
import { Player } from '../src/game/Player';
import { SaveManager } from '../src/storage/SaveManager';

const seeded = (s: number) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
const obstacle = (kind: Obstacle['kind'], at = 10): Obstacle => ({
  id: 1, kind, lane: 1, at, length: 0.4, rush: 0, trigger: 0, variant: 0, ramp: false,
});

function runInto(o: Obstacle, act: (p: Player) => void, actAt: number) {
  const p = new Player(TUNING.manual);
  let d = 0;
  let acted = false;
  while (d < o.at + 3) {
    if (!acted && d >= actAt) { act(p); acted = true; }
    const prev = d;
    d += 12 / 60;
    p.update(1 / 60);
    if (hits(p, o, prev, d, 0.05)) return true;
  }
  return false;
}

describe('collisions', () => {
  it('barrier: running hits, jumping clears', () => {
    expect(runInto(obstacle('barrier'), () => {}, 0)).toBe(true);
    expect(runInto(obstacle('barrier'), (p) => p.jump(), 6.5)).toBe(false);
  });
  it('gate: running and jumping hit, sliding passes', () => {
    expect(runInto(obstacle('gate'), () => {}, 0)).toBe(true);
    expect(runInto(obstacle('gate'), (p) => p.jump(), 6.5)).toBe(true);
    expect(runInto(obstacle('gate'), (p) => p.slide(), 7)).toBe(false);
  });
  it('train: only changing lane avoids it', () => {
    expect(runInto(obstacle('train'), (p) => p.jump(), 6.5)).toBe(true);
    expect(runInto(obstacle('train'), (p) => p.move(-1), 3)).toBe(false);
  });
});

/** A bot that only uses public commands must be able to survive any layout. */
function autopilot(mode: 'manual' | 'camera', seed: number, metres: number) {
  const tuning = TUNING[mode];
  const difficulty = new DifficultyManager(tuning);
  const manager = new ObstacleManager(difficulty, seeded(seed));
  const player = new Player(tuning);
  const rows: (Row & { at: number; end: number })[] = [];
  let d = 0;
  let rushes = 0;
  let ramps = 0;
  const dt = 1 / 60;
  while (d < metres) {
    for (const row of manager.fill(d + 140)) {
      const at = row.obstacles.length ? Math.min(...row.obstacles.map((o) => (o.rush ? o.trigger + 70 / (1 + o.rush) : o.at))) : 0;
      rushes += row.obstacles.filter((o) => o.rush).length;
      ramps += row.obstacles.filter((o) => o.ramp).length;
      // Stay in lane until every train of the row has gone by.
      const clear = Math.max(0, ...row.obstacles.map((o) => (o.length + (o.ramp ? RAMP_LENGTH : 0)) / (1 + o.rush)));
      if (row.obstacles.length) rows.push({ ...row, at, end: at + clear });
    }
    while (rows.length && d > rows[0].end + 0.5) rows.shift();
    const row = rows[0];
    const speed = difficulty.speed(d);
    if (row) {
      const dir = Math.sign(row.safeLane - player.lane) as -1 | 0 | 1;
      if (dir) player.move(dir);
      const own = row.obstacles.find((o) => o.lane === row.safeLane);
      const eta = (row.at - d) / speed;
      if (own?.kind === 'barrier' && eta < tuning.jumpDuration * 0.45 && eta > 0) player.jump();
      if (own?.kind === 'gate' && eta < 0.2 && eta > 0) player.slide();
    }
    const prev = d;
    d += speed * dt;
    player.update(dt, groundAt(manager.obstacles, player, d));
    for (const o of manager.obstacles) {
      if (hits(player, o, prev, d, tuning.forgiveness)) return { died: { d, o }, rushes, ramps };
    }
    manager.prune(d);
    expect(manager.obstacles.length).toBeLessThan(80);
  }
  return { died: null, rushes, ramps };
}

describe('track generation', () => {
  for (const mode of ['manual', 'camera'] as const) {
    it(`is always survivable (${mode}) and keeps memory bounded`, () => {
      let rushes = 0;
      let ramps = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const r = autopilot(mode, seed * 7919, 4000);
        expect(r.died, `seed ${seed}`).toBeNull();
        rushes += r.rushes;
        ramps += r.ramps;
      }
      expect(ramps).toBeGreaterThan(0);
      expect(rushes).toBeGreaterThan(0); // oncoming trains do occur
    });
  }
  it('gives camera players a gentler pace', () => {
    const cam = new DifficultyManager(TUNING.camera);
    const man = new DifficultyManager(TUNING.manual);
    for (const d of [0, 500, 3000]) expect(cam.speed(d)).toBeLessThan(man.speed(d));
    expect(man.speed(3000)).toBeGreaterThan(man.speed(0));
  });
});

describe('scoring and saving', () => {
  it('collects coins and adds the jogging bonus', () => {
    const coins = new CoinManager();
    coins.add([{ lane: 1, at: 1, y: 0.9 }, { lane: 0, at: 1, y: 0.9 }]);
    expect(coins.update(new Player(TUNING.manual), 0, 2)).toHaveLength(1);
    const s = new GameState();
    s.advance(100, false);
    s.advance(100, true);
    s.coins = 2;
    expect(s.score).toBe(270);
  });
  it('persists high scores and survives corrupt storage', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    const a = new SaveManager(store);
    expect(a.addScore({ score: 50, distance: 50, coins: 0, mode: 'manual', date: '' })).toBe(true);
    expect(a.addScore({ score: 10, distance: 10, coins: 0, mode: 'manual', date: '' })).toBe(false);
    expect(new SaveManager(store).best).toBe(50);
    for (const k of data.keys()) data.set(k, '{broken');
    expect(new SaveManager(store).best).toBe(0);
  });
});

/** Runs a player at a train in the middle lane and reports where they end up. */
function approach(o: Obstacle, dt: number, speed: number, act: (p: Player, d: number) => void = () => {}) {
  const p = new Player(TUNING.manual);
  let d = 0;
  let top = 0;
  while (d < o.at + o.length + 8) {
    act(p, d);
    const prev = d;
    d += speed * dt;
    p.update(dt, groundAt([o], p, d));
    top = Math.max(top, p.y);
    if (hits(p, o, prev, d, 0.05)) return { hit: true, top, p };
  }
  return { hit: false, top, p };
}

describe('ramps and roofs', () => {
  const train = (ramp: boolean): Obstacle => ({ ...obstacle('train', 30), length: 22, ramp });

  it('runs up a ramp, along the roof and back down, even at a low frame rate', () => {
    for (const dt of [1 / 60, 0.05]) {
      const r = approach(train(true), dt, TUNING.manual.maxSpeed);
      expect(r.hit).toBe(false);
      expect(r.top).toBeCloseTo(ROOF_HEIGHT, 1);
      expect(r.p.y).toBeLessThan(ROOF_HEIGHT);
    }
  });
  it('spring boots jump onto a train without a ramp', () => {
    expect(approach(train(false), 1 / 60, 12).hit).toBe(true);
    let jumped = false;
    const r = approach(train(false), 1 / 60, 12, (p, d) => {
      p.springs = true;
      if (!jumped && d >= 25) jumped = p.jump();
    });
    expect(r.hit).toBe(false);
    expect(r.top).toBeGreaterThan(ROOF_HEIGHT);
  });
  it('treats steering into the side of a ramp as a bump', () => {
    const o = train(true);
    const p = new Player(TUNING.manual);
    p.bounce(0);
    for (let i = 0; i < 60; i++) p.update(1 / 60);
    p.move(1);
    for (let i = 0; i < 6; i++) p.update(1 / 60);
    const d = o.at - RAMP_LENGTH / 3;
    expect(hits(p, o, d - 0.2, d, 0.05)).toBe(true);
    expect(isSideHit(p, o, d - 0.2)).toBe(true);
  });
});

describe('leap', () => {
  it('two quick steps cross from the first lane to the last past a train', () => {
    const p = new Player(TUNING.manual);
    const o = obstacle('train', 0);
    o.length = 40;
    p.bounce(0);
    for (let i = 0; i < 60; i++) p.update(1 / 60);
    p.move(1);
    p.move(1);
    expect(p.leaping).toBe(true);
    let d = 5;
    for (let i = 0; i < 40; i++) {
      p.update(1 / 60);
      expect(hits(p, o, d, (d += 0.2), 0.05)).toBe(false);
    }
    expect(p.lane).toBe(2);
    expect(p.leaping).toBe(false);
  });
  it('two slow steps are not a leap', () => {
    const p = new Player(TUNING.manual);
    p.bounce(0);
    p.move(1);
    for (let i = 0; i < 30; i++) p.update(1 / 60);
    p.move(1);
    expect(p.leaping).toBe(false);
  });
});

describe('swipes', () => {
  it('a diagonal swipe jumps and turns together', () => {
    expect(swipeCommands(startSwipe(100, 500, 0), 150, 450, 390)).toEqual(['jump', 'right']);
  });
  it('a long swipe crosses two lanes and never fires more', () => {
    const t = startSwipe(20, 500, 0);
    expect(swipeCommands(t, 60, 500, 390)).toEqual(['right']);
    expect(swipeCommands(t, 220, 502, 390)).toEqual(['right']);
    expect(swipeCommands(t, 380, 503, 390)).toEqual([]);
  });
});

describe('power-ups, shop and missions', () => {
  it('times power-ups out', () => {
    const p = new PowerUps();
    p.activate('magnet');
    expect(p.update(8)).toEqual([]);
    expect(p.update(2)).toEqual(['magnet']);
    expect(p.has('magnet')).toBe(false);
  });
  const fresh = () => new Progress(defaultProgress(seeded(5)), () => {}, seeded(9));

  it('never spends coins the player does not have', () => {
    const p = fresh();
    expect(p.spend(REVIVE_PRICE)).toBe(false);
    expect(p.buyBoard()).toBe(false);
    expect(p.choose('outfit', 'ember')).toBe(false);
    p.data.bank = 3400;
    expect(p.choose('outfit', 'ember')).toBe(true);
    expect(p.data.bank).toBe(400);
  });
  it('keeps making new, paid missions that never repeat among the active three', () => {
    const p = fresh();
    let paid = 0;
    for (let i = 0; i < 600; i++) {
      const m = p.data.missions[i % 3];
      const [done] = p.track(m.stat, m.goal);
      expect(done.reward).toBeGreaterThanOrEqual(50);
      paid += done.reward;
      expect(p.data.missions).toHaveLength(3);
      expect(new Set(p.data.missions.map((x) => x.stat)).size).toBe(3);
      for (const x of p.data.missions) {
        expect(x.have).toBeLessThan(x.goal);
        expect(x.goal).toBeGreaterThanOrEqual(1);
        expect(x.goal).toBeLessThanOrEqual(KINDS[x.stat].cap * 1.15);
      }
    }
    expect(p.data.bank).toBe(paid);
    expect(p.multiplier).toBe(30);
  });
  it('can always extend the metro line, at a rising price', () => {
    const p = fresh();
    p.data.bank = 1e12;
    for (let i = 0; i < 80; i++) expect(p.buyStation()).toBe(true);
    expect(stationPrice(80)).toBeGreaterThan(stationPrice(79));
    expect(p.lineBonus).toBeCloseTo(2.6);
  });
  it('spends equipped boosts when a run starts', () => {
    const p = fresh();
    p.data.boosts.headstart = 1;
    expect(p.startRun()).toEqual(['jetpack']);
    expect(p.startRun()).toEqual([]);
    p.data.bank = BOOSTS.magnet.price;
    p.buyBoost('magnet');
    p.toggleBoost('magnet');
    expect(p.startRun()).toEqual([]);
    expect(p.data.boosts.magnet).toBe(1);
  });
  it('never puts coins in a mystery box', () => {
    const p = fresh();
    const random = seeded(3);
    for (let i = 0; i < 400; i++) expect(p.openBox(random)).not.toMatch(/coin/i);
    expect(p.data.bank).toBe(0);
  });
  it('gives one daily gift per day', () => {
    const p = fresh();
    expect(p.dailyGift('2026-12-17')).not.toBeNull();
    expect(p.dailyGift('2026-12-17')).toBeNull();
  });
});
