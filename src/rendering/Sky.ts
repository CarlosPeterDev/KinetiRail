/** Gradient sky with sun, drifting clouds and a distant skyline. */
import * as THREE from 'three';
import type { SegmentTheme } from './models/Environment';

/** `horizon` doubles as the fog colour, so the world melts into the sky. */
export const SKY_LOOKS: Record<SegmentTheme, { top: number; horizon: number; open: number; sun: number; light: number }> = {
  city: { top: 0x2f6fd8, horizon: 0xf6b896, open: 1, sun: 0xffd9a8, light: 2.7 },
  station: { top: 0x070a1c, horizon: 0x0b0d1d, open: 0, sun: 0xfff1dd, light: 2.1 },
  tunnel: { top: 0x05060e, horizon: 0x070812, open: 0, sun: 0xdfe8ff, light: 1.9 },
};

function skylineTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  let seed = 11;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const [color, low, high] of [['#a9789f', 70, 210], ['#6e5688', 30, 130]] as const) {
    for (let x = 0; x < c.width; ) {
      const w = 26 + rand() * 54;
      const h = low + rand() * (high - low);
      g.fillStyle = color;
      g.fillRect(x, c.height - h, w, h);
      if (rand() < 0.3) g.fillRect(x + w / 2 - 2, c.height - h - 22, 4, 22);
      g.fillStyle = 'rgba(255,226,170,0.55)';
      for (let y = c.height - h + 8; y < c.height - 8; y += 14) {
        for (let wx = x + 5; wx < x + w - 6; wx += 11) if (rand() < 0.28) g.fillRect(wx, y, 4, 6);
      }
      x += w + rand() * 8;
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Sky {
  readonly group = new THREE.Group();
  private uniforms = {
    top: { value: new THREE.Color(SKY_LOOKS.city.top) },
    horizon: { value: new THREE.Color(SKY_LOOKS.city.horizon) },
    open: { value: 1 },
    time: { value: 0 },
  };
  private skyline: THREE.MeshBasicMaterial;
  private color = new THREE.Color();

  constructor() {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(175, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: this.uniforms,
        vertexShader: `varying vec3 dir;
          void main() {
            dir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform float open; uniform float time;
          varying vec3 dir;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
          }
          void main() {
            float h = clamp(dir.y, 0.0, 1.0);
            vec3 c = mix(horizon, top, pow(h, 0.55));
            vec2 p = dir.xz / (dir.y + 0.18) * 2.2 + vec2(time * 0.02, 0.0);
            float cloud = noise(p) * 0.6 + noise(p * 2.7) * 0.3 + noise(p * 6.1) * 0.1;
            cloud = smoothstep(0.52, 0.8, cloud) * smoothstep(0.02, 0.2, h) * open;
            c = mix(c, vec3(1.0, 0.93, 0.9), cloud * 0.85);
            float s = max(dot(dir, normalize(vec3(-0.42, 0.2, -1.0))), 0.0);
            c += vec3(1.0, 0.72, 0.4) * (pow(s, 900.0) * 1.5 + pow(s, 18.0) * 0.35) * open;
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    dome.renderOrder = -2;
    this.skyline = new THREE.MeshBasicMaterial({ map: skylineTexture(), transparent: true, fog: false, depthWrite: false });
    const city = new THREE.Mesh(new THREE.PlaneGeometry(260, 46), this.skyline);
    city.position.set(0, 14, -168);
    city.renderOrder = -1;
    dome.frustumCulled = city.frustumCulled = false;
    this.group.add(dome, city);
  }

  /** Blend towards the look of the area the player is in. */
  update(theme: SegmentTheme, dt: number, fog: THREE.Color): void {
    const look = SKY_LOOKS[theme];
    const k = Math.min(1, dt * 2.5);
    this.uniforms.time.value += dt;
    this.uniforms.top.value.lerp(this.color.set(look.top), k);
    this.uniforms.horizon.value.lerp(this.color.set(look.horizon), k);
    this.uniforms.open.value += (look.open - this.uniforms.open.value) * k;
    this.skyline.opacity = this.uniforms.open.value;
    fog.copy(this.uniforms.horizon.value);
  }
}
