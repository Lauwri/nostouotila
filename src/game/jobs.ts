import { CARGO, SANTA, SWEATER, cargoById, type CargoDef } from './cargo';
import type { HumorEvent } from './dialogue';
import {
  LIFTS_PER_MACHINE, MACHINES, allowedLoad, canReachTip, frontX, maxReachForMass, tipRangeX, tipTopY,
  type MachineDef,
} from './machines';
import { Rng, clamp } from './rng';

/** Proseduraalinen nostotehtävien generointi. Puhdasta logiikkaa, testattavissa ilman selainta. */
export const WORLD_LEFT = -300;
export const WORLD_RIGHT = 1560;

export type Weather = 'clear' | 'rain' | 'snow';
export type Template =
  | 'ground' | 'unload' | 'platform' | 'stack' | 'trees' | 'roof' | 'slot' | 'pedestal' | 'clutter' | 'bonus';
export type StaticKind =
  | 'building' | 'foundation' | 'trailer' | 'container' | 'wall' | 'tree' | 'van' | 'fence'
  | 'gnome' | 'mailbox' | 'coffee' | 'flowers' | 'barrels' | 'pedestal' | 'scaffold'
  | 'snowman' | 'greenhouse' | 'crate' | 'bags' | 'dock' | 'foreman';
export type ZoneKind = 'ground' | 'platform' | 'roof' | 'slot' | 'stack' | 'pedestal';

export interface Breakable {
  /** Törmäysnopeus (yks./s, massakorjattu), jolla kohde hajoaa. */
  tough: number;
  penalty: number;
  /** Vakava vahinko vie myös kypärän. */
  major: boolean;
}

export interface StaticSpec {
  id: number;
  kind: StaticKind;
  /** Keskikohdan x. */
  x: number;
  /** Yläpinnan y (ylöspäin negatiivinen). */
  top: number;
  w: number;
  h: number;
  breakable?: Breakable;
  variant: number;
}

export interface Zone {
  x: number;
  y: number;
  w: number;
  kind: ZoneKind;
}

export type JobMove =
  | { type: 'van'; staticId: number; fromX: number; toX: number; zoneFromX: number; zoneFromW: number }
  | { type: 'customer'; xs: number[] };

/** Erikoiskentät: villapaita työnjohtajalle tai joulupukki reessään katolle. */
export type BonusKind = 'sweater' | 'santa';

export interface Job {
  cargo: CargoDef;
  pickup: { x: number; y: number };
  zone: Zone;
  statics: StaticSpec[];
  /** Dynaamiset pinon pohjakappaleet (sama kuormatyyppi). */
  bases: { x: number; y: number }[];
  wind: number;
  weather: Weather;
  move: JobMove | null;
  template: Template;
  intro: HumorEvent | null;
  difficulty: number;
  slack: number;
  assist: number;
  lastLiftGag: boolean;
  /** Bonuskenttä: villapaita työnjohtajan päälle. */
  bonus?: BonusKind;
}

export const ENV_COUNT = 6;
export const SCENARIO_TITLES = [
  'Viiden minuutin homma', 'Sauna väärinpäin', 'Perjantai 14:55',
  'Pink Power', 'Halvin tarjous', 'Chrome King',
] as const;

const SLACK = [56, 46, 38, 32, 27, 24];
const ASSIST = [0.75, 0.6, 0.48, 0.38, 0.3, 0.22];

const BREAKABLES: Partial<Record<StaticKind, Breakable>> = {
  fence: { tough: 97, penalty: 100, major: false },
  barrels: { tough: 109, penalty: 100, major: false },
  mailbox: { tough: 71, penalty: 100, major: false },
  coffee: { tough: 67, penalty: 150, major: false },
  flowers: { tough: 63, penalty: 100, major: false },
  gnome: { tough: 55, penalty: 100, major: false },
  snowman: { tough: 46, penalty: 100, major: false },
  greenhouse: { tough: 101, penalty: 250, major: false },
  van: { tough: 181, penalty: 300, major: true },
};

const DIMS: Partial<Record<StaticKind, [number, number]>> = {
  crate: [72, 60], bags: [112, 70], fence: [124, 66], barrels: [86, 62], mailbox: [30, 78],
  coffee: [92, 56], flowers: [104, 32], gnome: [36, 58], snowman: [62, 92], greenhouse: [150, 128],
  van: [200, 104],
};

const OBSTACLES: StaticKind[][] = [
  ['crate', 'bags', 'fence', 'barrels'],
  ['fence', 'flowers', 'crate', 'gnome'],
  ['crate', 'bags', 'barrels', 'fence'],
  ['crate', 'barrels', 'bags'],
  ['bags', 'crate', 'snowman', 'barrels'],
  ['crate', 'barrels', 'fence', 'bags'],
];
const PROPS: StaticKind[][] = [
  ['mailbox', 'coffee', 'flowers', 'fence'],
  ['gnome', 'greenhouse', 'flowers', 'mailbox'],
  ['coffee', 'barrels', 'fence'],
  ['barrels', 'coffee'],
  ['snowman', 'coffee', 'barrels'],
  ['coffee', 'barrels', 'fence'],
];

export interface GenInput {
  machineIndex: number;
  /** Tähän mennessä onnistuneet nostot. */
  liftIndex: number;
  rng: Rng;
  /** Viimeksi nähdyt kuormat, joita vältetään. */
  recent?: readonly string[];
  /** Testejä varten: pakottaa tietyn kuorman. */
  forceCargo?: string;
}

interface Ctx {
  m: MachineDef;
  mi: number;
  cargo: CargoDef;
  rng: Rng;
  slack: number;
  zoneW: number;
  nextId: number;
  liftIndex: number;
}

function rangeAt(g: Ctx, surfaceH: number): [number, number] | null {
  const { m, cargo } = g;
  const r = tipRangeX(m, -(surfaceH + cargo.h + m.ropeLen), 14);
  if (!r) return null;
  const lo = Math.max(r[0], frontX(m) + 46 + cargo.w / 2);
  const hi = Math.min(r[1] - 36, maxReachForMass(m, cargo.mass) - 8, WORLD_RIGHT - 140);
  return lo + 4 < hi ? [lo, hi] : null;
}

function mkStatic(g: Ctx, kind: StaticKind, x: number, top: number, w: number, h: number): StaticSpec {
  return { id: g.nextId++, kind, x, top, w, h, breakable: BREAKABLES[kind], variant: g.rng.int(0, 3) };
}

function mkDecor(g: Ctx, kind: StaticKind, x: number): StaticSpec {
  const [w, h] = DIMS[kind] ?? [70, 60];
  return mkStatic(g, kind, x, -h, w, h);
}

function baseJob(g: Ctx, template: Template): Job {
  return {
    cargo: g.cargo, pickup: { x: 0, y: 0 }, zone: { x: 0, y: 0, w: g.zoneW, kind: 'ground' },
    statics: [], bases: [], wind: 0, weather: 'clear', move: null, template, intro: null,
    difficulty: 0, slack: g.slack, assist: ASSIST[g.mi], lastLiftGag: false,
  };
}

/** Kaksi maassa olevaa paikkaa (lähi ja kauko), joiden väliin jää tilaa. */
function twoSpots(g: Ctx, sep: number): [number, number] | null {
  const r = rangeAt(g, 0);
  if (!r) return null;
  const free = r[1] - r[0] - sep;
  if (free < 0) return null;
  return [r[0] + g.rng.range(0, free * 0.4), r[1] - g.rng.range(0, free * 0.4)];
}

function addMidObstacle(g: Ctx, job: Job, aEdge: number, bEdge: number, p: number): void {
  if (!g.rng.chance(p)) return;
  const kind = g.rng.pick(OBSTACLES[g.mi]);
  const [w] = DIMS[kind] ?? [70, 60];
  const lo = aEdge + 34 + w / 2;
  const hi = bEdge - 34 - w / 2;
  if (hi <= lo) return;
  job.statics.push(mkDecor(g, kind, g.rng.range(lo, hi)));
}

function addFarProp(g: Ctx, job: Job, edge: number, p: number): void {
  if (!g.rng.chance(p)) return;
  const kind = g.rng.pick(PROPS[g.mi]);
  const [w] = DIMS[kind] ?? [70, 60];
  const x = edge + g.rng.range(30, 60) + w / 2;
  if (x + w / 2 > WORLD_RIGHT - 30) return;
  job.statics.push(mkDecor(g, kind, x));
}

const pObstacle = (g: Ctx): number => (g.liftIndex === 0 ? 0 : [0.7, 0.8, 0.85, 0.9, 0.95, 0.95][g.mi]);
const pProp = (g: Ctx): number => (g.liftIndex === 0 ? 0 : [0.7, 0.8, 0.8, 0.8, 0.9, 0.9][g.mi]);

/**
 * Lisäesteet: pihalle ripotellaan tavaraa, laatikoita ja tynnyreitä noston reitille ja sen
 * ympärille. Jokainen lisäys pidetään vain, jos nosto on edelleen suoritettavissa.
 */
function addExtraObstacles(g: Ctx, job: Job, m: MachineDef): void {
  if (g.liftIndex === 0 || job.template === 'bonus') return;
  const want = Math.min(4, 1 + Math.floor(g.mi / 2) + (g.rng.chance(0.5) ? 1 : 0));
  const kinds = [...OBSTACLES[g.mi], ...PROPS[g.mi].filter((k) => k !== 'greenhouse')];
  const busy: [number, number][] = job.statics.map((s) => [s.x - s.w / 2, s.x + s.w / 2]);
  const cw = job.cargo.w;
  busy.push([job.pickup.x - cw / 2 - 26, job.pickup.x + cw / 2 + 26]);
  const zx = job.move?.type === 'customer' ? job.move.xs : [job.zone.x];
  for (const x of zx) busy.push([x - job.zone.w / 2 - 22, x + job.zone.w / 2 + 22]);
  for (const b of job.bases) busy.push([b.x - cw / 2 - 20, b.x + cw / 2 + 20]);
  if (job.move?.type === 'van') busy.push([job.move.toX - 130, job.move.toX + 130]);
  const lo = frontX(m) + 60;
  const hi = WORLD_RIGHT - 50;
  let placed = 0;
  for (let i = 0; i < want * 6 && placed < want; i++) {
    const kind = g.rng.pick(kinds);
    const [w] = DIMS[kind] ?? [70, 60];
    const x = g.rng.range(lo + w / 2, hi - w / 2);
    if (busy.some(([a, b]) => x + w / 2 + 16 > a && x - w / 2 - 16 < b)) continue;
    const spec = mkDecor(g, kind, x);
    job.statics.push(spec);
    if (validateJob(job, m).length > 0) {
      job.statics.pop();
      continue;
    }
    busy.push([x - w / 2, x + w / 2]);
    placed++;
  }
}

function tplGround(g: Ctx, opts: { van?: boolean; customer?: boolean } = {}): Job | null {
  const { cargo, zoneW } = g;
  const extra = opts.customer ? 90 : 0;
  const spots = twoSpots(g, cargo.w / 2 + zoneW / 2 + 110 + extra);
  if (!spots) return null;
  const zoneFar = opts.van || opts.customer ? true : g.rng.chance(0.7);
  const job = baseJob(g, 'ground');
  job.pickup.x = zoneFar ? spots[0] : spots[1];
  job.zone.x = zoneFar ? spots[1] : spots[0];
  const [lo, hi] = zoneFar ? [job.pickup.x + cargo.w / 2, job.zone.x - zoneW / 2 - extra]
    : [job.zone.x + zoneW / 2, job.pickup.x - cargo.w / 2];
  if (opts.van) {
    const van = mkDecor(g, 'van', WORLD_RIGHT + 260);
    job.statics.push(van);
    const fromW = zoneW + 70;
    job.move = {
      type: 'van', staticId: van.id, fromX: van.x, toX: job.zone.x + zoneW / 2 + 16 + van.w / 2,
      zoneFromX: job.zone.x + 35, zoneFromW: fromW,
    };
    job.intro = 'van';
  } else {
    if (opts.customer) {
      const f = job.zone.x;
      job.move = { type: 'customer', xs: [f - 26, f - 84, f] };
      job.intro = 'customerMove';
    }
    addMidObstacle(g, job, lo, hi, pObstacle(g));
    if (zoneFar) addFarProp(g, job, job.zone.x + zoneW / 2, pProp(g));
  }
  return job;
}

function tplUnload(g: Ctx): Job | null {
  const { cargo, zoneW } = g;
  const H = g.rng.int(62, 78);
  const rH = rangeAt(g, H);
  const r0 = rangeAt(g, 0);
  if (!rH || !r0) return null;
  const tw = Math.max(cargo.w + 70, 190);
  const job = baseJob(g, 'unload');
  const trailerFar = g.rng.chance(0.5);
  if (trailerFar) {
    job.pickup.x = rH[1] - g.rng.range(0, 40);
    job.zone.x = r0[0] + zoneW / 2 - cargo.w / 2 + g.rng.range(4, 50);
    if (job.pickup.x - tw / 2 - (job.zone.x + zoneW / 2) < 60) return null;
    addMidObstacle(g, job, job.zone.x + zoneW / 2, job.pickup.x - tw / 2, pObstacle(g) * 0.6);
  } else {
    job.pickup.x = Math.max(rH[0], frontX(g.m) + 40 + tw / 2) + g.rng.range(0, 30);
    job.zone.x = r0[1] - g.rng.range(0, 60);
    if (job.zone.x - zoneW / 2 - (job.pickup.x + tw / 2) < 60) return null;
    addMidObstacle(g, job, job.pickup.x + tw / 2, job.zone.x - zoneW / 2, pObstacle(g) * 0.6);
    addFarProp(g, job, job.zone.x + zoneW / 2, pProp(g));
  }
  job.pickup.y = -H;
  job.statics.push(mkStatic(g, 'trailer', job.pickup.x, -H, tw, H));
  return job;
}

function platformChoice(g: Ctx): [StaticKind, number] {
  const r = g.rng;
  switch (g.mi) {
    case 0: return r.chance(0.5) ? ['trailer', r.int(62, 78)] : ['foundation', r.int(26, 40)];
    case 1: return r.chance(0.5) ? ['dock', r.int(36, 58)] : ['foundation', r.int(28, 44)];
    case 2: return r.weighted([[['container', 124], 1], [['scaffold', r.int(150, 230)], 1.4], [['trailer', r.int(64, 80)], 0.6]] as const) as [StaticKind, number];
    case 3: return r.weighted([[['container', 124], 1], [['dock', r.int(96, 130)], 1], [['scaffold', r.int(170, 260)], 1]] as const) as [StaticKind, number];
    case 4: return r.weighted([[['container', 124], 1], [['scaffold', r.int(190, 290)], 1.3]] as const) as [StaticKind, number];
    default: return r.weighted([[['scaffold', r.int(210, 330)], 1.4], [['container', 124], 0.7]] as const) as [StaticKind, number];
  }
}

function tplPlatform(g: Ctx): Job | null {
  const { cargo, zoneW } = g;
  const [kind, H] = platformChoice(g);
  const rH = rangeAt(g, H);
  const r0 = rangeAt(g, 0);
  if (!rH || !r0) return null;
  const pw = Math.max(zoneW + g.rng.range(24, 70), kind === 'container' ? 230 : 0);
  const job = baseJob(g, 'platform');
  job.zone.kind = 'platform';
  job.zone.y = -H;
  job.zone.x = rH[1] - g.rng.range(0, (rH[1] - rH[0]) * 0.25);
  const leftEdge = job.zone.x - pw / 2;
  const maxPick = leftEdge - cargo.w / 2 - 60;
  if (maxPick < r0[0]) return null;
  job.pickup.x = g.rng.range(r0[0], Math.min(maxPick, r0[0] + 120));
  job.statics.push(mkStatic(g, kind, job.zone.x, -H, pw, H));
  addMidObstacle(g, job, job.pickup.x + cargo.w / 2, leftEdge, pObstacle(g) * 0.7);
  return job;
}

function tplStack(g: Ctx): Job | null {
  const { cargo, zoneW } = g;
  if (!cargo.stackable) return null;
  const n = g.mi >= 2 && cargo.h < 90 && g.rng.chance(0.4) ? 2 : 1;
  const H = n * cargo.h;
  const rH = rangeAt(g, H);
  const r0 = rangeAt(g, 0);
  if (!rH || !r0) return null;
  const job = baseJob(g, 'stack');
  job.zone.kind = 'stack';
  job.zone.y = -H;
  job.zone.x = rH[1] - g.rng.range(0, (rH[1] - rH[0]) * 0.3);
  const maxPick = job.zone.x - zoneW / 2 - cargo.w / 2 - 70;
  if (maxPick < r0[0]) return null;
  job.pickup.x = g.rng.range(r0[0], Math.min(maxPick, r0[0] + 140));
  for (let i = 0; i < n; i++) job.bases.push({ x: job.zone.x, y: -i * cargo.h });
  job.intro = 'stack';
  addFarProp(g, job, job.zone.x + zoneW / 2, pProp(g) * 0.7);
  return job;
}

function tplTrees(g: Ctx, customer: boolean): Job | null {
  const { cargo, zoneW } = g;
  const shift = customer ? 60 : 0;
  const pad = customer ? 15 : 22;
  const tw = 28;
  const r0 = rangeAt(g, 0);
  if (!r0) return null;
  const job = baseJob(g, 'trees');
  job.zone.x = r0[1] - g.rng.range(0, 26);
  const leftTree = job.zone.x - shift - zoneW / 2 - pad - tw / 2;
  const rightTree = job.zone.x + zoneW / 2 + pad + tw / 2;
  const maxPick = leftTree - tw / 2 - cargo.w / 2 - 40;
  if (maxPick < r0[0]) return null;
  job.pickup.x = g.rng.range(r0[0], Math.min(maxPick, r0[0] + 90));
  const th = g.rng.int(150, 200);
  const th2 = g.rng.int(150, 200);
  job.statics.push(mkStatic(g, 'tree', leftTree, -th, tw, th));
  job.statics.push(mkStatic(g, 'tree', rightTree, -th2, tw, th2));
  if (customer) {
    const f = job.zone.x;
    job.move = { type: 'customer', xs: [f - 20, f - shift, f] };
    job.intro = 'customerMove';
  }
  return job;
}

const ROOF_H: [number, number][] = [[150, 190], [170, 240], [200, 310], [240, 350], [280, 420], [320, 540]];

function tplRoof(g: Ctx): Job | null {
  const { cargo, zoneW } = g;
  const r0 = rangeAt(g, 0);
  if (!r0) return null;
  const [h0, h1] = ROOF_H[g.mi];
  const H = g.rng.int(h0, h1);
  const rH = rangeAt(g, H);
  if (!rH) return null;
  const job = baseJob(g, 'roof');
  job.zone.kind = 'roof';
  job.zone.y = -H;
  job.zone.x = rH[1] - g.rng.range(0, (rH[1] - rH[0]) * 0.35);
  const bx = job.zone.x - zoneW / 2 - g.rng.range(16, 46);
  if (bx < frontX(g.m) + 190) return null;
  const maxPick = Math.min(r0[1], bx - cargo.w / 2 - 46);
  if (maxPick < r0[0]) return null;
  job.pickup.x = g.rng.range(r0[0], maxPick);
  const bw = WORLD_RIGHT + 240 - bx;
  job.statics.push(mkStatic(g, 'building', bx + bw / 2, -H, bw, H));
  job.intro = 'roof';
  addMidObstacle(g, job, job.pickup.x + cargo.w / 2, bx, pObstacle(g) * 0.5);
  return job;
}

function tplSlot(g: Ctx): Job | null {
  const { cargo, zoneW } = g;
  const t = 34;
  const raised = g.mi >= 4 && g.rng.chance(0.35);
  const baseH = raised ? g.rng.int(60, 120) : 0;
  const rH = rangeAt(g, baseH);
  const r0 = rangeAt(g, 0);
  if (!rH || !r0) return null;
  const wh = Math.round(clamp(cargo.h * g.rng.range(0.55, 0.95), 46, 170));
  const job = baseJob(g, 'slot');
  job.zone.kind = 'slot';
  job.zone.y = -baseH;
  job.zone.x = Math.min(rH[1] - g.rng.range(0, 50), WORLD_RIGHT - 200);
  const outerL = job.zone.x - zoneW / 2 - t - (raised ? 12 : 0);
  const maxPick = outerL - cargo.w / 2 - 54;
  if (maxPick < r0[0]) return null;
  job.pickup.x = g.rng.range(r0[0], Math.min(maxPick, r0[0] + 120));
  if (raised) job.statics.push(mkStatic(g, 'dock', job.zone.x, -baseH, zoneW + 2 * t + 24, baseH));
  job.statics.push(mkStatic(g, 'wall', job.zone.x - zoneW / 2 - t / 2, -(baseH + wh), t, wh));
  job.statics.push(mkStatic(g, 'wall', job.zone.x + zoneW / 2 + t / 2, -(baseH + wh), t, wh));
  job.intro = 'slot';
  addMidObstacle(g, job, job.pickup.x + cargo.w / 2, outerL, pObstacle(g) * 0.5);
  return job;
}

function tplPedestal(g: Ctx): Job | null {
  const { cargo, zoneW } = g;
  const H = g.mi >= 5 ? g.rng.int(90, 240) : g.rng.int(70, 170);
  const rH = rangeAt(g, H);
  const r0 = rangeAt(g, 0);
  if (!rH || !r0) return null;
  // Korkea kuorma tarvitsee leveämmän jalustan pysyäkseen pystyssä.
  const pw = Math.max(66, Math.round(cargo.w * (cargo.h > cargo.w * 1.2 ? 0.9 : 0.62)));
  const job = baseJob(g, 'pedestal');
  job.zone.kind = 'pedestal';
  job.zone.y = -H;
  job.zone.x = rH[1] - g.rng.range(0, (rH[1] - rH[0]) * 0.3);
  const maxPick = job.zone.x - zoneW / 2 - cargo.w / 2 - 70;
  if (maxPick < r0[0]) return null;
  job.pickup.x = g.rng.range(r0[0], Math.min(maxPick, r0[0] + 160));
  job.statics.push(mkStatic(g, 'pedestal', job.zone.x, -H, pw, H));
  addMidObstacle(g, job, job.pickup.x + cargo.w / 2, job.zone.x - zoneW / 2, pObstacle(g) * 0.6);
  return job;
}

function tplClutter(g: Ctx): Job | null {
  const { cargo, zoneW } = g;
  const H = 124;
  const cw = Math.max(cargo.w + 40, 230);
  const rH = rangeAt(g, H);
  const r0 = rangeAt(g, 0);
  if (!rH || !r0) return null;
  const job = baseJob(g, 'clutter');
  const pickFar = g.rng.chance(0.5);
  let a: number;
  let b: number;
  if (pickFar) {
    job.pickup.x = rH[1] - g.rng.range(0, 40);
    job.zone.x = r0[0] + zoneW / 2 - cargo.w / 2 + g.rng.range(6, 40);
    a = job.zone.x + zoneW / 2;
    b = job.pickup.x - cw / 2;
  } else {
    job.pickup.x = Math.max(rH[0], frontX(g.m) + 46 + cw / 2) + g.rng.range(0, 24);
    job.zone.x = r0[1] - g.rng.range(0, 50);
    a = job.pickup.x + cw / 2;
    b = job.zone.x - zoneW / 2;
  }
  if (b - a < 70) return null;
  job.pickup.y = -H;
  job.statics.push(mkStatic(g, 'container', job.pickup.x, -H, cw, H));
  // Väliin jää milloin mitäkin: halvimman tarjouksen logistiikkaa.
  const kinds: StaticKind[] = ['bags', 'crate', 'barrels', g.mi === 4 ? 'snowman' : 'fence'];
  let x = a + 30;
  let placed = 0;
  while (placed < 2) {
    const kind = g.rng.pick(kinds);
    const [w] = DIMS[kind] ?? [70, 60];
    x += w / 2 + g.rng.range(0, 30);
    if (x + w / 2 > b - 30) break;
    job.statics.push(mkDecor(g, kind, x));
    x += w / 2 + 36;
    placed++;
  }
  if (!pickFar) addFarProp(g, job, job.zone.x + zoneW / 2, pProp(g));
  job.intro = 'clutter';
  return job;
}

const TEMPLATE_BASE: Record<Template, number> = {
  ground: 0, unload: 0.06, platform: 0.1, stack: 0.15, trees: 0.2, roof: 0.3, slot: 0.38,
  pedestal: 0.42, clutter: 0.32, bonus: 0.2,
};

/** Työnjohtajan mitat bonuskentällä (törmäyskappale: hartiat ja pää). */
export const FOREMAN_W = 74;
export const FOREMAN_H = 172;

/**
 * Bonuskenttä: työnjohtajalla on kylmä. Villapaita nostetaan maasta ja lasketaan hänen päälleen.
 * Ei tuulta, ei esteitä, reilu toleranssi.
 */
export function generateBonusJob(machineIndex: number, rng: Rng): Job {
  const mi = clamp(machineIndex, 0, MACHINES.length - 1);
  const m = MACHINES[mi];
  const cargo = SWEATER;
  const slack = 52;
  const g: Ctx = { m, mi, cargo, rng, slack, zoneW: cargo.w + slack, nextId: 1, liftIndex: 0 };
  const rH = rangeAt(g, FOREMAN_H);
  const r0 = rangeAt(g, 0);
  const job = baseJob(g, 'bonus');
  job.bonus = 'sweater';
  job.assist = Math.max(0.8, ASSIST[mi]);
  job.intro = 'bonusStart';
  if (rH && r0) {
    const fx = rH[0] + (rH[1] - rH[0]) * rng.range(0.45, 0.7);
    const maxPick = fx - FOREMAN_W / 2 - cargo.w / 2 - 80;
    job.pickup.x = clamp(r0[0] + rng.range(0, 60), r0[0], Math.max(r0[0], maxPick));
    job.zone = { x: fx, y: -FOREMAN_H, w: g.zoneW, kind: 'pedestal' };
  } else {
    job.pickup.x = frontX(m) + 120;
    job.zone = { x: frontX(m) + 420, y: -FOREMAN_H, w: g.zoneW, kind: 'pedestal' };
  }
  job.statics.push(mkStatic(g, 'foreman', job.zone.x, -FOREMAN_H, FOREMAN_W, FOREMAN_H));
  job.difficulty = TEMPLATE_BASE.bonus;
  return job;
}

/** Joulupukkikenttä: pukki reessään nostetaan maasta talon katolle. */
export function generateSantaJob(machineIndex: number, rng: Rng): Job {
  const mi = clamp(machineIndex, 0, MACHINES.length - 1);
  const m = MACHINES[mi];
  const cargo = SANTA;
  const slack = 56;
  for (let attempt = 0; attempt < 40; attempt++) {
    const g: Ctx = { m, mi, cargo, rng, slack, zoneW: cargo.w + slack, nextId: 1, liftIndex: 1 };
    const job = tplRoof(g);
    if (!job) continue;
    job.statics = job.statics.filter((s) => s.kind === 'building');
    job.template = 'bonus';
    job.bonus = 'santa';
    job.assist = Math.max(0.8, ASSIST[mi]);
    job.intro = 'santaStart';
    job.weather = 'snow';
    job.wind = 0;
    job.difficulty = TEMPLATE_BASE.bonus;
    if (validateJob(job, m).length === 0) return job;
  }
  // Varalla: maasta maahan, jos kattoa ei saada mahtumaan.
  const g: Ctx = { m, mi, cargo, rng, slack, zoneW: cargo.w + slack, nextId: 1, liftIndex: 1 };
  const job = simpleFallback(g);
  job.template = 'bonus';
  job.bonus = 'santa';
  job.assist = Math.max(0.8, ASSIST[mi]);
  job.intro = 'santaStart';
  job.weather = 'snow';
  job.difficulty = TEMPLATE_BASE.bonus;
  return job;
}

const TEMPLATE_WEIGHTS: (readonly [Template, number])[][] = [
  [['ground', 3], ['unload', 2], ['platform', 2], ['stack', 1.5]],
  [['ground', 1.5], ['trees', 3], ['platform', 2], ['stack', 1], ['unload', 1]],
  [['roof', 4], ['platform', 2], ['stack', 1], ['slot', 1], ['unload', 0.6]],
  [['slot', 4], ['roof', 2], ['platform', 1.5], ['stack', 0.8], ['clutter', 1]],
  [['clutter', 4], ['slot', 2], ['roof', 1.5], ['pedestal', 1.5], ['platform', 1]],
  [['pedestal', 3], ['roof', 3], ['slot', 2], ['clutter', 1.5], ['platform', 1]],
];

function pickCargo(inp: GenInput): CargoDef {
  const { machineIndex: mi, liftIndex, rng } = inp;
  const first = liftIndex === mi * LIFTS_PER_MACHINE;
  if (liftIndex === 0) return cargoById('eurolava');
  if (first && mi === 1) return cargoById('sauna');
  if (first && mi === 2) return cargoById('ivkone');
  if (first && mi === 3) return cargoById('moottori');
  const recent = inp.recent ?? [];
  const tier = mi + 1;
  const pool: [CargoDef, number][] = [];
  for (const d of CARGO) {
    if (recent.includes(d.id)) continue;
    if (d.tier === tier) pool.push([d, 1]);
    else if (d.tier === tier - 1 && mi < 5) pool.push([d, 0.22]);
  }
  if (pool.length === 0) return rng.pick(CARGO.filter((d) => d.tier === tier));
  return rng.weighted(pool);
}

function windFor(mi: number, liftIndex: number, rng: Rng, template: Template): number {
  const ranges: [number, number][] = [[0.04, 0.14], [0.14, 0.3], [0.38, 0.66], [0.24, 0.46], [0.36, 0.64], [0.52, 0.8]];
  if (liftIndex === 0) return 0;
  let [a, b] = ranges[mi];
  if (template === 'roof') b += 0.08;
  if (mi === 5) {
    const extra = clamp((liftIndex - 20) * 0.015, 0, 0.2);
    a += extra;
    b += extra;
  }
  const mag = rng.range(a, b);
  return rng.chance(0.5) ? mag : -mag;
}

function weatherFor(mi: number, rng: Rng): Weather {
  if (mi === 4) return 'snow';
  if (mi === 0) return rng.chance(0.08) ? 'rain' : 'clear';
  return rng.chance(mi === 3 ? 0.12 : 0.24) ? 'rain' : 'clear';
}

function finish(g: Ctx, job: Job): Job {
  job.wind = windFor(g.mi, g.liftIndex, g.rng, job.template);
  job.weather = weatherFor(g.mi, g.rng);
  const obstacle = job.statics.some((s) => s.kind !== 'building' && s.kind !== 'van') ? 0.06 : 0;
  job.difficulty = clamp(
    TEMPLATE_BASE[job.template] + g.cargo.difficulty * 0.42 + Math.abs(job.wind) * 0.3 + obstacle
      + (job.move ? 0.06 : 0),
    0, 1,
  );
  if (!job.intro) {
    if (g.cargo.quip && g.rng.chance(0.75)) job.intro = g.cargo.quip as HumorEvent;
    else if (g.cargo.tier === 6) job.intro = 'absurd';
  }
  // "Perjantai 14:55": Roton viimeinen nosto on "ihan oikeesti viimeinen".
  if (g.mi === 2 && g.liftIndex === 3 * LIFTS_PER_MACHINE - 1) {
    job.lastLiftGag = true;
    job.intro = 'lastLift';
  }
  return job;
}

function simpleFallback(g: Ctx): Job {
  // Takuuvarma maasta maahan -nosto ilman esteitä.
  const r = rangeAt(g, 0);
  const job = baseJob(g, 'ground');
  const lo = r ? r[0] : frontX(g.m) + 60 + g.cargo.w / 2;
  const hi = r ? r[1] : lo + g.cargo.w + 160;
  job.pickup.x = lo;
  job.zone.x = hi;
  return job;
}

/** Tarkistaa, että tehtävä on suoritettavissa annetulla koneella. Palauttaa ongelmalistan. */
export function validateJob(job: Job, m: MachineDef): string[] {
  const out: string[] = [];
  const { cargo } = job;
  const L = m.ropeLen;
  const tipAt = (surfaceY: number): number => surfaceY - cargo.h - L;
  if (!canReachTip(m, job.pickup.x, tipAt(job.pickup.y), 6)) out.push('nouto ei ulotu');
  if (!canReachTip(m, job.zone.x, tipAt(job.zone.y), 6)) out.push('kohde ei ulotu');
  if (job.zone.w < cargo.w + 14) out.push('kohde liian kapea');
  const zoneXs = job.move?.type === 'customer' ? job.move.xs : [job.zone.x];
  for (const zx of zoneXs) {
    if (!canReachTip(m, zx, tipAt(job.zone.y), 6)) out.push('siirtyvä kohde ei ulotu');
    if (Math.abs(zx - job.pickup.x) < cargo.w / 2 + job.zone.w / 2 + 20) out.push('kohde noudon päällä');
  }
  if (cargo.mass > allowedLoad(m, job.pickup.x) * 0.95) out.push('ylikuorma noudossa');
  if (cargo.mass > allowedLoad(m, job.zone.x) * 0.95) out.push('ylikuorma kohteessa');
  if (job.pickup.x - cargo.w / 2 < frontX(m) + 20) out.push('nouto koneen päällä');
  if (job.zone.x - job.zone.w / 2 < frontX(m) + 10) out.push('kohde koneen päällä');

  const solids = job.statics
    .filter((s) => !(job.move?.type === 'van' && s.id === job.move.staticId))
    .map((s) => ({ l: s.x - s.w / 2, r: s.x + s.w / 2, top: s.top }));
  if (job.move?.type === 'van') {
    const van = job.statics.find((s) => s.id === (job.move as { staticId: number }).staticId);
    if (van) solids.push({ l: job.move.toX - van.w / 2, r: job.move.toX + van.w / 2, top: van.top });
    if (job.move.toX - (van?.w ?? 0) / 2 < job.zone.x + job.zone.w / 2 + 4) out.push('paku kohteen päällä');
  }
  for (const b of job.bases) {
    solids.push({ l: b.x - cargo.w / 2, r: b.x + cargo.w / 2, top: b.y - cargo.h });
  }
  // Kiinteät esteet eivät saa olla noudon tai kohteen sisällä (omaa alustaa lukuun ottamatta).
  for (const s of solids) {
    const overPick = s.l < job.pickup.x + cargo.w / 2 + 6 && s.r > job.pickup.x - cargo.w / 2 - 6;
    if (overPick && s.top < job.pickup.y - 0.5) out.push('este noudon päällä');
    const overZone = s.l < job.zone.x + cargo.w / 2 + 4 && s.r > job.zone.x - cargo.w / 2 - 4;
    if (overZone && s.top < job.zone.y - 0.5) out.push('este kohteen päällä');
  }
  const a = Math.min(job.pickup.x, job.zone.x);
  const b = Math.max(job.pickup.x, job.zone.x);
  for (let x = a; x <= b + 0.01; x += 14) {
    let top = 0;
    for (const s of solids) {
      if (s.l < x + cargo.w / 2 + 12 && s.r > x - cargo.w / 2 - 12) top = Math.min(top, s.top);
    }
    const need = top - 26 - cargo.h - L;
    let ok = false;
    const ceil = tipTopY(m, x);
    for (let y = need; y >= ceil - 1; y -= 10) {
      if (canReachTip(m, x, y, 4)) { ok = true; break; }
    }
    if (!ok) { out.push(`reitti tukossa x=${Math.round(x)}`); break; }
    if (cargo.mass > allowedLoad(m, x) * 0.97) { out.push('ylikuorma reitillä'); break; }
  }
  return out;
}

function tryTemplate(tpl: Template, g: Ctx): Job | null {
  switch (tpl) {
    case 'ground': return tplGround(g, { customer: g.mi >= 1 && g.rng.chance(0.14), van: g.mi >= 1 && g.rng.chance(0.1) });
    case 'unload': return tplUnload(g);
    case 'platform': return tplPlatform(g);
    case 'stack': return tplStack(g);
    case 'trees': return tplTrees(g, g.rng.chance(0.3));
    case 'roof': return tplRoof(g);
    case 'slot': return tplSlot(g);
    case 'pedestal': return tplPedestal(g);
    case 'clutter': return tplClutter(g);
    case 'bonus': return null;
  }
}

/** Luo seuraavan nostotehtävän. Jokainen palautettu tehtävä läpäisee validateJob-tarkistuksen. */
export function generateJob(inp: GenInput): Job {
  const mi = clamp(inp.machineIndex, 0, MACHINES.length - 1);
  const m = MACHINES[mi];
  const { rng, liftIndex } = inp;
  const first = liftIndex === mi * LIFTS_PER_MACHINE;
  for (let attempt = 0; attempt < 60; attempt++) {
    const cargo = inp.forceCargo ? cargoById(inp.forceCargo)
      : attempt < 40 ? pickCargo(inp) : rng.pick(CARGO.filter((d) => d.tier === mi + 1));
    const chromeTighten = mi === 5 ? clamp((liftIndex - 20) * 1.2, 0, 6) : 0;
    const slack = SLACK[mi] - chromeTighten;
    const g: Ctx = { m, mi, cargo, rng, slack, zoneW: cargo.w + slack, nextId: 1, liftIndex };
    let job: Job | null;
    if (liftIndex === 0) job = tplGround(g);
    else if (liftIndex === 1 && attempt < 20) job = tplGround(g, { van: true });
    else if (first && mi === 1 && attempt < 20) job = tplTrees(g, true);
    else if (first && mi === 2 && attempt < 20) job = tplRoof(g);
    else if (first && mi === 3 && attempt < 20) job = tplSlot(g);
    else if (first && mi === 4 && attempt < 20) job = tplClutter(g);
    else if (first && mi === 5 && attempt < 20) job = g.rng.chance(0.5) ? tplPedestal(g) : tplRoof(g);
    else job = tryTemplate(rng.weighted(TEMPLATE_WEIGHTS[mi]), g);
    if (!job) continue;
    if (validateJob(job, m).length === 0) addExtraObstacles(g, job, m);
    finish(g, job);
    if (validateJob(job, m).length === 0) return job;
  }
  const cargo = inp.forceCargo ? cargoById(inp.forceCargo)
    : liftIndex === 0 ? cargoById('eurolava') : CARGO.filter((d) => d.tier === mi + 1)[0];
  const slack = SLACK[mi];
  const g: Ctx = { m, mi, cargo, rng, slack, zoneW: cargo.w + slack, nextId: 1, liftIndex };
  return finish(g, simpleFallback(g));
}
