import * as THREE from 'three';
import { glowSprite } from './Textures';

const MAX_SPARKS = 160;

/** Floating dust plus a pooled burst system for coins, landings and crashes. */
export class Effects {
  readonly group = new THREE.Group();
  private dust: THREE.Points;
  private dustCount = 320;
  private sparks: THREE.Points;
  private vel = new Float32Array(MAX_SPARKS * 3);
  private life = new Float32Array(MAX_SPARKS);
  private next = 0;
  shake = 0;
  flash = 0;

  constructor() {
    const sprite = glowSprite();
    const dustPos = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      dustPos.set([(Math.random() - 0.5) * 11, Math.random() * 6, -Math.random() * 45 + 6], i * 3);
    }
    const dustGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ map: sprite, size: 0.07, color: 0x9fdcff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
    );

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 3).fill(-100), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3));
    this.sparks = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ map: sprite, size: 0.24, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.dust.frustumCulled = this.sparks.frustumCulled = false;
    this.group.add(this.dust, this.sparks);
  }

  setDensity(low: boolean): void {
    this.dust.geometry.setDrawRange(0, low ? 90 : this.dustCount);
  }

  burst(x: number, y: number, z: number, color: number, count: number, power = 4): void {
    const pos = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.sparks.geometry.getAttribute('color') as THREE.BufferAttribute;
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % MAX_SPARKS;
      pos.setXYZ(k, x, y, z);
      col.setXYZ(k, c.r, c.g, c.b);
      this.vel.set([(Math.random() - 0.5) * power, Math.random() * power, (Math.random() - 0.5) * power], k * 3);
      this.life[k] = 0.35 + Math.random() * 0.35;
    }
    col.needsUpdate = true;
  }

  update(dt: number, travel: number): void {
    const dust = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < dust.count; i++) {
      let z = dust.getZ(i) + travel + dt * 0.4;
      if (z > 8) z -= 50;
      dust.setZ(i, z);
    }
    dust.needsUpdate = true;

    const pos = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < MAX_SPARKS; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 9 * dt;
      if (this.life[i] <= 0) pos.setY(i, -100);
      else pos.setXYZ(i, pos.getX(i) + this.vel[i * 3] * dt, pos.getY(i) + this.vel[i * 3 + 1] * dt, pos.getZ(i) + this.vel[i * 3 + 2] * dt);
    }
    pos.needsUpdate = true;
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.flash = Math.max(0, this.flash - dt * 1.6);
  }
}
