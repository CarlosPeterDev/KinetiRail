import { laneX } from './config';
import type { CoinSpot } from './ObstacleManager';
import type { Player } from './Player';

export interface Coin extends CoinSpot {
  x: number;
  taken: boolean;
}

const MAGNET_RANGE = 15;

export class CoinManager {
  coins: Coin[] = [];

  add(spots: CoinSpot[]): void {
    for (const s of spots) this.coins.push({ ...s, x: laneX(s.lane), taken: false });
  }

  /** Marks and returns coins touched this frame; forgets ones left behind. */
  update(player: Player, previousDistance: number, distance: number, magnet = false, dt = 1 / 60): Coin[] {
    const got: Coin[] = [];
    let keep = 0;
    for (const c of this.coins) {
      if (c.at < distance - 8 || c.taken) continue;
      this.coins[keep++] = c;
      let pulled = false;
      if (magnet && c.at - distance < MAGNET_RANGE && c.at - distance > -3) {
        const k = Math.min(1, dt * 11);
        c.x += (player.x - c.x) * k;
        c.y += (player.y + 1 - c.y) * k;
        c.at += (distance - c.at) * k;
        pulled = Math.abs(c.at - distance) < 1.6 && Math.abs(c.x - player.x) < 1.2;
      }
      const reachedZ = c.at <= distance + 0.6 && c.at >= previousDistance - 0.6;
      const reachedX = Math.abs(player.x - c.x) < 0.9;
      const reachedY = c.y >= player.y - 0.3 && c.y <= player.y + player.height + 0.4;
      if (pulled || (reachedZ && reachedX && reachedY)) {
        c.taken = true;
        got.push(c);
      }
    }
    this.coins.length = keep;
    return got;
  }

  reset(): void {
    this.coins = [];
  }
}
