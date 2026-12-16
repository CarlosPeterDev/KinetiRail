/** "Nova", the original KinetiRail courier: a jointed, procedurally animated runner. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { glowMat, std } from './Builder';

export interface Pose {
  time: number;
  dt: number;
  speed: number;
  running: boolean;
  airborne: boolean;
  sliding: boolean;
  lean: number; // sideways velocity, -1..1
  crashed: boolean;
  riding: boolean;
  flying: boolean;
  springs: boolean;
}

export class Character {
  readonly root = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private arms: [THREE.Group, THREE.Group][] = [];
  private legs: [THREE.Group, THREE.Group][] = [];
  private tail: THREE.Group = new THREE.Group();
  private phase = 0;
  private slideBlend = 0;
  private airBlend = 0;
  private crashBlend = 0;
  private outfit: { jacket: THREE.MeshStandardMaterial[]; pants: THREE.MeshStandardMaterial; accent: THREE.MeshStandardMaterial };
  private thrusters = new THREE.Group();
  private bootGlow: THREE.Mesh[] = [];

  constructor() {
    const jacket = std(0x10b7c9, 0.55, 0.1);
    const jacketDark = std(0x0b5f74, 0.6, 0.1);
    const pants = std(0x262a45, 0.8);
    const skin = std(0xc98a62, 0.65);
    const hair = std(0x2a1a3d, 0.5, 0.1);
    const shoe = std(0xf2f4ff, 0.45);
    const sole = std(0xff4d8d, 0.5);
    const accent = glowMat(0x39f5ff, 2.2);
    const visor = std(0x151a33, 0.15, 0.8, { emissive: 0x2766ff, emissiveIntensity: 0.6 });

    this.outfit = { jacket: [jacket, jacketDark], pants, accent };

    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14);
    const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r);

    this.hips.position.y = 0.95;
    this.root.add(this.hips);
    part(box(0.4, 0.22, 0.27, 0.09), pants, this.hips);
    part(box(0.42, 0.07, 0.29, 0.02), jacketDark, this.hips, 0, 0.1);

    // Torso, pivoting at the waist. The character faces -z (away from the camera).
    this.torso.position.y = 0.08;
    this.hips.add(this.torso);
    const chest = part(capsule(0.22, 0.26), jacket, this.torso, 0, 0.3);
    chest.scale.set(1.12, 1, 0.78);
    part(box(0.34, 0.36, 0.16, 0.07), jacketDark, this.torso, 0, 0.32, 0.2); // pack
    part(new THREE.TorusGeometry(0.085, 0.018, 8, 24), accent, this.torso, 0, 0.34, 0.29);
    part(box(0.16, 0.022, 0.02, 0.008), accent, this.torso, 0, 0.34, 0.29);
    part(new THREE.TorusGeometry(0.14, 0.05, 10, 20), jacketDark, this.torso, 0, 0.6, 0).rotation.x = Math.PI / 2;

    this.head.position.y = 0.76;
    this.torso.add(this.head);
    part(new THREE.SphereGeometry(0.17, 24, 18), skin, this.head);
    const cap = part(new THREE.SphereGeometry(0.185, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hair, this.head, 0, 0.015, 0.012);
    cap.rotation.x = 0.35;
    part(box(0.29, 0.07, 0.07, 0.025), visor, this.head, 0, 0.015, -0.145);
    for (const s of [-1, 1]) {
      part(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16), jacketDark, this.head, s * 0.18, -0.01, 0).rotation.z = Math.PI / 2;
      part(new THREE.TorusGeometry(0.035, 0.009, 8, 16), accent, this.head, s * 0.21, -0.01, 0).rotation.y = Math.PI / 2;
    }
    this.head.add(this.tail);
    this.tail.position.set(0, 0.04, 0.17);
    part(capsule(0.055, 0.2), hair, this.tail, 0, -0.08, 0.07).rotation.x = -0.75;

    for (const s of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(s * 0.3, 0.48, 0);
      this.torso.add(shoulder);
      part(new THREE.SphereGeometry(0.095, 16, 12), jacket, shoulder);
      part(capsule(0.07, 0.2), jacket, shoulder, 0, -0.16);
      const elbow = new THREE.Group();
      elbow.position.y = -0.32;
      shoulder.add(elbow);
      part(capsule(0.06, 0.18), jacketDark, elbow, 0, -0.13);
      part(new THREE.CylinderGeometry(0.068, 0.068, 0.035, 14), accent, elbow, 0, -0.22);
      part(new THREE.SphereGeometry(0.065, 14, 10), skin, elbow, 0, -0.3);
      this.arms.push([shoulder, elbow]);

      const hip = new THREE.Group();
      hip.position.set(s * 0.13, -0.05, 0);
      this.hips.add(hip);
      part(capsule(0.095, 0.27), pants, hip, 0, -0.21);
      const knee = new THREE.Group();
      knee.position.y = -0.43;
      hip.add(knee);
      part(capsule(0.075, 0.27), pants, knee, 0, -0.19);
      part(box(0.165, 0.12, 0.32, 0.055), shoe, knee, 0, -0.4, -0.06);
      part(box(0.175, 0.045, 0.34, 0.02), sole, knee, 0, -0.455, -0.06);
      part(box(0.18, 0.02, 0.12, 0.008), accent, knee, 0, -0.42, 0.02);
      this.bootGlow.push(part(new THREE.TorusGeometry(0.13, 0.035, 8, 20), glowMat(0x49ff9a, 2.6), knee, 0, -0.36, -0.05));
      this.bootGlow[this.bootGlow.length - 1].rotation.x = Math.PI / 2;
      this.legs.push([hip, knee]);
    }
    this.torso.add(this.thrusters);
    for (const s of [-1, 1]) {
      part(capsule(0.09, 0.28), std(0xdfe4f5, 0.3, 0.6), this.thrusters, s * 0.17, 0.3, 0.34);
      part(new THREE.ConeGeometry(0.075, 0.4, 12), glowMat(0xff8a3d, 3.5), this.thrusters, s * 0.17, -0.12, 0.34).rotation.x = Math.PI;
    }
  }

  setOutfit(jacket: number, pants: number, accent: number): void {
    this.outfit.jacket[0].color.set(jacket);
    this.outfit.jacket[1].color.set(jacket).multiplyScalar(0.55);
    this.outfit.pants.color.set(pants);
    this.outfit.accent.emissive.set(accent);
  }

  update(p: Pose): void {
    this.thrusters.visible = p.flying;
    this.bootGlow.forEach((b) => (b.visible = p.springs));
    const ease = (from: number, to: number, rate: number) => from + (to - from) * Math.min(1, p.dt * rate);
    this.slideBlend = ease(this.slideBlend, p.sliding ? 1 : 0, 16);
    this.airBlend = ease(this.airBlend, p.airborne ? 1 : 0, 14);
    this.crashBlend = ease(this.crashBlend, p.crashed ? 1 : 0, 9);
    if (p.running && !p.crashed) this.phase += p.dt * (7 + p.speed * 0.34);

    // Standing still on a board; dangling legs under thrust.
    const stride = p.running && !p.riding ? 1 : 0;
    const air = p.flying || p.riding ? 0 : this.airBlend;
    const slide = this.slideBlend;
    const ground = (1 - air) * (1 - slide) * stride;
    const swing = Math.sin(this.phase);

    this.hips.position.y = 0.95 + Math.abs(Math.cos(this.phase)) * 0.09 * ground - slide * 0.62;
    this.hips.rotation.set(slide * 1.15, swing * 0.12 * ground, 0);
    this.torso.rotation.set(-0.2 * ground - 0.12 * air + slide * 0.15, -swing * 0.18 * ground, -p.lean * 0.22);
    this.head.rotation.set(0.1 * ground - slide * 1.0, swing * 0.08 * ground, p.lean * 0.1);
    this.tail.rotation.x = -0.25 * stride - Math.abs(swing) * 0.2 + air * -0.5;
    if (!p.running) this.torso.position.y = 0.08 + Math.sin(p.time * 2) * 0.008;

    this.legs.forEach(([hip, knee], i) => {
      const side = i === 0 ? 1 : -1;
      const s = swing * side;
      const lift = Math.max(0, Math.cos(this.phase) * side);
      hip.rotation.x = s * 0.95 * ground + air * (side > 0 ? 1.15 : 0.35) + slide * (side > 0 ? 0.45 : 0.1);
      knee.rotation.x = -(0.15 + lift * 1.55) * ground - air * (side > 0 ? 1.7 : 1.1) - slide * (side > 0 ? 0.1 : 1.2);
    });
    this.arms.forEach(([shoulder, elbow], i) => {
      const side = i === 0 ? 1 : -1;
      const out = i === 0 ? -1 : 1;
      shoulder.rotation.x = -swing * side * 0.9 * ground + air * 0.7 - slide * 0.5;
      shoulder.rotation.z = out * (0.14 + air * 0.55 + slide * 0.85);
      elbow.rotation.x = 1.25 * ground + 0.5 * air + 0.4 * slide + 0.12;
    });

    if (p.riding && !p.sliding) {
      this.hips.position.y = 0.86;
      this.hips.rotation.y = 0.55;
      this.legs.forEach(([hip, knee], i) => {
        hip.rotation.set(0.35, 0, i === 0 ? -0.22 : 0.22);
        knee.rotation.x = -0.65;
      });
      this.arms.forEach(([shoulder], i) => (shoulder.rotation.z = i === 0 ? -1.1 : 1.1));
    } else this.legs.forEach(([hip]) => (hip.rotation.z = 0));
    if (p.flying) this.torso.rotation.x = -0.55;

    this.root.rotation.x = this.crashBlend * 1.35;
    this.root.position.z = this.crashBlend * 0.35;
  }
}
