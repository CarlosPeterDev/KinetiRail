/** The run itself: state machine, simulation and scene sync. Knows nothing about the DOM UI. */
import * as THREE from 'three';
import type { AudioManager } from '../audio/AudioManager';
import type { Command } from '../controls/InputManager';
import { Effects } from '../rendering/Effects';
import { Character } from '../rendering/models/Character';
import { createCoinGeometry, ObstacleModels } from '../rendering/models/Obstacles';
import type { SceneManager } from '../rendering/SceneManager';
import type { ControlMode } from '../storage/SaveManager';
import { CoinManager } from './CoinManager';
import { hits } from './CollisionSystem';
import { laneX, TUNING, type Tuning } from './config';
import { DifficultyManager } from './DifficultyManager';
import { GameState, type Phase } from './GameState';
import { ObstacleManager, TRAIN_CAR, type Obstacle } from './ObstacleManager';
import { Player } from './Player';
import { Pool } from './Pool';
import { TrackManager } from './TrackManager';

const SPAWN_AHEAD = 140;
const MAX_COINS = 90;

export interface GameEvents {
  countdown(value: number): void;
  phase(phase: Phase): void;
}

export class Game {
  readonly state = new GameState();
  private tuning: Tuning = TUNING.manual;
  private difficulty = new DifficultyManager(this.tuning);
  private player = new Player(this.tuning);
  private obstacles = new ObstacleManager(this.difficulty);
  private coins = new CoinManager();
  private track = new TrackManager();
  private character = new Character();
  private effects = new Effects();
  private models = new ObstacleModels();
  private pools: Record<string, Pool<THREE.Group>>;
  private views = new Map<number, THREE.Group>();
  private coinMesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private countdownLeft = 0;
  private crashTime = 0;
  private time = 0;
  private menuDistance = 0;
  private stepTimer = 0;
  private wasAirborne = false;
  /** Set by body tracking while the player jogs in place. */
  jogging = false;
  reducedMotion = false;
  /** Menu / calibration screens use a calmer camera angle. */
  showcase = true;

  constructor(
    private view: SceneManager,
    private audio: AudioManager,
    private events: GameEvents,
  ) {
    this.pools = {
      barrier: new Pool(() => this.models.createBarrier()),
      gate: new Pool(() => this.models.createGate()),
      car0: new Pool(() => this.models.createCar(0)),
      car1: new Pool(() => this.models.createCar(1)),
      car2: new Pool(() => this.models.createCar(2)),
    };
    const coin = createCoinGeometry();
    this.coinMesh = new THREE.InstancedMesh(coin.geometry, coin.material, MAX_COINS);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.count = 0;
    view.scene.add(this.track.group, this.character.root, this.effects.group, this.coinMesh);
    this.track.update(0);
  }

  applyQuality(): void {
    this.effects.setDensity(this.view.tier === 'low');
  }

  private setPhase(phase: Phase): void {
    this.state.phase = phase;
    this.events.phase(phase);
  }

  start(mode: ControlMode): void {
    this.clearWorld();
    this.tuning = TUNING[mode];
    this.difficulty = new DifficultyManager(this.tuning);
    this.player.reset(this.tuning);
    this.obstacles.reset(this.difficulty);
    this.state.reset();
    this.showcase = false;
    this.jogging = false;
    this.spawn();
    this.beginCountdown();
  }

  private beginCountdown(): void {
    this.countdownLeft = 3;
    this.setPhase('countdown');
    this.events.countdown(3);
    this.audio.countdown(false);
  }

  pause(): void {
    if (this.state.phase === 'running' || this.state.phase === 'countdown') this.setPhase('paused');
  }

  resume(): void {
    if (this.state.phase === 'paused') this.beginCountdown();
  }

  quit(): void {
    this.clearWorld();
    this.state.reset();
    this.player.reset();
    this.showcase = true;
    this.setPhase('idle');
  }

  handle(command: Command): void {
    if (command === 'pause') {
      if (this.state.phase === 'paused') this.resume();
      else this.pause();
      return;
    }
    // Lane changes during the countdown keep body position and lane in step.
    const counting = this.state.phase === 'countdown';
    if (this.state.phase !== 'running' && !counting) return;
    if (command === 'left' || command === 'right') {
      if (this.player.move(command === 'left' ? -1 : 1)) this.audio.lane();
    } else if (!counting) {
      if (command === 'jump' && this.player.jump()) this.audio.jump();
      if (command === 'slide' && this.player.slide()) this.audio.slide();
    }
  }

  /** Snap to the lane the player's body is in (used when resuming a camera run). */
  alignLane(lane: number): void {
    while (this.player.lane < lane && this.player.move(1));
    while (this.player.lane > lane && this.player.move(-1));
  }

  /** Read-only view for the HUD and for automated tests. */
  snapshot() {
    return {
      phase: this.state.phase,
      lane: this.player.lane,
      airborne: this.player.airborne,
      sliding: this.player.sliding,
      distance: this.state.distance,
      coins: this.state.coins,
      score: this.state.score,
      speed: this.state.speed,
    };
  }

  private spawn(): void {
    for (const row of this.obstacles.fill(this.state.distance + SPAWN_AHEAD)) {
      for (const o of row.obstacles) this.show(o);
      this.coins.add(row.coins);
    }
  }

  private show(o: Obstacle): void {
    const holder = new THREE.Group();
    if (o.kind === 'train') {
      const cars = Math.round(o.length / TRAIN_CAR);
      for (let i = 0; i < cars; i++) {
        const car = this.pools[`car${o.variant}`].acquire();
        car.userData.pool = `car${o.variant}`;
        car.position.set(0, 0, -i * TRAIN_CAR);
        holder.add(car);
      }
    } else {
      const mesh = this.pools[o.kind].acquire();
      mesh.userData.pool = o.kind;
      mesh.position.set(0, 0, 0);
      holder.add(mesh);
    }
    holder.position.set(laneX(o.lane), 0, -(o.at - this.state.distance));
    this.views.set(o.id, holder);
    this.view.scene.add(holder);
  }

  private hide(id: number): void {
    const holder = this.views.get(id);
    if (!holder) return;
    for (const child of [...holder.children]) {
      holder.remove(child);
      this.pools[child.userData.pool as string].release(child as THREE.Group);
    }
    this.view.scene.remove(holder);
    this.views.delete(id);
  }

  private clearWorld(): void {
    [...this.views.keys()].forEach((id) => this.hide(id));
    this.coins.reset();
    this.effects.shake = this.effects.flash = 0;
    this.menuDistance = 0;
  }

  private simulate(dt: number): number {
    const s = this.state;
    s.speed = this.difficulty.speed(s.distance);
    const previous = s.distance;
    s.advance(s.speed * dt, this.jogging);
    this.player.update(dt);
    this.spawn();

    for (const o of this.obstacles.obstacles) {
      if (hits(this.player, o, previous, s.distance, this.tuning.forgiveness)) {
        this.crash();
        break;
      }
    }
    for (const c of this.coins.update(this.player, previous, s.distance)) {
      s.coins++;
      this.audio.coin();
      this.effects.burst(laneX(c.lane), c.y, -(c.at - s.distance), 0xffd34d, 8, 3);
    }
    for (const o of this.obstacles.prune(s.distance)) this.hide(o.id);

    this.stepTimer -= dt;
    if (this.stepTimer <= 0 && !this.player.airborne && !this.player.sliding) {
      this.audio.footstep();
      this.stepTimer = Math.PI / (7 + s.speed * 0.34);
    }
    if (this.wasAirborne && !this.player.airborne) this.effects.burst(this.player.x, 0.1, 0, 0x8fb8ff, 10, 2.5);
    this.wasAirborne = this.player.airborne;
    this.audio.intensity = this.difficulty.level(s.distance);
    return s.distance - previous;
  }

  private crash(): void {
    this.crashTime = 1.3;
    this.effects.shake = this.reducedMotion ? 0 : 0.7;
    this.effects.flash = this.reducedMotion ? 0.3 : 0.8;
    this.effects.burst(this.player.x, 1.1, -0.4, 0xff5577, 45, 7);
    this.audio.crash();
    navigator.vibrate?.(180);
    this.setPhase('crashing');
  }

  update(dt: number): void {
    this.time += dt;
    const s = this.state;
    let travel = 0;

    if (s.phase === 'countdown') {
      const before = Math.ceil(this.countdownLeft);
      this.countdownLeft -= dt;
      const now = Math.ceil(this.countdownLeft);
      this.player.update(dt);
      if (now !== before) {
        this.events.countdown(now);
        this.audio.countdown(now === 0);
        if (now <= 0) this.setPhase('running');
      }
    } else if (s.phase === 'running') {
      travel = this.simulate(dt);
    } else if (s.phase === 'crashing') {
      this.crashTime -= dt;
      if (this.crashTime <= 0) {
        this.audio.gameOver();
        this.setPhase('over');
      }
    } else if (s.phase === 'idle') {
      travel = 6 * dt; // attract mode behind the menus
      this.menuDistance += travel;
    }
    this.sync(dt, travel);
  }

  private sync(dt: number, travel: number): void {
    const s = this.state;
    const distance = s.phase === 'idle' ? this.menuDistance : s.distance;
    const frozen = s.phase === 'paused';
    this.track.update(distance);

    for (const o of this.obstacles.obstacles) {
      const view = this.views.get(o.id);
      if (view) view.position.z = -(ObstacleManager.position(o, s.distance) - s.distance);
    }
    let n = 0;
    for (const c of this.coins.coins) {
      const z = -(c.at - s.distance);
      if (c.taken || z < -95 || n >= MAX_COINS) continue;
      this.dummy.position.set(laneX(c.lane), c.y + Math.sin(this.time * 4 + c.at) * 0.07, z);
      this.dummy.rotation.y = this.time * 3.2 + c.at * 0.5;
      this.dummy.updateMatrix();
      this.coinMesh.setMatrixAt(n++, this.dummy.matrix);
    }
    this.coinMesh.count = n;
    this.coinMesh.instanceMatrix.needsUpdate = true;

    const blink = Math.floor(this.time * 3) % 2;
    this.models.lamps.forEach((m, i) => (m.emissiveIntensity = i === blink ? 3.4 : 0.6));

    const running = s.phase === 'running' || s.phase === 'idle';
    this.character.root.position.x = this.player.x;
    this.character.root.position.y = this.player.y;
    if (!frozen) {
      this.character.update({
        time: this.time,
        dt,
        speed: s.phase === 'idle' ? 6 : s.speed,
        running,
        airborne: this.player.airborne,
        sliding: this.player.sliding,
        lean: Math.max(-1, Math.min(1, (laneX(this.player.lane) - this.player.x) / 1.6)),
        crashed: s.phase === 'crashing' || s.phase === 'over',
      });
      this.effects.update(dt, travel);
    }
    this.moveCamera(dt);
    const speedy = s.phase === 'running' && !this.reducedMotion ? Math.max(0, (s.speed - 10) / 17) : 0;
    this.view.setEffects(speedy * 0.05, this.effects.flash);
  }

  private moveCamera(dt: number): void {
    const cam = this.view.camera;
    const k = Math.min(1, dt * 6);
    const sway = this.showcase ? Math.sin(this.time * 0.25) * 1.2 : 0;
    const tx = this.showcase ? 1.7 + sway : this.player.x * 0.68;
    const ty = this.showcase ? 2.5 : 3.9 + this.player.y * 0.35;
    const tz = this.showcase ? 4.6 : 5.6;
    cam.position.x += (tx - cam.position.x) * k;
    cam.position.y += (ty - cam.position.y) * k;
    cam.position.z += (tz - cam.position.z) * k;
    const shake = this.effects.shake ** 2;
    cam.position.x += (Math.random() - 0.5) * shake * 0.6;
    cam.position.y += (Math.random() - 0.5) * shake * 0.6;
    cam.lookAt(this.showcase ? 0 : this.player.x * 0.45, this.showcase ? 1.3 : 1.2, this.showcase ? -5 : -6);
  }
}
