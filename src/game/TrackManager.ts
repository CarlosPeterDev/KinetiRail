/** Recycles a fixed set of prebuilt segments, so memory stays flat forever. */
import * as THREE from 'three';
import { EnvironmentModels, SEGMENT_LENGTH, type SegmentTheme } from '../rendering/models/Environment';
import { Pool } from './Pool';

const VISIBLE = 6;
const RUN_LENGTH = 3; // consecutive segments sharing a theme

export class TrackManager {
  readonly group = new THREE.Group();
  private pools: Record<SegmentTheme, Pool<THREE.Group>[]>;
  private portals: Pool<THREE.Group>;
  private live: { index: number; mesh: THREE.Group; portal: THREE.Group | null; variant: number }[] = [];

  constructor(models = new EnvironmentModels()) {
    const pools = (theme: SegmentTheme) =>
      [0, 1, 2].map((v) => new Pool(() => models.create(theme, v)));
    this.pools = { station: pools('station'), tunnel: pools('tunnel'), city: pools('city') };
    const portal = models.portal();
    this.portals = new Pool(() => portal.clone());
    // Build everything up front so no hitch happens mid-run.
    for (const theme of ['station', 'tunnel', 'city'] as const) {
      for (const pool of this.pools[theme]) {
        const made = [pool.acquire(), pool.acquire()];
        made.forEach((m) => pool.release(m));
      }
    }
  }

  private theme(index: number): SegmentTheme {
    const cycle = ['city', 'station', 'tunnel', 'station'] as const;
    return cycle[Math.floor(Math.max(0, index) / RUN_LENGTH) % cycle.length];
  }

  themeAt(distance: number): SegmentTheme {
    return this.theme(Math.floor((distance + 12) / SEGMENT_LENGTH));
  }

  update(distance: number): void {
    const first = Math.floor(distance / SEGMENT_LENGTH) - 1;
    this.live = this.live.filter((s) => {
      if (s.index >= first && s.index < first + VISIBLE) return true;
      this.group.remove(s.mesh);
      this.pools[s.mesh.userData.theme as SegmentTheme][s.variant].release(s.mesh);
      if (s.portal) {
        this.group.remove(s.portal);
        this.portals.release(s.portal);
      }
      return false;
    });
    for (let i = first; i < first + VISIBLE; i++) {
      if (this.live.some((s) => s.index === i)) continue;
      const theme = this.theme(i);
      const variant = ((i % 3) + 3) % 3;
      const mesh = this.pools[theme][variant].acquire();
      const before = this.theme(i - 1);
      const portal = theme !== before && (theme === 'tunnel' || before === 'tunnel') ? this.portals.acquire() : null;
      this.group.add(mesh);
      if (portal) this.group.add(portal);
      this.live.push({ index: i, mesh, portal, variant });
    }
    for (const s of this.live) {
      s.mesh.position.z = distance - s.index * SEGMENT_LENGTH;
      if (s.portal) s.portal.position.z = s.mesh.position.z;
    }
  }
}
