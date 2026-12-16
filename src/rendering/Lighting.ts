import * as THREE from 'three';

export class Lighting {
  readonly sun = new THREE.DirectionalLight(0xfff1dd, 2.1);
  readonly fill = new THREE.PointLight(0x39d8ff, 22, 18, 1.6);
  readonly rim = new THREE.PointLight(0xff4d9d, 30, 26, 1.6);

  constructor(scene: THREE.Scene) {
    scene.add(new THREE.HemisphereLight(0xc3d4ff, 0x3a2b45, 1.55));
    this.sun.position.set(3.5, 9, 4);
    this.sun.target.position.set(0, 0, -6);
    const s = this.sun.shadow;
    s.mapSize.set(1024, 1024);
    s.camera.left = -8;
    s.camera.right = 8;
    s.camera.top = 14;
    s.camera.bottom = -10;
    s.camera.near = 1;
    s.camera.far = 30;
    s.bias = -0.0006;
    s.normalBias = 0.03;
    this.fill.position.set(-3.5, 3.5, 1.5);
    this.rim.position.set(4, 4, -10);
    scene.add(this.sun, this.sun.target, this.fill, this.rim);
  }
}
