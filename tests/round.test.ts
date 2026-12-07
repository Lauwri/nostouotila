import { describe, expect, it } from 'vitest';
import { LIFTS_PER_MACHINE, MACHINES, machineIndexForLifts } from '../src/game/machines';
import {
  BASE_LIFT_SCORE, MAX_COMBO, MAX_DIFFICULTY_BONUS, MAX_MISTAKES, MAX_ROUND_TIME, PERFECT_BONUS, PROPERTY_PENALTY,
  MAX_PENALTY, MIN_PENALTY, Round, START_TIME, comboMultiplier, difficultyBonus, formatEuro, formatTime, gradeFor, liftScore, timeBonus,
} from '../src/game/round';

describe('pisteytys', () => {
  it('perusnosto on 100 €, täydellinen +50 € ja vaikeuslisä enintään 200 €', () => {
    expect(BASE_LIFT_SCORE).toBe(100);
    expect(PERFECT_BONUS).toBe(50);
    expect(liftScore(0, false, 1)).toBe(100);
    expect(liftScore(0, true, 1)).toBe(150);
    expect(difficultyBonus(1)).toBe(MAX_DIFFICULTY_BONUS);
    expect(difficultyBonus(7)).toBe(200);
    expect(difficultyBonus(-1)).toBe(0);
    expect(liftScore(1, true, 1)).toBe(350);
  });

  it('kombokerroin kasvaa puolikkaan kerrallaan ja pysähtyy viiteen', () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(2)).toBe(1.5);
    expect(comboMultiplier(3)).toBe(2);
    expect(comboMultiplier(9)).toBe(5);
    expect(comboMultiplier(40)).toBe(MAX_COMBO);
    expect(liftScore(0, false, 40)).toBe(500);
  });

  it('lisäaika riippuu vaikeudesta ja tarkkuudesta', () => {
    expect(timeBonus(0, 0, false)).toBe(3);
    expect(timeBonus(1, 1, true)).toBe(10);
    expect(timeBonus(0.5, 1, true)).toBeGreaterThan(timeBonus(0.5, 0.2, false));
    expect(timeBonus(1, 0.5, false)).toBeGreaterThan(timeBonus(0, 0.5, false));
  });

  it('muotoilee eurot ja ajan suomalaisittain', () => {
    // Tuhaterottimena ja euron edellä on sitova välilyönti, jottei summa katkea riville.
    const plain = (n: number): string => formatEuro(n).replace(/\u00a0/g, ' ');
    expect(plain(0)).toBe('0 €');
    expect(plain(1250)).toBe('1 250 €');
    expect(plain(1234567)).toBe('1 234 567 €');
    expect(plain(-100)).toBe('−100 €');
    expect(formatEuro(1250)).not.toContain(' ');
    expect(formatTime(180)).toBe('3:00');
    expect(formatTime(59.2)).toBe('1:00');
    expect(formatTime(0)).toBe('0:00');
  });
});

describe('aikasakko', () => {
  it('pieni moka maksaa vähän, näyttävä paljon, rajojen sisällä', () => {
    const r = new Round();
    expect(r.penalty(0)).toBe(MIN_PENALTY);
    expect(r.timeLeft).toBe(60 - MIN_PENALTY);
    expect(r.penalty(99)).toBe(MAX_PENALTY);
    expect(r.timeLeft).toBe(60 - MIN_PENALTY - MAX_PENALTY);
    expect(r.over).toBe(false);
  });

  it('aika loppuu sakkoon', () => {
    const r = new Round();
    r.timeLeft = 4;
    expect(r.penalty(10)).toBe(4);
    expect(r.timeLeft).toBe(0);
    expect(r.over).toBe(true);
    expect(r.reason).toBe('time');
    expect(r.penalty(10)).toBe(0);
  });
});

describe('kierroksen tila', () => {
  it('alkaa minuutista tyhjällä pöydällä', () => {
    const r = new Round();
    expect(START_TIME).toBe(60);
    expect(r.timeLeft).toBe(60);
    expect(r.score).toBe(0);
    expect(r.lifts).toBe(0);
    expect(r.mistakes).toBe(0);
    expect(r.liftNumber).toBe(1);
    expect(r.machineIndex).toBe(0);
    expect(r.over).toBe(false);
  });

  it('onnistunut nosto antaa pisteet, lisäajan ja kasvattaa komboa', () => {
    const r = new Round();
    const a = r.success(0, 0.5, false);
    expect(a.points).toBe(100);
    expect(a.multiplier).toBe(1);
    expect(a.timeAdded).toBeGreaterThan(0);
    expect(r.timeLeft).toBe(60 + a.timeAdded);
    const b = r.success(0, 1, true);
    expect(b.multiplier).toBe(1.5);
    expect(b.points).toBe(225);
    expect(r.score).toBe(325);
    expect(r.streak).toBe(2);
    expect(r.perfects).toBe(1);
    expect(r.multiplier).toBe(2); // seuraavan noston kerroin
  });

  it('vakava virhe nollaa kombon ja kolmas päättää kierroksen', () => {
    const r = new Round();
    r.success(0, 1, false);
    r.success(0, 1, false);
    expect(r.mistake()).toBe(false);
    expect(r.streak).toBe(0);
    expect(r.bestStreak).toBe(2);
    expect(r.success(0, 1, false).multiplier).toBe(1);
    expect(r.mistake()).toBe(false);
    expect(r.mistake()).toBe(true);
    expect(r.mistakes).toBe(MAX_MISTAKES);
    expect(r.over).toBe(true);
    expect(r.reason).toBe('mistakes');
    expect(r.mistake()).toBe(false);
    expect(r.mistakes).toBe(3);
  });

  it('omaisuusvahinko vähentää pisteitä mutta ei alle nollan eikä vie kypärää', () => {
    const r = new Round();
    expect(r.propertyDamage()).toBe(0);
    r.success(0, 1, false);
    expect(r.propertyDamage()).toBe(PROPERTY_PENALTY);
    expect(r.score).toBe(0);
    r.success(1, 1, true);
    const before = r.score;
    expect(r.propertyDamage(250)).toBe(250);
    expect(r.score).toBe(before - 250);
    expect(r.mistakes).toBe(0);
  });

  it('aika loppuu: kierros päättyy syystä "time"', () => {
    const r = new Round();
    expect(r.tick(START_TIME - 1)).toBe(false);
    expect(r.tick(2)).toBe(true);
    expect(r.timeLeft).toBe(0);
    expect(r.over).toBe(true);
    expect(r.reason).toBe('time');
    expect(r.tick(1)).toBe(false);
  });

  it('kierros ei koskaan kestä yli 15 minuuttia', () => {
    const r = new Round();
    expect(MAX_ROUND_TIME).toBe(900);
    let ended = false;
    for (let i = 0; i < 2000 && !ended; i++) {
      r.success(1, 1, true); // jatkuva lisäaika
      ended = r.tick(1);
      expect(r.elapsed + r.timeLeft).toBeLessThanOrEqual(MAX_ROUND_TIME + 1e-6);
    }
    expect(ended).toBe(true);
    expect(r.elapsed).toBeLessThanOrEqual(MAX_ROUND_TIME + 1e-6);
    expect(['time', 'maxtime']).toContain(r.reason);
  });

  it('yhteenveto kertoo tuloksen ja arvosana seuraa menestystä', () => {
    const r = new Round();
    expect(gradeFor(r.summary())).toBe('poor');
    for (let i = 0; i < 5; i++) r.success(0.3, 0.8, false);
    const mid = r.summary();
    expect(mid.lifts).toBe(5);
    expect(mid.machineIndex).toBe(1);
    expect(gradeFor(mid)).toBe('average');
    for (let i = 0; i < 8; i++) r.success(0.6, 1, true);
    expect(gradeFor(r.summary())).toBe('excellent');
  });
});

describe('koneiden eteneminen', () => {
  it('kuusi konetta oikeassa järjestyksessä ja väreissä', () => {
    expect(MACHINES.map((m) => m.name)).toEqual([
      'Merlo P25.6', 'Merlo Panoramic 40.17', 'Merlo Roto 40.17', 'Merlo Roto 50.26', 'Merlo Roto 50.30', 'Merlo Roto 50.35',
    ]);
    expect(MACHINES.map((m) => m.paint)).toEqual(['green', 'green', 'green', 'pink', 'pinkgreen', 'chrome']);
  });

  it('kone vaihtuu joka neljännen onnistuneen noston jälkeen ja kromi jää käyttöön', () => {
    expect(LIFTS_PER_MACHINE).toBe(4);
    expect([0, 1, 3, 4, 7, 8, 11, 12, 16, 19, 20, 21, 40, 500].map(machineIndexForLifts))
      .toEqual([0, 0, 0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 5, 5]);
    const r = new Round();
    const upgrades: number[] = [];
    for (let i = 1; i <= 24; i++) if (r.success(0.5, 1, false).upgraded) upgrades.push(i);
    expect(upgrades).toEqual([4, 8, 12, 16, 20]);
    expect(r.machine.name).toBe('Merlo Roto 50.35');
  });

  it('koneet kasvavat: ulottuma ja nostokyky paranevat tasolta toiselle', () => {
    for (let i = 1; i < MACHINES.length; i++) {
      expect(MACHINES[i].boomMax).toBeGreaterThan(MACHINES[i - 1].boomMax);
      expect(MACHINES[i].capNear).toBeGreaterThan(MACHINES[i - 1].capNear);
    }
  });
});
