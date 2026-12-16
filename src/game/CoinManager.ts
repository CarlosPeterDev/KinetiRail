import { laneX } from './config';
import type { CoinSpot } from './ObstacleManager';
import type { Player } from './Player';

export interface Coin extends CoinSpot {
  taken: boolean;
}

export class CoinManager {
  coins: Coin[] = [];

  add(spots: CoinSpot[]): void {
    for (const s of spots) this.coins.push({ ...s, taken: false });
  }

  /** Marks and returns coins touched this frame; forgets ones left behind. */
  update(player: Player, previousDistance: number, distance: number): Coin[] {
    const got: Coin[] = [];
    let keep = 0;
    for (const c of this.coins) {
      if (c.at < distance - 8 || c.taken) continue;
      this.coins[keep++] = c;
      const reachedZ = c.at <= distance + 0.6 && c.at >= previousDistance - 0.6;
      const reachedX = Math.abs(player.x - laneX(c.lane)) < 0.9;
      const reachedY = c.y >= player.y - 0.3 && c.y <= player.y + player.height + 0.4;
      if (reachedZ && reachedX && reachedY) {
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
