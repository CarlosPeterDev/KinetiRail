import * as THREE from 'three';
import { BARRIER_HEIGHT, GATE_CLEARANCE } from '../../game/CollisionSystem';
import { TRAIN_CAR } from '../../game/ObstacleManager';
import { glowTexture } from '../Polish';
import * as Tex from '../Textures';
import { Builder, glowMat, std } from './Builder';

/** Shared geometry/material prototypes; instances are cheap clones. */
export class ObstacleModels {
  private metal = std(0x585d72, 0.35, 0.8);
  private dark = std(0x171a26, 0.6, 0.4);
  private hazard = new THREE.MeshStandardMaterial({ map: Tex.hazard(), roughness: 0.55 });
  private red = glowMat(0xff3355, 3);
  private amber = glowMat(0xffa81f, 3);
  private white = glowMat(0xfff2c4, 3.5);
  /** Blinking warning lamps, animated by the game. */
  readonly lamps = [this.red, this.amber];

  private barrier = this.makeBarrier();
  private gate = this.makeGate();
  private cars: THREE.Group[] = [
    this.makeCar(0xd9dde8, '#d9dde8', '#ff4d6d'),
    this.makeCar(0x2f6fd6, '#2f6fd6', '#ffd23f'),
    this.makeCar(0x6c3fc5, '#6c3fc5', '#39f5ff'),
  ];

  private makeBarrier(): THREE.Group {
    const b = new Builder();
    const h = BARRIER_HEIGHT;
    for (const s of [-0.88, 0.88]) {
      b.box(0.14, h, 0.14, this.metal, [s, h / 2, -0.2]);
      b.box(0.3, 0.08, 0.6, this.dark, [s, 0.04, -0.2]);
      b.add(new THREE.SphereGeometry(0.09, 12, 8), this.amber, [s, h + 0.08, -0.2]);
    }
    b.round(1.9, 0.34, 0.14, 0.04, this.hazard, [0, h - 0.19, -0.2]);
    b.round(1.9, 0.16, 0.1, 0.03, this.hazard, [0, h - 0.6, -0.2]);
    return b.build({ cast: true });
  }

  private makeGate(): THREE.Group {
    const b = new Builder();
    for (const s of [-1.06, 1.06]) {
      b.box(0.16, 2.9, 0.18, this.metal, [s, 1.45, -0.2]);
      b.box(0.34, 0.1, 0.5, this.dark, [s, 0.05, -0.2]);
    }
    const low = GATE_CLEARANCE;
    b.round(2.1, 0.62, 0.22, 0.06, this.hazard, [0, low + 0.31, -0.2]);
    b.round(2.1, 0.9, 0.14, 0.05, this.dark, [0, low + 1.1, -0.2]);
    for (let i = -2; i <= 2; i++) b.box(0.22, 0.1, 0.05, this.red, [i * 0.4, low + 1.15, -0.1]);
    b.box(2.1, 0.06, 0.06, this.red, [0, low + 0.01, -0.08]);
    return b.build({ cast: true });
  }

  /** One car spanning z from 0 (front) to -TRAIN_CAR. */
  private makeCar(color: number, body: string, stripe: string): THREE.Group {
    const L = TRAIN_CAR - 0.35;
    const mid = -TRAIN_CAR / 2;
    const side = Tex.trainSide(body, stripe);
    const sideMat = new THREE.MeshStandardMaterial({
      map: side.map,
      emissiveMap: side.glow,
      emissive: 0xffe2a8,
      emissiveIntensity: 1.3,
      roughness: 0.38,
      metalness: 0.35,
    });
    const paint = std(color, 0.35, 0.45);
    const roof = std(0x3b4055, 0.6, 0.5);
    const glass = std(0x0a1022, 0.08, 0.9);
    const b = new Builder();

    b.round(1.96, 2.45, L, 0.24, paint, [0, 1.72, mid]);
    for (const s of [-1, 1]) {
      b.add(new THREE.PlaneGeometry(L - 0.3, 2.0), sideMat, [s * 0.985, 1.72, mid], [0, (s * Math.PI) / 2, 0]);
    }
    b.round(1.6, 0.26, L - 0.5, 0.12, roof, [0, 3.04, mid]);
    for (let z = -2; z > -L + 1; z -= 3) b.round(1.0, 0.18, 1.3, 0.06, roof, [0, 3.22, z]);
    b.box(1.7, 0.4, L - 0.6, this.dark, [0, 0.45, mid]);
    for (const z of [-1.5, -2.5, -L + 2.3, -L + 1.3]) {
      for (const s of [-0.78, 0.78]) {
        b.cyl(0.3, 0.3, 0.16, this.metal, [s, 0.3, z], [0, 0, Math.PI / 2], 18);
      }
    }
    // Cab face.
    b.round(1.66, 0.95, 0.12, 0.05, glass, [0, 2.3, -0.02]);
    b.box(1.8, 0.18, 0.08, std(new THREE.Color(stripe).getHex(), 0.4, 0.2), [0, 1.45, 0.03]);
    b.box(0.9, 0.22, 0.05, this.amber, [0, 2.9, 0.0]);
    for (const s of [-0.62, 0.62]) {
      b.cyl(0.13, 0.13, 0.08, this.white, [s, 1.05, 0.03], [Math.PI / 2, 0, 0], 18);
      b.cyl(0.06, 0.06, 0.08, this.red, [s * 1.3, 1.05, 0.03], [Math.PI / 2, 0, 0], 10);
    }
    b.round(1.8, 0.22, 0.34, 0.06, this.hazard, [0, 0.62, -0.05]);
    const car = b.build({ cast: true, receive: true });
    // Headlight halos, so oncoming trains read from far away.
    const halo = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffe9b0, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75 });
    for (const x of [-0.62, 0.62]) {
      const sprite = new THREE.Sprite(halo);
      sprite.scale.setScalar(0.85);
      sprite.position.set(x, 1.05, 0.2);
      car.add(sprite);
    }
    return car;
  }

  createBarrier(): THREE.Group {
    return this.barrier.clone();
  }

  createGate(): THREE.Group {
    return this.gate.clone();
  }

  createCar(variant: number): THREE.Group {
    return this.cars[variant % this.cars.length].clone();
  }
}

export function createCoinGeometry(): { geometry: THREE.BufferGeometry; material: THREE.Material } {
  const b = new Builder();
  const gold = std(0xffc733, 0.22, 0.95, { emissive: 0xb06a00, emissiveIntensity: 0.75 });
  b.add(new THREE.TorusGeometry(0.3, 0.075, 10, 28), gold);
  b.add(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 28), gold, [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (const z of [-0.045, 0.045]) {
    b.add(new THREE.BoxGeometry(0.07, 0.3, 0.03), gold, [-0.07, 0, z]);
    b.add(new THREE.BoxGeometry(0.07, 0.3, 0.03), gold, [0.07, 0, z]);
    b.add(new THREE.BoxGeometry(0.22, 0.06, 0.03), gold, [0, 0, z]);
  }
  const mesh = b.build().children[0] as THREE.Mesh;
  return { geometry: mesh.geometry, material: gold };
}
