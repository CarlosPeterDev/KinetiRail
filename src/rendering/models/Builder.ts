/** Collects static geometry per material and merges it, to keep draw calls low. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

type V3 = [number, number, number];

export class Builder {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(geometry: THREE.BufferGeometry, material: THREE.Material, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...pos),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    let list = this.parts.get(material);
    if (!list) this.parts.set(material, (list = []));
    list.push(g);
    geometry.dispose();
    return this;
  }

  box(w: number, h: number, d: number, mat: THREE.Material, pos: V3, rot?: V3): this {
    return this.add(new THREE.BoxGeometry(w, h, d), mat, pos, rot);
  }

  round(w: number, h: number, d: number, r: number, mat: THREE.Material, pos: V3, rot?: V3): this {
    return this.add(new RoundedBoxGeometry(w, h, d, 2, r), mat, pos, rot);
  }

  cyl(rt: number, rb: number, h: number, mat: THREE.Material, pos: V3, rot?: V3, seg = 14): this {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, pos, rot);
  }

  build(shadows: { cast?: boolean; receive?: boolean } = {}): THREE.Group {
    const group = new THREE.Group();
    for (const [material, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = !!shadows.cast;
      mesh.receiveShadow = !!shadows.receive;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

export const std = (color: number, roughness = 0.7, metalness = 0.05, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

export const glowMat = (color: number, intensity = 2) =>
  new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity });
