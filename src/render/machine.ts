import { frontX, type MachineDef, type Paint } from '../game/machines';
import { FONT, INK, box, circle, fillStroke, glow, hgrad, line, poly, rr, shade, text, vgrad, type Ctx } from './draw';

/**
 * Kuuden koneen vektoripiirros. Koneet ovat pelin omaa kuvitusta, eivät
 * tarkkoja jäljennöksiä oikeista malleista. Puomi, sylinterit, pyörät ja
 * tukijalat piirretään ja animoidaan osina.
 */
export interface MachinePose {
  ang: number;
  len: number;
  wheelSpin: number;
  /** Tukijalkojen laskeutuminen 0–1. */
  stab: number;
  t: number;
  /** Hämärässä valot palavat. */
  dark: number;
  loadFrac: number;
  overloaded: boolean;
  working: boolean;
  /** Murtuneen puomin taittuma (rad). */
  kink?: number;
  /** Puomin rasitus: punainen hehku nivelessä. */
  strain?: number;
}

interface Pal {
  main: string;
  dark: string;
  light: string;
  line: string;
}

const GREEN: Pal = { main: '#1fa24f', dark: '#0f6b33', light: '#5fd68a', line: '#0b2b17' };
const PINK: Pal = { main: '#ff4da6', dark: '#c21671', light: '#ff9fd0', line: '#4a0b2b' };
const CHROME: Pal = { main: '#c9d4de', dark: '#56616e', light: '#ffffff', line: '#1a2028' };
const STEEL = '#2b323b';
const GOLD = '#f2c230';
const GOLD_D = '#a87a12';
/** Uusimman koneen (50.35) kultaiset kahvat, koristeet ja jouluvalot. Asetetaan drawMachinessa. */
let golden = false;

/** Nostopalvelu Uotilan logo: musta kilpi, keltainen reunus, NOSTOPALVELU / UOTILA / nostouotila.fi. */
export function drawLogo(ctx: Ctx, cx: number, cy: number, w: number): void {
  const k = w / 100;
  const h = 44 * k;
  box(ctx, cx - w / 2, cy - h / 2, w, h, 6 * k, '#10151b', '#f5c518', 2.4 * k);
  text(ctx, 'NOSTOPALVELU', cx, cy - 11 * k, 11.5 * k, '#ffffff', 'center', 900);
  text(ctx, 'UOTILA', cx, cy + 5 * k, 19 * k, '#f5c518', 'center', 900);
  text(ctx, 'nostouotila.fi', cx, cy + 17.5 * k, 8 * k, '#c5ced6', 'center', 700);
}

/** Jouluvalosarja pisteestä a pisteeseen: johto roikkuu hieman ja lamput tuikkivat. */
function xmasLights(ctx: Ctx, ax: number, ay: number, bx: number, by: number, t: number, gap = 22): void {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.max(2, Math.floor(d / gap));
  const cols = ['#ff3b30', '#3ddc6a', '#ffd21f', '#3fa2ff', '#ff7ad9'];
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const x = ax + (bx - ax) * f;
    const y = ay + (by - ay) * f;
    if (i === 0) ctx.moveTo(x, y);
    else {
      const pf = (i - 0.5) / n;
      ctx.quadraticCurveTo(ax + (bx - ax) * pf, ay + (by - ay) * pf + 5, x, y);
    }
  }
  ctx.strokeStyle = '#14301c';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n;
    const x = ax + (bx - ax) * f;
    const y = ay + (by - ay) * f + 3.5;
    const on = 0.55 + 0.45 * Math.sin(t * 5 + i * 2.1);
    const col = cols[i % cols.length];
    ctx.save();
    ctx.globalAlpha = 0.35 * on;
    circle(ctx, x, y + 3, 7, col, null);
    ctx.restore();
    circle(ctx, x, y + 3, 3.4, col, 'rgba(0,0,0,0.5)', 1);
    circle(ctx, x - 1, y + 2, 1.1, `rgba(255,255,255,${0.5 + 0.4 * on})`, null);
  }
}

function palettes(p: Paint): { lower: Pal; upper: Pal; boom: Pal; chrome: boolean } {
  switch (p) {
    case 'green': return { lower: GREEN, upper: GREEN, boom: GREEN, chrome: false };
    case 'pink': return { lower: PINK, upper: PINK, boom: PINK, chrome: false };
    case 'pinkgreen': return { lower: GREEN, upper: PINK, boom: PINK, chrome: false };
    case 'chrome': return { lower: CHROME, upper: CHROME, boom: CHROME, chrome: true };
    case 'greengold': return { lower: GREEN, upper: GREEN, boom: GREEN, chrome: false };
  }
}

function bodyFill(ctx: Ctx, pal: Pal, chrome: boolean, y0: number, y1: number, t: number): CanvasGradient {
  if (!chrome) return vgrad(ctx, y0, y1, [[0, pal.light], [0.22, pal.main], [0.8, pal.main], [1, pal.dark]]);
  // Kromi: taivas ylhäällä, kirkas horisontti, tumma maa – heijastus elää hieman ajan mukana.
  const s = Math.sin(t * 0.7) * 0.04;
  return vgrad(ctx, y0, y1, [
    [0, '#f7fbff'], [0.16, '#a9c4dc'], [0.4 + s, '#5b7187'], [0.5 + s, '#1c232c'],
    [0.53 + s, '#eef4f9'], [0.72, '#9fb0c0'], [0.9, '#5a6674'], [1, '#2b333d'],
  ]);
}

/** Täyttää nykyisen polun rungon värillä; kromissa lisäksi liikkuva kiilto. */
function paintBody(ctx: Ctx, pal: Pal, chrome: boolean, y0: number, y1: number, t: number, x0: number, x1: number): void {
  ctx.fillStyle = bodyFill(ctx, pal, chrome, y0, y1, t);
  ctx.fill();
  if (chrome) {
    ctx.save();
    ctx.clip();
    const span = x1 - x0 + 260;
    for (let i = 0; i < 2; i++) {
      const p = x0 - 130 + ((t * 90 + i * span * 0.55) % span);
      const g = ctx.createLinearGradient(p - 40, 0, p + 40, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.75)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.transform(1, 0, -0.5, 1, 0, 0);
      ctx.fillRect(p - 40 + (y0 + y1) * 0.25, y0 - 20, 80, y1 - y0 + 40);
      ctx.transform(1, 0, 0.5, 1, 0, 0);
    }
    ctx.restore();
  }
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function sparkle(ctx: Ctx, x: number, y: number, r: number, a: number): void {
  if (a <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

function wheel(ctx: Ctx, x: number, R: number, spin: number, pal: Pal, chrome: boolean, far: boolean, t: number): void {
  const y = -R;
  ctx.save();
  ctx.translate(x, y);
  if (far) ctx.globalAlpha = 1;
  // Rengas
  circle(ctx, 0, 0, R, far ? '#0d0f12' : '#1b1e23', '#07080a', 2.5);
  if (!far) {
    ctx.save();
    ctx.rotate(spin);
    ctx.strokeStyle = '#33383f';
    ctx.lineWidth = R * 0.16;
    ctx.setLineDash([R * 0.2, R * 0.16]);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    circle(ctx, 0, 0, R * 0.76, null, 'rgba(255,255,255,0.08)', 2);
    // Vanne
    const rim = golden
      ? hgrad(ctx, -R * 0.6, R * 0.6, ['#fff1b0', GOLD, '#fff6cc', GOLD_D])
      : chrome
      ? hgrad(ctx, -R * 0.6, R * 0.6, ['#f8fbff', '#8ea0b2', '#f0f5fa', '#687684'])
      : vgrad(ctx, -R * 0.6, R * 0.6, [shade(pal.main, 0.55), shade(pal.main, 0.15), shade(pal.main, -0.25)]);
    circle(ctx, 0, 0, R * 0.58, rim, pal.line, 2);
    circle(ctx, 0, 0, R * 0.44, null, 'rgba(0,0,0,0.25)', 1.5);
    ctx.save();
    ctx.rotate(spin);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      circle(ctx, Math.cos(a) * R * 0.36, Math.sin(a) * R * 0.36, R * 0.045, '#22272e', null);
    }
    line(ctx, -R * 0.2, 0, R * 0.2, 0, 'rgba(0,0,0,0.35)', 2);
    ctx.restore();
    circle(ctx, 0, 0, R * 0.18, chrome ? '#e9f0f6' : golden ? GOLD : '#3a424c', pal.line, 1.5);
    if (chrome || golden) sparkle(ctx, -R * 0.2, -R * 0.25, R * 0.3, 0.5 + 0.5 * Math.sin(t * 3 + x));
  }
  ctx.restore();
}

function stabilizer(ctx: Ctx, ax: number, ay: number, dir: number, R: number, k: number, pal: Pal): void {
  // Saksimallinen tukijalka: palkki kääntyy alas ja jalkalevy painuu maahan.
  const reach = R * 1.5;
  const padX = ax + dir * reach * (0.35 + 0.65 * k);
  const padY = ay + (0 - ay) * k - (1 - k) * 6;
  ctx.lineCap = 'round';
  line(ctx, ax, ay, padX, padY - 6, pal.line, 15);
  line(ctx, ax, ay, padX, padY - 6, STEEL, 11);
  line(ctx, ax + dir * 4, ay + 2, padX - dir * 2, padY - 8, 'rgba(255,255,255,0.14)', 3);
  circle(ctx, ax, ay, 6, '#515b66', pal.line, 2);
  box(ctx, padX - 20, padY - 7, 40, 7, 2, '#3b434d', pal.line, 2);
  // Varoitusraidat jalkalevyssä
  ctx.fillStyle = '#f5c518';
  for (let i = 0; i < 3; i++) ctx.fillRect(padX - 16 + i * 12, padY - 5.5, 6, 4);
}

function drawBoom(ctx: Ctx, m: MachineDef, pose: MachinePose, pal: Pal, chrome: boolean): void {
  const T0 = 30 + m.level * 2.6;
  const n = m.sections;
  const base = m.boomMin * 0.95;
  const end = pose.len - 4;
  const kink = pose.kink ?? 0;
  ctx.save();
  ctx.translate(0, -m.pivotH);
  ctx.rotate(-pose.ang);
  // Sisemmät jatkeet ensin (kauimmaiset), uloin päällimmäiseksi.
  for (let i = n - 1; i >= 0; i--) {
    const th = T0 - i * (T0 * 0.12);
    const e = i === 0 ? base : base + (end - base) * (i / (n - 1));
    const sPrev = i === 0 ? -22 : base + (end - base) * ((i - 1) / (n - 1)) - 46;
    const s = Math.max(sPrev, -22);
    if (e - s < 4) continue;
    const p: Pal = i === 0 ? pal : { ...pal, main: shade(pal.main, chrome ? -0.08 * i : -0.07 * i), light: shade(pal.light, -0.05 * i) };
    ctx.save();
    if (i > 0) kinkAt(ctx, base, kink);
    rr(ctx, s, -th / 2, e - s, th, 3);
    paintBody(ctx, p, chrome, -th / 2, th / 2, pose.t + i, s, e);
    // Liukupalat ja kaulus jatkeen päässä
    box(ctx, e - 9, -th / 2 - 2, 9, th + 4, 2, '#252b33', pal.line, 2);
    line(ctx, s + 8, -th / 2 + 4, e - 14, -th / 2 + 4, golden ? GOLD : 'rgba(255,255,255,0.28)', golden ? 2.5 : 2);
    if (golden) xmasLights(ctx, s + 6, -th / 2 - 2, e - 14, -th / 2 - 2, pose.t + i * 1.3);
    line(ctx, s + 8, th / 2 - 4, e - 14, th / 2 - 4, 'rgba(0,0,0,0.22)', 2);
    ctx.restore();
  }
  if (kink > 0.01) {
    // Repeytynyt murtokohta
    ctx.fillStyle = '#1c2026';
    poly(ctx, [base - 14, -T0 / 2 - 2, base - 2, -T0 * 0.2, base - 10, 0, base + 2, T0 * 0.25, base - 12, T0 / 2 + 2, base - 22, 0]);
    ctx.fill();
    line(ctx, base - 18, -T0 * 0.3, base - 6, T0 * 0.3, '#ff9d2e', 2);
  }
  // Teippaukset uloimmassa osassa
  const tx = Math.max(60, base * 0.2);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-10, -T0 / 2, base - 4, T0);
  ctx.clip();
  const deco = chrome ? '#10151b' : golden ? GOLD : '#ffffff';
  // Yritysnimi jatkeen ulkopäähän. Alkuosa häivytetään, kun puomi on matalalla ohjaamon takana,
  // jottei teksti katkea kesken sanan.
  const big = T0 * 0.56;
  ctx.font = `900 ${big}px ${FONT}`;
  const wU = ctx.measureText('UOTILA').width;
  text(ctx, 'UOTILA', base - 20, 1, big, deco, 'right', 900);
  const rise = Math.max(0, Math.min(1, (pose.ang - 0.2) / 0.16));
  if (rise > 0) {
    ctx.globalAlpha = rise;
    text(ctx, 'NOSTOPALVELU', base - 20 - wU - big * 0.3, 1, big * 0.8, deco, 'right', 800);
    ctx.font = `800 ${big * 0.8}px ${FONT}`;
    const wN = ctx.measureText('NOSTOPALVELU').width;
    const left = base - 20 - wU - big * 0.3 - wN - 18;
    if (left > tx + 50) {
      ctx.globalAlpha = rise * 0.8;
      text(ctx, m.short, left, 1, T0 * 0.34, deco, 'right', 800);
    }
  }
  ctx.restore();
  // Puomin pää: nostopää ja koukun kiinnitys
  ctx.save();
  kinkAt(ctx, base, kink);
  const hx = pose.len;
  poly(ctx, [hx - 26, -T0 * 0.36, hx - 4, -T0 * 0.42, hx + 8, -4, hx + 8, 8, hx - 8, T0 * 0.5, hx - 26, T0 * 0.36]);
  fillStroke(ctx, '#3a424d', pal.line, 2.5);
  circle(ctx, hx, 2, 7, '#aab4bf', pal.line, 2);
  circle(ctx, hx, 2, 2.5, '#1c2026', null);
  ctx.restore();
  // Nivel
  const st = pose.strain ?? 0;
  if (st > 0.3) glow(ctx, 0, 0, T0 * 2.2, '#ff3b30', Math.min(0.75, (st - 0.3) * 0.9) * (0.6 + 0.4 * Math.sin(pose.t * 18)));
  circle(ctx, 0, 0, T0 * 0.46, '#39414b', pal.line, 2.5);
  circle(ctx, 0, 0, T0 * 0.2, '#aab4bf', pal.line, 1.5);
  ctx.restore();
}

/** Kiertää piirtoa puomin murtokohdan ympäri (ulommat jatkeet roikkuvat). */
function kinkAt(ctx: Ctx, base: number, kink: number): void {
  if (kink <= 0) return;
  ctx.translate(base, 0);
  ctx.rotate(kink);
  ctx.translate(-base, 0);
}

function cylinder(ctx: Ctx, ax: number, ay: number, bx: number, by: number, w: number, lineCol: string): void {
  const d = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / d;
  const uy = (by - ay) / d;
  const barrel = Math.min(d * 0.92, w * 9.5);
  ctx.lineCap = 'round';
  // Männänvarsi
  line(ctx, ax, ay, bx, by, '#6d7a88', w * 0.5);
  line(ctx, ax, ay, bx, by, '#eef3f7', w * 0.28);
  // Sylinteriputki
  ctx.lineCap = 'butt';
  line(ctx, ax, ay, ax + ux * barrel, ay + uy * barrel, lineCol, w + 4);
  line(ctx, ax, ay, ax + ux * barrel, ay + uy * barrel, '#2f3740', w);
  line(ctx, ax - uy * w * 0.25, ay + ux * w * 0.25, ax + ux * barrel - uy * w * 0.25, ay + uy * barrel + ux * w * 0.25, 'rgba(255,255,255,0.2)', w * 0.2);
  line(ctx, ax + ux * (barrel - 5), ay + uy * (barrel - 5), ax + ux * barrel, ay + uy * barrel, '#161a1f', w + 6);
  circle(ctx, ax, ay, w * 0.62, '#515b66', lineCol, 2);
  circle(ctx, bx, by, w * 0.5, '#515b66', lineCol, 2);
}

function cab(ctx: Ctx, x: number, yBottom: number, w: number, h: number, pal: Pal, chrome: boolean, pose: MachinePose, m: MachineDef): void {
  const top = yBottom - h;
  // Ohjaamon runko
  poly(ctx, [x + 6, yBottom, x, yBottom - h * 0.45, x + w * 0.1, top + 6, x + w * 0.2, top, x + w * 0.86, top, x + w, top + h * 0.3, x + w, yBottom]);
  ctx.save();
  paintBody(ctx, pal, chrome, top, yBottom, pose.t, x, x + w);
  ctx.restore();
  // Lasit
  const glass = vgrad(ctx, top, yBottom, [[0, '#dff3ff'], [0.45, '#8fc7e8'], [1, '#3d6f94']]);
  poly(ctx, [x + w * 0.14, top + 9, x + w * 0.23, top + 6, x + w * 0.82, top + 6, x + w * 0.94, top + h * 0.3, x + w * 0.94, top + h * 0.56, x + w * 0.1, top + h * 0.56, x + w * 0.07, top + h * 0.48]);
  fillStroke(ctx, glass, pal.line, 2);
  // Kuljettaja
  ctx.save();
  ctx.clip();
  const ox = x + w * 0.5;
  const oy = top + h * 0.42;
  ctx.fillStyle = '#243447';
  ctx.beginPath();
  ctx.ellipse(ox, oy + h * 0.22, w * 0.2, h * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  circle(ctx, ox + 2, oy - 2, h * 0.085, '#e8b98f', null);
  ctx.fillStyle = '#f5c518';
  ctx.beginPath();
  ctx.arc(ox + 2, oy - 5, h * 0.1, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(ox - h * 0.1 + 2, oy - 6, h * 0.24, 3);
  // Lasin heijastus
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  poly(ctx, [x + w * 0.2, top + 6, x + w * 0.36, top + 6, x + w * 0.2, top + h * 0.56, x + w * 0.08, top + h * 0.56]);
  ctx.fill();
  ctx.restore();
  // Ovenpieli ja kahva
  line(ctx, x + w * 0.62, top + 6, x + w * 0.62, yBottom - 4, pal.line, 2);
  line(ctx, x + w * 0.67, top + h * 0.66, x + w * 0.8, top + h * 0.66, golden ? GOLD : '#1c2026', 3);
  if (golden) {
    // Kultainen tartuntakaide oven vieressä ja kultaraita
    line(ctx, x + w * 0.97, top + h * 0.6, x + w * 0.97, yBottom - 6, GOLD_D, 5);
    line(ctx, x + w * 0.97, top + h * 0.6, x + w * 0.97, yBottom - 6, GOLD, 3);
    line(ctx, x + 4, top + h * 0.6, x + w - 4, top + h * 0.6, GOLD, 2.5);
  }
  // Oviteksti
  // Logo ovessa
  if (m.roto) drawLogo(ctx, x + w * 0.34, top + h * 0.83, Math.min(w * 0.52, 66));
  else if (h > 80) text(ctx, 'UOTILA', x + w * 0.36, top + h * 0.76, Math.min(15, w * 0.15), golden ? GOLD : '#ffffff', 'center', 900);
  // Peili
  line(ctx, x + w * 0.98, top + h * 0.3, x + w + 12, top + h * 0.22, '#1c2026', 2.5);
  box(ctx, x + w + 9, top + h * 0.1, 6, 15, 2, '#252b33', pal.line, 1.5);
  // Katto, työvalot ja majakka
  box(ctx, x + w * 0.12, top - 5, w * 0.8, 7, 3, '#252b33', pal.line, 2);
  const blink = 0.5 + 0.5 * Math.sin(pose.t * (pose.working ? 9 : 4));
  box(ctx, x + w * 0.38, top - 15, 12, 11, 3, pose.overloaded ? '#ff3b30' : '#ff9d0a', pal.line, 1.5);
  glow(ctx, x + w * 0.38 + 6, top - 10, 30 + 22 * pose.dark, pose.overloaded ? '#ff3b30' : '#ffae2b', (0.25 + 0.5 * pose.dark) * blink + (pose.overloaded ? 0.4 * blink : 0));
  box(ctx, x + w * 0.8, top - 11, 10, 7, 2, '#fff6cf', pal.line, 1.5);
  if (pose.dark > 0.05) glow(ctx, x + w * 0.8 + 10, top - 8, 60, '#fff1b0', 0.5 * pose.dark);
  // Kuormitusvalot: vihreä–keltainen–punainen
  const lx = x + w * 0.1;
  const ly = top + h * 0.62;
  const lf = pose.loadFrac;
  const cols = ['#3ddc6a', '#f5c518', '#ff3b30'];
  for (let i = 0; i < 3; i++) {
    const on = lf > [0.02, 0.72, 0.93][i];
    circle(ctx, lx + 7 + i * 9, ly + 6, 3.2, on ? cols[i] : '#1c2026', pal.line, 1);
    if (on) glow(ctx, lx + 7 + i * 9, ly + 6, 9, cols[i], 0.6);
  }
  void m;
}

export function drawMachine(ctx: Ctx, m: MachineDef, pose: MachinePose): void {
  const { lower, upper, boom, chrome } = palettes(m.paint);
  golden = m.paint === 'greengold';
  const R = m.wheelR;
  const rear = -40;
  const front = frontX(m);
  const len = front - rear;
  const deck = 2 * R + 10;
  const wxR = rear + R + 10;
  const wxF = front - R - 10;
  const t = pose.t;
  const jig = pose.working ? Math.sin(t * 46) * 0.5 : Math.sin(t * 30) * 0.25;

  // Takapuolen pyörät ja tukijalat
  wheel(ctx, wxR + 9, R * 0.96, pose.wheelSpin, lower, chrome, true, t);
  wheel(ctx, wxF + 9, R * 0.96, pose.wheelSpin, lower, chrome, true, t);

  ctx.save();
  ctx.translate(0, jig);

  // Nostosylinteri ja puomi (ohjaamon takana)
  const cylA = { x: rear + len * (m.roto ? 0.5 : 0.56), y: -deck - (m.roto ? 26 : 6) };
  const d = m.boomMin * 0.5;
  const T0 = 30 + m.level * 2.6;
  const cylB = {
    x: Math.cos(pose.ang) * d + Math.sin(pose.ang) * (T0 * 0.5),
    y: -m.pivotH - Math.sin(pose.ang) * d + Math.cos(pose.ang) * (T0 * 0.5),
  };
  cylinder(ctx, cylA.x, cylA.y, cylB.x, cylB.y, 9 + m.level * 1.2, boom.line);
  drawBoom(ctx, m, pose, boom, chrome);

  if (m.roto) {
    // Alavaunu
    rr(ctx, rear + 4, -deck + 2, len - 8, deck - R * 0.62, 8);
    paintBody(ctx, lower, chrome, -deck, -R * 0.5, t, rear, front);
    box(ctx, rear + 16, -deck + 12, len - 32, 9, 3, 'rgba(0,0,0,0.28)', null);
    drawLogo(ctx, rear + len * 0.5, -deck + 32, Math.min(118, len * 0.34));
    if (golden) {
      line(ctx, rear + 12, -deck + 8, front - 12, -deck + 8, GOLD, 3);
      line(ctx, rear + 12, -R * 0.72, front - 12, -R * 0.72, GOLD, 3);
    }
    // Kääntökehä
    const ringX = rear + len * 0.48;
    box(ctx, ringX - 46, -deck - 9, 92, 13, 4, '#262c34', lower.line, 2);
    for (let i = 0; i < 9; i++) circle(ctx, ringX - 40 + i * 10, -deck - 2.5, 1.6, '#8792a0', null);
    // Ylävaunu
    const uy0 = -m.pivotH - 16;
    const uy1 = -deck - 8;
    const sway = Math.sin(pose.ang * 2.2 + t * 0.4) * 2;
    poly(ctx, [
      rear - 26, uy1, rear - 30, uy1 - (uy1 - uy0) * 0.55, rear - 12, uy0, 34, uy0,
      58, uy0 + 26, ringX + 74 + sway, uy1 - 30, ringX + 80 + sway, uy1,
    ]);
    paintBody(ctx, upper, chrome, uy0, uy1, t + 1, rear - 30, ringX + 80);
    // Vastapaino ja säleikkö
    box(ctx, rear - 24, uy1 - 44, 34, 38, 6, '#2a313a', upper.line, 2);
    for (let i = 0; i < 5; i++) line(ctx, rear - 18, uy1 - 38 + i * 7, rear + 4, uy1 - 38 + i * 7, 'rgba(255,255,255,0.18)', 2);
    // Pakoputki
    box(ctx, rear - 2, uy0 - 34, 9, 36, 3, '#3a424d', upper.line, 2);
    box(ctx, rear - 4, uy0 - 38, 13, 6, 2, '#20252c', upper.line, 1.5);
    // Ohjaamo ylävaunussa
    const cw = Math.min(124, len * 0.36);
    const ch = m.pivotH - deck + 44;
    cab(ctx, ringX - 6 + sway, uy1 - 2, cw, ch, upper, chrome, pose, m);
    if (golden) {
      // Kultaiset koristeraidat ja jouluvalot ylävaunun reunassa
      line(ctx, rear - 22, uy1 - 6, ringX - 8, uy1 - 6, GOLD, 3);
      xmasLights(ctx, rear - 10, uy0 + 2, 34, uy0 + 2, t + 4, 18);
      xmasLights(ctx, ringX + sway, uy1 - 2 - ch - 6, ringX - 6 + sway + cw, uy1 - 2 - ch - 6, t + 7, 18);
    }
    if (m.paint === 'pinkgreen') {
      // Kaksivärimallin vihreä tehosteraita
      box(ctx, rear - 10, uy1 - 14, ringX + 60 - rear, 8, 3, GREEN.main, upper.line, 1.5);
    }
  } else {
    // Runko yhtenä kappaleena: matala keula, takana puomin kehto
    const ty = -m.pivotH - 12;
    poly(ctx, [
      rear + 4, -R * 0.55, rear, -deck, rear - 4, ty + 10, rear + 8, ty, 44, ty, 64, -deck - 6,
      front - 30, -deck - 6, front - 4, -deck + 16, front, -R * 0.9, front - 10, -R * 0.55,
    ]);
    paintBody(ctx, lower, chrome, ty, -R * 0.5, t, rear, front);
    // Konepellin säleikkö ja huoltoluukku
    for (let i = 0; i < 5; i++) line(ctx, front - 78, -deck + 6 + i * 6, front - 34, -deck + 6 + i * 6, 'rgba(0,0,0,0.3)', 2.5);
    text(ctx, 'nostouotila.fi', rear + len * 0.48, -R * 0.86, 12, 'rgba(255,255,255,0.92)', 'center', 800);
    // Logo puomin kehdon kylkeen ohjaamon taakse
    const cabX = wxR + R * 0.55;
    drawLogo(ctx, (rear + cabX) / 2 - 2, (ty - deck) / 2 + 4, Math.min(78, cabX - rear - 10));
    // Pakoputki
    box(ctx, rear + 12, ty - 30, 8, 32, 3, '#3a424d', lower.line, 2);
    box(ctx, rear + 10, ty - 34, 12, 6, 2, '#20252c', lower.line, 1.5);
    // Ohjaamo
    const cw = Math.min(118, len * 0.4);
    const ch = m.pivotH - R * 1.0 + 30;
    cab(ctx, wxR + R * 0.55, -R * 1.0, cw, ch, upper, chrome, pose, m);
    // Ajovalot keulassa
    box(ctx, front - 12, -deck + 20, 9, 12, 3, '#fff6cf', lower.line, 1.5);
    if (pose.dark > 0.05) glow(ctx, front + 6, -deck + 26, 80, '#fff1b0', 0.45 * pose.dark);
  }
  ctx.restore();

  // Lokasuojat
  for (const wx of [wxR, wxF]) {
    ctx.beginPath();
    ctx.arc(wx, -R, R + 9, Math.PI * 1.06, Math.PI * 1.94);
    ctx.lineWidth = 9;
    ctx.strokeStyle = lower.line;
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = chrome ? '#dfe7ee' : shade(lower.main, -0.18);
    ctx.stroke();
  }
  // Tukijalat
  if (m.stabilizers >= 1) stabilizer(ctx, front - 14, -R * 1.25, 1, R, pose.stab, lower);
  if (m.stabilizers >= 2) stabilizer(ctx, rear + 14, -R * 1.25, -1, R, pose.stab, lower);
  // Etupuolen pyörät
  wheel(ctx, wxR, R, pose.wheelSpin, lower, chrome, false, t);
  wheel(ctx, wxF, R, pose.wheelSpin, lower, chrome, false, t);
  // Askelma
  box(ctx, (wxR + wxF) / 2 - 22, -R * 0.62, 44, 6, 2, golden ? GOLD : '#252b33', lower.line, 1.5);

  if (chrome) {
    const tw = (k: number): number => Math.max(0, Math.sin(t * 2.2 + k * 1.7));
    sparkle(ctx, front - 20, -deck - 2, 13, tw(1));
    sparkle(ctx, rear + 30, -m.pivotH - 10, 16, tw(2));
    sparkle(ctx, rear + len * 0.5, -deck + 6, 11, tw(3));
    const bx = Math.cos(pose.ang) * pose.len * 0.6;
    const by = -m.pivotH - Math.sin(pose.ang) * pose.len * 0.6;
    sparkle(ctx, bx, by - 12, 15, tw(4));
  }
  void INK;
  void FONT;
}

/** Pakoputken pään sijainti maailmakoordinaateissa (koneen origosta). */
export function exhaustPoint(m: MachineDef): { x: number; y: number } {
  return m.roto ? { x: -37, y: -m.pivotH - 56 } : { x: -24, y: -m.pivotH - 48 };
}
