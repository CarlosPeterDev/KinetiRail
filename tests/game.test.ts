import { describe, expect, it } from 'vitest';
import { CoinManager } from '../src/game/CoinManager';
import { hits } from '../src/game/CollisionSystem';
import { TUNING } from '../src/game/config';
import { DifficultyManager } from '../src/game/DifficultyManager';
import { GameState } from '../src/game/GameState';
import { ObstacleManager, type Obstacle, type Row } from '../src/game/ObstacleManager';
import { Player } from '../src/game/Player';
import { SaveManager } from '../src/storage/SaveManager';

const seeded = (s: number) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
const obstacle = (kind: Obstacle['kind'], at = 10): Obstacle => ({
  id: 1, kind, lane: 1, at, length: 0.4, rush: 0, trigger: 0, variant: 0,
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
  const dt = 1 / 60;
  while (d < metres) {
    for (const row of manager.fill(d + 140)) {
      const at = row.obstacles.length ? Math.min(...row.obstacles.map((o) => (o.rush ? o.trigger + 70 / (1 + o.rush) : o.at))) : 0;
      rushes += row.obstacles.filter((o) => o.rush).length;
      // Stay in lane until every train of the row has gone by.
      const clear = Math.max(0, ...row.obstacles.map((o) => o.length / (1 + o.rush)));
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
    player.update(dt);
    for (const o of manager.obstacles) {
      if (hits(player, o, prev, d, tuning.forgiveness)) return { died: { d, o }, rushes };
    }
    manager.prune(d);
    expect(manager.obstacles.length).toBeLessThan(80);
  }
  return { died: null, rushes };
}

describe('track generation', () => {
  for (const mode of ['manual', 'camera'] as const) {
    it(`is always survivable (${mode}) and keeps memory bounded`, () => {
      let rushes = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const r = autopilot(mode, seed * 7919, 4000);
        expect(r.died, `seed ${seed}`).toBeNull();
        rushes += r.rushes;
      }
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
