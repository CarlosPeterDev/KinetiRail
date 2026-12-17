/** A small turntable in the shop to try outfits, trails and boards before buying. */
import * as THREE from 'three';
import { Effects } from './Effects';
import { Character } from './models/Character';
import { ExtraModels } from './models/Extras';

export interface Look {
  outfit: { jacket: number; pants: number; accent: number };
  trail: { colors: readonly number[] };
  deck: { id: string; deck: number; stripe: number; ring: number };
}

export class WardrobePreview {
  readonly canvas = document.createElement('canvas');
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 4 / 3, 0.1, 40);
  private character = new Character();
  private effects = new Effects();
  private extras = new ExtraModels();
  private board: THREE.Group | null = null;
  private stage = new THREE.Group();
  private look: Look | null = null;
  private riding = false;
  private frame = 0;
  private last = 0;
  private time = 0;
  private spark = 0;

  constructor() {
    this.canvas.className = 'wardrobe';
    this.canvas.setAttribute('aria-label', 'Preview of the selected item');
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    } catch {
      this.canvas.hidden = true; // no second WebGL context: the shop still works
      return;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(360, 270, false);
    const sun = new THREE.DirectionalLight(0xfff1dd, 2.6);
    sun.position.set(2, 5, 4);
    const rim = new THREE.DirectionalLight(0x6fd8ff, 1.6);
    rim.position.set(-4, 2, -3);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40), new THREE.MeshStandardMaterial({ color: 0x2a3060, roughness: 0.6 }));
    floor.rotation.x = -Math.PI / 2;
    this.stage.add(this.character.root);
    this.scene.add(new THREE.HemisphereLight(0xc3d4ff, 0x3a2b45, 1.8), sun, rim, floor, this.stage, this.effects.group);
    this.camera.position.set(0, 1.7, 4.3);
    this.camera.lookAt(0, 0.95, 0);
    this.frame = requestAnimationFrame(this.tick);
  }

  show(look: Look, riding: boolean): void {
    this.character.setOutfit(look.outfit.jacket, look.outfit.pants, look.outfit.accent);
    if (this.board && this.look?.deck.id !== look.deck.id) {
      this.stage.remove(this.board);
      this.board = null;
    }
    this.board ??= this.extras.createBoard(look.deck);
    this.board.position.y = 0.22;
    this.board.visible = this.riding = riding;
    this.stage.add(this.board);
    this.character.root.position.y = riding ? 0.3 : 0;
    this.look = look;
  }

  private tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    this.time += dt;
    this.stage.rotation.y = this.time * 0.9;
    this.character.update({
      time: this.time, dt, speed: 7, running: true, airborne: false, sliding: false,
      lean: 0, crashed: false, riding: this.riding, flying: false, springs: false,
    });
    const colors = this.look?.trail.colors ?? [];
    this.spark -= dt;
    if (colors.length && this.spark <= 0) {
      this.spark = 0.07;
      const color = colors[Math.floor(this.time * 10) % colors.length];
      this.effects.burst(Math.sin(this.stage.rotation.y) * 0.5, 0.25, Math.cos(this.stage.rotation.y) * 0.5, color, 2, 1);
    }
    this.effects.update(dt, 0);
    this.renderer!.render(this.scene, this.camera);
  };

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer = null;
  }
}
