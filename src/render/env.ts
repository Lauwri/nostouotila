import { INK, box, circle, fillStroke, glow, hash, line, poly, rgba, text, vgrad, type Ctx } from './draw';
import { drawWorker, type WorkerPose } from './scenery';
import { SPONSOR, drawSponsorBanner } from './sponsor';

/**
 * Kuusi ympäristöä: omakotityömaa, kesämökki, kerrostalotyömaa, tehdas,
 * talvityömaa ja liikerakennustyömaa. Taustat piirretään kerroksina, joilla
 * on eri parallaksi.
 */
export interface EnvFrame {
  ctx: Ctx;
  vw: number;
  vh: number;
  t: number;
  /** Maanpinnan y ruudulla. */
  groundY: number;
  scale: number;
  /** Ruudun keskellä näkyvä maailman x. */
  camX: number;
  wind: number;
  /** Chrome-vaiheen valaistus 0–2. */
  lighting: number;
  cheer: boolean;
  motion: boolean;
}

export interface EnvDef {
  name: string;
  /** 0 = päivä, 1 = pimeä: ohjaa koneiden valoja. */
  dark(lighting: number): number;
  tint(lighting: number): [string, number] | null;
  back(f: EnvFrame): void;
  ground(ctx: Ctx, left: number, right: number, bottom: number, t: number): void;
  snow: boolean;
}

/** Piirtää kerroksen omassa koordinaatistossaan: y = 0 on maanpinta, p on parallaksikerroin. */
function layer(f: EnvFrame, p: number, fn: (xl: number, xr: number) => void): void {
  const { ctx } = f;
  const s = f.scale * (0.55 + 0.45 * p);
  const cx = 500 + (f.camX - 500) * p;
  ctx.save();
  ctx.translate(f.vw / 2, f.groundY);
  ctx.scale(s, s);
  ctx.translate(-cx, 0);
  fn(cx - f.vw / 2 / s - 20, cx + f.vw / 2 / s + 20);
  ctx.restore();
}

function sky(f: EnvFrame, stops: (string | [number, string])[]): void {
  f.ctx.fillStyle = vgrad(f.ctx, 0, Math.max(f.groundY, f.vh * 0.5), stops);
  f.ctx.fillRect(0, 0, f.vw, f.vh);
}

function clouds(f: EnvFrame, color: string, alpha: number, n = 5): void {
  const { ctx } = f;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const drift = f.motion ? f.t * (6 + f.wind * 30) : 0;
  const span = f.vw + 400;
  for (let i = 0; i < n; i++) {
    const x = ((hash(i * 3.1) * span + drift * (0.5 + hash(i)) - f.camX * 0.04) % span + span) % span - 200;
    const y = f.groundY * (0.1 + hash(i * 7.7) * 0.42);
    const s = (0.7 + hash(i + 40) * 0.9) * Math.max(0.6, f.scale * 1.4);
    ctx.beginPath();
    ctx.ellipse(x, y, 70 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 34 * s, y + 5 * s, 42 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 38 * s, y + 6 * s, 48 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 6 * s, y - 14 * s, 38 * s, 18 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function sun(f: EnvFrame, fx: number, fy: number, r: number, color: string, halo: string): void {
  const x = f.vw * fx;
  const y = f.groundY * fy;
  glow(f.ctx, x, y, r * 5, halo, 0.5);
  circle(f.ctx, x, y, r, color, null);
}

function forest(ctx: Ctx, xl: number, xr: number, base: number, step: number, hgt: number, color: string, seed: number, snow = false): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(xl, 0);
  const i0 = Math.floor(xl / step) - 1;
  const i1 = Math.ceil(xr / step) + 1;
  for (let i = i0; i <= i1; i++) {
    const x = i * step + hash(i + seed) * step * 0.5;
    const h = hgt * (0.55 + hash(i * 1.7 + seed) * 0.6);
    ctx.lineTo(x - step * 0.62, base);
    ctx.lineTo(x - step * 0.3, base - h * 0.5);
    ctx.lineTo(x - step * 0.4, base - h * 0.5);
    ctx.lineTo(x, base - h);
    ctx.lineTo(x + step * 0.4, base - h * 0.5);
    ctx.lineTo(x + step * 0.3, base - h * 0.5);
    ctx.lineTo(x + step * 0.62, base);
  }
  ctx.lineTo(xr, 0);
  ctx.closePath();
  ctx.fill();
  if (snow) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = i0; i <= i1; i++) {
      const x = i * step + hash(i + seed) * step * 0.5;
      const h = hgt * (0.55 + hash(i * 1.7 + seed) * 0.6);
      poly(ctx, [x, base - h, x + step * 0.26, base - h * 0.62, x, base - h * 0.74, x - step * 0.26, base - h * 0.62]);
      ctx.fill();
    }
  }
}

function birch(ctx: Ctx, x: number, h: number, t: number, leaf = '#57b85c'): void {
  const sway = Math.sin(t * 1.1 + x) * 3;
  line(ctx, x, 0, x + sway * 0.4, -h, '#3c3a33', 9);
  line(ctx, x, 0, x + sway * 0.4, -h, '#f3f1ea', 6);
  for (let i = 0; i < 5; i++) line(ctx, x - 2, -h * (0.15 + i * 0.14), x + 3, -h * (0.15 + i * 0.14) - 1, '#2a2620', 2);
  for (const [bx, by, br] of [[0, -h, 34], [-26, -h + 22, 26], [28, -h + 18, 26], [4, -h - 26, 24]]) {
    circle(ctx, x + bx + sway, by, br, leaf, 'rgba(20,70,30,0.5)', 2);
  }
}

function house(ctx: Ctx, x: number, w: number, h: number, wallCol: string, roofCol: string): void {
  box(ctx, x, -h, w, h, 0, vgrad(ctx, -h, 0, [wallCol, rgba('#000000', 0)]), INK, 2);
  ctx.fillStyle = wallCol;
  ctx.fillRect(x + 1, -h + 1, w - 2, h - 2);
  for (let yy = -h + 12; yy < -4; yy += 12) line(ctx, x + 2, yy, x + w - 2, yy, 'rgba(0,0,0,0.12)', 1.5);
  poly(ctx, [x - 14, -h, x + w / 2, -h - w * 0.36, x + w + 14, -h]);
  fillStroke(ctx, roofCol, INK, 2);
  box(ctx, x - 2, -h, 7, h, 0, '#fbfaf6', null);
  box(ctx, x + w - 5, -h, 7, h, 0, '#fbfaf6', null);
  box(ctx, x + w * 0.16, -h * 0.7, w * 0.24, h * 0.36, 1, '#bfe3f5', '#fbfaf6', 4);
  box(ctx, x + w * 0.6, -h * 0.62, w * 0.2, h * 0.62, 1, '#7a4a20', '#fbfaf6', 4);
  box(ctx, x + w * 0.66, -h - w * 0.3, 14, 30, 1, '#8a4a3a', INK, 1.5);
}

function banner(ctx: Ctx, x: number, y: number, w: number): void {
  if (SPONSOR) return drawSponsorBanner(ctx, x, y, w);
  box(ctx, x, y, w, 34, 3, '#10151b', INK, 2);
  box(ctx, x + 3, y + 3, w - 6, 28, 2, null, '#f5c518', 1.5);
  text(ctx, 'NOSTOPALVELU UOTILA', x + w / 2, y + 17.5, 19, '#f5c518', 'center', 900);
}

function meshFence(ctx: Ctx, xl: number, xr: number, h: number, bannerAt: number | null): void {
  const i0 = Math.floor(xl / 90);
  const i1 = Math.ceil(xr / 90);
  for (let i = i0; i <= i1; i++) {
    const x = i * 90;
    ctx.fillStyle = 'rgba(170,185,200,0.22)';
    ctx.fillRect(x + 2, -h, 86, h - 6);
    ctx.strokeStyle = 'rgba(90,104,118,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, -h, 86, h - 6);
    box(ctx, x - 8, -7, 20, 7, 1, '#9aa0a5', null);
  }
  if (bannerAt !== null) banner(ctx, bannerAt, -h + 6, 250);
}

function workers(f: EnvFrame, list: [number, WorkerPose, number][], y = 0): void {
  for (const [x, pose, v] of list) drawWorker(f.ctx, x, y, 1, f.cheer ? 'cheer' : pose, f.t + v, v);
}

function crane(ctx: Ctx, x: number, h: number, jib: number, color: string, t: number): void {
  line(ctx, x, 0, x, -h, color, 9);
  for (let y = -20; y > -h; y -= 26) line(ctx, x - 4, y, x + 4, y - 22, 'rgba(255,255,255,0.15)', 2);
  const a = Math.sin(t * 0.12 + x) * 0.04;
  ctx.save();
  ctx.translate(x, -h);
  ctx.rotate(a);
  line(ctx, -jib * 0.3, 0, jib, 0, color, 7);
  line(ctx, 0, -34, jib, 0, color, 2);
  line(ctx, 0, -34, -jib * 0.3, 0, color, 2);
  line(ctx, 0, 0, 0, -34, color, 6);
  box(ctx, -jib * 0.3 - 6, 0, 26, 18, 2, color, null);
  line(ctx, jib * 0.7, 0, jib * 0.7, 70 + Math.sin(t * 0.5) * 14, color, 1.5);
  ctx.restore();
}

function pebbles(ctx: Ctx, left: number, right: number, bottom: number, color: string, step = 46): void {
  ctx.fillStyle = color;
  const i0 = Math.floor(left / step);
  const i1 = Math.ceil(right / step);
  for (let i = i0; i <= i1; i++) {
    for (let k = 0; k < 3; k++) {
      const y = 14 + hash(i * 3 + k) * Math.min(bottom - 20, 260);
      const x = i * step + hash(i + k * 17) * step;
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + hash(i + k) * 6, 2 + hash(i * k + 5) * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function tufts(ctx: Ctx, left: number, right: number, color: string, step = 23): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const i0 = Math.floor(left / step);
  const i1 = Math.ceil(right / step);
  for (let i = i0; i <= i1; i++) {
    const x = i * step + hash(i) * step;
    ctx.moveTo(x, 1);
    ctx.lineTo(x - 3, -6 - hash(i + 3) * 5);
    ctx.moveTo(x + 2, 1);
    ctx.lineTo(x + 5, -5 - hash(i + 8) * 5);
  }
  ctx.stroke();
}

function soil(ctx: Ctx, left: number, right: number, bottom: number, stops: (string | [number, string])[]): void {
  ctx.fillStyle = vgrad(ctx, 0, Math.max(200, Math.min(bottom, 700)), stops);
  ctx.fillRect(left, 0, right - left, bottom);
}

const residential: EnvDef = {
  name: 'Omakotityömaa',
  snow: false,
  dark: () => 0,
  tint: () => null,
  back(f) {
    sky(f, ['#5fb6ee', '#a9dcf8', '#e8f7ff']);
    sun(f, 0.82, 0.2, 26, '#fff6c9', '#fff0a8');
    clouds(f, '#ffffff', 0.9);
    layer(f, 0.18, (xl, xr) => forest(f.ctx, xl, xr, 0, 46, 150, '#8fbfa6', 1));
    layer(f, 0.4, (xl, xr) => {
      forest(f.ctx, xl, xr, 0, 60, 190, '#4f8f68', 9);
      f.ctx.fillStyle = '#7fb56a';
      f.ctx.fillRect(xl, -16, xr - xl, 16);
    });
    layer(f, 0.74, (xl, xr) => {
      const { ctx } = f;
      ctx.fillStyle = '#8cc474';
      ctx.fillRect(xl, -12, xr - xl, 12);
      house(ctx, -330, 230, 150, '#b5402c', '#3a3f46');
      birch(ctx, -40, 210, f.t);
      birch(ctx, 1460, 230, f.t);
      // Runkovaiheessa oleva talo
      const hx = 760;
      for (let i = 0; i <= 8; i++) line(ctx, hx + i * 34, 0, hx + i * 34, -150, '#e2b877', 7);
      line(ctx, hx, -150, hx + 272, -150, '#d9a55b', 9);
      line(ctx, hx, -76, hx + 272, -76, '#d9a55b', 6);
      for (let i = 0; i < 5; i++) {
        const tx = hx + i * 62;
        line(ctx, tx - 16, -150, tx + 22, -214, '#e2b877', 5);
        line(ctx, tx + 60, -150, tx + 22, -214, '#e2b877', 5);
      }
      line(ctx, hx + 22, -214, hx + 270, -214, '#d9a55b', 5);
      box(ctx, hx - 6, -8, 286, 8, 1, '#aeb3b7', INK, 1.5);
      meshFence(ctx, 120, 700, 70, 240);
      workers(f, [[820, 'hammer', 1], [1010, 'coffee', 2], [60, 'wave', 0]]);
    });
  },
  ground(ctx, left, right, bottom) {
    soil(ctx, left, right, bottom, ['#b08a5c', '#8f6c44', '#6e5234']);
    ctx.fillStyle = '#8a6b47';
    ctx.fillRect(left, 0, right - left, 7);
    pebbles(ctx, left, right, bottom, 'rgba(60,44,26,0.28)');
    tufts(ctx, left, right, '#6aa84f', 61);
  },
};

const cottage: EnvDef = {
  name: 'Kesämökki',
  snow: false,
  dark: () => 0.12,
  tint: () => ['#ffb36b', 0.1],
  back(f) {
    sky(f, ['#6fb7e6', '#b9dcee', '#ffe2a8', '#ffc98a']);
    sun(f, 0.72, 0.72, 30, '#fff3c4', '#ffcf6a');
    clouds(f, '#fff4e0', 0.85, 4);
    layer(f, 0.14, (xl, xr) => forest(f.ctx, xl, xr, -70, 40, 110, '#6f9b93', 4));
    // Järvi
    layer(f, 0.22, (xl, xr) => {
      const { ctx } = f;
      ctx.fillStyle = vgrad(ctx, -84, 0, ['#ffd9a0', '#7fc0e0', '#3f8fc0']);
      ctx.fillRect(xl, -84, xr - xl, 84);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = Math.floor(xl / 60); i < xr / 60; i++) {
        const x = i * 60 + hash(i) * 40 + (f.motion ? Math.sin(f.t + i) * 6 : 0);
        const y = -70 + hash(i + 9) * 60;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 22 + hash(i + 2) * 20, y);
      }
      ctx.stroke();
      // Soutaja järvellä
      const bx = 900 + (f.motion ? Math.sin(f.t * 0.2) * 60 : 0);
      poly(ctx, [bx - 30, -44, bx + 30, -44, bx + 22, -36, bx - 22, -36]);
      fillStroke(ctx, '#7a4a20', INK, 1.5);
      circle(ctx, bx, -50, 5, '#e2483a', INK, 1.2);
    });
    layer(f, 0.74, (xl, xr) => {
      const { ctx } = f;
      ctx.fillStyle = '#6fb35a';
      ctx.fillRect(xl, -14, xr - xl, 14);
      house(ctx, -360, 250, 140, '#a9352a', '#2c3138');
      // Lipputanko
      line(ctx, 30, 0, 30, -250, '#fbfaf6', 5);
      const wv = f.motion ? Math.sin(f.t * 3) * 4 : 0;
      poly(ctx, [32, -250, 96, -246 + wv, 96, -206 + wv, 32, -210]);
      fillStroke(ctx, '#ffffff', INK, 1.5);
      ctx.fillStyle = '#1f4fa8';
      ctx.fillRect(49, -249, 11, 41);
      poly(ctx, [32, -236, 96, -232 + wv, 96, -222 + wv, 32, -226]);
      ctx.fill();
      birch(ctx, 200, 240, f.t);
      birch(ctx, 1040, 260, f.t);
      birch(ctx, 1500, 220, f.t);
      // Laituri ja rantasauna
      box(ctx, 600, -22, 190, 8, 1, '#c4924c', '#5c3f1d', 1.5);
      for (let x = 610; x < 790; x += 40) line(ctx, x, -16, x, 0, '#7a5a34', 5);
      house(ctx, 1180, 150, 96, '#8f5a2a', '#2c3138');
      workers(f, [[520, 'point', 3], [-60, 'coffee', 1]]);
    });
  },
  ground(ctx, left, right, bottom) {
    soil(ctx, left, right, bottom, ['#5f9f48', '#4f7f3c', '#5c4a30']);
    ctx.fillStyle = '#74b85a';
    ctx.fillRect(left, 0, right - left, 9);
    tufts(ctx, left, right, '#8fd06f', 19);
    for (let i = Math.floor(left / 97); i < right / 97; i++) {
      const x = i * 97 + hash(i) * 60;
      circle(ctx, x, 4, 3, i % 2 ? '#ffffff' : '#ffd21f', null);
    }
    pebbles(ctx, left, right, bottom, 'rgba(30,50,20,0.22)', 70);
  },
};

const apartment: EnvDef = {
  name: 'Kerrostalotyömaa',
  snow: false,
  dark: () => 0.05,
  tint: () => null,
  back(f) {
    sky(f, ['#7fa9cf', '#b9cfe2', '#e6edf3']);
    clouds(f, '#f4f7fa', 0.95, 7);
    layer(f, 0.16, (xl, xr) => {
      const { ctx } = f;
      ctx.fillStyle = '#9db0c2';
      for (let i = Math.floor(xl / 70); i < xr / 70; i++) {
        const h = 90 + hash(i + 2) * 170;
        ctx.fillRect(i * 70, -h, 56, h);
      }
      crane(ctx, 260, 360, 190, '#8ea2b5', f.motion ? f.t : 0);
      crane(ctx, 1150, 420, 220, '#8ea2b5', f.motion ? f.t + 9 : 0);
    });
    layer(f, 0.42, (xl, xr) => {
      const { ctx } = f;
      for (let i = Math.floor(xl / 150); i < xr / 150; i++) {
        const h = 150 + hash(i + 30) * 130;
        ctx.fillStyle = hash(i) > 0.5 ? '#7d92a6' : '#8a9db0';
        ctx.fillRect(i * 150 + 10, -h, 120, h);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        for (let y = -h + 14; y < -10; y += 24) for (let x = 20; x < 110; x += 24) ctx.fillRect(i * 150 + 10 + x, y, 12, 13);
      }
    });
    layer(f, 0.74, (xl, xr) => {
      const { ctx } = f;
      ctx.fillStyle = '#9a9488';
      ctx.fillRect(xl, -10, xr - xl, 10);
      // Rakenteilla oleva runko
      const bx = -420;
      for (let fl = 0; fl < 5; fl++) {
        const y = -fl * 74;
        box(ctx, bx, y - 74, 420, 10, 0, '#b9bec2', INK, 1.5);
        for (let i = 0; i <= 5; i++) box(ctx, bx + i * 82, y - 64, 12, 64, 0, '#c9cdd0', INK, 1.2);
        if (fl < 3) for (let i = 0; i < 5; i++) if (hash(fl * 7 + i) > 0.35) box(ctx, bx + 14 + i * 82, y - 62, 66, 60, 0, '#d9dcde', '#8f9599', 1.2);
      }
      // Työmaakopit
      for (let k = 0; k < 2; k++) {
        box(ctx, 1240, -70 - k * 70, 200, 68, 2, k ? '#e9edf0' : '#2f6fb5', INK, 2);
        box(ctx, 1260, -56 - k * 70, 50, 30, 1, '#bfe3f5', INK, 1.5);
        box(ctx, 1380, -50 - k * 70, 34, 48, 1, k ? '#c5ced6' : '#1f4f8f', INK, 1.5);
      }
      meshFence(ctx, 60, 1200, 74, 430);
      workers(f, [[160, 'walk', 0], [980, 'point', 1], [1120, 'coffee', 3]]);
    });
  },
  ground(ctx, left, right, bottom) {
    soil(ctx, left, right, bottom, ['#9a9285', '#7d766a', '#5e584e']);
    ctx.fillStyle = '#857e72';
    ctx.fillRect(left, 0, right - left, 6);
    pebbles(ctx, left, right, bottom, 'rgba(40,36,30,0.3)', 34);
    for (let i = Math.floor(left / 310); i < right / 310; i++) {
      ctx.fillStyle = 'rgba(120,160,190,0.35)';
      ctx.beginPath();
      ctx.ellipse(i * 310 + hash(i) * 200, 18, 44, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

const factory: EnvDef = {
  name: 'Tehdas',
  snow: false,
  dark: () => 0.1,
  tint: () => ['#ffd28a', 0.07],
  back(f) {
    sky(f, ['#8f9fb0', '#c2c5c2', '#eadfc8']);
    sun(f, 0.3, 0.3, 22, '#fff1cf', '#ffe2a0');
    clouds(f, '#dcd6c8', 0.7, 6);
    layer(f, 0.18, (xl, xr) => {
      const { ctx } = f;
      for (let i = Math.floor(xl / 260); i < xr / 260; i++) {
        const x = i * 260 + hash(i) * 120;
        const h = 240 + hash(i + 4) * 160;
        ctx.fillStyle = '#9aa3a8';
        poly(ctx, [x - 12, 0, x - 7, -h, x + 7, -h, x + 12, 0]);
        ctx.fill();
        ctx.fillStyle = '#c1392b';
        ctx.fillRect(x - 8, -h + 14, 16, 12);
        // Savu
        for (let k = 0; k < 6; k++) {
          const ph = ((f.motion ? f.t * 0.12 : 0) + k / 6 + hash(i)) % 1;
          ctx.fillStyle = `rgba(235,235,230,${0.5 * (1 - ph)})`;
          ctx.beginPath();
          ctx.arc(x + ph * (60 + f.wind * 160), -h - ph * 110, 12 + ph * 38, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = '#a3abb0';
      for (let i = Math.floor(xl / 130); i < xr / 130; i++) ctx.fillRect(i * 130, -70 - hash(i + 8) * 50, 110, 130);
    });
    layer(f, 0.44, (xl, xr) => {
      const { ctx } = f;
      for (let i = Math.floor(xl / 190); i < xr / 190; i++) {
        const x = i * 190;
        // Siilot
        if (hash(i + 3) > 0.55) {
          box(ctx, x + 20, -210, 70, 210, 10, vgrad(ctx, -210, 0, ['#b9c3cc', '#7d8894']), '#4c5661', 2);
          poly(ctx, [x + 20, -206, x + 55, -238, x + 90, -206]);
          fillStroke(ctx, '#8f99a3', '#4c5661', 2);
        } else {
          box(ctx, x, -120, 180, 120, 0, '#7f8c98', '#4c5661', 2);
        }
      }
    });
    layer(f, 0.74, (xl, xr) => {
      const { ctx } = f;
      ctx.fillStyle = '#5d6470';
      ctx.fillRect(xl, -8, xr - xl, 8);
      // Sahakattoinen halli
      const hx = -460;
      const hw = 520;
      box(ctx, hx, -170, hw, 170, 0, vgrad(ctx, -170, 0, ['#93a4b3', '#6c7f90']), INK, 2);
      for (let i = 0; i < 5; i++) {
        const x = hx + i * (hw / 5);
        poly(ctx, [x, -170, x + 28, -222, x + hw / 5, -170]);
        fillStroke(ctx, '#7b8d9d', INK, 2);
        poly(ctx, [x + 4, -172, x + 28, -216, x + 30, -172]);
        fillStroke(ctx, '#ffe9a8', INK, 1.2);
      }
      for (let x = hx + 12; x < hx + hw; x += 13) line(ctx, x, -166, x, -2, 'rgba(0,0,0,0.1)', 2);
      box(ctx, hx + 300, -100, 120, 100, 0, '#3a4652', INK, 2);
      text(ctx, 'HALLI 3', hx + 150, -128, 26, 'rgba(255,255,255,0.85)', 'center', 900);
      // Putkisilta
      line(ctx, 60, -150, 1700, -150, '#4c5661', 12);
      line(ctx, 60, -150, 1700, -150, '#c9a23a', 7);
      line(ctx, 60, -168, 1700, -168, '#8fa2b3', 6);
      for (let x = 160; x < 1700; x += 260) {
        line(ctx, x, -144, x, 0, '#4c5661', 8);
        line(ctx, x - 26, -144, x + 26, -144, '#4c5661', 6);
      }
      banner(ctx, 420, -92, 250);
      workers(f, [[340, 'walk', 2], [1260, 'point', 0], [900, 'stand', 1]]);
    });
  },
  ground(ctx, left, right, bottom) {
    soil(ctx, left, right, bottom, ['#4a505a', '#3c414a', '#2e3239']);
    ctx.fillStyle = '#5a616c';
    ctx.fillRect(left, 0, right - left, 5);
    ctx.fillStyle = '#f5c518';
    for (let i = Math.floor(left / 120); i < right / 120; i++) ctx.fillRect(i * 120 + 10, 11, 64, 5);
    pebbles(ctx, left, right, bottom, 'rgba(255,255,255,0.05)', 52);
  },
};

const winter: EnvDef = {
  name: 'Talvityömaa',
  snow: true,
  dark: () => 0.62,
  tint: () => ['#2a3d7a', 0.26],
  back(f) {
    sky(f, ['#1c2a5c', '#3d4f8f', '#b97fa8', '#ffb38a']);
    const { ctx } = f;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 40; i++) {
      const tw = 0.5 + 0.5 * Math.sin(f.t * 2 + i * 3);
      ctx.globalAlpha = 0.3 + 0.5 * tw;
      ctx.fillRect(hash(i) * f.vw, hash(i + 60) * f.groundY * 0.5, 2, 2);
    }
    ctx.globalAlpha = 1;
    layer(f, 0.18, (xl, xr) => forest(ctx, xl, xr, 0, 44, 150, '#5a6a9a', 2, true));
    layer(f, 0.42, (xl, xr) => {
      forest(ctx, xl, xr, 0, 62, 200, '#2f4a5f', 11, true);
      ctx.fillStyle = '#d5e2f2';
      ctx.fillRect(xl, -18, xr - xl, 18);
    });
    layer(f, 0.74, (xl, xr) => {
      ctx.fillStyle = '#e3edf8';
      ctx.fillRect(xl, -14, xr - xl, 14);
      // Lumikinokset
      ctx.fillStyle = '#f4f8fd';
      for (let i = Math.floor(xl / 260); i < xr / 260; i++) {
        ctx.beginPath();
        ctx.ellipse(i * 260 + hash(i) * 120, -8, 110, 26, 0, Math.PI, 0);
        ctx.fill();
      }
      // Pressuilla suojattu talo
      const hx = -400;
      box(ctx, hx, -210, 330, 210, 0, vgrad(ctx, -210, 0, ['#e9eef4', '#b9c8d8']), INK, 2);
      for (let x = hx + 55; x < hx + 330; x += 55) line(ctx, x, -208, x, 0, 'rgba(120,90,50,0.6)', 5);
      for (let y = -140; y < 0; y += 70) line(ctx, hx, y, hx + 330, y, 'rgba(120,90,50,0.6)', 5);
      box(ctx, hx - 8, -222, 346, 16, 6, '#ffffff', '#9fb2c8', 2);
      // Valomastot
      for (const x of [140, 1100]) {
        line(ctx, x, 0, x, -250, '#39424c', 6);
        box(ctx, x - 22, -266, 44, 18, 3, '#fff6cf', INK, 1.5);
        glow(ctx, x, -252, 190, '#ffe9a8', 0.5);
      }
      meshFence(ctx, 220, 1000, 72, 480);
      workers(f, [[330, 'stand', 0], [1220, 'coffee', 2], [880, 'walk', 1]]);
    });
  },
  ground(ctx, left, right, bottom) {
    soil(ctx, left, right, bottom, ['#eef4fb', '#c9d8ea', '#8fa3bd']);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(left, 0, right - left, 8);
    ctx.fillStyle = 'rgba(120,150,190,0.3)';
    for (let i = Math.floor(left / 28); i < right / 28; i++) {
      ctx.fillRect(i * 28, 16, 14, 4);
      ctx.fillRect(i * 28 + 8, 30, 14, 4);
    }
    pebbles(ctx, left, right, bottom, 'rgba(110,140,180,0.22)', 80);
  },
};

const commercial: EnvDef = {
  name: 'Liikerakennustyömaa',
  snow: false,
  dark: (l) => [0.25, 0.7, 1][l] ?? 0.25,
  tint: (l) => ([['#ff9a4a', 0.16], ['#4a3a8a', 0.3], ['#0e1640', 0.46]] as [string, number][])[l] ?? null,
  back(f) {
    const l = f.lighting;
    const { ctx } = f;
    if (l === 0) sky(f, ['#4f7fc0', '#f0a86a', '#ffd08a', '#ffe9b8']);
    else if (l === 1) sky(f, ['#1f2460', '#5a3f8f', '#d06a7a', '#ff9d6a']);
    else sky(f, ['#070b22', '#141c48', '#2a2f66']);
    if (l === 0) sun(f, 0.76, 0.82, 34, '#fff1c0', '#ffb347');
    if (l === 2) {
      circle(ctx, f.vw * 0.8, f.groundY * 0.18, 20, '#f4f6ff', null);
      glow(ctx, f.vw * 0.8, f.groundY * 0.18, 110, '#b9c8ff', 0.4);
    }
    if (l >= 1) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 60; i++) {
        ctx.globalAlpha = (l === 2 ? 0.5 : 0.2) + 0.4 * Math.sin(f.t * 2 + i * 2.1) ** 2;
        ctx.fillRect(hash(i + 5) * f.vw, hash(i + 90) * f.groundY * 0.6, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
    clouds(f, l === 0 ? '#ffe2c0' : '#6a5f9a', l === 2 ? 0.25 : 0.6, 4);
    const far = ['#b08a8f', '#4a3f7a', '#161c44'][l];
    const mid = ['#8a6f7f', '#35306a', '#10153a'][l];
    const lit = l === 0 ? 'rgba(255,230,170,0.5)' : 'rgba(255,214,120,0.85)';
    layer(f, 0.16, (xl, xr) => {
      for (let i = Math.floor(xl / 64); i < xr / 64; i++) {
        const h = 110 + hash(i + 12) * 240;
        ctx.fillStyle = far;
        ctx.fillRect(i * 64, -h, 52, h);
        ctx.fillStyle = lit;
        for (let y = -h + 10; y < -8; y += 18) for (let x = 8; x < 44; x += 14) if (hash(i * 31 + y + x) > 0.55) ctx.fillRect(i * 64 + x, y, 7, 9);
      }
      crane(ctx, 620, 470, 250, far, f.motion ? f.t : 0);
      if (l >= 1) glow(ctx, 620, -470, 40, '#ff4b4b', 0.8);
    });
    layer(f, 0.44, (xl, xr) => {
      for (let i = Math.floor(xl / 210); i < xr / 210; i++) {
        const h = 170 + hash(i + 50) * 150;
        ctx.fillStyle = mid;
        ctx.fillRect(i * 210 + 14, -h, 170, h);
        ctx.fillStyle = lit;
        for (let y = -h + 16; y < -12; y += 26) ctx.fillRect(i * 210 + 26, y, 146, 8);
      }
    });
    layer(f, 0.74, (xl, xr) => {
      ctx.fillStyle = ['#6a6470', '#3a3660', '#1a1e44'][l];
      ctx.fillRect(xl, -8, xr - xl, 8);
      // Teräsrunkoinen liikekeskus
      const hx = -520;
      const steel = ['#5a6470', '#3f4668', '#2a3058'][l];
      for (let fl = 0; fl < 4; fl++) {
        line(ctx, hx, -fl * 84 - 84, hx + 500, -fl * 84 - 84, steel, 10);
        for (let i = 0; i <= 5; i++) {
          line(ctx, hx + i * 100, -fl * 84, hx + i * 100, -fl * 84 - 84, steel, 9);
          if (i < 5 && (fl + i) % 2 === 0) line(ctx, hx + i * 100, -fl * 84, hx + i * 100 + 100, -fl * 84 - 84, rgba('#ffffff', 0.12), 3);
        }
        for (let i = 0; i < 5; i++) {
          if (hash(fl * 5 + i + 2) > 0.45) {
            ctx.fillStyle = l === 0 ? 'rgba(170,215,240,0.6)' : 'rgba(255,220,140,0.45)';
            ctx.fillRect(hx + i * 100 + 6, -fl * 84 - 78, 88, 72);
          }
        }
      }
      box(ctx, hx + 150, -336 - 46, 240, 46, 4, '#10151b', INK, 2);
      text(ctx, 'KAUPPAKESKUS', hx + 270, -336 - 22, 26, '#ffce3a', 'center', 900);
      if (l >= 1) glow(ctx, hx + 270, -358, 180, '#ffce3a', 0.25);
      // Valonheitinmastot
      for (const x of [200, 1320]) {
        line(ctx, x, 0, x, -330, steel, 7);
        box(ctx, x - 30, -350, 60, 22, 3, '#fff6cf', INK, 1.5);
        glow(ctx, x, -334, 120 + 160 * (l / 2), '#fff1c0', 0.25 + 0.3 * l);
      }
      meshFence(ctx, 260, 1260, 76, 560);
      workers(f, [[420, 'point', 1], [1000, 'walk', 3], [1180, 'wave', 0], [90, 'coffee', 2]]);
    });
  },
  ground(ctx, left, right, bottom) {
    soil(ctx, left, right, bottom, ['#565a66', '#444854', '#31343e']);
    ctx.fillStyle = '#676c79';
    ctx.fillRect(left, 0, right - left, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = Math.floor(left / 150); i < right / 150; i++) ctx.fillRect(i * 150 + 20, 12, 80, 5);
    pebbles(ctx, left, right, bottom, 'rgba(255,255,255,0.05)', 60);
  },
};

export const ENVS: readonly EnvDef[] = [residential, cottage, apartment, factory, winter, commercial];
