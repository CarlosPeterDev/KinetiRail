/** Track segments: open-station halls and arched tunnels, each merged per material. */
import * as THREE from 'three';
import { LANE_WIDTH } from '../../game/config';
import * as Tex from '../Textures';
import { rand } from '../Textures';
import { Builder, glowMat, std } from './Builder';

export const SEGMENT_LENGTH = 40;
export type SegmentTheme = 'station' | 'tunnel' | 'city';
export const SKY: Record<SegmentTheme, number> = { station: 0x0b0d1d, tunnel: 0x070812, city: 0x74b4f2 };

const L = SEGMENT_LENGTH;

export class EnvironmentModels {
  private m = {
    gravel: new THREE.MeshStandardMaterial({ map: Tex.gravel(), roughness: 0.95 }),
    rail: std(0xaab2c8, 0.25, 0.92),
    sleeper: std(0x3a2d29, 0.85),
    fastener: std(0x23252f, 0.5, 0.7),
    tunnel: new THREE.MeshStandardMaterial({ map: Tex.concrete('#4b4a5c', [8, 8]), roughness: 0.9, side: THREE.DoubleSide }),
    rib: std(0x2a2b3b, 0.7, 0.3),
    tile: new THREE.MeshStandardMaterial({ map: Tex.tiles('#cfd6e6', '#5b6076', '#14a3b8', [14, 2]), roughness: 0.35 }),
    platform: new THREE.MeshStandardMaterial({ map: Tex.platformFloor(), roughness: 0.6 }),
    edge: new THREE.MeshStandardMaterial({ map: Tex.concrete('#8c8894', [10, 1]), roughness: 0.8 }),
    safety: std(0xffc83d, 0.6, 0, { emissive: 0x4a3200 }),
    column: std(0x1d5c74, 0.4, 0.55),
    steel: std(0x646b83, 0.35, 0.8),
    ceiling: std(0x191b29, 0.85),
    wood: std(0x9a5a33, 0.65),
    pipe: std(0x8d4a3a, 0.5, 0.6),
    cable: std(0x101117, 0.8),
    cyan: glowMat(0x39f5ff, 2.2),
    pink: glowMat(0xff4d9d, 2.2),
    lamp: glowMat(0xfff0d0, 2.6),
    green: glowMat(0x49ff9a, 2.5),
  };

  private signs = [
    Tex.sign('HELIX CROSS', 'Line K  ·  Northbound', '#39f5ff'),
    Tex.sign('EMBER YARD', 'Line K  ·  Exit 2', '#ff4d9d'),
    Tex.sign('LUMEN PARK', 'Change for Line R', '#ffc83d'),
  ].map((map) => new THREE.MeshBasicMaterial({ map, toneMapped: false }));

  private posters = [
    Tex.poster('RUN THE LIGHT', '#ff4d9d', '#4b1d7a'),
    Tex.poster('NOVA COLA', '#ff8a3d', '#a3163c'),
    Tex.poster('SKYLINE FEST', '#14b8c9', '#14306b'),
    Tex.poster('MOVE MORE', '#3ddc84', '#0d4d55'),
  ].map((map) => new THREE.MeshBasicMaterial({ map, color: 0xbbbbbb }));

  private track(b: Builder): void {
    const m = this.m;
    for (let lane = -1; lane <= 1; lane++) {
      const x = lane * LANE_WIDTH;
      for (const s of [-0.62, 0.62]) {
        b.box(0.07, 0.11, L, m.rail, [x + s, 0.015, -L / 2]);
        b.box(0.15, 0.04, L, m.rail, [x + s, -0.055, -L / 2]);
      }
      for (let i = 0; i < L / 0.8; i++) {
        const z = -i * 0.8 - 0.4;
        b.box(1.8, 0.09, 0.3, m.sleeper, [x, -0.1, z]);
        for (const s of [-0.62, 0.62]) b.box(0.3, 0.03, 0.14, m.fastener, [x + s, -0.045, z]);
      }
    }
    b.add(new THREE.PlaneGeometry(10, L), m.gravel, [0, -0.15, -L / 2], [-Math.PI / 2, 0, 0]);
    // Live rail cover and drain between the tracks.
    for (const x of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) b.box(0.14, 0.1, L, m.fastener, [x, -0.09, -L / 2]);
  }

  private tunnel(b: Builder): void {
    const m = this.m;
    const R = 6.4;
    b.add(new THREE.CylinderGeometry(R, R, L, 30, 1, true, Math.PI / 2, Math.PI), m.tunnel, [0, 1.0, -L / 2], [
      Math.PI / 2,
      0,
      0,
    ]);
    for (const x of [-R, R]) b.box(0.4, 1.3, L, m.tunnel, [x, 0.45, -L / 2]);
    for (let i = 0; i < 5; i++) {
      const z = -i * 8 - 1;
      b.add(new THREE.TorusGeometry(R - 0.12, 0.17, 6, 36, Math.PI), m.rib, [0, 1.0, z]);
      // Light arc fragments and wall lamps.
      for (const a of [0.25, 0.5, 0.75]) {
        const ang = Math.PI * a;
        b.box(1.1, 0.09, 0.3, a === 0.5 ? m.lamp : m.cyan, [Math.cos(ang) * (R - 0.35), 1 + Math.sin(ang) * (R - 0.35), z - 4], [0, 0, ang - Math.PI / 2]);
      }
      for (const s of [-1, 1]) {
        b.box(0.12, 0.9, 0.25, i % 2 ? m.pink : m.cyan, [s * (R - 0.3), 2.0, z - 3]);
        b.box(0.5, 0.75, 1.2, m.rib, [s * (R - 0.45), 0.9, z - 6]);
        b.box(0.04, 0.07, 0.07, m.green, [s * (R - 0.72), 1.1, z - 5.6]);
      }
    }
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        b.cyl(0.05, 0.05, L, m.cable, [s * (R - 0.25), 3.0 + k * 0.24, -L / 2], [Math.PI / 2, 0, 0], 6);
      }
      b.cyl(0.14, 0.14, L, m.pipe, [s * (R - 0.75), 4.6, -L / 2], [Math.PI / 2, 0, 0], 10);
    }
  }

  private station(b: Builder, variant: number): void {
    const m = this.m;
    for (const s of [-1, 1]) {
      const inner = s * 4.55;
      b.box(4.8, 0.14, L, m.platform, [s * 6.95, 0.93, -L / 2]);
      b.box(0.3, 1.1, L, m.edge, [inner, 0.37, -L / 2]);
      b.box(0.35, 0.02, L, m.safety, [s * 4.8, 1.01, -L / 2]);
      b.box(0.05, 0.05, L, m.cyan, [s * 4.38, 0.7, -L / 2]);
      b.add(new THREE.PlaneGeometry(L, 5.6), m.tile, [s * 9.35, 3.8, -L / 2], [0, (-s * Math.PI) / 2, 0]);
      b.box(0.2, 0.25, L, m.steel, [s * 9.3, 6.4, -L / 2]);

      for (let i = 0; i < 4; i++) {
        const z = -i * 10 - 5;
        b.cyl(0.24, 0.24, 5.6, m.column, [s * 6.0, 3.75, z]);
        b.cyl(0.36, 0.36, 0.3, m.steel, [s * 6.0, 1.12, z]);
        b.cyl(0.27, 0.27, 0.12, i % 2 ? m.pink : m.cyan, [s * 6.0, 3.0, z]);
        b.box(0.5, 0.3, 0.6, m.steel, [s * 6.0, 6.45, z]);
        const poster = this.posters[(i + variant + (s > 0 ? 2 : 0)) % this.posters.length];
        b.box(0.08, 2.5, 1.75, m.steel, [s * 9.3, 2.75, z - 5]);
        b.add(new THREE.PlaneGeometry(1.55, 2.3), poster, [s * 9.25, 2.75, z - 5], [0, (-s * Math.PI) / 2, 0]);
      }
      // Benches, bins and waiting riders' luggage.
      for (let i = 0; i < 2; i++) {
        const z = -8 - i * 20 - (s > 0 ? 6 : 0);
        b.box(0.55, 0.09, 2.2, m.wood, [s * 8.3, 1.5, z]);
        b.box(0.09, 0.6, 2.2, m.wood, [s * 8.6, 1.95, z]);
        for (const dz of [-0.9, 0.9]) b.box(0.45, 0.5, 0.09, m.steel, [s * 8.3, 1.22, z + dz]);
        b.cyl(0.28, 0.24, 0.85, m.rib, [s * 8.2, 1.42, z + 2.2]);
        b.round(0.42, 0.55, 0.26, 0.08, i ? m.wood : m.column, [s * 7.6, 1.28, z - 1.9]);
      }
      b.box(0.5, 0.05, L - 4, m.lamp, [s * 5.3, 6.55, -L / 2]);
    }
    b.box(19, 0.3, L, m.ceiling, [0, 6.85, -L / 2]);
    for (let i = 0; i < 5; i++) {
      const z = -i * 8 - 2;
      b.box(18.6, 0.3, 0.45, m.rib, [0, 6.55, z]);
      for (const x of [-2.4, 2.4]) b.box(0.3, 0.05, 2.6, m.lamp, [x, 6.68, z - 4]);
    }
    // Hanging wayfinding sign.
    const signZ = -18 - variant * 4;
    const mat = this.signs[variant % this.signs.length];
    b.box(4.3, 1.14, 0.12, m.steel, [0, 6.0, signZ]);
    b.add(new THREE.PlaneGeometry(4.15, 1.0), mat, [0, 6.0, signZ + 0.075]);
    for (const x of [-1.6, 1.6]) b.cyl(0.035, 0.035, 0.9, m.steel, [x, 6.65, signZ]);
    for (const s of [-1, 1]) {
      b.add(new THREE.PlaneGeometry(3.4, 0.85), mat, [s * 9.28, 4.95, -14 - variant * 3], [0, (-s * Math.PI) / 2, 0]);
    }
  }

  private facades = ['#e8815c', '#f2c14e', '#5fb7a8', '#8a78d6', '#e06c9f'].map((base) => {
    const map = Tex.facade(base);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.8 });
  });
  private brick = new THREE.MeshStandardMaterial({ map: Tex.tiles('#b0573f', '#6d3428', '#c96a4a', [16, 1]), roughness: 0.85 });
  private leaf = std(0x3f9b55, 0.85);

  /** Open-air cutting through town: walls, painted blocks, trees and footbridges. */
  private city(b: Builder, variant: number): void {
    const m = this.m;
    for (const s of [-1, 1]) {
      b.box(0.5, 2.0, L, this.brick, [s * 5.2, 0.85, -L / 2]);
      b.box(0.7, 0.18, L, m.edge, [s * 5.2, 1.9, -L / 2]);
      b.box(4, 0.1, L, m.platform, [s * 7.4, 1.6, -L / 2]);
      let z = -1;
      for (let i = 0; i < 4; i++) {
        const k = (i * 2 + variant + (s > 0 ? 1 : 0)) % this.facades.length;
        const h = 6 + ((i * 7 + variant * 5 + (s > 0 ? 3 : 0)) % 8);
        const d = 8.4;
        b.box(5, h, d, this.facades[k], [s * (11.6 + (i % 2) * 1.4), h / 2 + 1, z - d / 2]);
        b.box(5.4, 0.3, d + 0.3, m.sleeper, [s * (11.6 + (i % 2) * 1.4), h + 1.15, z - d / 2]);
        z -= L / 4;
      }
      for (let i = 0; i < 3; i++) {
        const tz = -7 - i * 13 - (s > 0 ? 4 : 0);
        b.cyl(0.14, 0.18, 1.4, m.sleeper, [s * 7.2, 2.3, tz]);
        b.add(new THREE.IcosahedronGeometry(1.05, 1), this.leaf, [s * 7.2, 3.6, tz]);
        b.cyl(0.07, 0.09, 4.6, m.steel, [s * 5.6, 3.9, tz - 6]);
        b.box(0.5, 0.18, 0.3, m.lamp, [s * 5.35, 6.2, tz - 6]);
      }
    }
    if (variant === 1) {
      b.box(12, 0.45, 2.4, m.column, [0, 6.9, -20]);
      for (let x = -5.5; x <= 5.5; x += 1.1) b.box(0.1, 0.8, 0.1, m.steel, [x, 7.5, -18.9]);
      b.box(12, 0.1, 0.1, m.steel, [0, 7.9, -18.9]);
      for (const s of [-1, 1]) b.box(0.5, 6.9, 0.8, m.edge, [s * 5.6, 3.45, -20]);
    }
  }

  create(theme: SegmentTheme, variant: number): THREE.Group {
    const b = new Builder();
    this.track(b);
    if (theme === 'tunnel') this.tunnel(b);
    else if (theme === 'city') this.city(b, variant);
    else this.station(b, variant);
    const group = b.build({ receive: true });
    group.userData.theme = theme;
    return group;
  }

  /** Portal wall that hides the hard edge where a tunnel meets a station. */
  portal(): THREE.Group {
    const shape = new THREE.Shape();
    shape.moveTo(-9.5, -0.2);
    shape.lineTo(9.5, -0.2);
    shape.lineTo(9.5, 8.2);
    shape.lineTo(-9.5, 8.2);
    const hole = new THREE.Path();
    hole.moveTo(-6.2, -0.2);
    hole.lineTo(-6.2, 1);
    hole.absarc(0, 1, 6.2, Math.PI, 0, true);
    hole.lineTo(6.2, -0.2);
    shape.holes.push(hole);
    const b = new Builder();
    b.add(new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: 30 }), this.m.rib, [0, 0, -0.25]);
    b.add(new THREE.TorusGeometry(6.2, 0.09, 8, 48, Math.PI), this.m.cyan, [0, 1, 0.3]);
    b.add(new THREE.TorusGeometry(6.55, 0.05, 6, 48, Math.PI), this.m.pink, [0, 1, 0.3]);
    for (let i = 0; i < 6; i++) b.box(0.3, 0.08 + rand() * 0.04, 0.1, this.m.green, [-3 + i * 1.2, 7.7, 0.3]);
    return b.build();
  }
}
