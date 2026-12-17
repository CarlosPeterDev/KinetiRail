/** Cheap extras that work on every quality tier: contact shadow and speed streaks. */
import * as THREE from 'three';

function softDot(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.55, 'rgba(255,255,255,0.45)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export const glowTexture = (() => {
  let t: THREE.Texture | null = null;
  return () => (t ??= softDot());
})();

export class BlobShadow {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x000000, transparent: true, depthWrite: false, opacity: 0.55 }),
    );
    this.mesh.rotation.x = -Math.PI / 2;
  }

  /** Stays on the ground under the runner and fades with height. */
  update(x: number, ground: number, height: number): void {
    const up = Math.max(0, height - ground);
    this.mesh.position.set(x, ground + 0.03, 0);
    this.mesh.scale.setScalar(1 - Math.min(0.5, up * 0.14));
    this.mesh.material.opacity = 0.55 * Math.max(0.15, 1 - up * 0.28);
  }
}

const STREAKS = 46;

export class SpeedLines {
  readonly lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private points = new Float32Array(STREAKS * 6);
  private z = new Float32Array(STREAKS);

  constructor() {
    for (let i = 0; i < STREAKS; i++) {
      // Around the edges of the view, never over the lanes.
      const side = i % 2 ? 1 : -1;
      const x = side * (3.4 + Math.random() * 3.6);
      const y = 0.4 + Math.random() * 5;
      this.points.set([x, y, 0, x, y, 0], i * 6);
      this.z[i] = -Math.random() * 40;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.points, 3));
    this.lines = new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.lines.frustumCulled = false;
  }

  update(dt: number, speed: number, strength: number): void {
    this.lines.visible = strength > 0.02;
    if (!this.lines.visible) return;
    this.lines.material.opacity = Math.min(0.55, strength * 0.6);
    const length = 0.6 + speed * 0.07;
    for (let i = 0; i < STREAKS; i++) {
      this.z[i] += speed * dt * 1.8;
      if (this.z[i] > 4) this.z[i] -= 44;
      this.points[i * 6 + 2] = this.z[i];
      this.points[i * 6 + 5] = this.z[i] - length;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
