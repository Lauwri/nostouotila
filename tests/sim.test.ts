import { describe, expect, it } from 'vitest';
import { Bot } from '../src/game/bot';
import { CARGO } from '../src/game/cargo';
import { START_TIME } from '../src/game/round';
import { LIFTS_PER_MACHINE } from '../src/game/machines';
import { BONUS_AFTER_LIFTS, BONUS_POINTS, BONUS_TIME, SANTA_AFTER_LIFTS, SANTA_POINTS, SANTA_TIME, STRAIN_WARN, Sim, STEP, TRANSITION_TIME, type SimEvent } from '../src/game/sim';

/** Ajaa simulaatiota kiintein askelin. Lopettaa, kun `until` palauttaa true. */
function run(sim: Sim, seconds: number, opts: { bot?: Bot; until?: (events: SimEvent[]) => boolean; keepTime?: boolean } = {}): SimEvent[] {
  const all: SimEvent[] = [];
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (opts.keepTime) sim.round.timeLeft = Math.max(sim.round.timeLeft, 120);
    opts.bot?.step(STEP);
    sim.step(STEP);
    const ev = sim.drainEvents();
    if (ev.length) all.push(...ev);
    if (opts.until?.(all)) break;
  }
  return all;
}

const has = (events: SimEvent[], type: SimEvent['type']): boolean => events.some((e) => e.type === type);

/** Tarttuu kuormaan ja odottaa, että koukku on kiinni. */
function grab(sim: Sim): void {
  run(sim, 1.2);
  const c = sim.cargo!;
  expect(sim.pointerDown(c.body.position.x, c.body.position.y)).toBe(true);
  run(sim, 4, { until: () => sim.phase === 'carrying' });
  expect(sim.phase).toBe('carrying');
}

/** Siirtää osoitinta tasaisesti kohti pistettä. */
function drag(sim: Sim, x: number, y: number, speed = 260): void {
  let px = sim.pointer.x;
  let py = sim.pointer.y;
  for (let i = 0; i < 120 * 30; i++) {
    const dx = x - px;
    const dy = y - py;
    const d = Math.hypot(dx, dy);
    if (d < 1) break;
    const s = Math.min(d, speed * STEP);
    px += (dx / d) * s;
    py += (dy / d) * s;
    sim.pointerMove(px, py);
    sim.step(STEP);
  }
  run(sim, 1.5);
}

describe('pelisimulaatio', () => {
  it('ensimmäinen nosto on helppo: eurolava, ei esteitä, ei tuulta', () => {
    const sim = new Sim({ seed: 3 });
    sim.startRound(0);
    expect(sim.mode).toBe('playing');
    expect(sim.job?.cargo.id).toBe('eurolava');
    expect(sim.job?.wind).toBe(0);
    expect(sim.job?.move).toBeFalsy();
    const between = sim.statics.filter((s) => s.x > sim.job!.pickup.x && s.x < sim.zone.x - sim.zone.w / 2);
    expect(between.length).toBe(0);
  });

  it('automaattikuski tekee kolme nostoa ja kone vaihtuu enintään kahden sekunnin animaatiolla', () => {
    const sim = new Sim({ seed: 11 });
    const bot = new Bot(sim);
    sim.startRound(0);
    let tStart = -1;
    let tEnd = -1;
    const events = run(sim, 90, {
      bot,
      until: (ev) => {
        const last = ev[ev.length - 1];
        if (last?.type === 'upgradeStart' && tStart < 0) tStart = sim.time;
        if (has(ev, 'upgradeEnd') && tEnd < 0) tEnd = sim.time;
        return tEnd >= 0;
      },
    });
    expect(events.filter((e) => e.type === 'success').length).toBe(LIFTS_PER_MACHINE);
    expect(sim.round.lifts).toBe(LIFTS_PER_MACHINE);
    expect(sim.round.mistakes).toBe(0);
    expect(sim.round.score).toBeGreaterThanOrEqual(100 + 150 + 200);
    expect(sim.machineIndex).toBe(1);
    expect(sim.machine.name).toBe('Merlo Panoramic 40.17');
    const order = events.filter((e) => e.type.startsWith('upgrade')).map((e) => e.type);
    expect(order).toEqual(['upgradeStart', 'upgradeSwap', 'upgradeEnd']);
    expect(TRANSITION_TIME).toBeLessThanOrEqual(2);
    expect(tEnd - tStart).toBeLessThanOrEqual(2.05);
    expect(sim.envIndex).toBe(1);
    expect(sim.job).not.toBeNull();
  });

  it('jokainen kuormatyyppi on nostettavissa paikalleen omalla koneellaan', () => {
    const failed: string[] = [];
    for (const def of CARGO) {
      const sim = new Sim({ seed: 100 + def.w, cargoQueue: Array(8).fill(def.id) });
      const bot = new Bot(sim);
      sim.startRound(0);
      sim.debugJumpToMachine(def.tier - 1);
      expect(sim.cargo?.def.id).toBe(def.id);
      const ev = run(sim, 150, { bot, keepTime: true, until: (e) => has(e, 'success') || has(e, 'roundEnd') });
      if (!has(ev, 'success')) failed.push(`${def.id} (${sim.job?.template}, vaihe ${sim.phase})`);
    }
    expect(failed).toEqual([]);
  });

  it('särkyvä kuorma hajoaa korkealta pudotessa: vakava virhe ja kombo nollaan', () => {
    const sim = new Sim({ seed: 5, cargoQueue: ['ikkuna', 'ikkuna', 'ikkuna'] });
    sim.startRound(0);
    sim.debugJumpToMachine(2);
    sim.round.streak = 3;
    grab(sim);
    drag(sim, sim.pointer.x, sim.pointer.y - 330);
    sim.pointerUp();
    const ev = run(sim, 6, { until: (e) => has(e, 'mistake') });
    expect(has(ev, 'release')).toBe(true);
    expect(has(ev, 'cargoBroken')).toBe(true);
    const m = ev.find((e) => e.type === 'mistake');
    expect(m && m.type === 'mistake' && m.reason).toBe('broken');
    expect(sim.round.mistakes).toBe(1);
    expect(sim.round.streak).toBe(0);
    expect(sim.round.lifts).toBe(6);
    // peli jatkuu uudella kuormalla
    run(sim, 4, { until: () => sim.phase === 'idle' && !!sim.cargo });
    expect(sim.mode).toBe('playing');
    expect(sim.cargo).not.toBeNull();
  });

  it('kolme vakavaa virhettä päättää kierroksen', () => {
    const sim = new Sim({ seed: 9, cargoQueue: Array(8).fill('parvekelasit') });
    sim.startRound(0);
    sim.debugJumpToMachine(2);
    let ended: SimEvent[] = [];
    for (let n = 0; n < 3; n++) {
      run(sim, 6, { until: () => sim.phase === 'idle' && !!sim.cargo });
      grab(sim);
      drag(sim, sim.pointer.x, sim.pointer.y - 330);
      sim.pointerUp();
      ended = run(sim, 8, { until: (e) => has(e, n === 2 ? 'roundEnd' : 'mistake') });
      expect(sim.round.mistakes).toBe(n + 1);
    }
    const end = ended.find((e) => e.type === 'roundEnd');
    expect(end && end.type === 'roundEnd' && end.summary.reason).toBe('mistakes');
    expect(sim.mode).toBe('over');
    expect(sim.round.over).toBe(true);
    expect(sim.pointerDown(0, 0)).toBe(false);
    // pelin jälkeen ei synny uusia tehtäviä
    expect(has(run(sim, 5), 'jobStart')).toBe(false);
  });

  it('ohi laskettu ehjä kuorma jää pelattavaksi ja sen voi nostaa uudelleen', () => {
    const sim = new Sim({ seed: 21 });
    const bot = new Bot(sim);
    sim.startRound(0);
    const body = sim.cargo!.body;
    grab(sim);
    const c = sim.cargo!;
    const missX = (sim.job!.pickup.x + sim.zone.x - sim.zone.w / 2 - c.def.w / 2) / 2;
    expect(Math.abs(missX - sim.zone.x)).toBeGreaterThan(sim.zone.w / 2);
    drag(sim, sim.pointer.x, sim.pointer.y - 70, 160);
    drag(sim, missX, sim.pointer.y, 160);
    drag(sim, missX, -c.def.h / 2 + 4, 120);
    sim.pointerUp();
    const ev = run(sim, 8, { until: (e) => has(e, 'misplaced') || has(e, 'success') || has(e, 'mistake') });
    expect(has(ev, 'misplaced')).toBe(true);
    expect(sim.round.mistakes).toBe(0);
    expect(sim.round.lifts).toBe(0);
    expect(sim.phase).toBe('idle');
    expect(sim.cargo!.body).toBe(body);
    expect(sim.canGrab()).toBe(true);
    const ev2 = run(sim, 40, { bot, until: (e) => has(e, 'success') });
    expect(has(ev2, 'success')).toBe(true);
    expect(sim.round.lifts).toBe(1);
  });

  it('keskeytynyt kosketus ei pudota kuormaa: ote jää odottamaan', () => {
    const sim = new Sim({ seed: 4 });
    sim.startRound(0);
    grab(sim);
    drag(sim, sim.pointer.x, sim.pointer.y - 120, 200);
    sim.pointerCancel();
    const ev = run(sim, 2);
    expect(has(ev, 'release')).toBe(false);
    expect(sim.phase).toBe('carrying');
    expect(sim.latched).toBe(true);
    expect(sim.cargo!.attached).toBe(true);
    expect(sim.cargo!.body.bounds.max.y).toBeLessThan(-40);
    // uusi painallus mistä tahansa jatkaa nostoa
    expect(sim.pointerDown(sim.cargo!.body.position.x + 300, -500)).toBe(true);
    expect(sim.latched).toBe(false);
    sim.pointerUp();
    expect(has(run(sim, 0.5), 'release')).toBe(true);
  });

  it('aika loppuu: varoitus 20 sekunnin kohdalla ja kierros päättyy', () => {
    const sim = new Sim({ seed: 2 });
    sim.startRound(0);
    sim.round.timeLeft = 20.4;
    const warn = run(sim, 1);
    expect(warn.filter((e) => e.type === 'timeLow').length).toBe(1);
    sim.round.timeLeft = 0.3;
    const ev = run(sim, 1);
    const end = ev.find((e) => e.type === 'roundEnd');
    expect(end && end.type === 'roundEnd' && end.summary.reason).toBe('time');
    expect(sim.mode).toBe('over');
    expect(sim.round.timeLeft).toBe(0);
  });

  it('tauko pysäyttää ajan, fysiikan ja ohjauksen', () => {
    const sim = new Sim({ seed: 2 });
    sim.startRound(0);
    sim.update(0.5);
    const t = sim.time;
    const left = sim.round.timeLeft;
    sim.paused = true;
    sim.update(0.5);
    sim.update(0.5);
    expect(sim.time).toBe(t);
    expect(sim.round.timeLeft).toBe(left);
    expect(sim.pointerDown(sim.cargo!.body.position.x, sim.cargo!.body.position.y)).toBe(false);
    sim.paused = false;
    sim.update(0.5);
    expect(sim.time).toBeGreaterThan(t);
  });

  it('kiinteä aika-askel: ruudunpäivitysnopeus ei muuta pelin kulkua', () => {
    const a = new Sim({ seed: 8 });
    const b = new Sim({ seed: 8 });
    a.startRound(0);
    b.startRound(0);
    for (let i = 0; i < 60; i++) a.update(1 / 30);
    for (let i = 0; i < 288; i++) b.update(1 / 144);
    expect(Math.abs(a.time - b.time)).toBeLessThanOrEqual(STEP * 2);
    expect(Math.abs(a.round.timeLeft - b.round.timeLeft)).toBeLessThanOrEqual(STEP * 2);
    // pitkä katkos (esim. taustalla ollut välilehti) ei aiheuta aikahyppyä
    const before = a.time;
    a.update(30);
    expect(a.time - before).toBeLessThanOrEqual(0.12);
  });

  it('sama siemen tuottaa saman pelin', () => {
    const play = (): [number, number, number] => {
      const sim = new Sim({ seed: 77 });
      const bot = new Bot(sim);
      sim.startRound(0);
      run(sim, 45, { bot });
      return [sim.round.lifts, sim.round.score, Math.round(sim.round.timeLeft * 100)];
    };
    expect(play()).toEqual(play());
  });

  it('uusi kierros nollaa kaiken', () => {
    const sim = new Sim({ seed: 6 });
    const bot = new Bot(sim);
    sim.startRound(0);
    run(sim, 25, { bot });
    expect(sim.round.lifts).toBeGreaterThan(2);
    expect(sim.job?.bonus).toBeFalsy();
    sim.round.timeLeft = 0.1;
    run(sim, 1);
    expect(sim.mode).toBe('over');
    sim.startRound(sim.round.score);
    const ev = sim.drainEvents();
    expect(has(ev, 'roundStart')).toBe(true);
    expect(sim.mode).toBe('playing');
    expect(sim.round.score).toBe(0);
    expect(sim.round.lifts).toBe(0);
    expect(sim.round.mistakes).toBe(0);
    expect(sim.round.streak).toBe(0);
    expect(sim.round.timeLeft).toBe(START_TIME);
    expect(sim.machineIndex).toBe(0);
    expect(sim.envIndex).toBe(0);
    expect(sim.phase).toBe('idle');
    expect(sim.job?.cargo.id).toBe('eurolava');
    expect(sim.paused).toBe(false);
  });

  it('ennätyksen ylitys ilmoitetaan kerran kierroksessa', () => {
    const sim = new Sim({ seed: 12 });
    const bot = new Bot(sim);
    sim.startRound(120);
    const ev = run(sim, 60, { bot, until: (e) => e.filter((x) => x.type === 'success').length >= 3 });
    expect(ev.filter((e) => e.type === 'record').length).toBe(1);
  });

  it('demotila pyörii ilman pisteitä, virheitä tai repliikkejä', () => {
    const sim = new Sim({ seed: 15 });
    const bot = new Bot(sim);
    sim.startAttract();
    const ev = run(sim, 40, { bot });
    expect(ev.filter((e) => e.type === 'success').length).toBeGreaterThan(1);
    expect(has(ev, 'say')).toBe(false);
    expect(has(ev, 'roundEnd')).toBe(false);
    expect(sim.round.score).toBe(0);
    expect(sim.round.timeLeft).toBe(START_TIME);
  });
});

describe('rikkoutuva kalusto', () => {
  it('rauhallinen nostaminen rasittaa konetta vain vähän', () => {
    const sim = new Sim({ seed: 11 });
    const bot = new Bot(sim);
    sim.startRound(0);
    const ev = run(sim, 60, { bot, until: (e) => e.filter((x) => x.type === 'success').length >= 3 });
    expect(has(ev, 'craneStrain')).toBe(false);
    expect(sim.craneHp).toBeGreaterThan(90);
  });

  it('liian kova vauhti rasittaa puomia, varoittaa ja lopulta katkaisee sen: kierros päättyy', () => {
    const sim = new Sim({ seed: 3 });
    sim.startRound(0);
    grab(sim);
    const events: SimEvent[] = [];
    let px = sim.pointer.x;
    const py = sim.pointer.y - 160;
    for (let i = 0; i < 120 * 60 && sim.mode !== 'over'; i++) {
      // Kuormaa riuhotaan edestakaisin niin lujaa kuin kone pystyy seuraamaan.
      px = Math.floor(sim.time / 0.55) % 2 === 0 ? 900 : 300;
      sim.pointerMove(px, py);
      sim.step(STEP);
      events.push(...sim.drainEvents());
    }
    const types = events.map((e) => e.type);
    expect(types).toContain('craneStrain');
    expect(types).toContain('craneDamage');
    expect(types.indexOf('craneStrain')).toBeLessThan(types.indexOf('craneBreak'));
    expect(sim.craneBroken).toBe(true);
    expect(sim.craneHp).toBe(0);
    const end = events.find((e) => e.type === 'roundEnd');
    expect(end && end.type === 'roundEnd' && end.summary.reason).toBe('crane');
    expect(sim.mode).toBe('over');
    // romahdus näkyy: puomi taittuu ja kärki laskee
    expect(sim.boom.kink).toBeGreaterThan(0.2);
    expect(sim.cargo?.attached ?? false).toBe(false);
  });

  it('kevyt riuhtaisu antaa varoituksen, mutta kone kestää sen', () => {
    const sim = new Sim({ seed: 3 });
    sim.startRound(0);
    grab(sim);
    const events: SimEvent[] = [];
    const y = sim.pointer.y - 160;
    for (let i = 0; i < 120 * 1.6; i++) {
      sim.pointerMove(i < 120 * 0.4 ? 900 : 350, y);
      sim.step(STEP);
      events.push(...sim.drainEvents());
    }
    run(sim, 3);
    expect(sim.strain).toBeLessThan(STRAIN_WARN);
    expect(sim.craneBroken).toBe(false);
    expect(sim.craneHp).toBeGreaterThan(40);
    expect(sim.mode).toBe('playing');
  });

  it('rakennukseen paiskattu kuorma kolhiintuu ja hajoaa', () => {
    const sim = new Sim({ seed: 5, cargoQueue: Array(6).fill('ikkuna') });
    sim.startRound(0);
    sim.debugJumpToMachine(3);
    expect(sim.job?.template).toBe('slot');
    const wall = sim.statics.filter((s) => s.spec.kind === 'wall').sort((a, b) => a.x - b.x)[0];
    grab(sim);
    const c = sim.cargo!;
    const startHp = c.hp;
    const midY = wall.spec.top + wall.spec.h / 2;
    const leftX = wall.x - wall.spec.w / 2 - c.def.w / 2 - 70;
    drag(sim, sim.pointer.x, wall.spec.top - c.def.h, 200);
    drag(sim, leftX, wall.spec.top - c.def.h, 200);
    drag(sim, leftX, midY, 200);
    const events: SimEvent[] = [];
    for (let n = 0; n < 6 && !has(events, 'cargoBroken'); n++) {
      // Täysillä seinää päin ja takaisin.
      for (let i = 0; i < 120 * 0.7; i++) {
        sim.pointerMove(wall.x + 200, midY);
        sim.step(STEP);
        events.push(...sim.drainEvents());
      }
      for (let i = 0; i < 120 * 0.8 && sim.cargo; i++) {
        sim.pointerMove(leftX - 60, midY);
        sim.step(STEP);
        events.push(...sim.drainEvents());
      }
    }
    expect(startHp).toBe(100);
    expect(has(events, 'cargoBroken')).toBe(true);
    const m = events.find((e) => e.type === 'mistake');
    expect(m && m.type === 'mistake' && m.reason).toBe('broken');
    // Rikkoutuminen maksaa myös aikaa.
    const p = events.find((e) => e.type === 'timePenalty');
    expect(p && p.type === 'timePenalty' && p.seconds).toBeGreaterThanOrEqual(2);
  });

  it('uusi kone tulee ehjänä', () => {
    const sim = new Sim({ seed: 1 });
    sim.startRound(0);
    sim.craneHp = 35;
    sim.debugJumpToMachine(1);
    expect(sim.craneHp).toBe(100);
    sim.craneHp = 20;
    sim.startRound(0);
    expect(sim.craneHp).toBe(100);
    expect(sim.craneBroken).toBe(false);
  });
});

describe('bonuskenttä: villapaita työnjohtajalle', () => {
  it('tulee kerran kierroksessa kuudennen noston jälkeen ja työnjohtajaa kutittaa', () => {
    const sim = new Sim({ seed: 11 });
    const bot = new Bot(sim);
    sim.startRound(0);
    let clockAtStart = 0;
    let liftsAtStart = -1;
    const ev = run(sim, 200, {
      bot,
      until: (e) => {
        if (liftsAtStart < 0 && has(e, 'bonusStart')) {
          liftsAtStart = sim.round.lifts;
          clockAtStart = sim.round.timeLeft;
        }
        return has(e, 'bonusEnd');
      },
    });
    expect(liftsAtStart).toBe(BONUS_AFTER_LIFTS);
    expect(sim.job?.bonus).toBe('sweater');
    expect(sim.job?.cargo.id).toBe('villapaita');
    expect(sim.statics.some((s) => s.spec.kind === 'foreman')).toBe(true);
    const end = ev.find((e) => e.type === 'bonusEnd');
    expect(end && end.type === 'bonusEnd' && end.success).toBe(true);
    expect(sim.sweaterWorn).toBe(true);
    // Kierroksen kello seisoi bonuksen ajan ja palkinnoksi tuli lisäaikaa.
    expect(sim.round.timeLeft).toBeGreaterThanOrEqual(clockAtStart);
    expect(sim.round.lifts).toBe(BONUS_AFTER_LIFTS);
    const lines = ev.filter((e) => e.type === 'say').map((e) => (e.type === 'say' ? e.line : null));
    const tickle = lines.find((l) => l?.event === 'tickle');
    expect(tickle?.who).toBe('tj');
    expect(tickle?.text.toLowerCase()).toContain('kutittaa');
    const before = ev.slice(0, ev.indexOf(end!));
    const scoreBefore = before.filter((e) => e.type === 'success').reduce((n, e) => n + (e.type === 'success' ? e.result.points : 0), 0);
    expect(sim.round.score).toBe(scoreBefore + BONUS_POINTS);
    // Työt jatkuvat tavallisella nostolla, eikä bonusta tule toista kertaa.
    const more = run(sim, 150, { bot, keepTime: true });
    expect(more.some((e) => e.type === 'bonusStart' && e.kind === 'sweater')).toBe(false);
    expect(sim.job?.bonus).not.toBe('sweater');
    expect(sim.round.lifts).toBeGreaterThan(BONUS_AFTER_LIFTS);
  });

  it('bonusajan loppuminen ei maksa kypärää', () => {
    const sim = new Sim({ seed: 4 });
    sim.startRound(0);
    sim.debugStartBonus();
    expect(sim.job?.bonus).toBe('sweater');
    const clock = sim.round.timeLeft;
    const ev = run(sim, BONUS_TIME + 3, { until: (e) => has(e, 'bonusEnd') });
    const end = ev.find((e) => e.type === 'bonusEnd');
    expect(end && end.type === 'bonusEnd' && end.success).toBe(false);
    expect(sim.round.mistakes).toBe(0);
    expect(sim.round.timeLeft).toBeCloseTo(clock, 1);
    run(sim, 3);
    expect(sim.job?.bonus).toBeFalsy();
    expect(sim.mode).toBe('playing');
  });

  it('villapaita työnjohtajan päälle onnistuu jokaisella koneella', () => {
    for (let mi = 0; mi < 6; mi++) {
      const sim = new Sim({ seed: 30 + mi });
      const bot = new Bot(sim);
      sim.startRound(0);
      sim.debugJumpToMachine(mi);
      sim.debugStartBonus();
      const ev = run(sim, BONUS_TIME + 2, { bot, until: (e) => has(e, 'bonusEnd') });
      const end = ev.find((e) => e.type === 'bonusEnd');
      expect(end && end.type === 'bonusEnd' && end.success, `kone ${mi}`).toBe(true);
    }
  });
});

describe('joulupukkikenttä: pukki reessään katolle', () => {
  it('tulee kymmenennen noston jälkeen, pukki kiittää ja palkinto maksetaan', () => {
    const sim = new Sim({ seed: 21 });
    const bot = new Bot(sim);
    sim.startRound(0);
    let liftsAtStart = -1;
    let scoreAtStart = 0;
    const ev = run(sim, 400, {
      bot,
      keepTime: true,
      until: (e) => {
        if (liftsAtStart < 0 && e.some((x) => x.type === 'bonusStart' && x.kind === 'santa')) {
          liftsAtStart = sim.round.lifts;
          scoreAtStart = sim.round.score;
        }
        return e.some((x) => x.type === 'bonusEnd' && x.kind === 'santa');
      },
    });
    expect(liftsAtStart).toBe(SANTA_AFTER_LIFTS);
    expect(sim.job?.cargo.id).toBe('joulupukki');
    const end = ev.find((e) => e.type === 'bonusEnd' && e.kind === 'santa');
    expect(end && end.type === 'bonusEnd' && end.success).toBe(true);
    expect(sim.santaHappy).toBe(true);
    expect(sim.round.score).toBe(scoreAtStart + SANTA_POINTS);
    const happy = ev.filter((e) => e.type === 'say').map((e) => (e.type === 'say' ? e.line : null)).find((l) => l?.event === 'santaHappy');
    expect(happy?.who).toBe('pukki');
    expect(happy?.text).toMatch(/Hoho/);
  });

  it('pukin nosto onnistuu jokaisella koneella', () => {
    for (let mi = 0; mi < 6; mi++) {
      const sim = new Sim({ seed: 50 + mi });
      const bot = new Bot(sim);
      sim.startRound(0);
      sim.debugJumpToMachine(mi);
      sim.debugStartBonus('santa');
      expect(sim.job?.bonus).toBe('santa');
      const ev = run(sim, SANTA_TIME + 2, { bot, until: (e) => has(e, 'bonusEnd') });
      const end = ev.find((e) => e.type === 'bonusEnd');
      expect(end && end.type === 'bonusEnd' && end.success, `kone ${mi}`).toBe(true);
    }
  });

  it('pukin rikkominen tai ajan loppuminen ei maksa kypärää', () => {
    const sim = new Sim({ seed: 8 });
    sim.startRound(0);
    sim.debugStartBonus('santa');
    const ev = run(sim, SANTA_TIME + 3, { until: (e) => has(e, 'bonusEnd') });
    const end = ev.find((e) => e.type === 'bonusEnd');
    expect(end && end.type === 'bonusEnd' && end.success).toBe(false);
    expect(sim.round.mistakes).toBe(0);
  });
});
