import Matter from 'matter-js';
import { breakSpeed, safeSpeed, type CargoDef, type Material } from './cargo';
import { Humor, type HumorEvent, type Spoken } from './dialogue';
import {
  WORLD_LEFT, WORLD_RIGHT, generateBonusJob, generateJob, generateSantaJob, type BonusKind, type Job, type StaticSpec, type Weather,
} from './jobs';
import {
  LIFTS_PER_MACHINE, MACHINES, allowedLoad, canReachTip, clampTip, frontX, pivotY, type MachineDef, type Vec,
} from './machines';
import { DRONE_RADIUS, WALKER_H, WALKER_HALF_W, droneDamage, droneInterval, distToSegment, freeStretches, walkerCount, type Drone, type Walker } from './hazards';
import { MAX_PENALTY, MIN_PENALTY, Round, type LiftResult, type RoundSummary } from './round';
import { Rng, clamp, lerp, smooth } from './rng';

const { Engine, Bodies, Body, Composite, Events } = Matter;

/** Kiinteä fysiikka-askel sekunteina (120 Hz). */
export const STEP = 1 / 120;
const SUCCESS_HOLD = 0.85;
const FAIL_HOLD = 1.25;
/** Puomin rasitus: kärjen nopeus (osuus koneen jatkonopeudesta), jonka ylitys kuorman kanssa rasittaa konetta. */
export const STRAIN_SPEED = 0.5;
/** Rasitustaso, jonka alittava kuormitus ei kuluta konetta. */
export const STRAIN_SAFE = 0.08;
/** Rasitustaso, jolla varoitus annetaan. */
export const STRAIN_WARN = 0.45;
/** Kuinka pitkä hetki romahduksen jälkeen ennen kuin kierros päättyy. */
const WRECK_HOLD = 2.6;
/** Bonuskenttä: kesto sekunteina, palkinto ja ajankohta (onnistuneiden nostojen määrä). */
export const BONUS_TIME = 30;
export const BONUS_POINTS = 500;
export const BONUS_SECONDS = 10;
export const BONUS_AFTER_LIFTS = 6;
/** Joulupukkikenttä: pukki reessään katolle kymmenennen noston jälkeen. */
export const SANTA_AFTER_LIFTS = 10;
export const SANTA_TIME = 40;
export const SANTA_POINTS = 1000;
export const SANTA_SECONDS = 15;
const BONUS_HOLD = 4.4;
export const TRANSITION_TIME = 1.9;
const TRANSITION_SWAP = 0.85;

export type Phase = 'idle' | 'reaching' | 'carrying' | 'released' | 'success' | 'failed' | 'transition';
export type Mode = 'attract' | 'playing' | 'over';

export type SimEvent =
  | { type: 'say'; line: Spoken }
  | { type: 'roundStart' }
  | { type: 'roundEnd'; summary: RoundSummary }
  | { type: 'jobStart'; job: Job }
  | { type: 'attach'; x: number; y: number }
  | { type: 'release'; x: number; y: number; height: number }
  | { type: 'impact'; x: number; y: number; speed: number; material: Material; hard: boolean }
  | { type: 'cargoBroken'; x: number; y: number; w: number; h: number; angle: number; def: CargoDef }
  | { type: 'propHit'; x: number; y: number; spec: StaticSpec }
  | { type: 'propBroken'; x: number; y: number; spec: StaticSpec; loss: number }
  | { type: 'success'; x: number; y: number; result: LiftResult; quality: number }
  | { type: 'mistake'; mistakes: number; reason: 'broken' | 'lost' | 'damage' }
  /** Aikasakko epäonnistumisesta; spectacle 0–1 kertoo, kuinka näyttävä moka oli. */
  | { type: 'timePenalty'; seconds: number; x: number; y: number; spectacle: number }
  | { type: 'misplaced'; near: boolean }
  | { type: 'upgradeStart'; from: number; to: number }
  | { type: 'upgradeSwap'; machineIndex: number }
  | { type: 'upgradeEnd'; machineIndex: number }
  | { type: 'overload'; on: boolean }
  | { type: 'timeLow' }
  | { type: 'craneStrain' }
  | { type: 'craneDamage'; hp: number }
  | { type: 'craneBreak'; x: number; y: number }
  | { type: 'workerHit'; x: number; y: number; spectacle: number }
  | { type: 'workerDodge'; x: number; y: number }
  | { type: 'droneSpawn'; x: number; y: number }
  | { type: 'droneHit'; x: number; y: number; damage: number }
  | { type: 'bonusStart'; x: number; y: number; time: number; kind: BonusKind }
  | { type: 'bonusEnd'; success: boolean; x: number; y: number; points: number; timeAdded: number; kind: BonusKind }
  | { type: 'record' };

export interface BoomState {
  ang: number;
  len: number;
  angVel: number;
  lenVel: number;
  tip: Vec;
  tipVel: Vec;
  /** Murtuneen puomin taittuma (rad): ulommat jatkeet roikkuvat alaspäin. */
  kink: number;
  kinkVel: number;
}

export interface StaticRt {
  spec: StaticSpec;
  body: Matter.Body;
  x: number;
  dents: number;
  broken: boolean;
}

export interface CargoRt {
  def: CargoDef;
  body: Matter.Body;
  hp: number;
  attached: boolean;
  slings: { local: Vec; len: number; nominal: number; acc: number }[];
  /** Liinojen venymä tällä askeleella (px): kuorma jumissa esteessä ja puomi vetää. */
  stretch: number;
  bornAt: number;
  restT: number;
  releasedAt: number;
  dropHeight: number;
  taut: boolean;
  everAttached: boolean;
  misplacedCount: number;
  /** Kaatuneen kuorman oikaisuhyppyjen määrä tämän laskun jälkeen. */
  hops: number;
  hopUntil: number;
}

interface Tag {
  kind: 'ground' | 'machine' | 'static' | 'cargo' | 'base' | 'wall';
  st?: StaticRt;
}

const tagOf = (b: Matter.Body): Tag => (b.plugin as { tag?: Tag }).tag ?? { kind: 'ground' };
const normAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export interface SimOptions {
  seed?: number;
  rand?: () => number;
  /** Testejä varten: seuraavien nostojen kuormat järjestyksessä. */
  cargoQueue?: string[];
}

export class Sim {
  readonly engine: Matter.Engine;
  round = new Round();
  mode: Mode = 'attract';
  phase: Phase = 'idle';
  phaseT = 0;
  time = 0;
  paused = false;
  timeScale = 1;
  slowT = 0;

  machineIndex = 0;
  envIndex = 0;
  /** Chrome-vaiheen valaistusvariantti (0 = kultainen tunti, 1 = hämärä, 2 = yö). */
  lighting = 0;
  machineOffsetX = 0;
  wheelSpin = 0;
  transitionT = 0;
  private transitionTo = 0;
  private swapped = false;

  boom: BoomState;
  job: Job | null = null;
  cargo: CargoRt | null = null;
  statics: StaticRt[] = [];
  bases: Matter.Body[] = [];
  zone = { x: 0, y: 0, w: 0 };
  private zoneHome = { x: 0, y: 0 };
  moveT = 0;
  wind = 0;
  weather: Weather = 'clear';
  loadFrac = 0;
  overloaded = false;
  pointer = { down: false, x: 0, y: 0, ox: 0, oy: 0 };
  latched = false;
  jobCount = 0;

  private acc = 0;
  private rng: Rng;
  private humor: Humor;
  private events: SimEvent[] = [];
  private pending: { a: Matter.Body; b: Matter.Body; vn: number; x: number; y: number; side: boolean }[] = [];
  private fixed: Matter.Body[] = [];
  private machineBodies: Matter.Body[] = [];
  private recentCargo: string[] = [];
  private idleT = 0;
  private gustT = 3;
  private gust = 0;
  private gustLeft = 0;
  private windPhase = 0;
  private previousBest = 0;
  private recordSaid = false;
  private timeLowSaid = false;
  private pinkPraised = false;
  private seenWeather = new Set<string>();
  private oneMorePending = false;
  private reachT = 0;
  private lastImpactAt = -1;
  /** Koneen kunto 0–100. Jokainen uusi kone aloittaa ehjänä. */
  craneHp = 100;
  /** Hetkellinen puomin rasitus (0 = levossa, yli 1 = vaarallista). */
  strain = 0;
  craneBroken = false;
  private strainWarned = false;
  private contact = false;
  private supported = false;
  private lastScrapeAt = -1;
  private lastDamageEmit = 100;
  /** Bonuskentän ajastin (s). Kierroksen kello seisoo bonuksen ajan. */
  bonusT = 0;
  /** Työnjohtajalla on villapaita päällä (bonus onnistui). */
  sweaterWorn = false;
  private bonusPending: BonusKind | null = null;
  private santaDone = false;
  /** Joulupukki on katolla ja vilkuttaa. */
  santaHappy = false;
  /** Kohdealueella kuljeskelevat rakennusmiehet. */
  walkers: Walker[] = [];
  /** Puomia uhkaavat kuvausdroonit. */
  drones: Drone[] = [];
  private droneT = 4;
  private hazId = 1;
  private hazRng: Rng;
  private bonusDone = false;
  private cargoQueue: string[];

  constructor(opts: SimOptions = {}) {
    this.rng = new Rng(opts.seed);
    // Vaaroilla on oma satunnaislukuvirta, jotta tehtävien arvonta pysyy ennallaan.
    this.hazRng = new Rng(opts.seed === undefined ? undefined : opts.seed * 7919 + 13);
    this.cargoQueue = opts.cargoQueue ? [...opts.cargoQueue] : [];
    this.humor = new Humor(opts.rand ?? (() => this.rng.next()));
    this.engine = Engine.create({ enableSleeping: false });
    this.engine.gravity.y = 1;
    this.engine.gravity.scale = 0.0015;
    this.engine.positionIterations = 8;
    this.engine.velocityIterations = 6;
    this.engine.constraintIterations = 3;
    Events.on(this.engine, 'collisionStart', (ev) => this.onCollisions(ev));
    Events.on(this.engine, 'collisionActive', (ev) => this.onContact(ev));
    this.boom = this.makeBoom(MACHINES[0]);
    this.buildFixed();
    this.buildMachineBodies();
  }

  get machine(): MachineDef {
    return MACHINES[this.machineIndex];
  }

  // ---------------------------------------------------------------- julkinen API

  startAttract(): void {
    this.resetWorld();
    this.mode = 'attract';
    this.round = new Round();
    this.nextJob();
  }

  startRound(previousBest = 0): void {
    this.resetWorld();
    this.mode = 'playing';
    this.round = new Round();
    this.previousBest = previousBest;
    this.humor.reset();
    this.emit({ type: 'roundStart' });
    this.say('start');
    this.nextJob();
  }

  /** Reaaliaikainen päivitys: ajaa kiinteitä askeleita kertyneen ajan verran. */
  update(dt: number): void {
    if (this.paused) return;
    const real = Math.min(dt, 0.1);
    if (this.slowT > 0) {
      this.slowT -= real;
      this.timeScale = this.slowT > 0 ? 0.32 : 1;
    }
    this.acc += real * this.timeScale;
    let n = 0;
    while (this.acc >= STEP && n < 14) {
      this.step(STEP);
      this.acc -= STEP;
      n++;
    }
    if (n >= 14) this.acc = 0;
  }

  drainEvents(): SimEvent[] {
    if (this.events.length === 0) return [];
    const e = this.events;
    this.events = [];
    return e;
  }

  pointerDown(x: number, y: number, touch = false): boolean {
    if (this.paused || this.mode === 'over') return false;
    const c = this.cargo;
    if (!c) return false;
    this.pointer.x = x;
    this.pointer.y = y;
    if (this.phase === 'carrying' && this.latched) {
      // Keskeytynyt kosketus: jatketaan samasta kohdasta ilman hyppäystä.
      this.latched = false;
      this.pointer.down = true;
      this.pointer.ox = c.body.position.x - x;
      this.pointer.oy = c.body.position.y - y;
      return true;
    }
    if (this.phase !== 'idle') return false;
    const pad = touch ? 64 : 44;
    const b = c.body.bounds;
    if (x < b.min.x - pad || x > b.max.x + pad || y < b.min.y - pad || y > b.max.y + pad) return false;
    this.pointer.down = true;
    this.pointer.ox = clamp(c.body.position.x - x, -c.def.w / 2, c.def.w / 2);
    this.pointer.oy = clamp(c.body.position.y - y, -c.def.h / 2, c.def.h / 2);
    this.phase = 'reaching';
    this.phaseT = 0;
    this.reachT = 0;
    this.idleT = 0;
    return true;
  }

  pointerMove(x: number, y: number): void {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  pointerUp(): void {
    if (!this.pointer.down) return;
    this.pointer.down = false;
    if (this.phase === 'reaching') {
      this.phase = 'idle';
      this.phaseT = 0;
    } else if (this.phase === 'carrying') {
      this.release();
    }
  }

  /** Kosketus keskeytyi (järjestelmäele, välilehden vaihto): kuorma jää roikkumaan, ei putoa. */
  pointerCancel(): void {
    if (!this.pointer.down) return;
    this.pointer.down = false;
    if (this.phase === 'reaching') {
      this.phase = 'idle';
      this.phaseT = 0;
    } else if (this.phase === 'carrying') {
      this.latched = true;
    }
  }

  /** Näkymän kehystys: alue, jonka kameran pitää näyttää. */
  focusBounds(): { minX: number; maxX: number; minY: number; maxY: number } {
    const m = this.machine;
    let minX = -70;
    let maxX = frontX(m) + 120;
    let minY = -(m.pivotH + 150);
    const job = this.job;
    if (job) {
      const ch = job.cargo.h;
      const cw = job.cargo.w;
      maxX = Math.max(maxX, job.pickup.x + cw / 2 + 50, this.zone.x + this.zone.w / 2 + 70);
      minY = Math.min(minY, job.pickup.y - ch - 130, this.zone.y - ch - 150);
      const a = Math.min(job.pickup.x, this.zone.x) - cw;
      const b = Math.max(job.pickup.x, this.zone.x) + cw;
      for (const s of this.statics) {
        if (s.broken || s.spec.kind === 'van') continue;
        if (s.x + s.spec.w / 2 > a && s.x - s.spec.w / 2 < b) minY = Math.min(minY, s.spec.top - ch - 110);
      }
      if (job.move?.type === 'van') maxX = Math.max(maxX, job.move.toX + 110);
      const c = this.cargo;
      if (c && !c.attached) {
        maxX = Math.max(maxX, c.body.bounds.max.x + 50);
      }
    }
    return { minX, maxX: Math.min(maxX, WORLD_RIGHT), minY, maxY: 60 };
  }

  /** Testien ja demotilan apu: pakottaa kierroksen tietylle koneelle. */
  debugJumpToMachine(index: number): void {
    const mi = clamp(index, 0, MACHINES.length - 1);
    this.round.lifts = mi * 3;
    this.clearJob();
    this.setMachine(mi);
    this.machineOffsetX = 0;
    this.phase = 'idle';
    this.nextJob();
  }

  // ---------------------------------------------------------------- maailma

  private makeBoom(m: MachineDef): BoomState {
    const ang = 0.5;
    const len = m.boomMin + 20;
    const tip = { x: Math.cos(ang) * len, y: pivotY(m) - Math.sin(ang) * len };
    return { ang, len, angVel: 0, lenVel: 0, tip, tipVel: { x: 0, y: 0 }, kink: 0, kinkVel: 0 };
  }

  private tag(body: Matter.Body, tag: Tag): Matter.Body {
    (body.plugin as { tag?: Tag }).tag = tag;
    return body;
  }

  private buildFixed(): void {
    const ground = Bodies.rectangle((WORLD_LEFT + WORLD_RIGHT) / 2, 200, WORLD_RIGHT - WORLD_LEFT + 2400, 400, {
      isStatic: true, friction: 0.95,
    });
    const wallL = Bodies.rectangle(WORLD_LEFT - 60, -900, 120, 2600, { isStatic: true, friction: 0 });
    const wallR = Bodies.rectangle(WORLD_RIGHT + 760, -900, 120, 2600, { isStatic: true, friction: 0 });
    this.fixed = [this.tag(ground, { kind: 'ground' }), this.tag(wallL, { kind: 'wall' }), this.tag(wallR, { kind: 'wall' })];
    Composite.add(this.engine.world, this.fixed);
  }

  private buildMachineBodies(): void {
    for (const b of this.machineBodies) Composite.remove(this.engine.world, b);
    const m = this.machine;
    const f = frontX(m);
    const deck = 2 * m.wheelR + 14;
    const left = WORLD_LEFT;
    const chassis = Bodies.rectangle((left + f) / 2, -deck / 2, f - left, deck, { isStatic: true, friction: 0 });
    // Kalteva "katto": koneen päälle pudonnut kuorma liukuu keulan eteen eikä jää jumiin.
    const roofTop = m.pivotH + 150;
    const ramp = Bodies.fromVertices(0, 0, [[
      { x: left, y: -roofTop }, { x: f, y: -deck }, { x: left, y: -deck },
    ]], { isStatic: true, friction: 0 });
    Body.setPosition(ramp, { x: left + (f - left) / 3, y: -deck - (roofTop - deck) / 3 });
    this.machineBodies = [this.tag(chassis, { kind: 'machine' }), this.tag(ramp, { kind: 'machine' })];
    Composite.add(this.engine.world, this.machineBodies);
  }

  private resetWorld(): void {
    this.clearJob();
    this.events = [];
    this.pending = [];
    this.time = 0;
    this.acc = 0;
    this.timeScale = 1;
    this.slowT = 0;
    this.phase = 'idle';
    this.phaseT = 0;
    this.paused = false;
    this.pointer.down = false;
    this.latched = false;
    this.machineOffsetX = 0;
    this.transitionT = 0;
    this.drones = [];
    this.droneT = 4;
    this.lighting = 0;
    this.jobCount = 0;
    this.recentCargo = [];
    this.recordSaid = false;
    this.timeLowSaid = false;
    this.pinkPraised = false;
    this.oneMorePending = false;
    this.bonusPending = null;
    this.bonusDone = false;
    this.santaDone = false;
    this.santaHappy = false;
    this.sweaterWorn = false;
    this.seenWeather.clear();
    this.setMachine(0);
  }

  private setMachine(index: number): void {
    this.machineIndex = index;
    this.envIndex = index;
    this.boom = this.makeBoom(this.machine);
    this.buildMachineBodies();
    // Uusi kone tulee ehjänä työmaalle.
    this.craneHp = 100;
    this.strain = 0;
    this.craneBroken = false;
    this.strainWarned = false;
    this.lastDamageEmit = 100;
  }

  private clearJob(): void {
    const w = this.engine.world;
    if (this.cargo) {
      Composite.remove(w, this.cargo.body);
      this.cargo = null;
    }
    for (const s of this.statics) Composite.remove(w, s.body);
    for (const b of this.bases) Composite.remove(w, b);
    this.statics = [];
    this.bases = [];
    this.walkers = [];
    this.job = null;
    this.loadFrac = 0;
    this.setOverload(false);
  }

  private makeCargoBody(def: CargoDef, x: number, bottomY: number): Matter.Body {
    const body = Bodies.rectangle(x, bottomY - def.h / 2 - 0.5, def.w, def.h, {
      chamfer: { radius: 3 },
      friction: 0.9,
      frictionStatic: 1.2,
      restitution: def.material === 'plastic' ? 0.16 : 0.04,
      frictionAir: 0.006 + def.windage * 0.012,
    });
    Body.setMass(body, def.mass / 100);
    return body;
  }

  private nextJob(): void {
    this.clearJob();
    const attract = this.mode === 'attract';
    // Demossa kierrätetään koneen tyypillisiä tehtäviä ilman käsikirjoitettua ensimmäistä nostoa.
    const liftIndex = attract ? this.machineIndex * LIFTS_PER_MACHINE + 1 + (this.jobCount % 2) : this.round.lifts;
    this.sweaterWorn = false;
    this.santaHappy = false;
    const bonus = this.mode === 'playing' ? this.bonusPending : null;
    if (bonus) {
      this.bonusPending = null;
      if (bonus === 'santa') this.santaDone = true;
      else this.bonusDone = true;
      this.bonusT = bonus === 'santa' ? SANTA_TIME : BONUS_TIME;
    }
    const job = bonus === 'santa' ? generateSantaJob(this.machineIndex, this.rng)
      : bonus ? generateBonusJob(this.machineIndex, this.rng) : generateJob({
      machineIndex: this.machineIndex, liftIndex, rng: this.rng, recent: this.recentCargo,
      forceCargo: this.cargoQueue.shift(),
    });
    this.job = job;
    this.jobCount++;
    this.recentCargo.push(job.cargo.id);
    if (this.recentCargo.length > 5) this.recentCargo.shift();
    if (this.machineIndex === 5) this.lighting = Math.floor(Math.max(0, this.round.lifts - 15) / 3) % 3;

    const w = this.engine.world;
    for (const spec of job.statics) {
      // Loven seinät ovat liukkaat, jotta kuorma liukuu paikalleen eikä jää kiilaamaan reunan päälle.
      const friction = spec.kind === 'wall' ? 0.08 : 0.9;
      const body = Bodies.rectangle(spec.x, spec.top + spec.h / 2, spec.w, spec.h, { isStatic: true, friction });
      const st: StaticRt = { spec, body, x: spec.x, dents: 0, broken: false };
      this.tag(body, { kind: 'static', st });
      this.statics.push(st);
      Composite.add(w, body);
    }
    for (const b of job.bases) {
      const body = this.makeCargoBody(job.cargo, b.x, b.y);
      this.tag(body, { kind: 'base' });
      this.bases.push(body);
      Composite.add(w, body);
    }
    const body = this.makeCargoBody(job.cargo, job.pickup.x, job.pickup.y);
    this.tag(body, { kind: 'cargo' });
    Composite.add(w, body);
    this.cargo = {
      def: job.cargo, body, hp: 100, attached: false, slings: [], bornAt: this.time, restT: 0,
      releasedAt: 0, dropHeight: 0, stretch: 0, taut: false, everAttached: false, misplacedCount: 0, hops: 0, hopUntil: 0,
    };
    this.zoneHome = { x: job.zone.x, y: job.zone.y };
    this.zone = { x: job.zone.x, y: job.zone.y, w: job.zone.w };
    if (job.move?.type === 'van') {
      this.zone.x = job.move.zoneFromX;
      this.zone.w = job.move.zoneFromW;
    } else if (job.move?.type === 'customer') {
      this.zone.x = job.move.xs[0];
    }
    this.moveT = 0;
    this.weather = job.weather;
    this.windPhase = this.rng.range(0, 6);
    this.gust = 0;
    this.gustLeft = 0;
    this.gustT = this.rng.range(2, 5);
    this.phase = 'idle';
    this.phaseT = 0;
    this.idleT = 0;
    this.pointer.down = false;
    this.latched = false;
    this.spawnWalkers(liftIndex);
    this.emit({ type: 'jobStart', job });
    if (job.bonus) this.emit({ type: 'bonusStart', x: job.zone.x, y: job.zone.y, time: this.bonusT, kind: job.bonus });

    if (!attract) {
      let spoke = false;
      if (job.intro && this.round.lifts > 0) spoke = this.say(job.intro);
      if (!spoke && job.weather !== 'clear' && !this.seenWeather.has(job.weather)) {
        this.seenWeather.add(job.weather);
        spoke = this.say(job.weather);
      }
      if (!spoke && Math.abs(job.wind) >= 0.26) this.say('wind', 0.6);
    }
  }

  // ---------------------------------------------------------------- askel

  step(h: number): void {
    this.time += h;
    this.phaseT += h;
    const playing = this.mode === 'playing';

    const inBonus = playing && !!this.job?.bonus;
    if (inBonus && this.phase !== 'success' && this.phase !== 'failed') {
      this.bonusT -= h;
      if (this.bonusT <= 0) this.endBonus(false);
    }
    if (playing && this.phase !== 'transition' && !inBonus) {
      const before = this.round.timeLeft;
      if (this.round.tick(h)) {
        this.endRound();
      } else if (before > 20 && this.round.timeLeft <= 20 && !this.timeLowSaid) {
        this.timeLowSaid = true;
        this.emit({ type: 'timeLow' });
        this.say('timeLow');
      } else if (this.round.timeLeft > 45) {
        this.timeLowSaid = false;
      }
    }

    this.updateWind(h);
    this.updateMoves(h);
    this.updateZone();
    this.updateBoom(h);
    this.updateSlings(h);
    this.applyForces();
    this.contact = false;
    this.supported = false;
    Engine.update(this.engine, h * 1000);
    this.processCollisions();
    this.updateStrain(h);
    this.updateWalkers(h);
    this.updateDrones(h);
    this.updatePhase(h);
  }

  private updateWind(h: number): void {
    const base = this.job ? this.job.wind : 0;
    this.gustT -= h;
    if (this.gustT <= 0) {
      this.gustT = this.rng.range(3, 7);
      this.gustLeft = this.rng.range(0.9, 1.9);
    }
    if (this.gustLeft > 0) {
      this.gustLeft -= h;
      this.gust = Math.min(1, this.gust + h * 2.5);
    } else {
      this.gust = Math.max(0, this.gust - h * 1.6);
    }
    // Puuskat tuntuvat, mutta katto pitää huolen siitä, että jokainen nosto pysyy hallittavana.
    this.wind = clamp(base * (0.62 + 0.3 * Math.sin(this.time * 0.9 + this.windPhase) + 0.5 * this.gust), -0.82, 0.82);
  }

  private updateMoves(h: number): void {
    const job = this.job;
    if (!job || !job.move) return;
    const hurry = this.cargo?.everAttached ? 2.6 : 1;
    this.moveT += h * hurry;
    if (job.move.type === 'van') {
      const mv = job.move;
      const st = this.statics.find((s) => s.spec.id === mv.staticId);
      const t = smooth(clamp((this.moveT - 0.5) / 1.5, 0, 1));
      if (st && !st.broken) {
        const x = lerp(mv.fromX, mv.toX, 1 - (1 - t) * (1 - t));
        st.x = x;
        Body.setPosition(st.body, { x, y: st.body.position.y });
      }
      const z = smooth(clamp((this.moveT - 0.9) / 0.9, 0, 1));
      this.zoneHome.x = lerp(mv.zoneFromX, job.zone.x, z);
      this.zone.w = lerp(mv.zoneFromW, job.zone.w, z);
    } else {
      const xs = job.move.xs;
      const t1 = smooth(clamp((this.moveT - 0.7) / 0.7, 0, 1));
      const t2 = smooth(clamp((this.moveT - 2.0) / 0.8, 0, 1));
      this.zoneHome.x = lerp(lerp(xs[0], xs[1], t1), xs[2], t2);
    }
  }

  /** Pinon päällä oleva kohde seuraa pohjakappaletta; kaatunut pino palauttaa kohteen maahan. */
  private updateZone(): void {
    const job = this.job;
    if (!job) return;
    this.zone.x = this.zoneHome.x;
    this.zone.y = this.zoneHome.y;
    if (job.zone.kind === 'stack' && this.bases.length > 0) {
      let ok = true;
      for (const b of this.bases) {
        if (Math.abs(normAngle(b.angle)) > 0.22 || Math.abs(b.position.x - job.zone.x) > 34) ok = false;
      }
      const top = this.bases[this.bases.length - 1];
      if (ok && Math.abs(top.bounds.min.y - job.zone.y) < 18) {
        this.zone.x = top.position.x;
        this.zone.y = top.bounds.min.y;
      } else {
        // Pino kaatui: kohde siirtyy maahan pinon viereen, konetta kohti.
        let left = job.zone.x - job.zone.w / 2;
        for (const b of this.bases) left = Math.min(left, b.bounds.min.x);
        this.zone.x = Math.max(left - job.zone.w / 2 - 16, job.pickup.x + job.cargo.w / 2 + job.zone.w / 2 + 24);
        this.zone.y = 0;
      }
    }
  }

  private surfaceBelow(c: CargoRt): number {
    const b = c.body.bounds;
    const bottom = b.max.y;
    let top = 0;
    const consider = (o: Matter.Body): void => {
      const ob = o.bounds;
      if (ob.min.x < b.max.x - 4 && ob.max.x > b.min.x + 4 && ob.min.y >= bottom - 26) top = Math.min(top, ob.min.y);
    };
    for (const s of this.statics) if (!s.broken) consider(s.body);
    for (const o of this.bases) consider(o);
    for (const o of this.machineBodies) {
      const ob = o.bounds;
      if (ob.min.x < b.max.x - 4 && ob.max.x > b.min.x + 4) top = Math.min(top, Math.max(ob.min.y, bottom - 26));
    }
    return top;
  }

  private boomTarget(): Vec | null {
    const m = this.machine;
    const c = this.cargo;
    if (this.phase === 'transition') {
      return { x: Math.cos(0.3) * (m.boomMin + 10), y: pivotY(m) - Math.sin(0.3) * (m.boomMin + 10) };
    }
    if (!c) return null;
    const L = m.ropeLen;
    const b = c.body.bounds;
    switch (this.phase) {
      case 'idle':
        return clampTip(m, c.body.position.x, b.min.y - L - 12);
      case 'reaching':
        return clampTip(m, c.body.position.x, b.min.y - L + 2);
      case 'carrying': {
        let cx = this.pointer.x + this.pointer.ox;
        let cy = this.pointer.y + this.pointer.oy;
        const z = this.zone;
        const job = this.job;
        if (job) {
          // Avustus: kohteen lähellä osoitin "tarttuu" hieman keskilinjaan.
          const range = z.w / 2 + 44;
          const dz = cx - z.x;
          if (Math.abs(dz) < range && b.max.y < z.y + 12) {
            cx -= dz * job.assist * 0.72 * (1 - Math.abs(dz) / range);
          }
        }
        cx = Math.max(cx, frontX(m) + c.def.w / 2 + 14);
        const surface = this.surfaceBelow(c);
        cy = Math.min(cy, surface - c.def.h / 2 + 6);
        return clampTip(m, cx, cy - c.def.h / 2 - L);
      }
      default:
        return null;
    }
  }

  /** Puomin kärki: suora puomi tai murtunut, taittunut puomi. */
  private tipOf(ang: number, len: number, kink: number): Vec {
    const m = this.machine;
    const base = Math.min(len, m.boomMin * 0.95);
    const bx = Math.cos(ang) * base;
    const by = pivotY(m) - Math.sin(ang) * base;
    const a2 = ang - kink;
    return { x: bx + Math.cos(a2) * (len - base), y: by - Math.sin(a2) * (len - base) };
  }

  private updateBoom(h: number): void {
    const m = this.machine;
    const bm = this.boom;
    if (this.craneBroken) {
      // Murtunut puomi: nivel pettää ja ulommat jatkeet taittuvat alas.
      const px = bm.tip.x;
      const py = bm.tip.y;
      bm.angVel = Math.max(-1.1, bm.angVel - 2.6 * h);
      bm.lenVel = 0;
      bm.ang = Math.max(Math.max(m.angMin, 0.04), bm.ang + bm.angVel * h);
      if (bm.ang <= Math.max(m.angMin, 0.04) + 1e-6) bm.angVel = 0;
      bm.kinkVel += 7 * h;
      const nk = Math.min(1.25, bm.kink + bm.kinkVel * h);
      if (this.tipOf(bm.ang, bm.len, nk).y < -14) bm.kink = nk;
      else bm.kinkVel = 0;
      const t = this.tipOf(bm.ang, bm.len, bm.kink);
      bm.tip.x = t.x;
      bm.tip.y = t.y;
      bm.tipVel.x = (t.x - px) / h;
      bm.tipVel.y = (t.y - py) / h;
      this.loadFrac = 0;
      return;
    }
    const target = this.boomTarget();
    const c = this.cargo;
    const loaded = !!c && c.attached && c.taut;
    this.loadFrac = loaded && c ? c.def.mass / allowedLoad(m, bm.tip.x) : 0;
    const heavy = loaded && c ? 1 - 0.28 * clamp(c.def.mass / m.capNear, 0, 1) : 1;
    const fast = this.phase === 'idle' || this.phase === 'reaching' ? 1.5 : 1;

    let wantA = 0;
    let wantL = 0;
    if (target) {
      const dy = pivotY(m) - target.y;
      const ta = clamp(Math.atan2(dy, target.x), m.angMin, m.angMax);
      const tl = clamp(Math.hypot(target.x, dy), m.boomMin, m.boomMax);
      wantA = clamp((ta - bm.ang) * 6, -m.angSpeed * heavy * fast, m.angSpeed * heavy * fast);
      wantL = clamp((tl - bm.len) * 6, -m.extSpeed * heavy * fast, m.extSpeed * heavy * fast);
    }
    const accA = m.angSpeed * 2.6 * h;
    const accL = m.extSpeed * 2.6 * h;
    bm.angVel += clamp(wantA - bm.angVel, -accA, accA);
    bm.lenVel += clamp(wantL - bm.lenVel, -accL, accL);

    // Yksinkertaistettu ylikuormasuoja: puomi ei liiku ulospäin, kun raja ylittyy.
    const over = this.loadFrac > 1;
    if (over) {
      if (bm.lenVel > 0) bm.lenVel = 0;
      if (bm.angVel < 0 && bm.ang > 0) bm.angVel = 0;
      if (bm.angVel > 0 && bm.ang < 0) bm.angVel = 0;
    }
    this.setOverload(over);

    const px = bm.tip.x;
    const py = bm.tip.y;
    bm.ang = clamp(bm.ang + bm.angVel * h, m.angMin, m.angMax);
    bm.len = clamp(bm.len + bm.lenVel * h, m.boomMin, m.boomMax);
    bm.tip.x = Math.cos(bm.ang) * bm.len;
    bm.tip.y = pivotY(m) - Math.sin(bm.ang) * bm.len;
    bm.tipVel.x = (bm.tip.x - px) / h;
    bm.tipVel.y = (bm.tip.y - py) / h;
  }

  private setOverload(on: boolean): void {
    if (on === this.overloaded) return;
    this.overloaded = on;
    this.emit({ type: 'overload', on });
    if (on && this.mode === 'playing') this.say('overload');
  }

  private attachPoint(c: CargoRt, local: Vec): Vec {
    const a = c.body.angle;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    return {
      x: c.body.position.x + local.x * cs - local.y * sn,
      y: c.body.position.y + local.x * sn + local.y * cs,
    };
  }

  private attach(): void {
    const c = this.cargo;
    if (!c || c.attached) return;
    const m = this.machine;
    const tip = this.boom.tip;
    const hw = c.def.w * 0.38;
    const nominal = Math.hypot(hw, m.ropeLen);
    for (const sx of [-1, 1]) {
      const local = { x: sx * hw, y: -c.def.h / 2 };
      const p = this.attachPoint(c, local);
      const dist = Math.hypot(p.x - tip.x, p.y - tip.y);
      c.slings.push({ local, len: Math.max(nominal, dist + 1), nominal, acc: 0 });
    }
    c.attached = true;
    if (c.everAttached && c.misplacedCount > 0 && this.mode === 'playing') this.say('recover', 0.5);
    c.everAttached = true;
    c.restT = 0;
    c.hops = 0;
    this.phase = 'carrying';
    this.phaseT = 0;
    this.emit({ type: 'attach', x: c.body.position.x, y: c.body.bounds.min.y });
  }

  private detach(): void {
    const c = this.cargo;
    if (!c) return;
    c.slings = [];
    c.attached = false;
    c.taut = false;
  }

  private release(): void {
    const c = this.cargo;
    if (!c || !c.attached) return;
    const height = Math.max(0, this.surfaceBelow(c) - c.body.bounds.max.y);
    this.detach();
    // Kohteen yllä vaakaliike vaimenee hieman: anteeksiantava irrotus.
    const job = this.job;
    if (job && Math.abs(c.body.position.x - this.zone.x) < this.zone.w / 2 + 30) {
      const v = Body.getVelocity(c.body);
      Body.setVelocity(c.body, { x: v.x * (1 - 0.6 * job.assist), y: v.y });
      Body.setAngularVelocity(c.body, Body.getAngularVelocity(c.body) * (1 - 0.5 * job.assist));
    }
    c.releasedAt = this.time;
    c.dropHeight = height;
    c.restT = 0;
    this.latched = false;
    this.phase = 'released';
    this.phaseT = 0;
    this.emit({ type: 'release', x: c.body.position.x, y: c.body.position.y, height });
  }

  /**
   * Nostoliinat: yksisuuntaiset (vain vetävät) etäisyysrajoitteet puomin kärjestä
   * kuorman yläkulmiin. Ratkaistaan nopeustasolla peräkkäisillä impulsseilla ennen
   * fysiikka-askelta, jolloin kuorma heiluu oikeana jäykkänä heilurina.
   */
  private updateSlings(h: number): void {
    const c = this.cargo;
    if (!c || !c.attached) return;
    const body = c.body;
    const tv = this.boom.tipVel;
    // Kärjen sijainti askeleen alussa: sama ajanhetki kuin kappaleen sijainnilla.
    const tip = { x: this.boom.tip.x - tv.x * h, y: this.boom.tip.y - tv.y * h };
    const G = 1e6 * this.engine.gravity.scale * this.engine.gravity.y;
    const bv = Body.getVelocity(body);
    let vx = bv.x * 60;
    let vy = bv.y * 60 + G * h;
    let w = Body.getAngularVelocity(body) * 60;
    const invM = 1 / body.mass;
    const invI = 1 / body.inertia;
    let taut = false;
    c.stretch = 0;
    const rows: { rx: number; ry: number; nx: number; ny: number; bias: number; k: number; s: (typeof c.slings)[number] }[] = [];
    for (const s of c.slings) {
      if (s.len > s.nominal) s.len = Math.max(s.nominal, s.len - 280 * h);
      s.acc = 0;
      const p = this.attachPoint(c, s.local);
      const dx = p.x - tip.x;
      const dy = p.y - tip.y;
      const dist = Math.hypot(dx, dy);
      if (dist < s.len - 0.6 || dist < 1e-6) continue;
      taut = true;
      c.stretch = Math.max(c.stretch, dist - s.len);
      const nx = dx / dist;
      const ny = dy / dist;
      const rx = p.x - body.position.x;
      const ry = p.y - body.position.y;
      const rn = rx * ny - ry * nx;
      rows.push({
        rx, ry, nx, ny, s,
        bias: Math.min(700, (0.22 / h) * Math.max(0, dist - s.len - 0.4)),
        k: invM + invI * rn * rn,
      });
    }
    c.taut = taut;
    if (rows.length === 0) return;
    for (let it = 0; it < 10; it++) {
      for (const r of rows) {
        const pvx = vx - w * r.ry;
        const pvy = vy + w * r.rx;
        const vrel = (pvx - tv.x) * r.nx + (pvy - tv.y) * r.ny;
        let lam = -(vrel + r.bias) / r.k;
        const prev = r.s.acc;
        r.s.acc = Math.min(0, prev + lam);
        lam = r.s.acc - prev;
        if (lam === 0) continue;
        vx += lam * r.nx * invM;
        vy += lam * r.ny * invM;
        w += invI * lam * (r.rx * r.ny - r.ry * r.nx);
      }
    }
    Body.setVelocity(body, { x: vx / 60, y: (vy - G * h) / 60 });
    Body.setAngularVelocity(body, w / 60);
  }

  private applyForces(): void {
    const c = this.cargo;
    if (!c) return;
    const airborne = c.attached ? c.taut : this.phase === 'released';
    if (airborne && this.wind !== 0) {
      const f = this.wind * c.def.windage * 0.00036 * c.body.mass;
      Body.applyForce(c.body, c.body.position, { x: f, y: 0 });
    }
    const job = this.job;
    if (job && c.attached && c.taut) {
      // Heilunnan vaimennus: alkupään koneilla reilu, loppupäässä niukka. Kohteen yllä lisäapu.
      const dz = Math.abs(c.body.position.x - this.zone.x);
      const near = dz < this.zone.w / 2 + 50 ? 0.03 * job.assist : 0;
      const k = 1 - (0.003 + 0.011 * job.assist + near);
      const v = Body.getVelocity(c.body);
      const tvx = this.boom.tipVel.x / 60;
      Body.setVelocity(c.body, { x: tvx + (v.x - tvx) * k, y: v.y });
      Body.setAngularVelocity(c.body, Body.getAngularVelocity(c.body) * k);
      if (this.mode === 'playing' && Math.abs(c.body.position.x - this.boom.tip.x) > (this.machine.ropeLen + c.def.h / 2) * 0.62) {
        this.say('swing', 0.5);
      }
    }
  }

  // ---------------------------------------------------------------- törmäykset

  private onCollisions(ev: Matter.IEventCollision<Matter.Engine>): void {
    for (const pair of ev.pairs) {
      const a = pair.bodyA;
      const b = pair.bodyB;
      const ta = tagOf(a).kind;
      const tb = tagOf(b).kind;
      if (ta !== 'cargo' && tb !== 'cargo' && ta !== 'base' && tb !== 'base') continue;
      const va = Body.getVelocity(a);
      const vb = Body.getVelocity(b);
      const n = pair.collision.normal;
      let vn = Math.abs((va.x - vb.x) * n.x + (va.y - vb.y) * n.y) * 60;
      const spin = (body: Matter.Body): number => {
        if (body.isStatic) return 0;
        const bb = body.bounds;
        return Math.abs(Body.getAngularVelocity(body)) * 60 * Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y) * 0.22;
      };
      vn += spin(a) + spin(b);
      const s = pair.collision.supports[0];
      const x = s ? s.x : (a.position.x + b.position.x) / 2;
      const y = s ? s.y : (a.position.y + b.position.y) / 2;
      this.pending.push({ a, b, vn, x, y, side: Math.abs(n.y) < 0.6 });
    }
  }

  /** Jatkuva kosketus: kantamassa oleva kuorma hankaa rakennusta tai estettä. */
  private onContact(ev: Matter.IEventCollision<Matter.Engine>): void {
    const c = this.cargo;
    if (!c || !c.attached) return;
    for (const pair of ev.pairs) {
      const other = pair.bodyA === c.body ? pair.bodyB : pair.bodyB === c.body ? pair.bodyA : null;
      if (!other) continue;
      const k = tagOf(other).kind;
      this.supported = true;
      // Vain kylkikosketus on hankaamista: päälle laskettu ja paikalleen hivuteltu kuorma ei kolhiinnu.
      const n = pair.collision.normal;
      if ((k === 'static' || k === 'base' || k === 'machine') && Math.abs(n.y) < 0.6) this.contact = true;
    }
  }

  private processCollisions(): void {
    if (this.pending.length === 0) return;
    const list = this.pending;
    this.pending = [];
    for (const p of list) {
      const c = this.cargo;
      const aIsCargo = c && p.a === c.body;
      const bIsCargo = c && p.b === c.body;
      if (!c || (!aIsCargo && !bIsCargo)) {
        if (p.vn > 160 && this.time - this.lastImpactAt > 0.08) {
          this.lastImpactAt = this.time;
          this.emit({ type: 'impact', x: p.x, y: p.y, speed: p.vn, material: this.job?.cargo.material ?? 'wood', hard: false });
        }
        continue;
      }
      const other = aIsCargo ? p.b : p.a;
      const tag = tagOf(other);
      const young = this.time - c.bornAt < 0.5;
      if (young) continue;

      if (tag.kind === 'static' && tag.st && tag.st.spec.breakable && !tag.st.broken) {
        const st = tag.st;
        const br = st.spec.breakable!;
        const sev = p.vn * Math.pow(c.def.mass / 1000, 0.3);
        if (sev > br.tough || (sev > br.tough * 0.55 && st.dents >= 1)) {
          this.breakProp(st);
        } else if (sev > br.tough * 0.55) {
          st.dents++;
          this.emit({ type: 'propHit', x: p.x, y: p.y, spec: st.spec });
        }
      }

      // Koukussa roikkuva kuorma, joka paiskataan rakennukseen tai esteeseen, kestää vähemmän
      // kuin maahan laskettu: törmäys osuu myös puomiin.
      const obstacle = tag.kind === 'static' || tag.kind === 'base';
      // Päälle laskeminen on normaali lasku; kylkitörmäys rakennukseen on se, mikä rikkoo.
      const carried = c.attached && obstacle && p.side && tag.kind !== 'machine';
      const safe = carried ? safeSpeed(c.def) * 0.3 : safeSpeed(c.def);
      const span = (breakSpeed(c.def) - safeSpeed(c.def)) * (carried ? 0.25 : 1);
      if (p.vn > 70 && this.time - this.lastImpactAt > 0.06) {
        this.lastImpactAt = this.time;
        this.emit({ type: 'impact', x: p.x, y: p.y, speed: p.vn, material: c.def.material, hard: p.vn > safe });
      }
      if (carried && this.mode === 'playing' && !this.craneBroken && p.vn > 140) {
        const shock = (p.vn - 140) * 0.24 * (0.6 + 0.8 * clamp(c.def.mass / allowedLoad(this.machine, this.boom.tip.x), 0, 1.2));
        this.damageCrane(shock);
      }
      if (p.vn > safe && this.mode !== 'attract' && this.time > c.hopUntil) {
        c.hp -= (100 * (p.vn - safe)) / span;
        if (carried && this.mode === 'playing' && c.hp > 0) this.say('scrape', 0.8);
        if (c.hp <= 0) {
          this.breakCargo(p.vn);
          return;
        }
      }
    }
  }

  // ---------------------------------------------------------------- vaarat

  /** Arpoo nostolle kohdealueella kuljeskelevat rakennusmiehet. */
  private spawnWalkers(liftIndex: number): void {
    this.walkers = [];
    const job = this.job;
    if (!job || job.bonus) return;
    const n = walkerCount(this.machineIndex, liftIndex, this.hazRng);
    if (n <= 0) return;
    const m = this.machine;
    const cw = job.cargo.w;
    const blocks: [number, number][] = this.statics.map((s) => [s.spec.x - s.spec.w / 2 - 16, s.spec.x + s.spec.w / 2 + 16]);
    if (job.pickup.y > -1) blocks.push([job.pickup.x - cw / 2 - 14, job.pickup.x + cw / 2 + 14]);
    for (const b of job.bases) blocks.push([b.x - cw / 2 - 14, b.x + cw / 2 + 14]);
    const all = freeStretches(frontX(m) + 50, WORLD_RIGHT - 30, blocks);
    const zx = this.zone.x;
    let lo: number;
    let hi: number;
    if (job.zone.y > -1) {
      // Maassa oleva kohde: kuljeskellaan sen päällä ja ympärillä.
      const s = all.find(([a, b]) => zx >= a && zx <= b);
      if (!s) return;
      lo = Math.max(s[0], zx - job.zone.w / 2 - 200);
      hi = Math.min(s[1], zx + job.zone.w / 2 + 200);
    } else {
      // Korkealla oleva kohde: kuljeskellaan reitin alla.
      const a = Math.min(job.pickup.x, zx);
      const b = Math.max(job.pickup.x, zx);
      let best: [number, number] | null = null;
      let bestW = 0;
      for (const [sa, sb] of all) {
        const w = Math.min(sb, b) - Math.max(sa, a);
        if (w > bestW) {
          best = [Math.max(sa, a - 60), Math.min(sb, b + 60)];
          bestW = w;
        }
      }
      if (!best) return;
      [lo, hi] = best;
    }
    if (hi - lo < 90) return;
    for (let i = 0; i < n; i++) {
      this.walkers.push({
        id: this.hazId++, x: this.hazRng.range(lo + 15, hi - 15), dir: this.hazRng.chance(0.5) ? 1 : -1,
        speed: this.hazRng.range(28, 50) + this.machineIndex * 5, lo, hi, state: 'walk',
        t: this.hazRng.range(1.5, 4.5), v: this.hazRng.int(0, 7), fall: 1,
      });
    }
  }

  private updateWalkers(h: number): void {
    const c = this.cargo;
    const playing = this.mode === 'playing';
    const active = this.phase !== 'success' && this.phase !== 'transition';
    for (const w of this.walkers) {
      w.t -= h;
      switch (w.state) {
        case 'walk':
          w.x += w.dir * w.speed * h;
          if (w.x < w.lo + 12) { w.x = w.lo + 12; w.dir = 1; }
          if (w.x > w.hi - 12) { w.x = w.hi - 12; w.dir = -1; }
          if (w.t <= 0) { w.state = 'pause'; w.t = this.hazRng.range(0.7, 2.2); }
          break;
        case 'pause':
          if (w.t <= 0) {
            w.state = 'walk';
            if (this.hazRng.chance(0.4)) w.dir = -w.dir;
            w.t = this.hazRng.range(2, 5);
          }
          break;
        case 'dodge':
          w.x = clamp(w.x + w.dir * w.speed * 3.4 * h, w.lo + 12, w.hi - 12);
          if (w.t <= 0) { w.state = 'walk'; w.t = this.hazRng.range(1.5, 3); }
          break;
        case 'down':
          if (w.t <= 0) { w.state = 'walk'; w.t = this.hazRng.range(2, 4); }
          break;
      }
      if (!c || !active || w.state === 'down') continue;
      const b = c.body.bounds;
      const overX = b.max.x > w.x - WALKER_HALF_W && b.min.x < w.x + WALKER_HALF_W;
      if (!overX) continue;
      const v = Body.getVelocity(c.body);
      const speed = Math.hypot(v.x, v.y) * 60;
      const touching = b.max.y > -WALKER_H;
      if (touching && speed > 110 && c.everAttached) {
        // Kolahdus: mies kaatuu (kypärä päässä), valittaa ja aikaa menee.
        w.state = 'down';
        w.t = 2.8;
        w.fall = v.x >= 0 ? 1 : -1;
        if (!playing) continue;
        const spectacle = clamp(0.35 + (speed - 110) / 700 + c.def.mass / 8000, 0, 1);
        this.emit({ type: 'workerHit', x: w.x, y: -WALKER_H, spectacle });
        this.say('workerHit');
        this.round.streak = 0;
        this.timePenalty(spectacle, w.x, -WALKER_H - 20);
      } else if (w.state !== 'dodge' && b.max.y > -WALKER_H - 50) {
        // Kuorma lähestyy rauhassa: mies huomaa ja väistää.
        w.state = 'dodge';
        w.t = 1.1;
        w.dir = w.x < c.body.position.x ? -1 : 1;
        if ((w.dir < 0 && w.x < w.lo + 40) || (w.dir > 0 && w.x > w.hi - 40)) w.dir = -w.dir;
        if (playing) {
          this.emit({ type: 'workerDodge', x: w.x, y: -WALKER_H });
          this.say('workerDodge', 0.35);
        }
      }
    }
  }

  private updateDrones(h: number): void {
    const m = this.machine;
    const playing = this.mode === 'playing' && !this.round.over;
    const calm = this.phase === 'transition' || !!this.job?.bonus || this.paused;
    const py = pivotY(m);
    if (playing && !calm && !this.craneBroken) {
      this.droneT -= h;
      if (this.droneT <= 0) {
        const iv = droneInterval(this.machineIndex, this.round.lifts);
        this.droneT = iv ? this.hazRng.range(iv[0], iv[1]) : 3;
        if (iv) {
          const tip = this.boom.tip;
          // Useimmiten drooni lentää puomin korkeudella, joskus vähän ylempää tai alempaa.
          const k = this.hazRng.range(0.35, 1);
          const y = this.hazRng.chance(0.65)
            ? py + (tip.y - py) * k + this.hazRng.range(-40, 40)
            : this.hazRng.range(tip.y - 120, py - 30);
          const drone: Drone = {
            id: this.hazId++, x: WORLD_RIGHT + 80, y: Math.min(y, py - 20),
            vx: -(150 + 15 * this.machineIndex + this.hazRng.range(0, 60)), vy: 0,
            phase: this.hazRng.range(0, 6), hit: false, spin: 0,
          };
          this.drones.push(drone);
          this.emit({ type: 'droneSpawn', x: drone.x, y: drone.y });
        }
      }
    }
    for (const bd of this.drones) {
      if (!bd.hit) {
        bd.x += bd.vx * h;
        bd.y += Math.sin(this.time * 5 + bd.phase) * 26 * h;
        if (playing && !this.craneBroken) {
          const d = distToSegment(bd.x, bd.y, this.machineOffsetX, py, this.boom.tip.x, this.boom.tip.y);
          if (d < DRONE_RADIUS) {
            bd.hit = true;
            bd.vx = 110;
            bd.vy = -150;
            const damage = droneDamage(this.machineIndex, this.hazRng);
            this.emit({ type: 'droneHit', x: bd.x, y: bd.y, damage });
            this.say('droneHit');
            this.damageCrane(damage);
          }
        }
      } else {
        bd.vy += 700 * h;
        bd.x += bd.vx * h;
        bd.y += bd.vy * h;
        bd.spin += 14 * h;
      }
    }
    this.drones = this.drones.filter((bd) => bd.x > WORLD_LEFT - 400 && bd.y < 60);
  }

  /**
   * Puomin rasitus. Kova vauhti kuorman kanssa, raju heilunta ja esteeseen juuttuneen kuorman
   * kiskominen kuluttavat konetta. Pelin yksinkertaistus, ei kuvaus oikeasta nosturista.
   */
  private updateStrain(h: number): void {
    const c = this.cargo;
    let stress = 0;
    if (this.mode === 'playing' && !this.craneBroken && this.phase === 'carrying' && c && c.attached && c.taut) {
      const m = this.machine;
      const v = Math.hypot(this.boom.tipVel.x, this.boom.tipVel.y);
      const speedTerm = Math.max(0, v - STRAIN_SPEED * m.extSpeed) / 300;
      const dx = c.body.position.x - this.boom.tip.x;
      // Heilunta mitataan kuorman nopeudesta suhteessa puomin kärkeen: vinossa roikkuva mutta
      // paikallaan oleva kuorma ei rasita, edestakaisin heiluva rasittaa.
      const bv = Body.getVelocity(c.body);
      const rel = Math.hypot(bv.x * 60 - this.boom.tipVel.x, bv.y * 60 - this.boom.tipVel.y);
      const swingTerm = this.supported ? 0 : Math.max(0, rel - 280) / 170;
      const pull = this.contact ? Math.max(0, c.stretch - 4) / 10 : 0;
      const load = 0.6 + 0.8 * clamp(c.def.mass / allowedLoad(m, this.boom.tip.x), 0, 1.2);
      stress = (speedTerm + swingTerm + pull) * load;
      // Esteeseen hankaava kuorma kolhiintuu, kun puomi kiskoo sitä.
      if (pull > 0 && this.time > c.hopUntil) {
        c.hp -= pull * (40 + 90 * c.def.fragility) * h;
        if (this.time - this.lastScrapeAt > 0.22) {
          this.lastScrapeAt = this.time;
          const b = c.body.bounds;
          this.emit({ type: 'impact', x: c.body.position.x + Math.sign(dx || 1) * 0, y: b.max.y - 6, speed: 220, material: c.def.material, hard: true });
          this.say('scrape', 0.7);
        }
        if (c.hp <= 0) {
          this.breakCargo();
          return;
        }
      }
    }
    this.strain += (stress - this.strain) * Math.min(1, h * 8);
    if (this.strain > STRAIN_SAFE) this.damageCrane((this.strain - STRAIN_SAFE) * 170 * h);
    if (this.strain > STRAIN_WARN && !this.strainWarned && !this.craneBroken) {
      this.strainWarned = true;
      this.emit({ type: 'craneStrain' });
      this.say('craneStrain');
    } else if (this.strain < 0.2) {
      this.strainWarned = false;
    }
  }

  private damageCrane(amount: number): void {
    if (this.craneBroken || amount <= 0 || this.mode !== 'playing') return;
    this.craneHp = Math.max(0, this.craneHp - amount);
    // Ilmoitus joka kymmenennestä menetetystä prosentista: savu ja ääni kertovat kunnosta.
    if (this.lastDamageEmit - this.craneHp >= 10) {
      this.lastDamageEmit = Math.ceil(this.craneHp / 10) * 10;
      this.emit({ type: 'craneDamage', hp: this.craneHp });
      if (this.craneHp < 35) this.say('craneLow');
    }
    if (this.craneHp <= 0) this.breakCrane();
  }

  /** Puomi pettää: kuorma putoaa, kone on romu ja kierros päättyy. */
  private breakCrane(): void {
    if (this.craneBroken) return;
    this.craneBroken = true;
    this.craneHp = 0;
    this.strain = 0;
    const m = this.machine;
    const base = Math.min(this.boom.len, m.boomMin * 0.95);
    this.emit({
      type: 'craneBreak',
      x: Math.cos(this.boom.ang) * base + this.machineOffsetX,
      y: pivotY(m) - Math.sin(this.boom.ang) * base,
    });
    if (this.cargo?.attached) this.detach();
    this.pointer.down = false;
    this.latched = false;
    this.setOverload(false);
    this.say('craneBreak');
    this.round.craneBroken();
    this.slowT = 0.9;
    this.phase = 'failed';
    this.phaseT = FAIL_HOLD - WRECK_HOLD;
  }

  private breakProp(st: StaticRt): void {
    if (st.broken) return;
    st.broken = true;
    Composite.remove(this.engine.world, st.body);
    const br = st.spec.breakable!;
    const playing = this.mode === 'playing';
    const loss = playing ? this.round.propertyDamage(br.penalty) : 0;
    this.emit({ type: 'propBroken', x: st.x, y: st.spec.top + st.spec.h / 2, spec: st.spec, loss });
    if (!playing) return;
    const ev: HumorEvent = st.spec.kind === 'van' ? 'vanHit' : st.spec.kind === 'coffee' ? 'coffeeHit' : 'propDamage';
    this.say(ev);
    if (br.major) this.registerMistake('damage');
    if (!this.job?.bonus) this.timePenalty(clamp((br.major ? 0.45 : 0.1) + br.penalty / 1200, 0, 1), st.x, st.spec.top - 20);
  }

  /** Vähentää peliaikaa mokan näyttävyyden mukaan (0 = pieni kolhu, 1 = täysi katastrofi). */
  private timePenalty(spectacle: number, x: number, y: number): void {
    if (this.mode !== 'playing' || this.round.over || this.craneBroken) return;
    const k = clamp(spectacle, 0, 1);
    const seconds = this.round.penalty(MIN_PENALTY + (MAX_PENALTY - MIN_PENALTY) * k * k);
    if (seconds <= 0 && !this.round.over) return;
    this.emit({ type: 'timePenalty', seconds, x, y, spectacle: k });
    if (this.round.over && this.phase !== 'failed') {
      // Aika loppui kesken noston: kuorma irti ja kierros päättyy, kun moka on nähty.
      if (this.cargo?.attached) this.detach();
      this.pointer.down = false;
      this.latched = false;
      this.phase = 'failed';
      this.phaseT = 0;
    }
  }

  private breakCargo(speed = 0): void {
    const c = this.cargo;
    if (!c) return;
    const b = c.body;
    // Näyttävyys: törmäysnopeus, kuorman koko ja lasi. Kevyt naarmu maksaa vähän, kova rysäys paljon.
    const fast = clamp((speed - safeSpeed(c.def)) / 500, 0, 1);
    const big = clamp(c.def.mass / 4000, 0, 1);
    const spectacle = clamp(0.25 + fast * 0.5 + big * 0.25 + (c.def.material === 'glass' ? 0.15 : 0), 0, 1);
    const penaltyAt = { x: b.position.x, y: b.bounds.min.y };
    this.emit({ type: 'cargoBroken', x: b.position.x, y: b.position.y, w: c.def.w, h: c.def.h, angle: b.angle, def: c.def });
    this.detach();
    Composite.remove(this.engine.world, b);
    this.cargo = null;
    this.pointer.down = false;
    this.latched = false;
    if (this.mode !== 'playing' || this.craneBroken) {
      if (this.craneBroken) return;
      this.phase = 'failed';
      this.phaseT = 0;
      return;
    }
    if (this.job?.bonus) {
      // Erikoiskentällä rikkoutuminen vain päättää kentän, kypärää ei menetetä.
      this.endBonus(false);
      return;
    }
    this.say(c.def.material === 'glass' ? 'breakGlass' : 'break');
    this.slowT = 0.75;
    this.registerMistake('broken');
    this.timePenalty(spectacle, penaltyAt.x, penaltyAt.y);
    this.phase = 'failed';
    this.phaseT = 0;
  }

  private registerMistake(reason: 'broken' | 'lost' | 'damage'): void {
    this.round.mistake();
    this.emit({ type: 'mistake', mistakes: this.round.mistakes, reason });
    if (this.round.mistakes === 2) this.say('lastChance');
    if (this.round.over && reason === 'damage' && this.phase !== 'failed') {
      // Vakava omaisuusvahinko voi päättää kierroksen kesken noston.
      if (this.cargo?.attached) this.detach();
      this.pointer.down = false;
      this.phase = 'failed';
      this.phaseT = 0;
      this.slowT = 0.6;
    }
  }

  // ---------------------------------------------------------------- vaiheet

  private updatePhase(h: number): void {
    if (this.mode === 'over') return;
    const c = this.cargo;
    switch (this.phase) {
      case 'idle': {
        if (this.mode === 'playing') {
          this.idleT += h;
          if (this.idleT > 13) {
            this.idleT = 0;
            this.say('idle');
          }
        }
        if (c && this.time - c.bornAt > 1 && this.isLost(c)) this.loseCargo();
        else if (c) this.maybeRight(c, h);
        break;
      }
      case 'reaching': {
        if (!c) break;
        this.reachT += h;
        const m = this.machine;
        const want = clampTip(m, c.body.position.x, c.body.bounds.min.y - m.ropeLen + 2);
        const d = Math.hypot(this.boom.tip.x - want.x, this.boom.tip.y - want.y);
        if (d < 22 || (this.reachT > 0.9 && d < 60)) this.attach();
        else if (this.reachT > 2.5) {
          this.phase = 'idle';
          this.pointer.down = false;
        }
        break;
      }
      case 'carrying': {
        if (c && this.isOutOfWorld(c)) this.loseCargo();
        break;
      }
      case 'released': {
        if (!c) break;
        if (this.isOutOfWorld(c)) {
          this.loseCargo();
          break;
        }
        const v = Body.getVelocity(c.body);
        const speed = Math.hypot(v.x, v.y) * 60;
        const spin = Math.abs(Body.getAngularVelocity(c.body)) * 60;
        if (speed < 14 && spin < 0.12) c.restT += h;
        else c.restT = 0;
        if (c.restT > 0.28 || this.phaseT > 6) this.evaluate(c);
        break;
      }
      case 'success': {
        if (this.phaseT >= SUCCESS_HOLD) {
          if (this.mode === 'playing' && this.round.machineIndex > this.machineIndex) this.startTransition();
          else this.nextJob();
        }
        break;
      }
      case 'failed': {
        if (this.phaseT >= FAIL_HOLD) {
          if (this.round.over) this.endRound();
          else this.nextJob();
        }
        break;
      }
      case 'transition':
        this.updateTransition(h);
        break;
    }
  }

  /**
   * Kaatunut mutta ehjä kuorma pomppaa takaisin pystyyn, jotta sen voi nostaa uudelleen.
   * Sarjakuvamainen oikaisu on tarkoituksella näkyvä: peli ei jää jumiin kyljelleen jääneeseen kuormaan.
   */
  private maybeRight(c: CargoRt, h: number): void {
    const ang = normAngle(c.body.angle);
    if (Math.abs(ang) < 0.3 || c.hops >= 4) return;
    const v = Body.getVelocity(c.body);
    const still = Math.hypot(v.x, v.y) * 60 < 14 && Math.abs(Body.getAngularVelocity(c.body)) * 60 < 0.12;
    c.restT = still ? c.restT + h : 0;
    if (c.restT < 0.3) return;
    const G = 1e6 * this.engine.gravity.scale;
    const rise = Math.max(c.def.w, c.def.h) * 0.5 + 16;
    const vy = Math.sqrt(2 * G * rise);
    const T = (2 * vy) / G;
    Body.setVelocity(c.body, { x: 0, y: -vy / 60 });
    Body.setAngularVelocity(c.body, -ang / T / 60);
    c.hops++;
    c.hopUntil = this.time + T + 0.5;
    c.restT = 0;
    c.dropHeight = 0;
    this.phase = 'released';
    this.phaseT = 0;
  }

  private isOutOfWorld(c: CargoRt): boolean {
    const p = c.body.position;
    return p.y > 300 || p.x < WORLD_LEFT - 20 || p.x > WORLD_RIGHT + 700;
  }

  private isLost(c: CargoRt): boolean {
    if (this.isOutOfWorld(c)) return true;
    const m = this.machine;
    const b = c.body;
    const want = { x: b.position.x, y: b.bounds.min.y - m.ropeLen + 2 };
    const got = clampTip(m, want.x, want.y);
    return Math.hypot(got.x - want.x, got.y - want.y) > 46;
  }

  private loseCargo(): void {
    const c = this.cargo;
    if (!c) return;
    this.detach();
    this.pointer.down = false;
    if (this.mode !== 'playing') {
      this.nextJob();
      return;
    }
    if (this.job?.bonus) {
      this.endBonus(false);
      return;
    }
    this.say('lost');
    this.slowT = 0;
    // Mitä kovempaa ja kauemmas kuorma lensi, sitä näyttävämpi moka.
    const v = Body.getVelocity(c.body);
    const fling = clamp(Math.hypot(v.x, v.y) * 60 / 900, 0, 1);
    const big = clamp(c.def.mass / 4000, 0, 1);
    const pos = c.body.position;
    this.registerMistake('lost');
    this.timePenalty(0.3 + fling * 0.45 + big * 0.25, clamp(pos.x, this.machineOffsetX - 200, this.machineOffsetX + 1600), Math.min(pos.y, -80));
    this.phase = 'failed';
    this.phaseT = 0.5;
  }

  /** Arvioi lasketun kuorman: onnistuminen, harhalasku tai menetys. */
  private evaluate(c: CargoRt): void {
    const job = this.job;
    if (!job) return;
    const z = this.zone;
    const b = c.body;
    const tol = (z.w - c.def.w) / 2 + 6;
    const dx = b.position.x - z.x;
    const ang = Math.abs(normAngle(b.angle));
    const onSurface = Math.abs(b.bounds.max.y - z.y) < 15;
    if (Math.abs(dx) <= tol && onSurface && ang < 0.3) {
      const quality = clamp(1 - Math.abs(dx) / tol, 0, 1);
      const perfect = Math.abs(dx) <= Math.max(5, job.slack * 0.15) && ang < 0.06;
      this.onSuccess(c, quality, perfect);
      return;
    }
    if (this.isLost(c)) {
      this.loseCargo();
      return;
    }
    c.misplacedCount++;
    const near = Math.abs(dx) < z.w * 0.5 + c.def.w * 0.5 + 60;
    this.emit({ type: 'misplaced', near });
    if (this.mode === 'playing') {
      if (c.dropHeight > 60) this.say('drop');
      else this.say(near ? 'nearMiss' : 'misplaced');
    }
    this.phase = 'idle';
    this.phaseT = 0;
    this.idleT = 0;
  }

  private onSuccess(c: CargoRt, quality: number, perfect: boolean): void {
    const job = this.job!;
    this.phase = 'success';
    this.phaseT = 0;
    const b = c.body;
    if (this.mode !== 'playing') {
      this.emit({
        type: 'success', x: b.position.x, y: b.bounds.min.y, quality,
        result: { points: 0, timeAdded: 0, multiplier: 1, streak: 0, perfect, upgraded: false, machineIndex: this.machineIndex },
      });
      return;
    }
    if (job.bonus) {
      this.onBonusSuccess(c);
      return;
    }
    const wasFirst = this.round.lifts === 0;
    // Onnistunut nosto antaa kuskille hetken huoltaa konetta: pienet kolhut eivät kasaannu loputtomiin.
    this.craneHp = Math.min(100, this.craneHp + 1);
    this.lastDamageEmit = Math.max(this.lastDamageEmit, Math.ceil(this.craneHp / 10) * 10);
    const result = this.round.success(job.difficulty, quality, perfect);
    if (!this.bonusPending) {
      if (!this.bonusDone && this.round.lifts >= BONUS_AFTER_LIFTS) this.bonusPending = 'sweater';
      else if (!this.santaDone && this.round.lifts >= SANTA_AFTER_LIFTS) this.bonusPending = 'santa';
    }
    this.emit({ type: 'success', x: b.position.x, y: b.bounds.min.y, quality, result });
    if (!this.recordSaid && this.previousBest > 0 && this.round.score > this.previousBest) {
      this.recordSaid = true;
      this.emit({ type: 'record' });
      this.say('record');
      return;
    }
    if (job.lastLiftGag) {
      this.oneMorePending = true;
    }
    if (this.machineIndex === 3 && !this.pinkPraised) {
      this.pinkPraised = true;
      this.say('pinkPraise');
      return;
    }
    if (result.upgraded) return; // uuden koneen repliikki tulee vaihdon yhteydessä
    if (wasFirst) this.say('firstSuccess');
    else if (result.streak === 5) this.say('combo5');
    else if (c.dropHeight > 70) this.say('drop', 0.8);
    else if (result.streak >= 3 && result.streak % 2 === 1) this.say('combo', 0.8);
    else if (perfect) this.say('perfect', 0.85);
    else this.say('good', 0.6);
  }

  /** Villapaita on työnjohtajan päällä. */
  private onBonusSuccess(c: CargoRt): void {
    const b = c.body;
    if (this.job?.bonus === 'santa') {
      // Pukki jää katolle vilkuttamaan: kuorma pysyy paikallaan.
      const r = this.round.bonus(SANTA_POINTS, SANTA_SECONDS);
      this.santaHappy = true;
      this.phase = 'success';
      this.phaseT = SUCCESS_HOLD - BONUS_HOLD;
      this.emit({ type: 'bonusEnd', success: true, x: b.position.x, y: b.bounds.min.y, points: r.points, timeAdded: r.timeAdded, kind: 'santa' });
      this.say('santaHappy');
      return;
    }
    const r = this.round.bonus(BONUS_POINTS, BONUS_SECONDS);
    Composite.remove(this.engine.world, b);
    this.cargo = null;
    this.sweaterWorn = true;
    this.phase = 'success';
    this.phaseT = SUCCESS_HOLD - BONUS_HOLD;
    this.emit({ type: 'bonusEnd', success: true, x: b.position.x, y: b.bounds.min.y, points: r.points, timeAdded: r.timeAdded, kind: 'sweater' });
    this.say('tickle');
  }

  /** Bonusaika loppui tai paita katosi: ei rangaistusta, työt jatkuvat. */
  private endBonus(success: boolean): void {
    if (success || !this.job?.bonus) return;
    const z = this.zone;
    if (this.cargo?.attached) this.detach();
    this.pointer.down = false;
    this.latched = false;
    this.bonusT = 0;
    const kind = this.job.bonus;
    this.emit({ type: 'bonusEnd', success: false, x: z.x, y: z.y, points: 0, timeAdded: 0, kind });
    this.say(kind === 'santa' ? 'santaMiss' : 'bonusMiss');
    this.phase = 'failed';
    this.phaseT = 0;
  }

  /** Testien ja demotilan apu: aloittaa bonuskentän heti. */
  debugStartBonus(kind: BonusKind = 'sweater'): void {
    this.bonusPending = kind;
    this.bonusDone = false;
    this.santaDone = false;
    this.phase = 'idle';
    this.nextJob();
  }

  private startTransition(): void {
    this.transitionTo = this.round.machineIndex;
    this.phase = 'transition';
    this.phaseT = 0;
    this.transitionT = 0;
    this.swapped = false;
    this.emit({ type: 'upgradeStart', from: this.machineIndex, to: this.transitionTo });
  }

  private updateTransition(h: number): void {
    this.transitionT += h;
    const t = this.transitionT;
    const prev = this.machineOffsetX;
    if (!this.swapped) {
      const k = clamp(t / TRANSITION_SWAP, 0, 1);
      this.machineOffsetX = -780 * k * k;
      if (t >= TRANSITION_SWAP) {
        this.swapped = true;
        this.clearJob();
        this.setMachine(this.transitionTo);
        this.machineOffsetX = -780;
        this.emit({ type: 'upgradeSwap', machineIndex: this.machineIndex });
        const key = `machine${this.machineIndex + 1}` as HumorEvent;
        if (this.oneMorePending) {
          this.oneMorePending = false;
          this.say('oneMore');
        } else if (!this.say(key)) {
          this.say('newMachine');
        }
      }
    } else {
      const k = clamp((t - TRANSITION_SWAP) / (TRANSITION_TIME - TRANSITION_SWAP - 0.25), 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      this.machineOffsetX = -780 * (1 - e);
    }
    this.wheelSpin += (this.machineOffsetX - prev) / this.machine.wheelR;
    if (t >= TRANSITION_TIME) {
      this.machineOffsetX = 0;
      this.emit({ type: 'upgradeEnd', machineIndex: this.machineIndex });
      this.nextJob();
    }
  }

  private endRound(): void {
    if (this.mode === 'over') return;
    if (this.cargo?.attached) this.detach();
    this.pointer.down = false;
    this.latched = false;
    this.mode = 'over';
    this.setOverload(false);
    if (!this.round.over) this.round.over = true;
    const summary = this.round.summary();
    if (summary.reason !== 'crane') this.say(summary.reason === 'mistakes' ? 'gameOver' : 'timeUp');
    this.emit({ type: 'roundEnd', summary });
  }

  // ---------------------------------------------------------------- apurit

  private emit(e: SimEvent): void {
    this.events.push(e);
    if (this.events.length > 400) this.events.splice(0, 200);
  }

  private say(event: HumorEvent, chance = 1): boolean {
    if (this.mode === 'attract') return false;
    const line = this.humor.say(event, this.time, chance);
    if (!line) return false;
    this.emit({ type: 'say', line });
    return true;
  }

  /** Voiko koukku tarttua kuormaan sen nykyisessä paikassa. */
  canGrab(): boolean {
    const c = this.cargo;
    return !!c && this.phase === 'idle' && canReachTip(this.machine, c.body.position.x, c.body.bounds.min.y - this.machine.ropeLen, -40);
  }
}
