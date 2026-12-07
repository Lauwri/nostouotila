import { clamp } from './rng';
import { MACHINES, machineIndexForLifts } from './machines';

/** Kierroksen säännöt ja pisteytys. Ei riippuvuuksia fysiikkaan tai selaimeen. */
export const START_TIME = 60;
/** Epäonnistumisen aikasakon rajat sekunteina. */
export const MIN_PENALTY = 2;
export const MAX_PENALTY = 15;
export const MAX_ROUND_TIME = 900;
export const MAX_MISTAKES = 3;
export const BASE_LIFT_SCORE = 100;
export const PERFECT_BONUS = 50;
export const MAX_DIFFICULTY_BONUS = 200;
export const MAX_COMBO = 5;
export const PROPERTY_PENALTY = 100;

/** Kombokerroin peräkkäisten onnistumisten määrästä (tämä nosto mukaan lukien). */
export function comboMultiplier(streak: number): number {
  return clamp(1 + (Math.max(1, streak) - 1) * 0.5, 1, MAX_COMBO);
}

export function difficultyBonus(difficulty: number): number {
  return Math.round((clamp(difficulty, 0, 1) * MAX_DIFFICULTY_BONUS) / 10) * 10;
}

export function liftScore(difficulty: number, perfect: boolean, streak: number): number {
  const base = BASE_LIFT_SCORE + (perfect ? PERFECT_BONUS : 0) + difficultyBonus(difficulty);
  return Math.round(base * comboMultiplier(streak));
}

/** Lisäaika onnistuneesta nostosta: vaikeus ja osumatarkkuus ratkaisevat. */
export function timeBonus(difficulty: number, quality: number, perfect: boolean): number {
  const q = perfect ? 1 : clamp(quality, 0, 1) * 0.6;
  return Math.round(3 + clamp(difficulty, 0, 1) * 4 + q * 3);
}

export type EndReason = 'time' | 'mistakes' | 'maxtime' | 'crane';

export interface LiftResult {
  points: number;
  timeAdded: number;
  multiplier: number;
  streak: number;
  perfect: boolean;
  upgraded: boolean;
  machineIndex: number;
}

export interface RoundSummary {
  score: number;
  lifts: number;
  mistakes: number;
  bestStreak: number;
  machineIndex: number;
  elapsed: number;
  reason: EndReason;
  perfects: number;
}

export class Round {
  score = 0;
  lifts = 0;
  mistakes = 0;
  streak = 0;
  bestStreak = 0;
  perfects = 0;
  timeLeft = START_TIME;
  elapsed = 0;
  over = false;
  reason: EndReason | null = null;

  get machineIndex(): number {
    return machineIndexForLifts(this.lifts);
  }
  get machine() {
    return MACHINES[this.machineIndex];
  }
  /** Meneillään olevan noston järjestysnumero (1-pohjainen). */
  get liftNumber(): number {
    return this.lifts + 1;
  }
  get multiplier(): number {
    return comboMultiplier(this.streak + 1);
  }

  /** Kuluttaa peliaikaa. Palauttaa true, jos kierros päättyi tällä askeleella. */
  tick(dt: number): boolean {
    if (this.over || dt <= 0) return false;
    this.elapsed += dt;
    this.timeLeft -= dt;
    if (this.elapsed >= MAX_ROUND_TIME) {
      this.timeLeft = Math.max(0, this.timeLeft);
      return this.end('maxtime');
    }
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      return this.end('time');
    }
    return false;
  }

  success(difficulty: number, quality: number, perfect: boolean): LiftResult {
    const before = this.machineIndex;
    this.streak += 1;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    if (perfect) this.perfects += 1;
    const multiplier = comboMultiplier(this.streak);
    const points = liftScore(difficulty, perfect, this.streak);
    this.score += points;
    this.lifts += 1;
    const want = timeBonus(difficulty, quality, perfect);
    const room = Math.max(0, MAX_ROUND_TIME - this.elapsed - this.timeLeft);
    const timeAdded = Math.min(want, Math.floor(room));
    this.timeLeft += timeAdded;
    return {
      points, timeAdded, multiplier, streak: this.streak, perfect,
      upgraded: this.machineIndex > before, machineIndex: this.machineIndex,
    };
  }

  /** Vakava virhe: yksi kypärä pois ja kombo nollaan. Palauttaa true, jos kierros päättyi. */
  mistake(): boolean {
    if (this.over) return false;
    this.mistakes += 1;
    this.streak = 0;
    if (this.mistakes >= MAX_MISTAKES) return this.end('mistakes');
    return false;
  }

  /**
   * Aikasakko epäonnistumisesta. Mitä näyttävämpi moka, sitä enemmän sekunteja lähtee.
   * Palauttaa vähennetyt sekunnit. Kierros päättyy, jos aika loppuu.
   */
  penalty(seconds: number): number {
    if (this.over) return 0;
    const s = Math.round(clamp(seconds, MIN_PENALTY, MAX_PENALTY));
    const taken = Math.min(s, Math.ceil(this.timeLeft));
    this.timeLeft = Math.max(0, this.timeLeft - s);
    if (this.timeLeft <= 0) this.end('time');
    return taken;
  }

  /** Bonuskentän palkinto: rahaa ja lisäaikaa, ei vaikuta nostomäärään eikä komboon. */
  bonus(points: number, seconds: number): { points: number; timeAdded: number } {
    this.score += points;
    const room = Math.max(0, MAX_ROUND_TIME - this.elapsed - this.timeLeft);
    const timeAdded = Math.min(seconds, Math.floor(room));
    this.timeLeft += timeAdded;
    return { points, timeAdded };
  }

  /** Kone hajosi: kierros päättyy heti. Palauttaa true, jos kierros päättyi tähän. */
  craneBroken(): boolean {
    this.streak = 0;
    return this.end('crane');
  }

  /** Omaisuusvahinko: pistevähennys, ei kypärän menetystä. Palauttaa todellisen vähennyksen. */
  propertyDamage(amount: number = PROPERTY_PENALTY): number {
    const loss = Math.min(this.score, Math.max(0, Math.round(amount)));
    this.score -= loss;
    return loss;
  }

  private end(reason: EndReason): boolean {
    if (this.over) return false;
    this.over = true;
    this.reason = reason;
    return true;
  }

  summary(): RoundSummary {
    return {
      score: this.score, lifts: this.lifts, mistakes: this.mistakes,
      bestStreak: this.bestStreak, machineIndex: this.machineIndex,
      elapsed: this.elapsed, reason: this.reason ?? 'time', perfects: this.perfects,
    };
  }
}

export type Grade = 'excellent' | 'average' | 'poor';

export function gradeFor(s: RoundSummary): Grade {
  if (s.machineIndex >= 4 || s.score >= 6000) return 'excellent';
  if (s.lifts >= 4 || s.score >= 900) return 'average';
  return 'poor';
}

export function formatEuro(n: number): string {
  const sign = n < 0 ? '−' : '';
  const s = Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${s} €`;
}

export function formatTime(sec: number): string {
  const t = Math.max(0, Math.ceil(sec));
  return `${Math.floor(t / 60)}:${(t % 60).toString().padStart(2, '0')}`;
}
