import { describe, expect, it } from 'vitest';
import { CARGO } from '../src/game/cargo';
import { FOREMAN_H, generateBonusJob, generateJob, generateSantaJob, validateJob, WORLD_RIGHT, type Template } from '../src/game/jobs';
import { LIFTS_PER_MACHINE, MACHINES, frontX, maxReachForMass, tipRangeX } from '../src/game/machines';
import { Rng } from '../src/game/rng';

describe('proseduraalinen generointi', () => {
  it('jokainen generoitu nosto on suoritettavissa nykyisellä koneella', () => {
    const rng = new Rng(12345);
    const templates = new Map<string, number>();
    for (let mi = 0; mi < MACHINES.length; mi++) {
      for (let i = 0; i < 700; i++) {
        const liftIndex = mi * 3 + (i % 3) + (mi === 5 ? (i % 30) : 0);
        const job = generateJob({ machineIndex: mi, liftIndex, rng });
        const problems = validateJob(job, MACHINES[mi]);
        expect(problems, `${MACHINES[mi].name} ${job.template} ${job.cargo.id}`).toEqual([]);
        expect(job.zone.w).toBeGreaterThanOrEqual(job.cargo.w + 18);
        expect(job.zone.x + job.zone.w / 2).toBeLessThan(WORLD_RIGHT);
        expect(job.difficulty).toBeGreaterThanOrEqual(0);
        expect(job.difficulty).toBeLessThanOrEqual(1);
        templates.set(`${mi}:${job.template}`, (templates.get(`${mi}:${job.template}`) ?? 0) + 1);
      }
    }
    // Jokaisella koneella on vaihtelua: vähintään kolme eri tehtävämallia.
    for (let mi = 0; mi < MACHINES.length; mi++) {
      const kinds = [...templates.keys()].filter((k) => k.startsWith(`${mi}:`));
      expect(kinds.length, `mallit koneelle ${mi}: ${kinds.join(',')}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('ensimmäinen nosto on helppo lavanosto ilman esteitä ja tuulta', () => {
    for (let seed = 1; seed < 60; seed++) {
      const job = generateJob({ machineIndex: 0, liftIndex: 0, rng: new Rng(seed) });
      expect(job.cargo.id).toBe('eurolava');
      expect(job.template).toBe('ground');
      expect(job.statics).toHaveLength(0);
      expect(job.wind).toBe(0);
      expect(job.move).toBeNull();
    }
  });

  it('toisella nostolla paku ajaa osittain kohteen eteen', () => {
    let vans = 0;
    for (let seed = 1; seed < 60; seed++) {
      const job = generateJob({ machineIndex: 0, liftIndex: 1, rng: new Rng(seed) });
      if (job.move?.type === 'van') {
        vans++;
        expect(job.move.zoneFromW).toBeGreaterThan(job.zone.w);
        expect(job.intro).toBe('van');
      }
    }
    expect(vans).toBeGreaterThan(50);
  });

  it('skenaariot: sauna puiden väliin, IV-kone katolle, kapea aukko', () => {
    let trees = 0;
    let roofs = 0;
    let slots = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const a = generateJob({ machineIndex: 1, liftIndex: LIFTS_PER_MACHINE, rng: new Rng(seed) });
      if (a.cargo.id === 'sauna' && a.template === 'trees' && a.move?.type === 'customer') trees++;
      const b = generateJob({ machineIndex: 2, liftIndex: 2 * LIFTS_PER_MACHINE, rng: new Rng(seed) });
      if (b.cargo.id === 'ivkone' && b.template === 'roof') roofs++;
      const c = generateJob({ machineIndex: 3, liftIndex: 3 * LIFTS_PER_MACHINE, rng: new Rng(seed) });
      if (c.template === 'slot') slots++;
      const d = generateJob({ machineIndex: 2, liftIndex: 3 * LIFTS_PER_MACHINE - 1, rng: new Rng(seed) });
      expect(d.lastLiftGag).toBe(true);
    }
    expect(trees).toBeGreaterThan(34);
    expect(roofs).toBeGreaterThan(34);
    expect(slots).toBeGreaterThan(34);
  });

  it('sama siemen tuottaa saman tehtävän', () => {
    const a = generateJob({ machineIndex: 4, liftIndex: 13, rng: new Rng(777) });
    const b = generateJob({ machineIndex: 4, liftIndex: 13, rng: new Rng(777) });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('vaihtelua riittää: eri siemenet tuottavat eri tilanteita', () => {
    const seen = new Set<string>();
    const tpl = new Set<Template>();
    for (let seed = 1; seed <= 200; seed++) {
      const j = generateJob({ machineIndex: 5, liftIndex: 16, rng: new Rng(seed) });
      seen.add(`${j.cargo.id}|${j.template}|${Math.round(j.zone.x / 20)}`);
      tpl.add(j.template);
    }
    expect(seen.size).toBeGreaterThan(80);
    expect(tpl.size).toBeGreaterThanOrEqual(4);
  });

  it('vaikeus kasvaa koneiden mukana', () => {
    const avg = (mi: number): number => {
      const rng = new Rng(99 + mi);
      let s = 0;
      for (let i = 0; i < 300; i++) s += generateJob({ machineIndex: mi, liftIndex: mi * 3 + 1, rng }).difficulty;
      return s / 300;
    };
    const d = MACHINES.map((_, mi) => avg(mi));
    expect(d[5]).toBeGreaterThan(d[0] + 0.3);
    expect(d[2]).toBeGreaterThan(d[0]);
    expect(d[5]).toBeGreaterThan(d[3]);
  });

  it('jokaiselle kuormalle on oman tasonsa koneella reilusti työskentelytilaa', () => {
    for (const cargo of CARGO) {
      const m = MACHINES[cargo.tier - 1];
      const r = tipRangeX(m, -(cargo.h + m.ropeLen), 14);
      expect(r, cargo.id).not.toBeNull();
      const lo = Math.max(r![0], frontX(m) + 46 + cargo.w / 2);
      const hi = Math.min(r![1], maxReachForMass(m, cargo.mass) - 8);
      expect(hi - lo, `${cargo.id} työalue`).toBeGreaterThan(cargo.w + 130);
    }
  });
});

describe('bonuskenttä', () => {
  it('villapaitatehtävä on suoritettavissa jokaisella koneella', () => {
    const rng = new Rng(99);
    for (let mi = 0; mi < MACHINES.length; mi++) {
      for (let i = 0; i < 60; i++) {
        const job = generateBonusJob(mi, rng);
        expect(validateJob(job, MACHINES[mi]), `kone ${mi}`).toEqual([]);
        expect(job.bonus).toBe('sweater');
        expect(job.cargo.id).toBe('villapaita');
        expect(job.wind).toBe(0);
        const tj = job.statics.find((s) => s.kind === 'foreman');
        expect(tj).toBeTruthy();
        expect(job.zone.x).toBe(tj!.x);
        expect(job.zone.y).toBe(-FOREMAN_H);
      }
    }
  });
});

describe('joulupukkikenttä', () => {
  it('pukki reessään nostetaan katolle, ja tehtävä on suoritettavissa jokaisella koneella', () => {
    const rng = new Rng(7);
    for (let mi = 0; mi < MACHINES.length; mi++) {
      let roofs = 0;
      for (let i = 0; i < 40; i++) {
        const job = generateSantaJob(mi, rng);
        expect(validateJob(job, MACHINES[mi]), `kone ${mi}`).toEqual([]);
        expect(job.bonus).toBe('santa');
        expect(job.cargo.id).toBe('joulupukki');
        if (job.zone.kind === 'roof' && job.statics.some((s) => s.kind === 'building')) roofs++;
      }
      expect(roofs, `kone ${mi}`).toBeGreaterThan(30);
    }
  });
});
