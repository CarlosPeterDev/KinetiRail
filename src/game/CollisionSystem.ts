import { laneX, RAMP_LENGTH, ROOF_HEIGHT } from './config';
import { ObstacleManager, type Obstacle } from './ObstacleManager';
import type { Player } from './Player';

const HALF_DEPTH = 0.35;
const HALF_WIDTH = 0.38;
const OBSTACLE_HALF_WIDTH = 0.98;
export const BARRIER_HEIGHT = 0.95;
export const GATE_CLEARANCE = 1.05;
const GATE_TOP = 2.7;
/** How far below a roof or ramp surface the feet may be and still step onto it. */
const STEP_UP = 0.85;

// Reaches roof height a metre early, so a long frame cannot step past the top.
const rampHeight = (front: number, distance: number) =>
  Math.min(ROOF_HEIGHT, (ROOF_HEIGHT * (distance - (front - RAMP_LENGTH))) / (RAMP_LENGTH - 1));

/** The height the player can stand on at this spot. */
export function groundAt(obstacles: readonly Obstacle[], player: Player, distance: number): number {
  let ground = 0;
  for (const o of obstacles) {
    if (o.kind !== 'train' || Math.abs(player.x - laneX(o.lane)) > 1.15) continue;
    const front = ObstacleManager.position(o, distance);
    let surface = 0;
    if (distance >= front - HALF_DEPTH && distance <= front + o.length) surface = ROOF_HEIGHT;
    else if (o.ramp && distance >= front - RAMP_LENGTH && distance < front) surface = rampHeight(front, distance);
    if (surface > ground && player.y >= surface - STEP_UP) ground = surface;
  }
  return ground;
}

/** Swept test between the previous and current player distance. */
export function hits(
  player: Player,
  o: Obstacle,
  previousDistance: number,
  distance: number,
  forgiveness: number,
): boolean {
  if (player.flying || (player.leaping && o.lane === 1)) return false;
  if (Math.abs(player.x - laneX(o.lane)) >= HALF_WIDTH + OBSTACLE_HALF_WIDTH - forgiveness) return false;
  const front = ObstacleManager.position(o, distance);
  if (o.ramp && distance >= front - RAMP_LENGTH && distance < front - HALF_DEPTH) {
    return player.y < rampHeight(front, distance) - STEP_UP; // ran into the side of a ramp
  }
  if (distance + HALF_DEPTH - forgiveness < front) return false;
  if (previousDistance - HALF_DEPTH + forgiveness > ObstacleManager.position(o, previousDistance) + o.length) return false;

  switch (o.kind) {
    case 'barrier':
      return player.y < BARRIER_HEIGHT - forgiveness;
    case 'gate':
      return player.y < GATE_TOP && player.y + player.height > GATE_CLEARANCE + forgiveness;
    case 'train':
      return player.y < ROOF_HEIGHT - STEP_UP;
  }
}

/** True when the player steered into something already alongside (a bump, not a head-on). */
export function isSideHit(player: Player, o: Obstacle, previousDistance: number): boolean {
  const start = ObstacleManager.position(o, previousDistance) - (o.ramp ? RAMP_LENGTH : 0);
  return (
    o.kind === 'train' &&
    o.lane === player.lane &&
    Math.abs(player.x - laneX(o.lane)) > 0.3 &&
    previousDistance - HALF_DEPTH >= start
  );
}
