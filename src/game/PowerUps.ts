export type TimedKind = 'magnet' | 'double' | 'springs' | 'jetpack' | 'board';
export type PickupKind = TimedKind | 'box';

export const POWER_INFO: Record<TimedKind, { name: string; seconds: number; color: number }> = {
  magnet: { name: 'Flux Magnet', seconds: 9, color: 0xff4d6d },
  double: { name: 'Double Score', seconds: 11, color: 0xffc83d },
  springs: { name: 'Spring Boots', seconds: 10, color: 0x49ff9a },
  jetpack: { name: 'Thruster Pack', seconds: 7, color: 0xff8a3d },
  board: { name: 'Glide Board', seconds: 25, color: 0x39f5ff },
};

/** Active power-up timers. */
export class PowerUps {
  private left = new Map<TimedKind, number>();

  activate(kind: TimedKind, bonusSeconds = 0): void {
    this.left.set(kind, POWER_INFO[kind].seconds + bonusSeconds);
  }

  has(kind: TimedKind): boolean {
    return this.left.has(kind);
  }

  end(kind: TimedKind): void {
    this.left.delete(kind);
  }

  /** Returns the power-ups that ran out this tick. */
  update(dt: number): TimedKind[] {
    const done: TimedKind[] = [];
    for (const [kind, t] of this.left) {
      if (t - dt <= 0) {
        this.left.delete(kind);
        done.push(kind);
      } else this.left.set(kind, t - dt);
    }
    return done;
  }

  list(): { kind: TimedKind; seconds: number }[] {
    return [...this.left].map(([kind, seconds]) => ({ kind, seconds }));
  }

  clear(): void {
    this.left.clear();
  }
}
