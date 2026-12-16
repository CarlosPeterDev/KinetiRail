/**
 * Decides what appears on the track. Positions are metres along the run
 * (`at` = nearest face), independent of rendering.
 *
 * Fairness rule: each row has one "safe lane" that shifts at most one lane per
 * row, never holds a train, and rows are separated by a speed-scaled gap.
 */
import { RAMP_LENGTH, ROOF_HEIGHT } from './config';
import type { DifficultyManager } from './DifficultyManager';
import type { PickupKind } from './PowerUps';

export type ObstacleKind = 'barrier' | 'gate' | 'train';

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  lane: number;
  at: number;
  length: number;
  /** Extra speed of an oncoming train as a fraction of the player's speed. */
  rush: number;
  /** Player distance at which a rushing train starts to move. */
  trigger: number;
  variant: number;
  /** A ramp in front of this train leads onto its roof. */
  ramp: boolean;
}

export interface CoinSpot {
  lane: number;
  at: number;
  y: number;
}

export interface PickupSpot {
  kind: PickupKind;
  lane: number;
  at: number;
}

export interface Row {
  pickup: PickupSpot | null;
  obstacles: Obstacle[];
  coins: CoinSpot[];
  safeLane: number;
}

export const TRAIN_CAR = 11;
const RUSH = 0.45;
const RUSH_VIEW = 70;

export class ObstacleManager {
  obstacles: Obstacle[] = [];
  private nextAt = 0;
  private safeLane = 1;
  private nextId = 1;
  private keepClear = -1;
  private nextPickup = 0;

  constructor(
    private difficulty: DifficultyManager,
    private random: () => number = Math.random,
  ) {
    this.reset();
  }

  reset(difficulty: DifficultyManager = this.difficulty): void {
    this.difficulty = difficulty;
    this.obstacles = [];
    this.safeLane = 1;
    this.keepClear = -1;
    this.nextAt = 45; // a quiet opening stretch
    this.nextPickup = 110;
  }

  private int(n: number): number {
    return Math.floor(this.random() * n);
  }

  /** Position of an obstacle's near face once oncoming motion is applied. */
  static position(o: Obstacle, distance: number): number {
    return o.rush ? o.at - o.rush * Math.max(0, distance - o.trigger) : o.at;
  }

  /** Generates rows up to `horizon` metres and returns the new ones. */
  fill(horizon: number): Row[] {
    const rows: Row[] = [];
    while (this.nextAt < horizon) rows.push(this.makeRow());
    return rows;
  }

  private makeRow(): Row {
    const at = this.nextAt;
    const level = this.difficulty.level(at);
    const previousSafe = this.safeLane;
    const shift = this.int(3) - 1;
    this.safeLane = Math.min(2, Math.max(0, previousSafe + shift));
    const safe = this.safeLane;
    const gap = this.difficulty.gap(at);
    const obstacles: Obstacle[] = [];
    let rowLength = 0.5;
    const blockedByRush = this.keepClear;
    this.keepClear = -1;

    for (let lane = 0; lane < 3; lane++) {
      if (lane === blockedByRush && lane !== safe) continue;
      let kind: ObstacleKind | null = null;
      if (lane === safe) {
        if (this.random() < 0.35 + level * 0.35) kind = this.random() < 0.55 ? 'barrier' : 'gate';
      } else if (this.random() < 0.55 + level * 0.3) {
        const r = this.random();
        kind = r < 0.55 ? 'train' : r < 0.78 ? 'barrier' : 'gate';
      }
      if (!kind) continue;

      const o: Obstacle = {
        id: this.nextId++,
        kind,
        lane,
        at,
        length: kind === 'train' ? TRAIN_CAR * (1 + this.int(2)) : 0.4,
        rush: 0,
        trigger: 0,
        variant: this.int(3),
        ramp: false,
      };
      const canRush =
        kind === 'train' && lane !== previousSafe && blockedByRush === -1 && this.keepClear === -1 && level > 0.12;
      if (canRush && this.random() < 0.35) {
        // Placed further away and timed to reach the player exactly at `at`.
        o.rush = RUSH;
        o.trigger = at - RUSH_VIEW / (1 + RUSH);
        o.at = at + RUSH * (at - o.trigger);
        this.keepClear = lane;
        rowLength = Math.max(rowLength, o.length / (1 + RUSH));
      } else {
        if (kind === 'train' && lane !== safe && this.random() < 0.4) {
          o.ramp = true;
          o.at += RAMP_LENGTH;
        }
        rowLength = Math.max(rowLength, o.length + (o.ramp ? RAMP_LENGTH : 0));
      }
      obstacles.push(o);
      this.obstacles.push(o);
    }

    const coins: CoinSpot[] = [];
    // A line of coins leading into the row, along the lane that stays open.
    const count = Math.max(0, Math.min(5, Math.floor((gap - 6) / 1.8)));
    for (let i = count; i > 0; i--) coins.push({ lane: safe, at: at - 2.5 - i * 1.8, y: 0.9 });
    const own = obstacles.find((o) => o.lane === safe);
    if (own?.kind === 'barrier') {
      for (let i = -1; i <= 1; i++) coins.push({ lane: safe, at: at + i * 1.4, y: i === 0 ? 2.2 : 1.8 });
    } else if (own?.kind === 'gate') {
      coins.push({ lane: safe, at, y: 0.5 });
    }

    for (const o of obstacles) {
      if (!o.ramp) continue;
      // Reward for taking the high road.
      for (let z = 2; z < o.length - 1; z += 2.2) coins.push({ lane: o.lane, at: o.at + z, y: ROOF_HEIGHT + 0.9 });
    }

    let pickup: PickupSpot | null = null;
    if (at >= this.nextPickup) {
      const r = this.random();
      const kind: PickupKind =
        r < 0.2 ? 'magnet' : r < 0.4 ? 'double' : r < 0.57 ? 'springs' : r < 0.72 ? 'jetpack' : r < 0.86 ? 'board' : 'box';
      pickup = { kind, lane: safe, at: at - Math.max(3, gap * 0.55) };
      this.nextPickup = at + 170 + this.random() * 160;
    }

    this.nextAt = at + rowLength + gap;
    return { obstacles, coins, pickup, safeLane: safe };
  }

  /** Removes everything in a stretch of track (after a revive or a broken board). */
  clear(from: number, to: number, distance: number): Obstacle[] {
    const inside = (o: Obstacle) => {
      const front = ObstacleManager.position(o, distance);
      return front - (o.ramp ? RAMP_LENGTH : 0) < to && front + o.length > from;
    };
    const gone = this.obstacles.filter(inside);
    this.obstacles = this.obstacles.filter((o) => !inside(o));
    return gone;
  }

  /** Drops obstacles that are fully behind the player. */
  prune(distance: number): Obstacle[] {
    const gone: Obstacle[] = [];
    this.obstacles = this.obstacles.filter((o) => {
      const keep = ObstacleManager.position(o, distance) + o.length > distance - 12;
      if (!keep) gone.push(o);
      return keep;
    });
    return gone;
  }
}
