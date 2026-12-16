import { laneX } from './config';
import { ObstacleManager, type Obstacle } from './ObstacleManager';
import type { Player } from './Player';

const HALF_DEPTH = 0.35;
const HALF_WIDTH = 0.38;
const OBSTACLE_HALF_WIDTH = 0.98;
export const BARRIER_HEIGHT = 0.95;
export const GATE_CLEARANCE = 1.05;

/** Swept test between the previous and current player distance. */
export function hits(
  player: Player,
  o: Obstacle,
  previousDistance: number,
  distance: number,
  forgiveness: number,
): boolean {
  if (Math.abs(player.x - laneX(o.lane)) >= HALF_WIDTH + OBSTACLE_HALF_WIDTH - forgiveness) return false;
  const front = ObstacleManager.position(o, distance);
  if (distance + HALF_DEPTH - forgiveness < front) return false;
  if (previousDistance - HALF_DEPTH + forgiveness > ObstacleManager.position(o, previousDistance) + o.length) return false;

  switch (o.kind) {
    case 'barrier':
      return player.y < BARRIER_HEIGHT - forgiveness;
    case 'gate':
      return player.y + player.height > GATE_CLEARANCE + forgiveness;
    case 'train':
      return true;
  }
}
