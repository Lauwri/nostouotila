import { clamp } from './rng';

/**
 * Kuusi konetta pelijärjestyksessä. Kaikki arvot ovat pelillisiä
 * ominaisuuksia kuvitteellisissa yksiköissä – eivät oikeiden koneiden
 * teknisiä tietoja tai nostokykytaulukoita.
 */
export type Paint = 'green' | 'pink' | 'pinkgreen' | 'chrome' | 'greengold';

export interface MachineDef {
  id: string;
  level: number;
  name: string;
  short: string;
  paint: Paint;
  identity: string;
  chassisLen: number;
  wheelR: number;
  /** Puomin nivelen korkeus maasta. */
  pivotH: number;
  boomMin: number;
  boomMax: number;
  angMin: number;
  angMax: number;
  ropeLen: number;
  capNear: number;
  capFar: number;
  angSpeed: number;
  extSpeed: number;
  sections: number;
  roto: boolean;
  stabilizers: 0 | 1 | 2;
}

const deg = (d: number): number => (d * Math.PI) / 180;

export const MACHINES: readonly MachineDef[] = [
  {
    id: 'p25', level: 1, name: 'Merlo P25.6', short: 'P25.6', paint: 'green',
    identity: 'Kompakti, ketterä ja anteeksiantava',
    chassisLen: 220, wheelR: 36, pivotH: 150, boomMin: 230, boomMax: 680,
    angMin: deg(-14), angMax: deg(66), ropeLen: 78, capNear: 2600, capFar: 1200,
    angSpeed: 1.3, extSpeed: 520, sections: 3, roto: false, stabilizers: 0,
  },
  {
    id: 'pan4017', level: 2, name: 'Merlo Panoramic 40.17', short: 'PANORAMIC 40.17', paint: 'green',
    identity: 'Pidempi ulottuma',
    chassisLen: 290, wheelR: 44, pivotH: 182, boomMin: 290, boomMax: 820,
    angMin: deg(-13), angMax: deg(70), ropeLen: 86, capNear: 4200, capFar: 2000,
    angSpeed: 1.15, extSpeed: 600, sections: 3, roto: false, stabilizers: 1,
  },
  {
    id: 'roto4017', level: 3, name: 'Merlo Roto 40.17', short: 'ROTO 40.17', paint: 'green',
    identity: 'Joustavampi sijoittelu',
    chassisLen: 300, wheelR: 44, pivotH: 206, boomMin: 290, boomMax: 880,
    angMin: deg(-13), angMax: deg(80), ropeLen: 90, capNear: 4600, capFar: 2300,
    angSpeed: 1.15, extSpeed: 640, sections: 4, roto: true, stabilizers: 2,
  },
  {
    id: 'roto5026', level: 4, name: 'Merlo Roto 50.26', short: 'ROTO 50.26', paint: 'pink',
    identity: 'Isot teollisuuskuormat',
    chassisLen: 330, wheelR: 48, pivotH: 220, boomMin: 320, boomMax: 980,
    angMin: deg(-13), angMax: deg(80), ropeLen: 96, capNear: 7000, capFar: 3200,
    angSpeed: 1.05, extSpeed: 680, sections: 4, roto: true, stabilizers: 2,
  },
  {
    id: 'roto5030', level: 5, name: 'Merlo Roto 50.30', short: 'ROTO 50.30', paint: 'pink',
    identity: 'Vaativat tarkkuusnostot',
    chassisLen: 340, wheelR: 48, pivotH: 226, boomMin: 330, boomMax: 1060,
    angMin: deg(-13), angMax: deg(82), ropeLen: 100, capNear: 7600, capFar: 3600,
    angSpeed: 1.0, extSpeed: 720, sections: 4, roto: true, stabilizers: 2,
  },
  {
    id: 'roto5035', level: 6, name: 'Merlo Roto 50.35', short: 'ROTO 50.35', paint: 'greengold',
    identity: 'Firman uusin kone – kultaa ja jouluvalot',
    chassisLen: 360, wheelR: 52, pivotH: 236, boomMin: 340, boomMax: 1150,
    angMin: deg(-13), angMax: deg(84), ropeLen: 104, capNear: 12000, capFar: 5200,
    angSpeed: 1.0, extSpeed: 760, sections: 5, roto: true, stabilizers: 2,
  },
];

export const LIFTS_PER_MACHINE = 4;

/** Koneen indeksi onnistuneiden nostojen määrän perusteella. */
export function machineIndexForLifts(successes: number): number {
  return clamp(Math.floor(successes / LIFTS_PER_MACHINE), 0, MACHINES.length - 1);
}

export const pivotY = (m: MachineDef): number => -m.pivotH;
/** Koneen keulan x-koordinaatti (puomin nivel on x = 0). */
export const frontX = (m: MachineDef): number => m.chassisLen - 40;
/** Puomin kärjen pienin sallittu x. */
export const tipMinX = (m: MachineDef): number => frontX(m) + 36;

export interface Vec { x: number; y: number }

export function canReachTip(m: MachineDef, x: number, y: number, margin = 0): boolean {
  if (x < tipMinX(m) + margin) return false;
  const dy = pivotY(m) - y;
  const len = Math.hypot(x, dy);
  if (len < m.boomMin + margin || len > m.boomMax - margin) return false;
  const a = Math.atan2(dy, x);
  return a >= m.angMin && a <= m.angMax;
}

/** Rajaa halutun kärkipisteen koneen ulottuma-alueelle. */
export function clampTip(m: MachineDef, x: number, y: number): Vec {
  const py = pivotY(m);
  const minX = tipMinX(m);
  let tx = Math.max(x, minX);
  let dy = py - y;
  let a = clamp(Math.atan2(dy, tx), m.angMin, m.angMax);
  let len = clamp(Math.hypot(tx, dy), m.boomMin, m.boomMax);
  tx = Math.cos(a) * len;
  dy = Math.sin(a) * len;
  if (tx < minX) {
    // Kulmaraja työnsi kärjen liian lähelle konetta: liu'utetaan pystysuoraa x = minX pitkin.
    tx = minX;
    const wantDy = clamp(py - y, Math.tan(m.angMin) * minX, Math.tan(m.angMax) * minX);
    const maxDy = Math.sqrt(Math.max(0, m.boomMax * m.boomMax - minX * minX));
    const minLenDy = Math.sqrt(Math.max(0, m.boomMin * m.boomMin - minX * minX));
    dy = clamp(wantDy, -maxDy, maxDy);
    if (Math.abs(dy) < minLenDy) dy = dy < 0 ? -minLenDy : minLenDy;
    a = Math.atan2(dy, tx);
    len = Math.hypot(tx, dy);
  }
  return { x: tx, y: py - dy };
}

/** Kärjen x-alue tietyllä korkeudella, tai null jos korkeus ei ole saavutettavissa. */
export function tipRangeX(m: MachineDef, tipY: number, margin = 0): [number, number] | null {
  const dy = pivotY(m) - tipY;
  const maxLen = m.boomMax - margin;
  const minLen = m.boomMin + margin;
  if (Math.abs(dy) >= maxLen) return null;
  let lo = Math.max(tipMinX(m) + margin, Math.sqrt(Math.max(0, minLen * minLen - dy * dy)));
  const hi = Math.sqrt(maxLen * maxLen - dy * dy);
  if (dy > 0) lo = Math.max(lo, dy / Math.tan(m.angMax));
  else if (dy < 0) lo = Math.max(lo, dy / Math.tan(m.angMin));
  if (lo > hi) return null;
  return [lo, hi];
}

/** Korkein kohta (pienin y), johon kärki yltää annetulla x:llä. */
export function tipTopY(m: MachineDef, x: number): number {
  if (x >= m.boomMax) return pivotY(m);
  const byLen = Math.sqrt(m.boomMax * m.boomMax - x * x);
  const byAng = x * Math.tan(m.angMax);
  return pivotY(m) - Math.min(byLen, byAng);
}

/** Pelillinen "sallittu kuorma" vaakaetäisyyden funktiona. */
export function allowedLoad(m: MachineDef, x: number): number {
  const t = clamp((x - m.boomMin) / (m.boomMax - m.boomMin), 0, 1);
  return m.capNear + (m.capFar - m.capNear) * t;
}

/** Suurin vaakaetäisyys, jolla massa pysyy ylikuormarajan alla. */
export function maxReachForMass(m: MachineDef, mass: number, safety = 0.88): number {
  const need = mass / safety;
  if (need <= m.capFar) return m.boomMax;
  if (need >= m.capNear) return m.boomMin;
  const t = (m.capNear - need) / (m.capNear - m.capFar);
  return m.boomMin + t * (m.boomMax - m.boomMin);
}
