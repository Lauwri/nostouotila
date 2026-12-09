import { FONT, rgba, type Ctx } from './draw';

/** Visuaaliset tehosteet. Täysin erillään fysiikasta: tehosteet eivät vaikuta peliin. */
type Kind = 'dust' | 'chunk' | 'star' | 'smoke' | 'spark' | 'confetti';

interface Particle {
  kind: Kind;
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; rot: number; vr: number; color: string;
}

interface FloatText {
  str: string; x: number; y: number; vy: number; life: number; max: number;
  color: string; size: number;
}

export class Fx {
  private parts: Particle[] = [];
  private texts: FloatText[] = [];
  /** 0–1: laiteteho ja vähennetty liike skaalaavat hiukkasmääriä. */
  quality = 1;
  reduced = false;
  shake = 0;
  flash = 0;

  private get cap(): number {
    return Math.round(90 + 360 * this.quality);
  }

  get count(): number {
    return this.parts.length;
  }

  clear(): void {
    this.parts.length = 0;
    this.texts.length = 0;
    this.shake = 0;
    this.flash = 0;
  }

  private add(p: Particle): void {
    if (this.parts.length >= this.cap) this.parts.shift();
    this.parts.push(p);
  }

  private n(count: number): number {
    return Math.max(1, Math.round(count * (this.reduced ? 0.4 : 1) * (0.4 + 0.6 * this.quality)));
  }

  dust(x: number, y: number, count: number, color = '#cdbfa8', spread = 30): void {
    for (let i = 0; i < this.n(count); i++) {
      const a = Math.random() * Math.PI;
      const sp = 20 + Math.random() * 90;
      this.add({
        kind: 'dust', x: x + (Math.random() - 0.5) * spread, y: y - Math.random() * 6,
        vx: Math.cos(a) * sp, vy: -Math.sin(a) * sp * 0.5 - 10, life: 0, max: 0.5 + Math.random() * 0.6,
        size: 7 + Math.random() * 13, rot: 0, vr: 0, color,
      });
    }
  }

  smoke(x: number, y: number, strong: boolean): void {
    this.add({
      kind: 'smoke', x, y, vx: -12 + Math.random() * 14, vy: -46 - Math.random() * 30,
      life: 0, max: 0.9 + Math.random() * 0.5, size: strong ? 9 : 6, rot: 0, vr: 0,
      color: strong ? '#3a3f46' : '#6b7178',
    });
  }

  debris(x: number, y: number, w: number, h: number, colors: string[], count: number, power = 1): void {
    for (let i = 0; i < this.n(count); i++) {
      const a = -Math.PI * (0.1 + Math.random() * 0.8);
      const sp = (160 + Math.random() * 420) * power;
      this.add({
        kind: 'chunk', x: x + (Math.random() - 0.5) * w, y: y + (Math.random() - 0.5) * h,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 1.1 + Math.random() * 0.9,
        size: 5 + Math.random() * 13, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 16,
        color: colors[i % colors.length],
      });
    }
  }

  sparks(x: number, y: number, count: number, color = '#ffd98a'): void {
    for (let i = 0; i < this.n(count); i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 260;
      this.add({
        kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0,
        max: 0.25 + Math.random() * 0.3, size: 2, rot: 0, vr: 0, color,
      });
    }
  }

  stars(x: number, y: number, count: number, color = '#ffe14a'): void {
    for (let i = 0; i < this.n(count); i++) {
      const a = -Math.PI * Math.random();
      const sp = 80 + Math.random() * 240;
      this.add({
        kind: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0,
        max: 0.6 + Math.random() * 0.6, size: 6 + Math.random() * 9, rot: Math.random() * 3,
        vr: (Math.random() - 0.5) * 8, color,
      });
    }
  }

  confetti(x: number, y: number, count: number): void {
    const cols = ['#ffd21f', '#ff4da6', '#3ddc6a', '#4bb6ff', '#ffffff', '#ff7a1a'];
    for (let i = 0; i < this.n(count); i++) {
      const a = -Math.PI * (0.15 + Math.random() * 0.7);
      const sp = 220 + Math.random() * 520;
      this.add({
        kind: 'confetti', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0,
        max: 1.4 + Math.random() * 1.2, size: 5 + Math.random() * 6, rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 20, color: cols[i % cols.length],
      });
    }
  }

  text(str: string, x: number, y: number, color: string, size = 30, life = 1.3): void {
    // Uudet tekstit pinoutuvat edellisten yläpuolelle.
    let yy = y;
    for (const t of this.texts) if (Math.abs(t.x - x) < 160 && Math.abs(t.y - yy) < size && t.life < 0.5) yy = t.y - size * 1.05;
    this.texts.push({ str, x, y: yy, vy: -46, life: 0, max: life, color, size });
    if (this.texts.length > 14) this.texts.shift();
  }

  addShake(amount: number): void {
    if (this.reduced) return;
    this.shake = Math.min(18, Math.max(this.shake, amount));
  }

  update(dt: number, wind: number): void {
    this.shake = Math.max(0, this.shake - dt * 34);
    this.flash = Math.max(0, this.flash - dt * 3.2);
    const ps = this.parts;
    let w = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      if (p.kind === 'chunk' || p.kind === 'star' || p.kind === 'spark' || p.kind === 'confetti') {
        p.vy += (p.kind === 'confetti' ? 620 : 1300) * dt;
        if (p.kind === 'confetti') {
          p.vx *= 1 - 1.6 * dt;
          p.vy = Math.min(p.vy, 190);
        }
        if (p.y > -2 && p.vy > 0 && p.kind === 'chunk') {
          p.y = -2;
          p.vy *= -0.32;
          p.vx *= 0.6;
          p.vr *= 0.5;
        }
      } else {
        p.vx += wind * 140 * dt;
        p.vx *= 1 - 1.2 * dt;
        p.vy *= 1 - 0.9 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      ps[w++] = p;
    }
    ps.length = w;
    let tw = 0;
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      t.life += dt;
      if (t.life >= t.max) continue;
      t.y += t.vy * dt * (1 - t.life / t.max);
      this.texts[tw++] = t;
    }
    this.texts.length = tw;
  }

  /** Piirtää hiukkaset maailmakoordinaatteihin. */
  draw(ctx: Ctx): void {
    for (const p of this.parts) {
      const k = p.life / p.max;
      switch (p.kind) {
        case 'dust':
        case 'smoke': {
          const r = p.size * (0.6 + k * 1.6);
          ctx.fillStyle = rgba(p.color.startsWith('#') ? p.color : '#cdbfa8', (p.kind === 'smoke' ? 0.42 : 0.5) * (1 - k));
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'chunk':
        case 'confetti': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1;
          ctx.fillStyle = p.color;
          if (p.kind === 'confetti') {
            ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          } else {
            ctx.beginPath();
            ctx.moveTo(-p.size / 2, -p.size / 3);
            ctx.lineTo(p.size / 2, -p.size / 2);
            ctx.lineTo(p.size / 3, p.size / 2);
            ctx.lineTo(-p.size / 2, p.size / 3);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.45)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
          ctx.restore();
          break;
        }
        case 'spark': {
          ctx.strokeStyle = rgba(p.color, 1 - k);
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
          break;
        }
        case 'star': {
          const r = p.size * (1 - k * 0.6);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.quadraticCurveTo(0, 0, r, 0);
          ctx.quadraticCurveTo(0, 0, 0, r);
          ctx.quadraticCurveTo(0, 0, -r, 0);
          ctx.quadraticCurveTo(0, 0, 0, -r);
          ctx.fill();
          ctx.restore();
          break;
        }
      }
    }
  }

  /** Leijuvat tekstit ruutukoordinaatteihin muunnettuna. */
  drawTexts(ctx: Ctx, toScreen: (x: number, y: number) => { x: number; y: number }, uiScale: number, vw: number): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of this.texts) {
      const k = t.life / t.max;
      const pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.55 : k < 0.2 ? 1.15 - ((k - 0.12) / 0.08) * 0.15 : 1;
      const s = toScreen(t.x, t.y);
      const size = t.size * uiScale * pop;
      ctx.font = `900 ${size}px ${FONT}`;
      const half = ctx.measureText(t.str).width / 2 + 8;
      const x = Math.min(vw - half, Math.max(half, s.x));
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      ctx.lineWidth = Math.max(4, size * 0.2);
      ctx.strokeStyle = 'rgba(12,16,22,0.9)';
      ctx.strokeText(t.str, x, s.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.str, x, s.y);
    }
    ctx.globalAlpha = 1;
  }
}

interface Drop { x: number; y: number; s: number; p: number }

/** Sade, lumi ja tuuliviirut ruutukoordinaateissa. */
export class WeatherFx {
  private drops: Drop[] = [];
  private streaks: { x: number; y: number; len: number; life: number }[] = [];

  draw(ctx: Ctx, kind: 'clear' | 'rain' | 'snow', wind: number, vw: number, vh: number, dt: number, quality: number, reduced: boolean): void {
    const want = kind === 'clear' ? 0 : Math.round((kind === 'rain' ? 150 : 110) * quality * (reduced ? 0.35 : 1) * Math.min(1.6, (vw * vh) / 700000 + 0.4));
    while (this.drops.length < want) this.drops.push({ x: Math.random() * vw, y: Math.random() * vh, s: 0.5 + Math.random(), p: Math.random() * 6 });
    if (this.drops.length > want) this.drops.length = want;
    if (kind === 'rain') {
      ctx.strokeStyle = 'rgba(190,215,240,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const d of this.drops) {
        const vy = 900 * d.s;
        const vx = wind * 520 - 60;
        d.x += vx * dt;
        d.y += vy * dt;
        if (d.y > vh) { d.y = -20; d.x = Math.random() * (vw + 200) - 100; }
        if (d.x < -40) d.x += vw + 80;
        if (d.x > vw + 40) d.x -= vw + 80;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - vx * 0.02, d.y - vy * 0.02);
      }
      ctx.stroke();
    } else if (kind === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      for (const d of this.drops) {
        d.p += dt * 2;
        d.x += (wind * 300 + Math.sin(d.p) * 24) * dt;
        d.y += 70 * d.s * dt + 20 * dt;
        if (d.y > vh) { d.y = -8; d.x = Math.random() * vw; }
        if (d.x < -20) d.x += vw + 40;
        if (d.x > vw + 20) d.x -= vw + 40;
        ctx.moveTo(d.x + 2.4 * d.s, d.y);
        ctx.arc(d.x, d.y, 1.4 + 1.6 * d.s, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    // Tuuliviirut näyttävät puuskat
    const aw = Math.abs(wind);
    if (aw > 0.14 && !reduced && Math.random() < aw * 0.5 * quality) {
      this.streaks.push({ x: wind > 0 ? -60 : vw + 60, y: Math.random() * vh * 0.8, len: 60 + Math.random() * 120, life: 0 });
    }
    if (this.streaks.length > 0) {
      ctx.lineCap = 'round';
      let w = 0;
      for (const s of this.streaks) {
        s.life += dt;
        s.x += wind * 1500 * dt;
        if (s.life > 1.6 || s.x < -300 || s.x > vw + 300) continue;
        ctx.strokeStyle = `rgba(255,255,255,${0.32 * (1 - s.life / 1.6)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(s.x - Math.sign(wind) * s.len * 0.5, s.y - 6, s.x - Math.sign(wind) * s.len, s.y + 2);
        ctx.stroke();
        this.streaks[w++] = s;
      }
      this.streaks.length = w;
    }
  }
}
