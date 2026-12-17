/** Renderer, camera, post-processing and adaptive resolution. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Quality } from '../storage/SaveManager';
import { Lighting } from './Lighting';
import { SpeedBlurShader } from './SpeedBlurShader';

export type Tier = 'low' | 'medium' | 'high';

export function detectTier(quality: Quality): Tier {
  if (quality !== 'auto') return quality;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  const touch = matchMedia('(pointer: coarse)').matches;
  if (cores <= 4 || memory <= 3) return 'low';
  return touch ? 'medium' : 'high';
}

export class SceneManager {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 190);
  readonly renderer: THREE.WebGLRenderer;
  readonly lighting: Lighting;
  private composer: EffectComposer | null = null;
  private blur: ShaderPass | null = null;
  private bloom: UnrealBloomPass | null = null;
  private scale = 1;
  private frames = 0;
  private slow = 0;
  private elapsed = 0;
  private windows = 0;
  tier: Tier = 'medium';
  fps = 60;
  /** Field of view before any speed effect. */
  baseFov = 62;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(0x0b0d1d);
    this.scene.fog = new THREE.Fog(0x0b0d1d, 35, 150);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    pmrem.dispose();
    this.lighting = new Lighting(this.scene);
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', this.resize);
  }

  applyQuality(quality: Quality): void {
    this.tier = detectTier(quality);
    this.scale = 1;
    this.windows = 0;
    this.renderer.shadowMap.enabled = this.tier !== 'low';
    this.lighting.sun.castShadow = this.tier !== 'low';
    const size = this.tier === 'high' ? 2048 : 1024;
    this.lighting.sun.shadow.mapSize.set(size, size);
    this.lighting.sun.shadow.map?.dispose();
    this.lighting.sun.shadow.map = null;
    this.disposeComposer();
    if (this.tier !== 'low') {
      const target = new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        samples: this.tier === 'high' ? 4 : 0,
      });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.28, 0.35, 1.9);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.blur = new ShaderPass(SpeedBlurShader);
      this.composer.addPass(this.blur);
    }
    this.resize();
  }

  private disposeComposer(): void {
    this.composer?.passes.forEach((p) => p.dispose());
    this.composer?.dispose();
    this.composer = this.blur = this.bloom = null;
  }

  resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cap = this.tier === 'high' ? 2 : this.tier === 'medium' ? 1.6 : 1.25;
    const ratio = Math.min(window.devicePixelRatio || 1, cap) * this.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    // Keep all three lanes visible on tall phone screens.
    this.baseFov = w / h < 0.8 ? 76 : w / h < 1.2 ? 68 : 60;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  };

  setEffects(blurStrength: number, flash: number): void {
    if (!this.blur) return;
    this.blur.uniforms.strength.value = blurStrength;
    this.blur.uniforms.flash.value = flash;
  }

  render(dt: number): void {
    this.adapt(dt);
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  /** Dynamic resolution: trade pixels for frame rate, and give them back when there's room. */
  private adapt(dt: number): void {
    this.frames++;
    this.elapsed += dt;
    if (this.elapsed < 2) return;
    this.fps = this.frames / this.elapsed;
    this.frames = 0;
    this.elapsed = 0;
    if (++this.windows < 2) return; // ignore shader warm-up
    const before = this.scale;
    if (this.fps < 42) {
      this.scale = Math.max(0.55, this.scale - 0.15);
      // Still slow at the floor: drop bloom, the most expensive effect.
      if (before === 0.55 && ++this.slow >= 2 && this.bloom) this.bloom.enabled = false;
    } else if (this.fps > 56) {
      this.scale = Math.min(1, this.scale + 0.05);
    }
    if (before !== this.scale) this.resize();
  }
}
