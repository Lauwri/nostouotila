import { describe, expect, it } from 'vitest';
import { droneInterval, distToSegment, freeStretches, walkerCount, type Walker } from '../src/game/hazards';
import { Rng } from '../src/game/rng';
import { Sim, STEP, type SimEvent } from '../src/game/sim';

function steps(sim: Sim, seconds: number, each?: (i: number) => void): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    each?.(i);
    sim.step(STEP);
    all.push(...sim.drainEvents());
  }
  return all;
}

describe('vaarojen apufunktiot', () => {
  it('vapaat kaistat jättävät esteet väliin', () => {
    expect(freeStretches(0, 100, [[20, 30], [60, 70]])).toEqual([[0, 20], [30, 60], [70, 100]]);
    expect(freeStretches(0, 100, [[-10, 110]])).toEqual([]);
  });

  it('etäisyys janasta', () => {
    expect(distToSegment(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
    expect(distToSegment(-4, 3, 0, 0, 10, 0)).toBeCloseTo(5);
  });

  it('vaaroja tulee vasta pelin edetessä ja enemmän myöhemmin', () => {
    const rng = new Rng(1);
    expect(walkerCount(0, 0, rng)).toBe(0);
    expect(walkerCount(0, 1, rng)).toBe(0);
    expect(droneInterval(0, 3)).toBeNull();
    const early = droneInterval(1, 4)!;
    const late = droneInterval(5, 20)!;
    expect(late[1]).toBeLessThan(early[0]);
    let few = 0;
    let many = 0;
    for (let i = 0; i < 50; i++) {
      few += walkerCount(0, 2, rng);
      many += walkerCount(5, 20, rng);
    }
    expect(many).toBeGreaterThan(few * 2);
  });
});

describe('työmaan vaarat pelissä', () => {
  it('kohdealueella kuljeskelee rakennusmiehiä myöhemmillä nostoilla', () => {
    let seen = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const sim = new Sim({ seed });
      sim.startRound(0);
      sim.debugJumpToMachine(2);
      seen += sim.walkers.length;
      for (const w of sim.walkers) expect(w.hi - w.lo).toBeGreaterThanOrEqual(90);
    }
    expect(seen).toBeGreaterThan(5);
  });

  it('rakennusmieheen paiskattu kuorma kaataa hänet ja maksaa aikaa', () => {
    const sim = new Sim({ seed: 4 });
    sim.startRound(0);
    steps(sim, 1.2);
    const c = sim.cargo!;
    expect(sim.pointerDown(c.body.position.x, c.body.position.y)).toBe(true);
    steps(sim, 4);
    expect(sim.phase).toBe('carrying');
    const cx = c.body.position.x;
    const w: Walker = { id: 99, x: cx + 170, dir: 1, speed: 0, lo: cx + 120, hi: cx + 400, state: 'pause', t: 99, v: 0, fall: 1 };
    sim.walkers = [w];
    const y = sim.pointer.y;
    const before = sim.round.timeLeft;
    const ev = steps(sim, 1.5, (i) => sim.pointerMove(cx + Math.min(1, i / 40) * 500, y));
    expect(ev.some((e) => e.type === 'workerHit')).toBe(true);
    expect(w.state === 'down' || w.state === 'walk').toBe(true);
    expect(sim.round.timeLeft).toBeLessThan(before - 1.5);
  });

  it('hitaasti lähestyvä kuorma saa miehen väistämään ilman rangaistusta', () => {
    const sim = new Sim({ seed: 4 });
    sim.startRound(0);
    steps(sim, 1.2);
    const c = sim.cargo!;
    sim.pointerDown(c.body.position.x, c.body.position.y);
    steps(sim, 4);
    const cx = c.body.position.x;
    const w: Walker = { id: 99, x: cx + 120, dir: 1, speed: 0, lo: cx - 300, hi: cx + 600, state: 'pause', t: 99, v: 0, fall: 1 };
    sim.walkers = [w];
    const y = sim.pointer.y;
    const ev = steps(sim, 6, (i) => sim.pointerMove(cx + Math.min(1, i / 600) * 160, y));
    expect(ev.some((e) => e.type === 'workerDodge')).toBe(true);
    expect(ev.some((e) => e.type === 'workerHit')).toBe(false);
  });

  it('puomiin lentävä drooni kolhii konetta', () => {
    const sim = new Sim({ seed: 2 });
    sim.startRound(0);
    steps(sim, 0.5);
    const tip = sim.boom.tip;
    sim.drones.push({ id: 1, x: tip.x * 0.7 + 60, y: sim.boom.tip.y * 0.7 + (-sim.machine.pivotH) * 0.3, vx: -200, vy: 0, phase: 0, hit: false, spin: 0 });
    const ev = steps(sim, 1);
    expect(ev.some((e) => e.type === 'droneHit')).toBe(true);
    expect(sim.craneHp).toBeLessThan(95);
  });

  it('drooneja alkaa lentää myöhemmillä koneilla', () => {
    const sim = new Sim({ seed: 3 });
    sim.startRound(0);
    sim.debugJumpToMachine(4);
    sim.round.timeLeft = 500;
    const ev = steps(sim, 30);
    expect(ev.filter((e) => e.type === 'droneSpawn').length).toBeGreaterThanOrEqual(2);
  });
});
