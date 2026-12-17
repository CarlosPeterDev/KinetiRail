/** Ramps, power-up pickups, the glide board and the pursuing warden drone. */
import * as THREE from 'three';
import { RAMP_LENGTH, ROOF_HEIGHT } from '../../game/config';
import { POWER_INFO, type PickupKind } from '../../game/PowerUps';
import * as Tex from '../Textures';
import { Builder, glowMat, std } from './Builder';

export class ExtraModels {
  private ramp = this.makeRamp();
  private pickups = new Map<PickupKind, THREE.Group>();

  private makeRamp(): THREE.Group {
    const b = new Builder();
    const deck = new THREE.MeshStandardMaterial({ map: Tex.hazard(), roughness: 0.55 });
    const steel = std(0x585d72, 0.35, 0.8);
    const angle = Math.atan2(ROOF_HEIGHT, RAMP_LENGTH);
    const length = Math.hypot(ROOF_HEIGHT, RAMP_LENGTH);
    // Spans z = +RAMP_LENGTH (bottom) to 0 (the train's front face).
    b.box(1.9, 0.12, length, steel, [0, ROOF_HEIGHT / 2 - 0.08, RAMP_LENGTH / 2], [angle, 0, 0]);
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      b.box(1.7, 0.04, 0.3, deck, [0, ROOF_HEIGHT * t, RAMP_LENGTH * (1 - t)], [angle, 0, 0]);
    }
    for (const x of [-0.95, 0.95]) {
      b.box(0.08, 0.08, length, glowMat(0x39f5ff, 1.8), [x, ROOF_HEIGHT / 2 + 0.02, RAMP_LENGTH / 2], [angle, 0, 0]);
      for (const t of [0.4, 0.7, 0.98]) b.box(0.1, ROOF_HEIGHT * t, 0.1, steel, [x, (ROOF_HEIGHT * t) / 2, RAMP_LENGTH * (1 - t)]);
    }
    return b.build({ cast: true, receive: true });
  }

  createRamp(): THREE.Group {
    return this.ramp.clone();
  }

  createPickup(kind: PickupKind): THREE.Group {
    let proto = this.pickups.get(kind);
    if (!proto) {
      const color = kind === 'box' ? 0xc56bff : POWER_INFO[kind].color;
      const glow = glowMat(color, 1.9);
      const white = std(0xf4f7ff, 0.3, 0.3);
      const b = new Builder();
      b.add(new THREE.TorusGeometry(0.62, 0.035, 8, 32), glow);
      if (kind === 'magnet') {
        b.add(new THREE.TorusGeometry(0.24, 0.1, 10, 20, Math.PI), glow, [0, 0.04, 0]);
        for (const s of [-0.24, 0.24]) b.box(0.2, 0.22, 0.2, white, [s, -0.07, 0]);
      } else if (kind === 'double') {
        for (const s of [-0.14, 0.14]) b.add(new THREE.OctahedronGeometry(0.22), glow, [s * 1.4, s, 0]);
      } else if (kind === 'springs') {
        for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(0.2, 0.045, 8, 20), white, [0, -0.02 - i * 0.12, 0], [Math.PI / 2, 0, 0]);
        b.round(0.42, 0.2, 0.3, 0.08, glow, [0.03, 0.18, 0]);
      } else if (kind === 'jetpack') {
        for (const s of [-0.15, 0.15]) {
          b.add(new THREE.CapsuleGeometry(0.11, 0.3, 4, 12), white, [s, 0.03, 0]);
          b.add(new THREE.ConeGeometry(0.1, 0.2, 12), glow, [s, -0.34, 0], [Math.PI, 0, 0]);
        }
      } else if (kind === 'board') {
        b.round(0.34, 0.08, 0.8, 0.035, glow, [0, 0, 0], [0.9, 0.5, 0]);
      } else {
        b.round(0.5, 0.5, 0.5, 0.07, glow, [0, 0, 0], [0.4, 0.6, 0]);
        b.box(0.54, 0.1, 0.54, white, [0, 0, 0], [0.4, 0.6, 0]);
      }
      proto = b.build();
      this.pickups.set(kind, proto);
    }
    return proto.clone();
  }

  createBoard(look: { deck: number; stripe: number; ring: number }): THREE.Group {
    const b = new Builder();
    b.round(0.62, 0.09, 1.5, 0.04, std(look.deck, 0.25, 0.7), [0, 0, 0]);
    b.round(0.5, 0.02, 1.3, 0.008, glowMat(look.stripe, 1.6), [0, 0.05, 0]);
    for (const z of [-0.5, 0.5]) b.add(new THREE.TorusGeometry(0.2, 0.05, 8, 24), glowMat(look.ring, 2.4), [0, -0.07, z], [Math.PI / 2, 0, 0]);
    return b.build({ cast: true });
  }

  /** The warden: a patrol drone that closes in after a stumble. */
  createDrone(): THREE.Group {
    const shell = std(0x2a2f48, 0.35, 0.75);
    const b = new Builder();
    b.add(new THREE.SphereGeometry(0.36, 20, 14), shell);
    b.add(new THREE.SphereGeometry(0.15, 14, 10), glowMat(0xff3355, 3.5), [0, -0.02, -0.29]);
    b.add(new THREE.TorusGeometry(0.46, 0.04, 8, 30), glowMat(0x4d7cff, 2.4), [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      b.box(0.5, 0.06, 0.1, shell, [s * 0.55, 0.05, 0]);
      b.cyl(0.24, 0.24, 0.025, std(0x9aa3c0, 0.3, 0.6), [s * 0.82, 0.12, 0], [0, 0, 0], 20);
    }
    return b.build({ cast: true });
  }
}
