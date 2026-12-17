/** The run itself: state machine, simulation and scene sync. Knows nothing about the DOM UI. */
import * as THREE from 'three';
import type { AudioManager } from '../audio/AudioManager';
import type { Command } from '../controls/InputManager';
import { Effects } from '../rendering/Effects';
import { BlobShadow, SpeedLines } from '../rendering/Polish';
import { Sky, SKY_LOOKS } from '../rendering/Sky';
import { Character } from '../rendering/models/Character';
import { ExtraModels } from '../rendering/models/Extras';
import { createCoinGeometry, ObstacleModels } from '../rendering/models/Obstacles';
import type { SceneManager } from '../rendering/SceneManager';
import type { ControlMode } from '../storage/SaveManager';
import { CoinManager } from './CoinManager';
import { groundAt, hits, isSideHit } from './CollisionSystem';
import { FLY_HEIGHT, laneX, RAMP_LENGTH, ROOF_HEIGHT, TUNING, type Tuning } from './config';
import { DifficultyManager } from './DifficultyManager';
import { GameState, type Phase } from './GameState';
import { ObstacleManager, TRAIN_CAR, type CoinSpot, type Obstacle, type PickupSpot } from './ObstacleManager';
import { Player } from './Player';
import { Pool } from './Pool';
import { POWER_INFO, PowerUps, type PickupKind, type TimedKind } from './PowerUps';
import { Progress, REVIVE_PRICE, type Stat } from './Progress';
import { TrackManager } from './TrackManager';

const SPAWN_AHEAD = 140;
const MAX_COINS = 120;
/** A second stumble while the warden is this close ends the run. */
const WARDEN_SECONDS = 7;
/** Time to leap or steer away before a side contact counts as a bump. */
const BUMP_DELAY = 0.14;
const REVIVE_SECONDS = 7;

export interface GameEvents {
  countdown(value: number): void;
  phase(phase: Phase): void;
  toast(text: string): void;
}

export class Game {
  readonly state = new GameState();
  readonly powers = new PowerUps();
  private tuning: Tuning = TUNING.manual;
  private difficulty = new DifficultyManager(this.tuning);
  private player = new Player(this.tuning);
  private obstacles = new ObstacleManager(this.difficulty);
  private coins = new CoinManager();
  private track = new TrackManager();
  private character = new Character();
  private effects = new Effects();
  private models = new ObstacleModels();
  private extras = new ExtraModels();
  private board!: THREE.Group;
  private deckId = '';
  private drone: THREE.Group;
  private pickups: (PickupSpot & { mesh: THREE.Group })[] = [];
  private pools: Record<string, Pool<THREE.Group>>;
  private views = new Map<number, THREE.Group>();
  private coinMesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private sky = new Sky();
  private shadow = new BlobShadow();
  private streaks = new SpeedLines();
  private sunColor = new THREE.Color();
  private countdownLeft = 0;
  private crashTime = 0;
  private time = 0;
  private menuDistance = 0;
  private stepTimer = 0;
  private wasAirborne = false;
  private grace = 0;
  private warden = 0;
  private bumpTime = 0;
  private previousLane = 1;
  private revived = false;
  private reviveLeft = 0;
  private roofMetres = 0;
  private distanceMetres = 0;
  private scored = 0;
  private trailTimer = 0;
  /** Set by body tracking while the player jogs in place. */
  jogging = false;
  /** Body option: the runner only moves while the player jogs. */
  runWithBody = false;
  private pace = 1;
  private bodyRun = false;
  reducedMotion = false;
  /** Menu / calibration screens use a calmer camera angle. */
  showcase = true;

  constructor(
    private view: SceneManager,
    private audio: AudioManager,
    private events: GameEvents,
    private progress: Progress,
  ) {
    this.pools = {
      barrier: new Pool(() => this.models.createBarrier()),
      gate: new Pool(() => this.models.createGate()),
      car0: new Pool(() => this.models.createCar(0)),
      car1: new Pool(() => this.models.createCar(1)),
      car2: new Pool(() => this.models.createCar(2)),
      ramp: new Pool(() => this.extras.createRamp()),
    };
    const coin = createCoinGeometry();
    this.coinMesh = new THREE.InstancedMesh(coin.geometry, coin.material, MAX_COINS);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.count = 0;
    this.drone = this.extras.createDrone();
    this.applyOutfit();
    this.drone.visible = false;
    view.scene.add(this.sky.group, this.shadow.mesh, this.streaks.lines);
    view.scene.add(this.track.group, this.character.root, this.effects.group, this.coinMesh, this.board, this.drone);
    this.track.update(0);
  }

  applyQuality(): void {
    this.effects.setDensity(this.view.tier === 'low');
  }

  /** Dress the runner and board with what is equipped in the shop. */
  applyOutfit(): void {
    const o = this.progress.outfit;
    this.character.setOutfit(o.jacket, o.pants, o.accent);
    if (this.deckId === this.progress.deck.id) return;
    this.deckId = this.progress.deck.id;
    const old = this.board;
    this.board = this.extras.createBoard(this.progress.deck);
    this.board.visible = false;
    if (old) {
      this.view.scene.remove(old);
      this.view.scene.add(this.board);
    }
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
    this.state.multiplier = Math.round(this.progress.multiplier * this.progress.lineBonus * 100) / 100;
    for (const kind of this.progress.startRun()) this.activate(kind);
    this.showcase = false;
    this.jogging = false;
    this.bodyRun = mode === 'camera' && this.runWithBody;
    this.pace = this.bodyRun ? 0 : 1;
    this.revived = false;
    this.warden = 2.5; // the warden gives chase at the start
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

  /** Spend coins to carry on from the crash. */
  revive(): boolean {
    if (this.state.phase !== 'revive') return false;
    const fromRun = Math.min(this.state.coins, REVIVE_PRICE);
    if (this.progress.data.bank < REVIVE_PRICE - fromRun) return false;
    this.progress.spend(REVIVE_PRICE - fromRun);
    this.state.coins -= fromRun;
    this.revived = true;
    this.warden = 0;
    this.grace = 2;
    this.removeObstacles(this.state.distance - 5, this.state.distance + 45);
    this.player.y = 0;
    this.beginCountdown();
    return true;
  }

  get canRevive(): boolean {
    return !this.revived && this.progress.data.bank + this.state.coins >= REVIVE_PRICE;
  }

  get reviveSecondsLeft(): number {
    return Math.max(0, Math.ceil(this.reviveLeft));
  }

  giveUp(): void {
    if (this.state.phase === 'revive') this.finish();
  }

  private finish(): void {
    this.progress.data.bank += this.state.coins;
    this.progress.save();
    this.audio.gameOver();
    this.setPhase('over');
  }

  quit(): void {
    const s = this.state;
    // Leaving mid-run still keeps the coins picked up.
    if (s.phase !== 'idle' && s.phase !== 'over') {
      this.progress.data.bank += s.coins;
      this.progress.save();
    }
    this.clearWorld();
    s.reset();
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
      const lane = this.player.lane;
      const wasLeaping = this.player.leaping;
      if (this.player.move(command === 'left' ? -1 : 1)) {
        if (this.player.leaping && !wasLeaping) {
          this.count('leaps');
          this.audio.jump();
        } else this.previousLane = lane;
        this.audio.lane();
      }
    } else if (!counting) {
      if (command === 'jump' && this.player.jump()) {
        this.audio.jump();
        this.count('jumps');
      }
      if (command === 'slide' && this.player.slide()) {
        this.audio.slide();
        this.count('slides');
      }
      if (command === 'board') this.useBoard();
    }
  }

  private activate(kind: Exclude<PickupKind, 'box' | 'board'>): void {
    this.powers.activate(kind, this.progress.data.upgrades[kind] * 2);
    this.events.toast(POWER_INFO[kind].name);
    if (kind === 'jetpack') this.skyCoins();
  }

  private useBoard(): void {
    const data = this.progress.data;
    if (this.powers.has('board') || this.powers.has('jetpack') || data.boards < 1) return;
    data.boards--;
    this.progress.save();
    this.powers.activate('board');
    this.count('boards');
    this.audio.powerUp();
    this.events.toast('Glide Board: one free crash');
  }

  private count(stat: Stat, amount = 1): void {
    for (const done of this.progress.track(stat, amount)) {
      this.events.toast(`Mission done! +${done.reward} coins`);
      this.audio.powerUp();
    }
  }

  /** Snap to the lane the player's body is in (used when resuming a camera run). */
  alignLane(lane: number): void {
    this.player.bounce(Math.min(2, Math.max(0, lane)));
  }

  /** Read-only view for the HUD and for automated tests. */
  snapshot() {
    return {
      phase: this.state.phase,
      lane: this.player.lane,
      height: this.player.y,
      airborne: this.player.airborne,
      sliding: this.player.sliding,
      leaping: this.player.leaping,
      distance: this.state.distance,
      coins: this.state.coins,
      score: this.state.score,
      multiplier: this.state.multiplier,
      speed: this.state.speed,
      bodyRun: this.bodyRun,
      boards: this.progress.data.boards,
      powers: this.powers.list(),
    };
  }

  private spawn(): void {
    for (const row of this.obstacles.fill(this.state.distance + SPAWN_AHEAD)) {
      for (const o of row.obstacles) this.show(o);
      this.coins.add(row.coins);
      if (row.pickup) {
        const mesh = this.extras.createPickup(row.pickup.kind);
        this.view.scene.add(mesh);
        this.pickups.push({ ...row.pickup, mesh });
      }
    }
  }

  private show(o: Obstacle): void {
    const holder = new THREE.Group();
    const add = (key: string, z: number) => {
      const mesh = this.pools[key].acquire();
      mesh.userData.pool = key;
      mesh.position.set(0, 0, z);
      holder.add(mesh);
    };
    if (o.kind === 'train') {
      const cars = Math.round(o.length / TRAIN_CAR);
      for (let i = 0; i < cars; i++) add(`car${o.variant}`, -i * TRAIN_CAR);
      if (o.ramp) add('ramp', 0);
    } else add(o.kind, 0);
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

  private removeObstacles(from: number, to: number): void {
    for (const o of this.obstacles.clear(from, to, this.state.distance)) this.hide(o.id);
  }

  private clearWorld(): void {
    [...this.views.keys()].forEach((id) => this.hide(id));
    this.pickups.forEach((p) => this.view.scene.remove(p.mesh));
    this.pickups = [];
    this.coins.reset();
    this.powers.clear();
    this.effects.shake = this.effects.flash = 0;
    this.menuDistance = this.scored = this.grace = this.warden = this.bumpTime = this.roofMetres = this.distanceMetres = 0;
  }

  private collect(kind: PickupKind): void {
    this.count('powerups');
    this.audio.powerUp();
    if (kind === 'box') {
      this.events.toast(`Mystery box: ${this.progress.openBox()}`);
      return;
    }
    if (kind === 'board') {
      this.progress.data.boards++;
      this.progress.save();
      this.events.toast('+1 Glide Board');
      return;
    }
    this.activate(kind);
  }

  /** A trail of coins to sweep up while flying. */
  private skyCoins(): void {
    const s = this.state;
    const spots: CoinSpot[] = [];
    let lane = this.player.lane;
    for (let i = 0; i < 36; i++) {
      if (i % 7 === 6) lane = lane === 1 ? (i % 2 ? 0 : 2) : 1;
      spots.push({ lane, at: s.distance + 14 + i * 2.4, y: FLY_HEIGHT + 0.9 });
    }
    this.coins.add(spots);
  }

  private powerEnded(kind: TimedKind): void {
    // Land safely: nothing can hurt for a moment after thrust cuts out.
    if (kind === 'jetpack') this.grace = 1.6;
  }

  private simulate(dt: number): number {
    const s = this.state;
    const p = this.player;
    if (this.bodyRun) {
      // Speed up quickly when the player starts jogging, ease off when they stop.
      const target = this.jogging || p.flying ? 1 : 0;
      this.pace += (target - this.pace) * Math.min(1, dt * (target ? 5 : 3.5));
      if (this.pace < 0.02) this.pace = 0;
    }
    s.speed = this.difficulty.speed(s.distance) * this.pace;
    const previous = s.distance;
    s.advance(s.speed * dt, this.jogging && !this.bodyRun, this.powers.has('double') ? 2 : 1);
    this.grace = Math.max(0, this.grace - dt);
    this.warden = Math.max(0, this.warden - dt);
    for (const kind of this.powers.update(dt * this.pace)) this.powerEnded(kind);
    p.flying = this.powers.has('jetpack');
    p.springs = this.powers.has('springs');
    p.update(dt, groundAt(this.obstacles.obstacles, p, s.distance));
    this.spawn();
    this.collide(previous, dt);
    if (s.phase !== 'running') return s.distance - previous;

    for (const c of this.coins.update(p, previous, s.distance, this.powers.has('magnet'), dt)) {
      s.coins++;
      this.audio.coin();
      this.effects.burst(c.x, c.y, -(c.at - s.distance), 0xffd34d, 8, 3);
      this.count('coins');
    }
    this.pickups = this.pickups.filter((item) => {
      const near = item.at <= s.distance + 0.7 && item.at >= previous - 0.7;
      const got = near && Math.abs(p.x - laneX(item.lane)) < 1 && p.y < 2.2;
      if (got) this.collect(item.kind);
      const keep = !got && item.at > s.distance - 8;
      if (!keep) this.view.scene.remove(item.mesh);
      return keep;
    });
    for (const o of this.obstacles.prune(s.distance)) this.hide(o.id);

    // Whole metres only, so missions read cleanly.
    this.distanceMetres += s.distance - previous;
    if (p.ground >= ROOF_HEIGHT && !p.airborne) this.roofMetres += s.distance - previous;
    if (this.distanceMetres >= 1) {
      this.count('distance', Math.floor(this.distanceMetres));
      this.count('clean', Math.floor(this.distanceMetres));
      if (s.score > this.scored) {
        this.count('score', s.score - this.scored);
        this.scored = s.score;
      }
      this.distanceMetres %= 1;
    }
    if (this.roofMetres >= 1) {
      this.count('roof', Math.floor(this.roofMetres));
      this.roofMetres %= 1;
    }

    this.stepTimer -= dt;
    if (this.stepTimer <= 0 && this.pace > 0.3 && !p.airborne && !p.sliding && !this.powers.has('board')) {
      this.audio.footstep();
      this.stepTimer = Math.PI / (7 + s.speed * 0.34);
    }
    if (this.wasAirborne && !p.airborne) this.effects.burst(p.x, p.y + 0.1, 0, 0x8fb8ff, 10, 2.5);
    this.wasAirborne = p.airborne;
    this.audio.intensity = this.difficulty.level(s.distance);
    return s.distance - previous;
  }

  private collide(previous: number, dt: number): void {
    if (this.grace > 0) return;
    const p = this.player;
    let bumping: Obstacle | null = null;
    for (const o of this.obstacles.obstacles) {
      if (!hits(p, o, previous, this.state.distance, this.tuning.forgiveness)) continue;
      if (isSideHit(p, o, previous)) bumping = o;
      else return this.impact(o);
    }
    if (!bumping) {
      this.bumpTime = 0;
      return;
    }
    this.bumpTime += dt;
    if (this.bumpTime < BUMP_DELAY) return;
    this.bumpTime = 0;
    if (this.warden > 0) return this.impact(bumping);
    // Stumble: knocked back to the lane we came from, and the warden closes in.
    p.bounce(this.previousLane === p.lane ? 1 : this.previousLane);
    this.warden = WARDEN_SECONDS;
    this.progress.stumbled();
    this.grace = 0.45;
    this.effects.shake = this.reducedMotion ? 0 : 0.4;
    this.audio.stumble();
    this.events.toast('Stumble! The warden is on you');
  }

  private impact(o: Obstacle): void {
    if (this.powers.has('board')) {
      // The board takes the hit.
      this.powers.end('board');
      this.grace = 1.5;
      this.removeObstacles(this.state.distance - 3, this.state.distance + 18);
      this.effects.burst(this.player.x, this.player.y + 0.4, 0, 0x39f5ff, 40, 7);
      this.effects.shake = this.reducedMotion ? 0 : 0.45;
      this.audio.crash();
      this.events.toast('Board broke, you’re safe');
      return;
    }
    this.crashTime = 1.3;
    this.effects.shake = this.reducedMotion ? 0 : 0.7;
    this.effects.flash = this.reducedMotion ? 0.3 : 0.8;
    this.effects.burst(this.player.x, this.player.y + 1.1, -0.4, o.kind === 'train' ? 0xff5577 : 0xffc83d, 45, 7);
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
      this.player.update(dt, this.player.ground);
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
        if (this.canRevive) {
          this.reviveLeft = REVIVE_SECONDS;
          this.setPhase('revive');
        } else this.finish();
      }
    } else if (s.phase === 'revive') {
      this.reviveLeft -= dt;
      if (this.reviveLeft <= 0) this.finish();
    } else if (s.phase === 'idle') {
      travel = 6 * dt; // attract mode behind the menus
      this.menuDistance += travel;
    }
    this.sync(dt, travel);
  }

  private sync(dt: number, travel: number): void {
    const s = this.state;
    const p = this.player;
    const distance = s.phase === 'idle' ? this.menuDistance : s.distance;
    const frozen = s.phase === 'paused' || s.phase === 'revive';
    this.track.update(distance);
    const fog = this.view.scene.fog as THREE.Fog;
    const theme = this.track.themeAt(distance);
    this.sky.update(theme, dt, fog.color);
    (this.view.scene.background as THREE.Color).copy(fog.color);
    const look = SKY_LOOKS[theme];
    const sun = this.view.lighting.sun;
    const blend = Math.min(1, dt * 2.5);
    sun.color.lerp(this.sunColor.set(look.sun), blend);
    sun.intensity += (look.light - sun.intensity) * blend;

    for (const o of this.obstacles.obstacles) {
      const view = this.views.get(o.id);
      if (view) {
        view.position.z = -(ObstacleManager.position(o, s.distance) - s.distance);
        view.visible = view.position.z - (o.ramp ? RAMP_LENGTH : 0) < 12;
      }
    }
    for (const item of this.pickups) {
      item.mesh.position.set(laneX(item.lane), 1.15 + Math.sin(this.time * 3) * 0.12, -(item.at - s.distance));
      item.mesh.rotation.y = this.time * 2.4;
    }
    let n = 0;
    for (const c of this.coins.coins) {
      const z = -(c.at - s.distance);
      if (c.taken || z < -95 || n >= MAX_COINS) continue;
      this.dummy.position.set(c.x, c.y + Math.sin(this.time * 4 + c.at) * 0.07, z);
      this.dummy.rotation.y = this.time * 3.2 + c.at * 0.5;
      this.dummy.updateMatrix();
      this.coinMesh.setMatrixAt(n++, this.dummy.matrix);
    }
    this.coinMesh.count = n;
    this.coinMesh.instanceMatrix.needsUpdate = true;

    const blink = Math.floor(this.time * 3) % 2;
    this.models.lamps.forEach((m, i) => (m.emissiveIntensity = i === blink ? 3.4 : 0.6));

    const crashed = s.phase === 'crashing' || s.phase === 'revive' || s.phase === 'over';
    const riding = this.powers.has('board') && !crashed;
    const lift = riding ? 0.3 : 0;
    this.character.root.position.x = p.x;
    this.character.root.position.y = p.y + lift;
    this.board.visible = riding;
    this.shadow.update(p.x, p.ground, p.y);
    this.streaks.update(dt, s.speed, s.phase === 'running' && !this.reducedMotion ? Math.min(1, Math.max(0, (s.speed - 11) / 12) + (p.flying ? 0.8 : 0)) : 0);
    this.board.position.set(p.x, p.y + 0.22 + Math.sin(this.time * 9) * 0.02, 0);
    this.board.rotation.z = (p.x - laneX(p.lane)) * 0.18;
    // Flicker while invulnerable.
    this.character.root.visible = this.grace <= 0 || Math.floor(this.time * 14) % 2 === 0;

    const chasing = !this.showcase && (this.warden > 0 || crashed);
    this.drone.scale.setScalar(0.72);
    this.drone.visible = chasing;
    if (chasing) {
      const close = crashed ? 0.9 : 2.1;
      this.drone.position.x += (p.x + (crashed ? 0.4 : 1.35) - this.drone.position.x) * Math.min(1, dt * 5);
      this.drone.position.y = p.y + (crashed ? 1.6 : 2.3) + Math.sin(this.time * 6) * 0.08;
      this.drone.position.z += (close - this.drone.position.z) * Math.min(1, dt * 4);
    } else this.drone.position.z = 6;

    if (!frozen) {
      this.character.update({
        time: this.time,
        dt,
        speed: s.phase === 'idle' ? 6 : s.speed,
        running: (s.phase === 'running' && this.pace > 0.15) || s.phase === 'idle',
        airborne: p.airborne,
        sliding: p.sliding,
        lean: Math.max(-1, Math.min(1, (laneX(p.lane) - p.x) / 1.6)),
        crashed,
        riding,
        flying: p.flying,
        springs: p.springs,
      });
      this.effects.update(dt, travel);
      const colors = this.progress.trail.colors;
      this.trailTimer -= dt;
      if (colors.length && s.phase === 'running' && this.pace > 0.3 && this.trailTimer <= 0) {
        this.trailTimer = 0.05;
        const color = colors[Math.floor(this.time * 12) % colors.length];
        this.effects.burst(p.x, p.y + 0.25, 0.35, color, 2, 1.1);
      }
      if (p.flying && s.phase === 'running') this.effects.burst(p.x, p.y + 0.6, 0.5, 0xff8a3d, 2, 1.5);
    }
    this.moveCamera(dt);
    const speedy = s.phase === 'running' && !this.reducedMotion ? Math.max(0, (s.speed - 10) / 17) : 0;
    this.view.setEffects(speedy * 0.05, this.effects.flash);
  }

  private moveCamera(dt: number): void {
    const cam = this.view.camera;
    const p = this.player;
    const k = Math.min(1, dt * 6);
    const sway = this.showcase ? Math.sin(this.time * 0.25) * 1.2 : 0;
    const tx = this.showcase ? 1.7 + sway : p.x * 0.68;
    const ty = this.showcase ? 2.5 : 3.9 + p.y * 0.62;
    const tz = this.showcase ? 4.6 : 5.6;
    cam.position.x += (tx - cam.position.x) * k;
    cam.position.y += (ty - cam.position.y) * k;
    cam.position.z += (tz - cam.position.z) * k;
    // Widen the view a little as the run gets faster.
    const kick = !this.showcase && !this.reducedMotion ? Math.min(7, Math.max(0, this.state.speed - 11) * 0.45) : 0;
    const fov = this.view.baseFov + kick;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * k * 0.4;
      cam.updateProjectionMatrix();
    }
    const shake = this.effects.shake ** 2;
    cam.position.x += (Math.random() - 0.5) * shake * 0.6;
    cam.position.y += (Math.random() - 0.5) * shake * 0.6;
    cam.lookAt(this.showcase ? 0 : p.x * 0.45, this.showcase ? 1.3 : 1.2 + p.y * 0.55, this.showcase ? -5 : -6);
  }
}
