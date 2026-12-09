import { SCENARIO_TITLES } from '../game/jobs';
import { MACHINES } from '../game/machines';
import { clamp, lerp, smooth } from '../game/rng';
import { STRAIN_WARN, TRANSITION_TIME, type Sim, type SimEvent } from '../game/sim';
import { formatEuro } from '../game/round';
import { cargoMood, debrisColors, drawCargo } from './cargoArt';
import { FONT, INK, box, circle, glow, groundShadow, line, poly, text, type Ctx } from './draw';
import { ENVS, type EnvFrame } from './env';
import { Fx, WeatherFx } from './fx';
import { drawMachine, exhaustPoint, type MachinePose } from './machine';
import { drawDrone, drawStatic, drawWalker, drawZone, staticDebris } from './scenery';

/** Kamera, piirtojärjestys ja tehosteiden kytkentä pelitapahtumiin. */
/** Puhelimella toteutuva osuus kameran seuraamisesta ja zoomista (70 % vähemmän). */
const MOBILE_CAMERA = 0.3;

export class Renderer {
  readonly fx = new Fx();
  private weather = new WeatherFx();
  private ctx: Ctx;
  vw = 0;
  vh = 0;
  private dpr = 1;
  private cam = { x: 500, gy: 500, s: 0.5 };
  private snap = true;
  private t = 0;
  private stab = 1;
  /** Puhelimen kameran lähtörajaus nykyiselle nostolle. */
  private mobileBase: { x: number; gy: number; s: number } | null = null;
  /** Koneen kuntopalkin näytetty arvo ja osuman välähdys. */
  private craneShownHp = 100;
  private craneHitT = 0;
  private hookAng = 0;
  private hookVel = 0;
  private lastTipX = 0;
  private cheerT = 0;
  private exhaustT = 0;
  private wornAt = 0;
  private frameMs = 16;
  private slowFrames = 0;
  private fastFrames = 0;
  /** Renderöintitarkkuuden kerroin (mukautuu laitteen tehoon). */
  resScale = 1;
  reduced = false;

  constructor(private canvas: HTMLCanvasElement, private sim: Sim) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D ei ole käytettävissä');
    this.ctx = ctx;
    this.resize();
  }

  resize(): void {
    const w = Math.max(1, Math.round(this.canvas.clientWidth || window.innerWidth));
    const h = Math.max(1, Math.round(this.canvas.clientHeight || window.innerHeight));
    this.vw = w;
    this.vh = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2) * this.resScale;
    const pw = Math.round(w * this.dpr);
    const ph = Math.round(h * this.dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.snap = true;
  }

  snapCamera(): void {
    this.snap = true;
  }

  screenToWorld(px: number, py: number): { x: number; y: number } {
    return { x: (px - this.vw / 2) / this.cam.s + this.cam.x, y: (py - this.cam.gy) / this.cam.s };
  }

  worldToScreen(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.cam.x) * this.cam.s + this.vw / 2, y: y * this.cam.s + this.cam.gy };
  }

  private get portrait(): boolean {
    return this.vh > this.vw * 1.05;
  }

  /** Puhelimen kokoinen ruutu: pysty tai matala vaaka. */
  private get mobile(): boolean {
    return this.portrait || this.vh < 560 || this.vw < 560;
  }

  /** Kameran rajaus. Lähikuvassa rajataan koukussa olevan kuorman ja kohteen ympärille. */
  private frameFor(close: boolean): { x: number; gy: number; s: number } {
    const b = this.sim.focusBounds();
    const portrait = this.portrait;
    const padT = portrait ? 118 : Math.min(84, this.vh * 0.2);
    const padB = portrait ? Math.max(120, this.vh * 0.2) : Math.min(84, this.vh * 0.18);
    const padX = portrait ? 6 : 16;
    // Pystynäytöllä koneen perä saa jäädä hieman ruudun ulkopuolelle.
    let minX = portrait ? b.minX + 30 : b.minX - 222;
    let maxX = b.maxX;
    const sim = this.sim;
    const c = sim.cargo;
    if (close && c) {
      const cb = c.body.bounds;
      const lo = Math.min(cb.min.x, sim.zone.x - sim.zone.w / 2) - 70;
      const hi = Math.max(cb.max.x, sim.zone.x + sim.zone.w / 2) + 70;
      const span = Math.max(hi - lo, 500);
      const mid = (lo + hi) / 2;
      minX = Math.max(minX, mid - span / 2);
      maxX = Math.min(Math.max(maxX, hi), minX + span);
      minX = Math.min(minX, maxX - span);
    }
    const bw = maxX - minX;
    const bh = b.maxY - b.minY;
    const availW = this.vw - padX * 2;
    const availH = this.vh - padT - padB;
    const s = clamp(Math.min(availW / bw, availH / bh), 0.1, 1.2);
    const free = Math.max(0, availH - bh * s);
    const gy = padT + -b.minY * s + free * (portrait ? 0.8 : 0.75);
    return { x: (minX + maxX) / 2, gy, s };
  }

  private updateCamera(dt: number): void {
    const sim = this.sim;
    const c = sim.cargo;
    const close = this.portrait && !!c && c.everAttached && sim.phase !== 'idle' && sim.phase !== 'transition' && sim.mode !== 'over';
    let { x, gy, s } = this.frameFor(close);
    if (this.mobile) {
      // Puhelimella kamera liikkuu ja zoomaa 70 % vähemmän: noston aikana vain 30 % siirtymästä
      // noston alun kokonaiskuvasta kohti lähikuvaa tai irtokuorman perään toteutuu.
      if (!this.mobileBase || sim.phase === 'idle' || sim.phase === 'transition' || this.snap) this.mobileBase = this.frameFor(false);
      const base = this.mobileBase;
      x = base.x + (x - base.x) * MOBILE_CAMERA;
      gy = base.gy + (gy - base.gy) * MOBILE_CAMERA;
      s = base.s + (s - base.s) * MOBILE_CAMERA;
    } else {
      this.mobileBase = null;
    }
    if (this.snap) {
      this.cam.x = x;
      this.cam.gy = gy;
      this.cam.s = s;
      this.snap = false;
      return;
    }
    const k = 1 - Math.exp(-dt * (this.reduced ? 9 : close ? 2.2 : 3.2));
    this.cam.x = lerp(this.cam.x, x, k);
    this.cam.gy = lerp(this.cam.gy, gy, k);
    this.cam.s = lerp(this.cam.s, s, k);
  }

  /** Muuntaa pelitapahtuman tehosteiksi. */
  onEvent(e: SimEvent): void {
    const fx = this.fx;
    const winter = ENVS[this.sim.envIndex].snow;
    const dustCol = winter ? '#f4f8fd' : '#cdbfa8';
    switch (e.type) {
      case 'attach':
        fx.sparks(e.x, e.y, 6, '#ffe9a8');
        break;
      case 'impact': {
        const n = clamp(e.speed / 90, 1, 10);
        fx.dust(e.x, e.y, n, dustCol);
        if (e.material === 'metal' && e.speed > 260) fx.sparks(e.x, e.y, 6);
        if (e.hard) fx.addShake(clamp(e.speed / 110, 2, 9));
        break;
      }
      case 'cargoBroken':
        fx.debris(e.x, e.y, e.w, e.h, debrisColors(e.def), 34, 1.1);
        fx.dust(e.x, e.y, 14, dustCol, e.w);
        if (e.def.material === 'glass') fx.sparks(e.x, e.y, 20, '#e6f6ff');
        fx.addShake(15);
        fx.flash = this.reduced ? 0 : 0.5;
        break;
      case 'propHit':
        fx.debris(e.x, e.y, 20, 20, staticDebris(e.spec.kind), 5, 0.5);
        break;
      case 'propBroken':
        fx.debris(e.x, e.y, e.spec.w, e.spec.h, staticDebris(e.spec.kind), 22, 0.9);
        fx.dust(e.x, e.y, 8, dustCol, e.spec.w);
        fx.addShake(8);
        if (e.loss > 0) fx.text(`−${formatEuro(e.loss)}`, e.x, e.spec.top - 26, '#ff5a4f', 30);
        break;
      case 'success': {
        const r = e.result;
        this.cheerT = 1.3;
        if (r.points > 0) {
          if (r.timeAdded > 0) fx.text(`+${r.timeAdded} s`, e.x, e.y - 22, '#8fd8ff', 24);
          fx.text(`+${formatEuro(r.points)}`, e.x, e.y - 50, '#ffe14a', 38);
          if (r.multiplier > 1) fx.text(`KOMBO ×${r.multiplier.toLocaleString('fi-FI')}`, e.x, e.y - 92, '#ff9d2e', 28, 1.5);
          if (r.perfect) fx.text('TÄYDELLINEN!', e.x, e.y - 126, '#7dff9b', 32, 1.5);
        }
        if (r.perfect) {
          fx.stars(e.x, e.y + 10, 22);
          fx.stars(e.x, e.y + 10, 8, '#ffffff');
        } else {
          fx.stars(e.x, e.y + 10, 7);
        }
        fx.dust(e.x, e.y + 30, 5, dustCol, 80);
        break;
      }
      case 'mistake': {
        const tip = this.sim.boom.tip;
        const label = e.reason === 'broken' ? 'KUORMA RIKKI!' : e.reason === 'lost' ? 'KUORMA KARKASI!' : 'VAKAVA VAHINKO!';
        fx.text(label, tip.x, tip.y - 20, '#ff5a4f', 34, 1.6);
        break;
      }
      case 'timePenalty': {
        // Aikasakko: mitä näyttävämpi moka, sitä isompi ja punaisempi teksti.
        const size = 30 + e.spectacle * 34;
        fx.text(`−${e.seconds} s`, e.x, e.y - 70, e.spectacle > 0.6 ? '#ff3b30' : '#ff7a5c', size, 1.4 + e.spectacle);
        if (e.spectacle > 0.55) fx.addShake(6 + e.spectacle * 10);
        break;
      }
      case 'workerHit':
        fx.stars(e.x, e.y + 10, 10);
        fx.dust(e.x, -4, 6, dustCol, 60);
        fx.text(this.sim.mode === 'playing' ? 'AUTS!' : '', e.x, e.y - 30, '#ff7a1a', 30, 1.2);
        fx.addShake(5);
        break;
      case 'workerDodge':
        fx.text('!', e.x, e.y - 20, '#ffd21f', 34, 0.8);
        break;
      case 'droneHit':
        fx.sparks(e.x, e.y, 6, '#ffffff');
        fx.dust(e.x, e.y, 10, '#f2f4f6', 40);
        fx.text('KOPS!', e.x, e.y - 30, '#ffffff', 30, 1.2);
        fx.addShake(7);
        break;
      case 'misplaced': {
        const c = this.sim.cargo;
        if (c) fx.text(e.near ? 'MELKEIN!' : 'OHI MENI!', c.body.position.x, c.body.bounds.min.y - 24, '#ffd21f', 26);
        break;
      }
      case 'overload':
        if (e.on) fx.text('YLIKUORMA!', this.sim.boom.tip.x, this.sim.boom.tip.y - 30, '#ff5a4f', 28);
        break;
      case 'upgradeSwap':
        this.stab = 0;
        break;
      case 'upgradeEnd':
        fx.dust(60, -4, 16, dustCol, 260);
        fx.addShake(5);
        break;
      case 'record': {
        const tip = this.sim.boom.tip;
        fx.text('UUSI ENNÄTYS!', tip.x, tip.y - 70, '#ffe14a', 40, 2);
        fx.confetti(tip.x, tip.y - 20, 60);
        break;
      }
      case 'craneStrain': {
        const tip = this.sim.boom.tip;
        fx.text('LIIAN KOVAA!', tip.x, tip.y - 40, '#ff9d2e', 32, 1.3);
        fx.addShake(3);
        break;
      }
      case 'craneDamage': {
        const m = MACHINES[this.sim.machineIndex];
        fx.sparks(this.sim.machineOffsetX, -m.pivotH, 10, '#ffb020');
        fx.addShake(4);
        break;
      }
      case 'craneBreak':
        fx.debris(e.x, e.y, 60, 40, ['#3a424d', '#aab4bf', '#1c2026', '#f5c518'], 30, 1.1);
        fx.sparks(e.x, e.y, 40, '#ffd98a');
        fx.dust(e.x, e.y, 10, '#6b7178', 60);
        fx.addShake(18);
        fx.flash = this.reduced ? 0 : 0.7;
        fx.text('PUOMI POIKKI!', e.x + 120, e.y - 80, '#ff5a4f', 44, 2.4);
        break;
      case 'bonusStart':
        fx.text(e.kind === 'santa' ? 'JOULUPUKKI!' : 'BONUSKENTTÄ!', e.x, e.y - 120, e.kind === 'santa' ? '#ff5a4f' : '#ffe14a', 44, 2.4);
        fx.stars(e.x, e.y - 60, 14);
        break;
      case 'bonusEnd':
        if (e.success) {
          this.wornAt = this.t;
          this.cheerT = 2.4;
          fx.confetti(e.x, e.y - 20, 90);
          fx.stars(e.x, e.y, 18, '#ffffff');
          fx.text(`BONUS +${formatEuro(e.points)}`, e.x, e.y - 90, '#7dff9b', 40, 2.2);
          if (e.timeAdded > 0) fx.text(`+${e.timeAdded} s`, e.x, e.y - 50, '#8fd8ff', 26, 2);
        } else {
          fx.text('BONUS OHI', e.x, e.y - 60, '#c5ced6', 32, 1.6);
        }
        break;
      case 'roundStart':
        fx.clear();
        this.snap = true;
        break;
      default:
        break;
    }
  }

  private adapt(dt: number): void {
    this.frameMs = lerp(this.frameMs, dt * 1000, 0.08);
    if (this.frameMs > 23) {
      this.slowFrames++;
      this.fastFrames = 0;
    } else if (this.frameMs < 17.5) {
      this.fastFrames++;
      this.slowFrames = 0;
    }
    if (this.slowFrames > 90) {
      this.slowFrames = 0;
      if (this.fx.quality > 0.3) this.fx.quality = Math.max(0.3, this.fx.quality - 0.25);
      else if (this.resScale > 0.6) {
        this.resScale = Math.max(0.6, this.resScale - 0.15);
        const snap = this.snap;
        this.resize();
        this.snap = snap;
      }
    } else if (this.fastFrames > 900) {
      this.fastFrames = 0;
      if (this.resScale < 1) {
        this.resScale = Math.min(1, this.resScale + 0.15);
        const snap = this.snap;
        this.resize();
        this.snap = snap;
      } else if (this.fx.quality < 1) this.fx.quality = Math.min(1, this.fx.quality + 0.25);
    }
  }

  draw(dt: number): void {
    const { ctx, sim } = this;
    const real = Math.min(dt, 0.1);
    const simDt = sim.paused ? 0 : real * sim.timeScale;
    this.t += simDt;
    this.adapt(real);
    this.fx.reduced = this.reduced;
    this.updateCamera(real);
    this.fx.update(simDt, sim.wind);
    this.cheerT = Math.max(0, this.cheerT - simDt);

    const env = ENVS[sim.envIndex];
    const dark = env.dark(sim.lighting);
    const m = MACHINES[sim.machineIndex];
    const t = this.t;
    const vw = this.vw;
    const vh = this.vh;
    const s = this.cam.s;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sh = this.fx.shake;
    const sx = sh > 0 ? (Math.random() - 0.5) * sh : 0;
    const sy = sh > 0 ? (Math.random() - 0.5) * sh : 0;
    const gy = this.cam.gy + sy;

    // --- Tausta
    const frame: EnvFrame = {
      ctx, vw, vh, t, groundY: gy, scale: s, camX: this.cam.x, wind: sim.wind, lighting: sim.lighting,
      cheer: this.cheerT > 0, motion: !this.reduced,
    };
    env.back(frame);

    // --- Maailma
    ctx.save();
    ctx.translate(vw / 2 + sx, gy);
    ctx.scale(s, s);
    ctx.translate(-this.cam.x, 0);
    const left = this.cam.x - vw / 2 / s - 40;
    const right = this.cam.x + vw / 2 / s + 40;
    const bottom = (vh - gy) / s + 40;
    env.ground(ctx, left, right, bottom, t);
    this.drawSiteSign(ctx);

    // Kiinteät rakenteet: rakennukset ensin
    const job = sim.job;
    for (const st of sim.statics) if (!st.broken && st.spec.kind === 'building') drawStatic(ctx, st.spec, st.x, sim.envIndex, t, 0);
    for (const st of sim.statics) {
      if (st.broken || st.spec.kind === 'building') continue;
      if (st.spec.top + st.spec.h >= -1) groundShadow(ctx, st.x, 2, st.spec.w * 1.25, 0.22);
      drawStatic(ctx, st.spec, st.x, sim.envIndex, t, st.dents, { worn: sim.sweaterWorn, wornT: this.t - this.wornAt });
    }
    // Kohdealueella kuljeskelevat rakennusmiehet
    for (const w of sim.walkers) {
      groundShadow(ctx, w.x, 2, 34, 0.2);
      drawWalker(ctx, w.x, w.state, w.dir, w.fall, w.t, t, w.v);
    }

    cargoMood.santaHappy = sim.santaHappy;
    // Kohdealue
    const c = sim.cargo;
    if (job && (c || sim.phase === 'success')) {
      const tol = (sim.zone.w - job.cargo.w) / 2 + 6;
      const aligned = !!c && c.attached && Math.abs(c.body.position.x - sim.zone.x) <= tol;
      if (!(job.bonus && sim.sweaterWorn)) drawZone(ctx, sim.zone, job.cargo, t, { aligned, active: !!c && c.attached, done: sim.phase === 'success' });
    }

    // Pinon pohjat
    if (job) {
      for (const b of sim.bases) {
        ctx.save();
        ctx.translate(b.position.x, b.position.y);
        ctx.rotate(b.angle);
        drawCargo(ctx, job.cargo, t, 100);
        ctx.restore();
      }
    }

    // Kone
    this.drawMachineLayer(ctx, m, dark, simDt);

    // Kuorma
    if (c) {
      const b = c.body;
      const age = sim.time - c.bornAt;
      const pop = age < 0.32 && !this.reduced ? 0.3 + 0.7 * (1 - Math.pow(1 - age / 0.32, 3)) * (1 + 0.12 * Math.sin((age / 0.32) * Math.PI)) : 1;
      if (b.bounds.max.y > -260) {
        const k = clamp(1 + b.bounds.max.y / 260, 0, 1);
        let blocked = false;
        for (const st of sim.statics) if (!st.broken && Math.abs(st.x - b.position.x) < st.spec.w / 2 && st.spec.top < -8) blocked = true;
        if (!blocked) groundShadow(ctx, b.position.x, 2, c.def.w * (1.5 - 0.4 * k), 0.12 + 0.2 * k);
      }
      ctx.save();
      ctx.translate(b.position.x, b.position.y);
      ctx.rotate(b.angle);
      ctx.scale(pop, pop);
      drawCargo(ctx, c.def, t, c.hp);
      ctx.restore();
      if (c.hp < 99.5 && sim.mode === 'playing') {
        // Kolhiintuneen kuorman kunto näkyy sen yläpuolella.
        const bw = Math.max(60, Math.min(120, c.def.w * 0.7));
        const bx = b.position.x - bw / 2;
        const by = b.bounds.min.y - 22;
        const k = clamp(c.hp / 100, 0, 1);
        box(ctx, bx - 2, by - 2, bw + 4, 12, 4, 'rgba(16,21,27,0.85)', null, 0);
        box(ctx, bx, by, bw * k, 8, 3, k > 0.6 ? '#3ddc6a' : k > 0.3 ? '#f5c518' : '#ff5a4f', null, 0);
      }
      // Tartuntavihje: sykkivä kehys odottavan kuorman ympärillä
      if (sim.phase === 'idle' && sim.mode === 'playing' && age > 0.4) {
        const p = 0.5 + 0.5 * Math.sin(t * 5);
        ctx.save();
        ctx.translate(b.position.x, b.position.y);
        ctx.rotate(b.angle);
        ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.45 * p})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 9]);
        ctx.lineDashOffset = t * 30;
        const g = 8 + p * 5;
        ctx.strokeRect(-c.def.w / 2 - g, -c.def.h / 2 - g, c.def.w + g * 2, c.def.h + g * 2);
        ctx.restore();
      }
    }
    this.drawRigging(ctx, simDt);
    for (const bd of sim.drones) drawDrone(ctx, bd.x, bd.y, t + bd.phase, bd.hit, bd.spin, bd.vx < 0 ? -1 : 1);

    this.fx.draw(ctx);

    // Valot pimeässä: työvalo puomin päässä
    if (dark > 0.2) {
      const tip = sim.boom.tip;
      glow(ctx, tip.x + sim.machineOffsetX, tip.y + 60, 230, '#fff1c0', 0.22 * dark);
    }
    ctx.restore();

    // --- Sää, valaistus ja vinjetti
    this.weather.draw(ctx, sim.weather, sim.wind, vw, vh, simDt, this.fx.quality, this.reduced);
    const tint = env.tint(sim.lighting);
    if (tint) {
      ctx.fillStyle = tint[0];
      ctx.globalAlpha = tint[1];
      ctx.fillRect(0, 0, vw, vh);
      ctx.globalAlpha = 1;
    }
    const vg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.45, vw / 2, vh / 2, Math.max(vw, vh) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(0,0,0,${0.22 + 0.2 * dark})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, vw, vh);

    // Ruudun ulkopuolelta lähestyvä drooni näkyy reunassa varoituksena.
    for (const bd of sim.drones) {
      if (bd.hit) continue;
      const p = this.worldToScreen(bd.x, bd.y);
      if (p.x <= vw - 4) continue;
      const near = clamp(1 - (p.x - vw) / 500, 0.25, 1);
      const ey = clamp(p.y, 70, vh - 40);
      const pulse = 0.75 + 0.25 * Math.sin(t * 12);
      ctx.save();
      ctx.globalAlpha = near * pulse;
      ctx.translate(vw - 26, ey);
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd21f';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      ctx.stroke();
      drawDrone(ctx, -1, 1, t, false, 0, -1, 0.75);
      ctx.restore();
    }

    this.fx.drawTexts(ctx, (x, y) => {
      const p = this.worldToScreen(x, y);
      return { x: p.x + sx, y: p.y + sy };
    }, clamp(Math.min(vw, vh) / 620, 0.62, 1.15), vw);

    if (this.fx.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${this.fx.flash * 0.5})`;
      ctx.fillRect(0, 0, vw, vh);
    }
    if (sim.timeScale < 1) {
      // Hidastus: kevyt elokuvamainen kehys
      ctx.fillStyle = 'rgba(8,10,14,0.5)';
      ctx.fillRect(0, 0, vw, vh * 0.07);
      ctx.fillRect(0, vh * 0.93, vw, vh * 0.07);
    }
    if (sim.phase === 'transition') this.drawWipe(ctx);
  }

  private drawSiteSign(ctx: Ctx): void {
    const x = -196;
    line(ctx, x - 62, 0, x - 62, -150, '#5c3f1d', 9);
    line(ctx, x + 62, 0, x + 62, -150, '#5c3f1d', 9);
    box(ctx, x - 92, -196, 184, 96, 5, '#10151b', INK, 3);
    box(ctx, x - 86, -190, 172, 84, 3, null, '#f5c518', 2);
    text(ctx, 'NOSTOPALVELU', x, -168, 21, '#ffffff', 'center', 900);
    text(ctx, 'UOTILA', x, -143, 31, '#f5c518', 'center', 900);
    text(ctx, 'nostouotila.fi', x, -119, 15, '#c5ced6', 'center', 700);
  }

  private drawMachineLayer(ctx: Ctx, m: (typeof MACHINES)[number], dark: number, dt: number): void {
    const sim = this.sim;
    const moving = Math.abs(sim.machineOffsetX) > 2;
    this.stab = clamp(this.stab + (moving ? -dt * 6 : dt * 3.2), 0, 1);
    const working = sim.phase === 'carrying' || Math.abs(sim.boom.angVel) > 0.05 || Math.abs(sim.boom.lenVel) > 20;
    const st = sim.strain;
    const shake = st > 0.25 && !this.reduced ? Math.sin(this.t * 71) * 0.005 * Math.min(2, st) : 0;
    const pose: MachinePose = {
      ang: sim.boom.ang + shake, len: sim.boom.len, wheelSpin: sim.wheelSpin, stab: smooth(this.stab), t: this.t,
      dark, loadFrac: sim.loadFrac, overloaded: sim.overloaded, working, kink: sim.boom.kink, strain: st,
    };
    ctx.save();
    ctx.translate(sim.machineOffsetX, 0);
    groundShadow(ctx, m.chassisLen / 2 - 40, 4, m.chassisLen * 1.5, 0.34);
    drawMachine(ctx, m, pose);
    this.drawCraneBar(ctx, m, dt);
    ctx.restore();
    // Pakokaasu ja renkaiden pöly
    this.exhaustT -= dt;
    if (this.exhaustT <= 0 && !sim.paused) {
      this.exhaustT = working || moving ? 0.07 : 0.22;
      const e = exhaustPoint(m);
      this.fx.smoke(e.x + sim.machineOffsetX, e.y, working || moving);
      // Kolhiintunut kone savuttaa nivelestä, romuttunut murtokohdasta.
      if (sim.craneBroken || sim.craneHp < 50) {
        const base = Math.min(sim.boom.len, m.boomMin * 0.95);
        const at = sim.craneBroken ? base : 0;
        const sx = sim.machineOffsetX + Math.cos(sim.boom.ang) * at;
        const sy = -m.pivotH - Math.sin(sim.boom.ang) * at;
        if (sim.craneBroken || Math.random() < (50 - sim.craneHp) / 50) this.fx.smoke(sx, sy - 6, true);
      }
      if (moving) this.fx.dust(sim.machineOffsetX + 10, -4, 1, ENVS[sim.envIndex].snow ? '#f4f8fd' : '#cdbfa8', 200);
    }
  }

  /** Koneen kuntopalkki koneen yläpuolella. Varoittaa punaisena vilkkuen liian rajusta ajosta. */
  private drawCraneBar(ctx: Ctx, m: (typeof MACHINES)[number], dt: number): void {
    const sim = this.sim;
    if (sim.mode !== 'playing' && !sim.craneBroken) return;
    const hp = clamp(sim.craneHp, 0, 100);
    if (hp < this.craneShownHp - 3) this.craneHitT = 0.5;
    this.craneShownHp = hp > this.craneShownHp ? hp : lerp(this.craneShownHp, hp, Math.min(1, dt * 8));
    this.craneHitT = Math.max(0, this.craneHitT - dt);
    const warn = sim.strain > STRAIN_WARN * 0.8 && !sim.craneBroken;
    const k = this.craneShownHp / 100;
    const bw = 112;
    const jig = (warn || this.craneHitT > 0) && !this.reduced ? Math.sin(this.t * 60) * 2.5 : 0;
    let x = -20 - bw / 2 + jig;
    const y = -m.pivotH - 78;
    // Kapealla ruudulla kone voi olla osin reunan takana: pidetään palkki näkyvissä.
    const tr = ctx.getTransform();
    const leftPx = tr.a * (x - 32) + tr.e;
    const minPx = 10 * (window.devicePixelRatio || 1);
    if (leftPx < minPx && tr.a > 0) x += (minPx - leftPx) / tr.a;
    const flash = warn && Math.sin(this.t * 18) > 0;
    box(ctx, x - 30, y - 5, bw + 36, 20, 9, flash ? 'rgba(200,30,24,0.92)' : 'rgba(16,21,27,0.82)', null, 0);
    // Jakoavain-merkki
    ctx.save();
    ctx.translate(x - 17, y + 5);
    ctx.rotate(-0.8);
    ctx.fillStyle = flash || this.craneHitT > 0 ? '#ffffff' : '#c5ced6';
    ctx.fillRect(-1.8, -2, 3.6, 11);
    ctx.beginPath();
    ctx.arc(0, -4, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flash ? 'rgba(200,30,24,1)' : '#10151b';
    ctx.fillRect(-1.6, -9.5, 3.2, 5);
    ctx.restore();
    box(ctx, x, y, bw, 10, 5, 'rgba(255,255,255,0.16)', null, 0);
    if (k > 0.01) box(ctx, x, y, Math.max(10, bw * k), 10, 5, k > 0.6 ? '#3ddc6a' : k > 0.3 ? '#f5c518' : '#ff5a4f', null, 0);
    if (this.craneHitT > 0) box(ctx, x, y, bw, 10, 5, `rgba(255,255,255,${this.craneHitT})`, null, 0);
  }

  /** Koukku, vaijeri ja nostoliinat. */
  private drawRigging(ctx: Ctx, dt: number): void {
    const sim = this.sim;
    const m = MACHINES[sim.machineIndex];
    const tip = { x: sim.boom.tip.x + sim.machineOffsetX, y: sim.boom.tip.y };
    const c = sim.cargo;
    const L = m.ropeLen;
    ctx.lineCap = 'round';
    let hx: number;
    let hy: number;
    if (c && c.attached) {
      const b = c.body;
      const cs = Math.cos(b.angle);
      const sn = Math.sin(b.angle);
      const pts = c.slings.map((sl) => ({
        x: b.position.x + sl.local.x * cs - sl.local.y * sn,
        y: b.position.y + sl.local.x * sn + sl.local.y * cs,
      }));
      const mx = (pts[0].x + pts[1].x) / 2;
      const my = (pts[0].y + pts[1].y) / 2;
      const d = Math.hypot(mx - tip.x, my - tip.y) || 1;
      const hk = Math.min(L * 0.42, d * 0.5);
      hx = tip.x + ((mx - tip.x) / d) * hk;
      hy = tip.y + ((my - tip.y) / d) * hk;
      for (const p of pts) {
        const sd = Math.hypot(p.x - hx, p.y - hy);
        const sag = c.taut ? 0 : Math.min(26, Math.max(0, L - sd) * 0.4);
        ctx.beginPath();
        ctx.moveTo(hx, hy + 8);
        ctx.quadraticCurveTo((hx + p.x) / 2, (hy + p.y) / 2 + sag, p.x, p.y);
        ctx.strokeStyle = '#1c2026';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = '#ffb020';
        ctx.lineWidth = 3;
        ctx.stroke();
        circle(ctx, p.x, p.y, 4, '#8f99a3', INK, 1.5);
      }
      this.hookAng = Math.atan2(mx - tip.x, my - tip.y);
      this.hookVel = 0;
    } else {
      // Vapaa koukku heiluu kärjen liikkeistä (vain visuaalinen heiluri)
      const ax = dt > 0 ? (tip.x - this.lastTipX) / dt : 0;
      this.hookVel += (-this.hookAng * 46 - this.hookVel * 2.4 - clamp(ax, -900, 900) * 0.012) * dt;
      this.hookAng = clamp(this.hookAng + this.hookVel * dt, -0.9, 0.9);
      const hk = L * 0.5;
      hx = tip.x + Math.sin(this.hookAng) * hk;
      hy = tip.y + Math.cos(this.hookAng) * hk;
    }
    this.lastTipX = tip.x;
    // Vaijeri
    line(ctx, tip.x, tip.y, hx, hy, '#1c2026', 3.5);
    line(ctx, tip.x, tip.y, hx, hy, '#aab4bf', 1.5);
    // Koukkupesä
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(-this.hookAng);
    box(ctx, -8, -9, 16, 18, 4, '#f5c518', INK, 2);
    ctx.fillStyle = INK;
    poly(ctx, [-8, -2, 8, -7, 8, -3, -8, 2]);
    ctx.fill();
    poly(ctx, [-8, 5, 8, 0, 8, 4, -8, 9]);
    ctx.fill();
    circle(ctx, 0, -9, 3.5, '#aab4bf', INK, 1.5);
    ctx.beginPath();
    ctx.arc(0, 15, 6, -Math.PI * 0.5, Math.PI * 0.9);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.strokeStyle = '#c5ced6';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  /** Konevaihdon pyyhkäisy: varoitusraidoitettu paneeli peittää ympäristön vaihtumisen. */
  private drawWipe(ctx: Ctx): void {
    const sim = this.sim;
    const k = clamp(sim.transitionT / TRANSITION_TIME, 0, 1);
    const vw = this.vw;
    const vh = this.vh;
    const to = sim.round.machineIndex;
    const name = MACHINES[to].name.toUpperCase();
    const sub = SCENARIO_TITLES[to];
    const size = clamp(Math.min(vw / 15, vh / 9), 22, 76);
    if (this.reduced) {
      const a = k < 0.35 ? k / 0.35 : k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.25) : 1;
      ctx.fillStyle = `rgba(16,21,27,${a})`;
      ctx.fillRect(0, 0, vw, vh);
      ctx.globalAlpha = a;
      text(ctx, name, vw / 2, vh / 2, size, '#ffffff', 'center', 900);
      ctx.globalAlpha = 1;
      return;
    }
    const slant = vh * 0.32;
    const bandW = vw * 1.25 + slant;
    const a = clamp((k - 0.14) / 0.3, 0, 1);
    const b = clamp((k - 0.5) / 0.3, 0, 1);
    const x0 = -bandW + smooth(a) * (bandW - slant * 0.5) + smooth(b) * (vw + slant * 1.5);
    if (a <= 0 || b >= 1) return;
    ctx.save();
    poly(ctx, [x0 + slant, 0, x0 + bandW + slant, 0, x0 + bandW, vh, x0, vh]);
    ctx.fillStyle = '#10151b';
    ctx.fill();
    ctx.clip();
    // Varoitusraidat reunoilla
    for (const edge of [x0, x0 + bandW - 30]) {
      ctx.fillStyle = '#f5c518';
      poly(ctx, [edge + slant, 0, edge + slant + 30, 0, edge + 30, vh, edge, vh]);
      ctx.fill();
      ctx.fillStyle = '#10151b';
      for (let y = -40; y < vh + 40; y += 44) {
        const sx = edge + slant * (1 - y / vh);
        poly(ctx, [sx - 4, y, sx + 36, y + 22, sx + 36, y + 44, sx - 4, y + 22]);
        ctx.fill();
      }
    }
    const cx = vw / 2;
    text(ctx, 'UUSI KONE', cx, vh / 2 - size * 1.05, size * 0.42, '#f5c518', 'center', 900);
    ctx.font = `900 ${size}px ${FONT}`;
    const tw = ctx.measureText(name).width;
    const fit = Math.min(1, (vw * 0.9) / tw);
    text(ctx, name, cx, vh / 2, size * fit, '#ffffff', 'center', 900);
    text(ctx, `”${sub}”`, cx, vh / 2 + size * 0.95, size * 0.4, '#c5ced6', 'center', 700);
    ctx.restore();
  }
}

