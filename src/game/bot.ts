import Matter from 'matter-js';
import type { Sim } from './sim';
import { clamp } from './rng';

/**
 * Automaattikuski. Ohjaa simulaatiota samaa osoitinrajapintaa pitkin kuin
 * pelaaja: tarttuu, nostaa esteiden yli, laskee kohteeseen ja päästää irti.
 * Käytössä aloitusruudun demossa ja automaattitesteissä.
 */
export class Bot {
  private px = 0;
  private py = 0;
  private comp = 0;
  private waitT = 0;
  private stuckT = 0;
  private landedT = 0;
  private vel = 0;
  private jamT = 0;
  private lifting = false;
  attempts = 0;
  giveUps = 0;

  constructor(private sim: Sim, private speed = 1) {}

  private clearAt(x: number): number {
    const sim = this.sim;
    const c = sim.cargo!;
    const hw = c.def.w / 2 + 14;
    let top = 0;
    for (const s of sim.statics) {
      if (s.broken) continue;
      const b = s.body.bounds;
      if (b.min.x < x + hw && b.max.x > x - hw) top = Math.min(top, b.min.y);
    }
    for (const o of sim.bases) {
      const b = o.bounds;
      if (b.min.x < x + hw && b.max.x > x - hw) top = Math.min(top, b.min.y);
    }
    return top - 24 - c.def.w * 0.1 - c.def.h / 2;
  }

  step(h: number): void {
    const sim = this.sim;
    const c = sim.cargo;
    const job = sim.job;
    if (!c || !job || sim.mode === 'over' || sim.paused) return;
    if (sim.phase === 'idle') {
      this.waitT += h;
      const moving = job.move && sim.moveT < (job.move.type === 'van' ? 2.2 : 3.0);
      if (this.waitT > 0.4 / this.speed && sim.time - c.bornAt > 0.5 && !moving) {
        this.px = c.body.position.x;
        this.py = c.body.position.y;
        this.comp = 0;
        this.vel = 0;
        this.stuckT = 0;
        this.landedT = 0;
        this.jamT = 0;
        this.lifting = false;
        if (sim.pointerDown(this.px, this.py)) this.attempts++;
      }
      return;
    }
    this.waitT = 0;
    if (sim.phase !== 'carrying') return;

    const z = sim.zone;
    const cx = c.body.position.x;
    const cy = c.body.position.y;
    const v = Matter.Body.getVelocity(c.body);
    const vx = v.x * 60;
    const dir = Math.sign(z.x - this.px) || 1;
    const dist = Math.abs(z.x - this.px);
    const look = Math.min(dist, 70);
    const need = Math.min(this.clearAt(this.px), this.clearAt(this.px + dir * look * 0.5), this.clearAt(this.px + dir * look));
    const atX = dist < 1.5;
    const restY = z.y - c.def.h / 2;
    let ty: number;
    if (!atX) {
      ty = need;
      if (cy <= need + 12) {
        // Pehmeä kiihdytys ja jarrutus: äkkilähtö heiluttaa kuormaa.
        const cruise = 250 * this.speed;
        const brake = Math.sqrt(2 * 240 * Math.max(dist, 0)) + 24;
        const want = Math.min(cruise, brake);
        this.vel = this.vel < want ? Math.min(want, this.vel + 260 * h) : want;
        this.px += dir * Math.min(this.vel * h, dist);
        this.stuckT = 0;
      } else {
        this.stuckT += h;
      }
    } else {
      const err = z.x - cx;
      const tol = (z.w - c.def.w) / 2;
      const below = cy > need + 16;
      const landed = c.body.bounds.max.y >= z.y - 3 && Math.hypot(v.x, v.y) * 60 < 30;
      // Kuorma jäi kiikkiin reunan päälle: nostetaan takaisin ylös ja yritetään uudelleen, kuten ihminenkin tekisi.
      const hung = !c.taut || cy < this.py - 40 || Math.abs(c.body.angle) > 0.35;
      if (hung && !landed && !this.lifting && Math.hypot(v.x, v.y) * 60 < 20) this.jamT += h;
      else this.jamT = 0;
      if (this.jamT > 0.45) {
        this.lifting = true;
        this.jamT = 0;
      }
      if (this.lifting) {
        ty = need - 30;
        if (cy <= need - 10 && Math.abs(vx) < 40 && Math.abs(c.body.angle) < 0.12) this.lifting = false;
      } else if (below || (Math.abs(err) < Math.max(4, tol * 0.45) && Math.abs(vx) < 40)) {
        ty = restY + 5;
      } else {
        ty = need;
        this.stuckT += h;
      }
      this.comp = clamp(this.comp + err * 1.6 * h, -90, 90);
      if (landed) this.landedT += h;
      else this.landedT = 0;
      if (this.landedT > 0.12) {
        sim.pointerUp();
        return;
      }
    }
    const vy = 330 * this.speed;
    this.py += clamp(ty - this.py, -vy * h, vy * h);
    sim.pointerMove(this.px + this.comp, this.py);
    if (this.stuckT > 9) {
      this.giveUps++;
      this.stuckT = 0;
      sim.pointerUp();
    }
  }
}
