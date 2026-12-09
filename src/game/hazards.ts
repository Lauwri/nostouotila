import { clamp, type Rng } from './rng';

/**
 * Työmaan vaarat: kohdealueella harhailevat rakennusmiehet ja puomiin lentävät kuvausdroonit.
 * Molempia tulee sitä enemmän, mitä pidemmälle peli etenee.
 */

export type WalkerState = 'walk' | 'pause' | 'dodge' | 'down';

export interface Walker {
  id: number;
  x: number;
  /** Kulkusuunta: -1 vasemmalle, 1 oikealle. */
  dir: number;
  speed: number;
  lo: number;
  hi: number;
  state: WalkerState;
  /** Tilan jäljellä oleva aika (s). */
  t: number;
  /** Ulkonäkövariantti. */
  v: number;
  /** Kaatumisen suunta (piirtoa varten). */
  fall: number;
}

export interface Drone {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  hit: boolean;
  spin: number;
}

/** Ihmisen törmäyslaatikon puolileveys ja korkeus. */
export const WALKER_HALF_W = 13;
export const WALKER_H = 72;
/** Droonin osumasäde puomiin. */
export const DRONE_RADIUS = 16;

/** Montako rakennusmiestä kohdealueella kuljeskelee tällä nostolla. */
export function walkerCount(machineIndex: number, liftIndex: number, rng: Rng): number {
  if (liftIndex < 2) return 0;
  const base = [1, 1, 2, 2, 3, 3][clamp(machineIndex, 0, 5)];
  return Math.max(0, base - (rng.chance(0.3) ? 1 : 0));
}

/** Droonien väli sekunteina, tai null, jos drooneja ei vielä ole. */
export function droneInterval(machineIndex: number, liftIndex: number): [number, number] | null {
  if (liftIndex < 4) return null;
  const mi = clamp(machineIndex, 0, 5);
  const base = [16, 14, 11, 9, 7.5, 6][mi];
  return [base * 0.7, base * 1.3];
}

/** Droonin osumavahinko koneelle (kuntoprosentteina). */
export function droneDamage(machineIndex: number, rng: Rng): number {
  return [10, 11, 13, 15, 17, 19][clamp(machineIndex, 0, 5)] + rng.range(0, 4);
}

/** Pisteen etäisyys janasta. */
export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const k = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return Math.hypot(px - (ax + dx * k), py - (ay + dy * k));
}

/**
 * Vapaat maakaistat, joilla voi kävellä: koko alue miinus kiinteät esteet.
 * blocks = esteiden [vasen, oikea] -välit.
 */
export function freeStretches(lo: number, hi: number, blocks: [number, number][]): [number, number][] {
  const sorted = [...blocks].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let x = lo;
  for (const [a, b] of sorted) {
    if (b <= x) continue;
    if (a > x) out.push([x, Math.min(a, hi)]);
    x = Math.max(x, b);
    if (x >= hi) break;
  }
  if (x < hi) out.push([x, hi]);
  return out.filter(([a, b]) => b - a > 0);
}
