import type { CargoDef } from '../game/cargo';
import type { StaticSpec } from '../game/jobs';
import { INK, box, circle, fillStroke, hash, line, poly, rgba, shade, text, vgrad, type Ctx } from './draw';
import { drawSweater } from './cargoArt';

/** Työmaan kiinteät rakenteet, rikkoutuvat tavarat, kohdemerkintä ja taustan työntekijät. */

function building(ctx: Ctx, l: number, top: number, w: number, h: number, env: number): void {
  const b = top + h;
  if (env === 3) {
    // Tehdashalli: profiilipelti ja nauhaikkuna
    box(ctx, l, top, w, h, 0, vgrad(ctx, top, b, ['#8fa2b3', '#64788a']), INK, 2.5);
    for (let x = l + 12; x < l + w; x += 12) line(ctx, x, top + 14, x, b, 'rgba(0,0,0,0.13)', 2);
    box(ctx, l + 26, top + 40, w - 40, 26, 0, vgrad(ctx, top + 40, top + 66, ['#ffe9a8', '#e0a94a']), INK, 2);
    for (let x = l + 60; x < l + w; x += 34) line(ctx, x, top + 40, x, top + 66, INK, 1.5);
    box(ctx, l, b - 34, w, 34, 0, '#4d5b68', INK, 2);
    for (let x = l - 20; x < l + w; x += 40) {
      poly(ctx, [x, b - 34, x + 20, b - 34, x + 40, b - 20, x + 20, b - 20]);
      ctx.fillStyle = '#f5c518';
      ctx.save();
      ctx.beginPath();
      ctx.rect(l, b - 34, w, 14);
      ctx.clip();
      poly(ctx, [x, b - 34, x + 20, b - 34, x + 40, b - 20, x + 20, b - 20]);
      ctx.fill();
      ctx.restore();
    }
  } else if (env === 5) {
    // Liikekeskus: lasijulkisivu teräsrungossa
    box(ctx, l, top, w, h, 0, vgrad(ctx, top, b, ['#9fd0e8', '#5b93b8', '#3c6a8c']), INK, 2.5);
    for (let x = l + 46; x < l + w; x += 46) line(ctx, x, top + 12, x, b, 'rgba(23,32,42,0.55)', 3);
    for (let y = top + 58; y < b; y += 48) line(ctx, l, y, l + w, y, 'rgba(23,32,42,0.55)', 3);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 6; i++) {
      const x = l + 20 + i * 92;
      poly(ctx, [x, top + 12, x + 30, top + 12, x - 30, b, x - 60, b]);
      ctx.fill();
    }
  } else if (env === 4) {
    // Sääsuojattu runko: pressu ja puukehikko
    box(ctx, l, top, w, h, 0, vgrad(ctx, top, b, ['#f3f6f9', '#c9d5e0']), INK, 2.5);
    for (let x = l + 52; x < l + w; x += 52) line(ctx, x, top + 12, x, b, 'rgba(120,90,50,0.6)', 5);
    for (let y = top + 60; y < b; y += 60) line(ctx, l, y, l + w, y, 'rgba(120,90,50,0.6)', 5);
    for (let i = 0; i < 9; i++) {
      const x = l + 14 + hash(i) * (w - 28);
      line(ctx, x, top + 16, x + 8, b - 6, 'rgba(120,140,160,0.25)', 2);
    }
  } else {
    // Elementtikerrostalo: betonielementit ja ikkuna-aukot
    box(ctx, l, top, w, h, 0, vgrad(ctx, top, b, ['#d5d8da', '#aeb3b7']), INK, 2.5);
    const fh = 78;
    for (let y = top + 16; y < b - 10; y += fh) {
      line(ctx, l, y + fh - 6, l + w, y + fh - 6, 'rgba(76,82,87,0.55)', 2);
      for (let x = l + 22; x < l + w - 30; x += 74) {
        box(ctx, x, y + 12, 40, Math.min(46, b - y - 18), 1, '#39434d', '#4c5257', 2);
        box(ctx, x + 4, y + 16, 32, Math.min(38, b - y - 26), 1, '#1f2730', null);
        line(ctx, x + 56, y, x + 56, y + fh - 6, 'rgba(76,82,87,0.4)', 1.5);
      }
    }
  }
  // Kattolaatta ja reunan varjo
  box(ctx, l - 6, top, w + 6, 12, 2, env === 4 ? '#ffffff' : '#7d858c', INK, 2.5);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(l, top + 12, 14, h - 12);
}

function trailer(ctx: Ctx, l: number, top: number, w: number, h: number): void {
  const b = top + h;
  box(ctx, l, top, w, 11, 2, vgrad(ctx, top, top + 11, ['#d9a55b', '#a8743a']), INK, 2);
  for (let x = l + 16; x < l + w - 4; x += 16) line(ctx, x, top + 1, x, top + 10, 'rgba(92,63,29,0.5)', 1.2);
  box(ctx, l + 6, top + 11, w - 12, 12, 2, '#c1392b', INK, 2);
  const r = Math.min(20, (h - 20) / 2);
  for (const k of [0.62, 0.84]) {
    circle(ctx, l + w * k, b - r, r, '#1b1e23', '#07080a', 2);
    circle(ctx, l + w * k, b - r, r * 0.5, '#aab4bf', INK, 1.5);
  }
  line(ctx, l + 8, top + 22, l - 26, top + 30, INK, 7);
  line(ctx, l + 8, top + 22, l - 26, top + 30, '#c1392b', 4);
  line(ctx, l + 20, top + 23, l + 20, b - 3, '#39424c', 6);
  box(ctx, l + 10, b - 5, 20, 5, 1, '#39424c', null);
  box(ctx, l + w - 12, top + 13, 8, 7, 1, '#ff3b30', INK, 1);
}

function container(ctx: Ctx, l: number, top: number, w: number, h: number, v: number): void {
  const col = ['#2f6fb5', '#b3472c', '#2f8f5b', '#d98a1f'][v % 4];
  box(ctx, l, top, w, h, 2, vgrad(ctx, top, top + h, [shade(col, 0.25), col, shade(col, -0.3)]), INK, 2.5);
  for (let x = l + 12; x < l + w - 8; x += 11) {
    line(ctx, x, top + 8, x, top + h - 8, 'rgba(0,0,0,0.2)', 3);
    line(ctx, x + 3, top + 8, x + 3, top + h - 8, 'rgba(255,255,255,0.14)', 1.5);
  }
  box(ctx, l, top, w, 7, 1, shade(col, -0.35), INK, 2);
  box(ctx, l, top + h - 8, w, 8, 1, shade(col, -0.35), INK, 2);
  for (const [cx, cy] of [[l, top], [l + w - 10, top], [l, top + h - 10], [l + w - 10, top + h - 10]]) {
    box(ctx, cx, cy, 10, 10, 1, '#252b33', INK, 1.5);
  }
  box(ctx, l + w * 0.5 - 40, top + h * 0.3, 80, 26, 2, 'rgba(255,255,255,0.9)', null);
  text(ctx, ['KONTTI 7', 'VARASTO', 'TAVARAA', 'ROMPETTA'][v % 4], l + w * 0.5, top + h * 0.3 + 14, 15, col, 'center', 900);
}

function tree(ctx: Ctx, x: number, top: number, w: number, h: number, t: number, v: number): void {
  const b = top + h;
  // Koivun runko
  box(ctx, x - w / 2 + 3, top - 40, w - 6, h + 40, 5, vgrad(ctx, top, b, ['#fbfaf6', '#d9d6cc']), '#4a463c', 2);
  for (let i = 0; i < 9; i++) {
    const yy = top - 30 + hash(i + v * 13) * (h + 20);
    line(ctx, x - w / 2 + 4 + hash(i) * 6, yy, x - w / 2 + 12 + hash(i + 5) * 8, yy + 1, '#2a2620', 2.6);
  }
  // Latvus: lehtipilvet, jotka huojuvat tuulessa
  const sway = Math.sin(t * 1.3 + x * 0.01) * 4;
  const cy = top - 74;
  const blobs: [number, number, number][] = [[0, 0, 62], [-48, 22, 44], [50, 18, 46], [-20, -44, 46], [30, -40, 42], [0, 40, 40]];
  for (const [bx, by, br] of blobs) circle(ctx, x + bx + sway * (1 - by / 80), cy + by, br + 3, '#1c5a2d', null);
  blobs.forEach(([bx, by, br], i) => {
    circle(ctx, x + bx + sway * (1 - by / 80), cy + by, br, i % 2 ? '#3f9d4a' : '#4fb35a', null);
  });
  for (let i = 0; i < 14; i++) {
    circle(ctx, x + (hash(i + v) - 0.5) * 130 + sway, cy + (hash(i + 31) - 0.5) * 110, 7, 'rgba(160,220,120,0.5)', null);
  }
}

function van(ctx: Ctx, l: number, top: number, w: number, h: number, t: number): void {
  const b = top + h;
  const r = 19;
  // Kori (keula vasemmalle)
  poly(ctx, [l + 4, b - 22, l + 6, top + 44, l + 34, top + 14, l + 58, top + 8, l + w - 4, top + 8, l + w, top + 14, l + w, b - 22]);
  fillStroke(ctx, vgrad(ctx, top, b, ['#ffffff', '#e6ebef', '#c5ced6']), INK, 2.5);
  poly(ctx, [l + 16, top + 44, l + 38, top + 20, l + 66, top + 16, l + 66, top + 44]);
  fillStroke(ctx, vgrad(ctx, top + 16, top + 44, ['#bfe3f5', '#5e9fc9']), INK, 2);
  line(ctx, l + 74, top + 12, l + 74, b - 24, 'rgba(23,32,42,0.5)', 1.5);
  line(ctx, l + 136, top + 12, l + 136, b - 24, 'rgba(23,32,42,0.5)', 1.5);
  box(ctx, l + 80, top + 30, w - 92, 30, 3, '#1f66b8', null);
  text(ctx, 'LVI-EXPRESS', l + 80 + (w - 92) / 2, top + 46, 15, '#ffffff', 'center', 900);
  text(ctx, '"ei tässä kauaa mee"', l + 80 + (w - 92) / 2, top + 70, 9, '#1f66b8', 'center', 800);
  // Tikkaat katolla
  line(ctx, l + 60, top + 3, l + w - 10, top + 3, '#aab4bf', 3);
  line(ctx, l + 60, top - 3, l + w - 10, top - 3, '#aab4bf', 3);
  for (let x = l + 68; x < l + w - 12; x += 14) line(ctx, x, top - 3, x, top + 3, '#8792a0', 2);
  // Hätävilkut
  const bl = Math.sin(t * 9) > 0 ? '#ffb020' : '#b56a00';
  box(ctx, l + 3, b - 40, 7, 9, 2, bl, INK, 1.2);
  box(ctx, l + w - 8, b - 44, 7, 12, 2, bl, INK, 1.2);
  box(ctx, l, b - 26, w, 8, 3, '#39424c', INK, 1.5);
  for (const k of [0.2, 0.8]) {
    circle(ctx, l + w * k, b - r, r, '#1b1e23', '#07080a', 2);
    circle(ctx, l + w * k, b - r, r * 0.52, '#c5ced6', INK, 1.5);
  }
}

function fence(ctx: Ctx, l: number, top: number, w: number, h: number, env: number): void {
  const b = top + h;
  if (env <= 1) {
    line(ctx, l, top + 18, l + w, top + 18, '#e9e4d6', 6);
    line(ctx, l, b - 16, l + w, b - 16, '#e9e4d6', 6);
    for (let x = l + 4; x < l + w - 6; x += 15) {
      poly(ctx, [x, b, x, top + 8, x + 5, top, x + 10, top + 8, x + 10, b]);
      fillStroke(ctx, '#fbfaf6', '#8d897f', 1.5);
    }
  } else {
    box(ctx, l + 2, top, w - 4, h - 10, 2, 'rgba(160,175,190,0.25)', '#566270', 3);
    ctx.save();
    ctx.beginPath();
    ctx.rect(l + 3, top + 1, w - 6, h - 12);
    ctx.clip();
    ctx.strokeStyle = 'rgba(86,98,112,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -h; i < w + h; i += 9) {
      ctx.moveTo(l + i, top);
      ctx.lineTo(l + i + h, b);
      ctx.moveTo(l + i + h, top);
      ctx.lineTo(l + i, b);
    }
    ctx.stroke();
    ctx.restore();
    box(ctx, l - 4, b - 11, 30, 11, 2, '#aeb3b7', INK, 1.5);
    box(ctx, l + w - 26, b - 11, 30, 11, 2, '#aeb3b7', INK, 1.5);
    box(ctx, l + w * 0.5 - 24, top + 12, 48, 20, 2, '#f5c518', INK, 1.5);
    text(ctx, 'TYÖMAA', l + w * 0.5, top + 22.5, 11, INK, 'center', 900);
  }
}

function gnome(ctx: Ctx, x: number, top: number, w: number, h: number): void {
  const b = top + h;
  box(ctx, x - w * 0.42, top + h * 0.5, w * 0.84, h * 0.5, 8, '#3a78c9', INK, 2);
  poly(ctx, [x - w * 0.36, top + h * 0.46, x, b - 6, x + w * 0.36, top + h * 0.46]);
  fillStroke(ctx, '#ffffff', INK, 1.8);
  circle(ctx, x, top + h * 0.46, 5, '#f0a58a', INK, 1.5);
  poly(ctx, [x - w * 0.46, top + h * 0.44, x + 2, top, x + w * 0.46, top + h * 0.44]);
  fillStroke(ctx, '#e2483a', INK, 2);
}

function mailbox(ctx: Ctx, x: number, top: number, w: number, h: number): void {
  box(ctx, x - 3, top + 20, 6, h - 20, 1, '#7a5a34', INK, 1.5);
  box(ctx, x - w / 2 - 3, top, w + 6, 26, 5, vgrad(ctx, top, top + 26, ['#3aa76a', '#1d7043']), INK, 2);
  box(ctx, x - w / 2 + 2, top + 8, w - 4, 4, 1, '#0b2b17', null);
  text(ctx, '7', x, top + 19, 9, '#fff', 'center', 900);
}

function coffee(ctx: Ctx, l: number, top: number, w: number, h: number, t: number): void {
  const b = top + h;
  box(ctx, l, top + 18, w, 6, 2, '#d9a55b', '#5c3f1d', 1.8);
  line(ctx, l + 10, top + 24, l + 4, b, '#5c3f1d', 5);
  line(ctx, l + w - 10, top + 24, l + w - 4, b, '#5c3f1d', 5);
  // Termospullo
  box(ctx, l + 12, top - 8, 14, 26, 3, vgrad(ctx, top - 8, top + 18, ['#e2483a', '#9b2219']), INK, 1.8);
  box(ctx, l + 13, top - 13, 12, 7, 2, '#dfe6ec', INK, 1.5);
  // Kupit ja pullapussi
  for (const k of [0.46, 0.62]) {
    box(ctx, l + w * k, top + 8, 11, 10, 2, '#fbfaf6', INK, 1.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(l + w * k + 5, top + 5);
    ctx.quadraticCurveTo(l + w * k + 9 + Math.sin(t * 2 + k * 8) * 2, top - 2, l + w * k + 5, top - 8);
    ctx.stroke();
  }
  box(ctx, l + w * 0.78, top + 6, 17, 12, 4, '#e8b56a', '#7a4d14', 1.5);
}

function flowers(ctx: Ctx, l: number, top: number, w: number, h: number): void {
  box(ctx, l, top + 12, w, h - 12, 2, vgrad(ctx, top + 12, top + h, ['#b87a3f', '#8a5a2a']), '#4f2e10', 2);
  for (let i = 0; i < 9; i++) {
    const x = l + 8 + (i * (w - 16)) / 8;
    const hh = 6 + hash(i) * 10;
    line(ctx, x, top + 13, x, top + 12 - hh, '#2f8f5b', 2.5);
    circle(ctx, x, top + 10 - hh, 5, ['#ff5e7a', '#ffd21f', '#ffffff', '#b06fe0'][i % 4], 'rgba(0,0,0,0.3)', 1);
    circle(ctx, x, top + 10 - hh, 1.8, '#f0a81e', null);
  }
}

function barrels(ctx: Ctx, l: number, top: number, w: number, h: number): void {
  const bw = w / 2 - 1;
  ['#2f6fb5', '#c1392b'].forEach((c, i) => {
    const x = l + i * (bw + 2);
    box(ctx, x, top, bw, h, 5, vgrad(ctx, top, top + h, [shade(c, 0.3), c, shade(c, -0.3)]), INK, 2);
    line(ctx, x + 1, top + h * 0.33, x + bw - 1, top + h * 0.33, 'rgba(0,0,0,0.35)', 2.5);
    line(ctx, x + 1, top + h * 0.66, x + bw - 1, top + h * 0.66, 'rgba(0,0,0,0.35)', 2.5);
    line(ctx, x + 6, top + 5, x + 6, top + h - 5, 'rgba(255,255,255,0.3)', 3);
  });
}

function pedestal(ctx: Ctx, l: number, top: number, w: number, h: number): void {
  const b = top + h;
  const g = vgrad(ctx, top, b, ['#e3e0d8', '#b9b5aa', '#8f8b80']);
  box(ctx, l + 8, top + 12, w - 16, h - 26, 0, g, INK, 2.5);
  box(ctx, l, top, w, 13, 2, '#eeebe3', INK, 2.5);
  box(ctx, l - 2, b - 15, w + 4, 15, 2, '#a8a499', INK, 2.5);
  for (let x = l + 22; x < l + w - 16; x += 14) line(ctx, x, top + 18, x, b - 20, 'rgba(0,0,0,0.12)', 3);
  if (h > 80) {
    box(ctx, l + w / 2 - 26, top + h * 0.42, 52, 20, 2, '#c8a44a', '#5a4310', 1.5);
    text(ctx, 'TAIDETTA', l + w / 2, top + h * 0.42 + 10.5, 10, '#3a2a06', 'center', 900);
  }
}

function scaffold(ctx: Ctx, l: number, top: number, w: number, h: number): void {
  const b = top + h;
  const tube = (x0: number, y0: number, x1: number, y1: number, lw = 5): void => {
    line(ctx, x0, y0, x1, y1, '#39424c', lw + 2.5);
    line(ctx, x0, y0, x1, y1, '#c5ced6', lw);
  };
  const cols = Math.max(2, Math.round(w / 110) + 1);
  for (let lv = top + 12; lv < b - 20; lv += 86) {
    for (let i = 0; i < cols - 1; i++) {
      const x0 = l + 8 + (i * (w - 16)) / (cols - 1);
      const x1 = l + 8 + ((i + 1) * (w - 16)) / (cols - 1);
      const y1 = Math.min(lv + 86, b - 4);
      tube(i % 2 ? x1 : x0, lv, i % 2 ? x0 : x1, y1, 3);
    }
    tube(l + 8, lv + 43, l + w - 8, lv + 43, 3);
  }
  for (let i = 0; i < cols; i++) {
    const x = l + 8 + (i * (w - 16)) / (cols - 1);
    tube(x, top + 6, x, b - 4);
    box(ctx, x - 10, b - 5, 20, 5, 1, '#39424c', null);
  }
  // Työtaso ja potkulista
  box(ctx, l, top, w, 12, 2, vgrad(ctx, top, top + 12, ['#e2b877', '#b98643']), INK, 2.5);
  for (let x = l + 30; x < l + w - 6; x += 30) line(ctx, x, top + 1, x, top + 11, 'rgba(92,63,29,0.5)', 1.3);
  box(ctx, l, top + 12, w, 5, 1, '#f5c518', INK, 1.5);
}

function snowman(ctx: Ctx, x: number, top: number, w: number, h: number): void {
  const b = top + h;
  const g = (cy: number, r: number): void => circle(ctx, x, cy, r, vgrad(ctx, cy - r, cy + r, ['#ffffff', '#cfdcea']), '#7f93a8', 2);
  g(b - 22, 24);
  g(b - 56, 18);
  g(top + 22, 13);
  box(ctx, x - 11, top, 22, 13, 2, '#39424c', INK, 1.8);
  box(ctx, x - 15, top + 11, 30, 4, 1, '#39424c', INK, 1.5);
  poly(ctx, [x + 2, top + 22, x + 22, top + 26, x + 2, top + 28]);
  fillStroke(ctx, '#ff8a2b', '#7a3a05', 1.3);
  circle(ctx, x - 5, top + 19, 1.8, INK, null);
  circle(ctx, x + 6, top + 19, 1.8, INK, null);
  box(ctx, x - 15, top + 32, 30, 6, 2, '#c1392b', INK, 1.3);
  box(ctx, x + 6, top + 34, 6, 16, 2, '#c1392b', INK, 1.3);
  for (const k of [-56, -46, -64]) circle(ctx, x, b + k + 4, 2, INK, null);
  line(ctx, x - 16, b - 60, x - 34, b - 74, '#5c3f1d', 3);
  line(ctx, x + 16, b - 60, x + 32, b - 76, '#5c3f1d', 3);
}

function greenhouse(ctx: Ctx, l: number, top: number, w: number, h: number): void {
  const b = top + h;
  const roof = 34;
  poly(ctx, [l, b, l, top + roof, l + w / 2, top, l + w, top + roof, l + w, b]);
  fillStroke(ctx, 'rgba(190,232,245,0.55)', '#f6f8fa', 4);
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 6; i++) {
    const x = l + 14 + i * ((w - 28) / 5);
    line(ctx, x, b, x, b - 30 - hash(i) * 30, '#2f8f5b', 4);
    circle(ctx, x, b - 34 - hash(i) * 30, 9, '#3f9d4a', null);
    if (i % 2) circle(ctx, x + 4, b - 30 - hash(i) * 30, 4, '#e2483a', null);
  }
  ctx.restore();
  for (let x = l + w / 4; x < l + w; x += w / 4) line(ctx, x, top + roof * (1 - Math.abs(x - l - w / 2) / (w / 2)) * 0 + top + roof - (roof * (1 - Math.abs(x - l - w / 2) / (w / 2))), x, b, '#f6f8fa', 3);
  line(ctx, l, top + roof, l + w, top + roof, '#f6f8fa', 3);
  line(ctx, l, top + roof + (h - roof) / 2, l + w, top + roof + (h - roof) / 2, '#f6f8fa', 3);
  poly(ctx, [l, b, l, top + roof, l + w / 2, top, l + w, top + roof, l + w, b]);
  fillStroke(ctx, null, INK, 1.5);
}

function crate(ctx: Ctx, l: number, top: number, w: number, h: number): void {
  box(ctx, l, top, w, h, 2, vgrad(ctx, top, top + h, ['#e2b877', '#b98643']), '#5c3f1d', 2.5);
  box(ctx, l + 6, top + 6, w - 12, h - 12, 1, null, '#8a6327', 2);
  line(ctx, l + 7, top + 7, l + w - 7, top + h - 7, '#8a6327', 5);
  box(ctx, l + w / 2 - 26, top + h / 2 - 9, 52, 18, 2, '#fbfaf6', '#5c3f1d', 1.3);
  text(ctx, 'EI SAA KALLISTAA', l + w / 2, top + h / 2 + 0.5, 7, '#c1392b', 'center', 900);
}

function bags(ctx: Ctx, l: number, top: number, w: number, h: number): void {
  const b = top + h;
  box(ctx, l, b - 9, w, 9, 1, '#a8743a', '#5c3f1d', 1.5);
  const bw = w / 2 - 2;
  for (let i = 0; i < 2; i++) {
    const x = l + 1 + i * (bw + 2);
    box(ctx, x, top + 8, bw, h - 17, 9, vgrad(ctx, top, b, ['#fbfaf6', '#d3d0c6']), '#7d7a72', 2);
    ctx.strokeStyle = '#2f6fb5';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + bw * 0.3, top + 9, 7, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + bw * 0.7, top + 9, 7, Math.PI, 0);
    ctx.stroke();
    text(ctx, i ? 'SORA' : 'HIEKKA', x + bw / 2, top + h * 0.55, 10, '#7d7a72', 'center', 900);
  }
}

function dock(ctx: Ctx, l: number, top: number, w: number, h: number, env: number): void {
  const b = top + h;
  if (env === 1) {
    // Puinen terassi tolppien päällä
    for (let x = l + 10; x < l + w; x += Math.max(40, (w - 20) / 3)) box(ctx, x - 5, top + 10, 10, h - 10, 1, '#7a5a34', '#3d2a12', 1.5);
    box(ctx, l, top, w, 11, 2, vgrad(ctx, top, top + 11, ['#e2b877', '#b98643']), '#5c3f1d', 2);
    for (let x = l + 18; x < l + w - 4; x += 18) line(ctx, x, top + 1, x, top + 10, 'rgba(92,63,29,0.5)', 1.3);
    box(ctx, l, top + 11, w, 6, 1, '#a8743a', '#5c3f1d', 1.5);
  } else {
    box(ctx, l, top, w, h, 1, vgrad(ctx, top, b, ['#c9cdd0', '#9aa0a5']), INK, 2.5);
    box(ctx, l, top, w, 9, 1, '#f5c518', INK, 2);
    for (let x = l + 6; x < l + w - 10; x += 26) {
      poly(ctx, [x, top + 1, x + 9, top + 1, x + 15, top + 8, x + 6, top + 8]);
      ctx.fillStyle = INK;
      ctx.fill();
    }
    for (let i = 0; i < 12; i++) circle(ctx, l + 8 + hash(i) * (w - 16), top + 18 + hash(i + 20) * Math.max(1, h - 26), 1.3, 'rgba(76,82,87,0.4)', null);
    if (h > 50) {
      box(ctx, l + 8, top + 20, 14, Math.min(40, h - 26), 2, '#1c2026', INK, 1.5);
      box(ctx, l + w - 22, top + 20, 14, Math.min(40, h - 26), 2, '#1c2026', INK, 1.5);
    }
  }
}

function foundation(ctx: Ctx, l: number, top: number, w: number, h: number): void {
  box(ctx, l, top, w, h, 1, vgrad(ctx, top, top + h, ['#d5d8da', '#a8adb1']), INK, 2.5);
  box(ctx, l - 5, top + h * 0.4, 5, h * 0.6, 1, '#a8743a', '#5c3f1d', 1.3);
  box(ctx, l + w, top + h * 0.4, 5, h * 0.6, 1, '#a8743a', '#5c3f1d', 1.3);
  for (let x = l + 16; x < l + w - 8; x += 34) {
    line(ctx, x, top, x, top - 9, '#7a3a1e', 2.5);
    circle(ctx, x, top - 10, 2.2, '#ff8a2b', null);
  }
  for (let i = 0; i < 10; i++) circle(ctx, l + 6 + hash(i + 2) * (w - 12), top + 5 + hash(i + 9) * (h - 9), 1.2, 'rgba(76,82,87,0.4)', null);
}

function wall(ctx: Ctx, l: number, top: number, w: number, h: number, env: number): void {
  const b = top + h;
  if (env === 3 || env === 5) {
    // Teräspilari varoitusraidoin
    box(ctx, l, top, w, h, 1, vgrad(ctx, top, b, ['#7d8894', '#4d5863']), INK, 2.5);
    line(ctx, l + w / 2, top + 4, l + w / 2, b - 4, 'rgba(0,0,0,0.25)', w * 0.3);
    ctx.save();
    ctx.beginPath();
    ctx.rect(l + 1, b - 34, w - 2, 33);
    ctx.clip();
    ctx.fillStyle = '#f5c518';
    ctx.fillRect(l, b - 34, w, 34);
    ctx.fillStyle = INK;
    for (let y = b - 50; y < b + 10; y += 16) {
      poly(ctx, [l, y + 16, l + w, y, l + w, y + 8, l, y + 24]);
      ctx.fill();
    }
    ctx.restore();
    box(ctx, l - 3, top, w + 6, 7, 1, '#39424c', INK, 2);
  } else {
    box(ctx, l, top, w, h, 1, vgrad(ctx, top, b, ['#d5d8da', '#9aa0a5']), INK, 2.5);
    for (let y = top + 16; y < b - 6; y += 26) {
      circle(ctx, l + w * 0.3, y, 2, 'rgba(76,82,87,0.6)', null);
      circle(ctx, l + w * 0.7, y, 2, 'rgba(76,82,87,0.6)', null);
    }
    for (const k of [0.25, 0.5, 0.75]) {
      line(ctx, l + w * k, top, l + w * k, top - 12, '#7a3a1e', 2.5);
      circle(ctx, l + w * k, top - 13, 2.4, '#ff8a2b', null);
    }
  }
}

/** Piirtää yhden kiinteän kohteen maailmakoordinaatteihin. `x` on nykyinen keskikohta. */
/**
 * Bonuskentän työnjohtaja. Ilman paitaa hän hytisee käsivarret ympärillään,
 * villapaita päällä nauraa kädet ilmassa.
 */
function foreman(ctx: Ctx, x: number, top: number, w: number, h: number, t: number, worn: boolean, wornT: number): void {
  const shiver = worn ? 0 : Math.sin(t * 46) * 1.6;
  const headR = 19;
  const headY = top + headR + 2;
  const shY = top + 46;
  const hipY = -h * 0.42;
  const bodyH = hipY - shY + 6;
  // Villapaidassa: ensin riemu kädet ilmassa, sitten tyytyväinen keinunta ja kikatus.
  const cheer = worn ? 1 - smoothstep(1.5, 2.3, wornT) : 0;
  const giggleBurst = worn ? Math.max(0, 1 - wornT / 2.4) + Math.max(0, Math.sin(wornT * 1.9)) ** 8 * 0.6 : 0;
  const bounce = worn ? Math.abs(Math.sin(wornT * 13)) * 3 * giggleBurst : 0;
  const sway = worn ? Math.sin(wornT * 2.1) * 0.045 * (1 - cheer * 0.6) : 0;
  ctx.save();
  ctx.translate(x + shiver, 0);
  // Jalat ja kengät
  box(ctx, -w * 0.3, hipY - 4, w * 0.25, -hipY + 2, 5, '#27364a', INK, 2);
  box(ctx, w * 0.05, hipY - 4, w * 0.25, -hipY + 2, 5, '#27364a', INK, 2);
  box(ctx, -w * 0.36, -10, w * 0.33, 10, 4, '#1c2026', INK, 1.6);
  box(ctx, w * 0.03, -10, w * 0.33, 10, 4, '#1c2026', INK, 1.6);
  // Ylävartalo keinuu lantion ympäri; paita, kädet ja pää liikkuvat yhdessä.
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(sway);
  ctx.translate(0, -hipY - bounce);
  if (worn) {
    const sw = w * 1.36;
    const shX = sw * 0.27;
    const arm = (s: number, hx: number, hy: number) => {
      line(ctx, s * shX, shY + 10, hx, hy, INK, 15);
      line(ctx, s * shX, shY + 10, hx, hy, '#1c3566', 11);
      const dx = hx - s * shX;
      const dy = hy - (shY + 10);
      const d = Math.hypot(dx, dy) || 1;
      // Valkoinen hihansuu ranteessa
      line(ctx, hx - (dx / d) * 7 - (dy / d) * 5, hy - (dy / d) * 7 + (dx / d) * 5, hx - (dx / d) * 7 + (dy / d) * 5, hy - (dy / d) * 7 - (dx / d) * 5, '#e9edf0', 4);
      circle(ctx, hx, hy, 6, '#f0bf95', INK, 1.6);
    };
    // Kädet: ilmassa heiluen (riemu) tai halaamassa paitaa (kikatus)
    const hands = [-1, 1].map((s) => {
      const upX = s * (w * 0.62) + Math.sin(wornT * 11 + s) * 4;
      const upY = top - 4 + Math.cos(wornT * 11 + s) * 4;
      const hugX = -s * w * 0.2 + Math.sin(wornT * 13) * giggleBurst * 1.5;
      const hugY = shY + bodyH * (s < 0 ? 0.42 : 0.5);
      return { s, x: hugX + (upX - hugX) * cheer, y: hugY + (upY - hugY) * cheer };
    });
    ctx.save();
    ctx.translate(0, shY + bodyH / 2 - 4);
    drawSweater(ctx, sw, bodyH + 12, true, false);
    ctx.restore();
    for (const hnd of hands) arm(hnd.s, hnd.x, hnd.y);
  } else {
    box(ctx, -w * 0.42, shY, w * 0.84, bodyH, 10, '#ff7a1a', INK, 2);
    ctx.fillStyle = '#e9edf0';
    ctx.fillRect(-w * 0.42 + 1, shY + bodyH * 0.45, w * 0.84 - 2, 6);
    ctx.fillRect(-w * 0.42 + 1, shY + bodyH * 0.7, w * 0.84 - 2, 6);
    text(ctx, 'TJ', 0, shY + bodyH * 0.22, 16, '#10151b', 'center', 900);
    // Kädet ristissä rinnan päällä, hytisee
    line(ctx, -w * 0.4, shY + 10, w * 0.22, shY + bodyH * 0.4, INK, 12);
    line(ctx, -w * 0.4, shY + 10, w * 0.22, shY + bodyH * 0.4, '#ff7a1a', 8);
    line(ctx, w * 0.4, shY + 10, -w * 0.22, shY + bodyH * 0.38, INK, 12);
    line(ctx, w * 0.4, shY + 10, -w * 0.22, shY + bodyH * 0.38, '#ff8f3a', 8);
    circle(ctx, w * 0.24, shY + bodyH * 0.4, 5.5, '#c9d7e8', INK, 1.4);
    circle(ctx, -w * 0.24, shY + bodyH * 0.38, 5.5, '#c9d7e8', INK, 1.4);
  }
  // Pää kallistuu kikattaessa
  const tilt = worn ? Math.sin(wornT * 2.6 + 0.8) * 0.08 + Math.sin(wornT * 15) * 0.05 * giggleBurst : 0;
  ctx.save();
  ctx.translate(0, headY + headR - 2);
  ctx.rotate(tilt);
  ctx.translate(0, -(headY + headR - 2));
  // Kaula: villapaidan pääntien alla
  box(ctx, -6, headY + headR - 6, 12, 10, 3, worn ? '#f0bf95' : '#c9d7e8', INK, 1.4);
  if (worn) {
    // Villapaidan kaulus kaulan ympärillä
    ctx.beginPath();
    ctx.ellipse(0, shY, 10, 3.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#e9edf0';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  const hy = headY;
  circle(ctx, 0, hy, headR, worn ? '#f0bf95' : '#c9d7e8', INK, 2);
  if (worn) {
    // Nauravat silmät ja suu, punaiset posket
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * 7, hy - 3, 3.5, Math.PI * 1.1, Math.PI * 1.9);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();
      circle(ctx, s * 11, hy + 5, 3.5, 'rgba(255,90,79,0.45)', null);
    }
    const open = 4 + 4 * Math.min(1, giggleBurst + 0.15) * (0.6 + 0.4 * Math.abs(Math.sin(wornT * 13)));
    ctx.beginPath();
    ctx.ellipse(0, hy + 6, 7, open / 2 + 1, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fillStyle = '#7a1f1f';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else {
    // Hampaat kalisevat, huurua suusta
    circle(ctx, -7, hy - 3, 2.2, INK, null);
    circle(ctx, 7, hy - 3, 2.2, INK, null);
    box(ctx, -7, hy + 6, 14, 5, 1.5, '#ffffff', INK, 1.2);
    line(ctx, -2.5, hy + 6, -2.5, hy + 11, INK, 1);
    line(ctx, 2.5, hy + 6, 2.5, hy + 11, INK, 1);
    const p = (t * 0.8) % 1;
    circle(ctx, 22 + p * 18, hy + 4 - p * 10, 4 + p * 6, `rgba(255,255,255,${0.6 * (1 - p)})`, null);
  }
  // Kypärä (valkoinen, työnjohtajan)
  ctx.beginPath();
  ctx.arc(0, hy - 4, headR + 2, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  box(ctx, -headR - 7, hy - 6, (headR + 7) * 2, 5, 2, '#ffffff', INK, 1.6);
  ctx.restore();
  ctx.restore();
  ctx.restore();
}

function smoothstep(a: number, b: number, v: number): number {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

export interface StaticExtra {
  /** Työnjohtajalla villapaita päällä. */
  worn?: boolean;
  wornT?: number;
}

export function drawStatic(ctx: Ctx, spec: StaticSpec, x: number, env: number, t: number, dents: number, extra: StaticExtra = {}): void {
  const { top, w, h } = spec;
  const l = x - w / 2;
  ctx.save();
  ctx.lineJoin = 'round';
  if (dents > 0) {
    ctx.translate(x, top + h);
    ctx.rotate(0.04 * dents * (spec.variant % 2 ? 1 : -1));
    ctx.translate(-x, -(top + h));
  }
  switch (spec.kind) {
    case 'building': building(ctx, l, top, w, h, env); break;
    case 'foundation': foundation(ctx, l, top, w, h); break;
    case 'trailer': trailer(ctx, l, top, w, h); break;
    case 'container': container(ctx, l, top, w, h, spec.variant); break;
    case 'wall': wall(ctx, l, top, w, h, env); break;
    case 'tree': tree(ctx, x, top, w, h, t, spec.variant); break;
    case 'van': van(ctx, l, top, w, h, t); break;
    case 'fence': fence(ctx, l, top, w, h, env); break;
    case 'gnome': gnome(ctx, x, top, w, h); break;
    case 'mailbox': mailbox(ctx, x, top, w, h); break;
    case 'coffee': coffee(ctx, l, top, w, h, t); break;
    case 'flowers': flowers(ctx, l, top, w, h); break;
    case 'barrels': barrels(ctx, l, top, w, h); break;
    case 'pedestal': pedestal(ctx, l, top, w, h); break;
    case 'scaffold': scaffold(ctx, l, top, w, h); break;
    case 'snowman': snowman(ctx, x, top, w, h); break;
    case 'greenhouse': greenhouse(ctx, l, top, w, h); break;
    case 'crate': crate(ctx, l, top, w, h); break;
    case 'bags': bags(ctx, l, top, w, h); break;
    case 'dock': dock(ctx, l, top, w, h, env); break;
    case 'foreman': foreman(ctx, x, top, w, h, t, !!extra.worn, extra.wornT ?? 0); break;
  }
  ctx.restore();
}

export function staticDebris(kind: StaticSpec['kind']): string[] {
  switch (kind) {
    case 'van': return ['#ffffff', '#c5ced6', '#1f66b8', '#39424c'];
    case 'greenhouse': return ['#d6f0ff', '#ffffff', '#3f9d4a', '#8cc5e8'];
    case 'snowman': return ['#ffffff', '#e3edf6', '#ff8a2b', '#cfdcea'];
    case 'barrels': return ['#2f6fb5', '#c1392b', '#39424c'];
    case 'flowers': return ['#ff5e7a', '#ffd21f', '#2f8f5b', '#8a5a2a'];
    case 'gnome': return ['#e2483a', '#3a78c9', '#ffffff'];
    case 'coffee': return ['#d9a55b', '#fbfaf6', '#4a2a14', '#e2483a'];
    default: return ['#e2b877', '#a8743a', '#fbfaf6', '#7a5a34'];
  }
}

/** Kohdealueen merkintä: kulmat, katkoviiva, nuolet ja kuorman haamu. */
export function drawZone(
  ctx: Ctx, zone: { x: number; y: number; w: number }, cargo: CargoDef, t: number,
  state: { aligned: boolean; active: boolean; done: boolean },
): void {
  const { x, y, w } = zone;
  const col = state.done ? '#3ddc6a' : state.aligned ? '#7dff9b' : '#ffd21f';
  const pulse = 0.5 + 0.5 * Math.sin(t * 4);
  const l = x - w / 2;
  ctx.save();
  // Hohtava pohja
  const g = ctx.createLinearGradient(0, y - cargo.h - 30, 0, y);
  g.addColorStop(0, rgba(col, 0));
  g.addColorStop(1, rgba(col, state.active ? 0.3 + 0.12 * pulse : 0.2));
  ctx.fillStyle = g;
  ctx.fillRect(l, y - cargo.h - 30, w, cargo.h + 30);
  // Kuorman haamu
  ctx.setLineDash([9, 7]);
  ctx.lineDashOffset = -t * 22;
  ctx.strokeStyle = rgba(col, 0.9);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x - cargo.w / 2, y - cargo.h, cargo.w, cargo.h);
  ctx.setLineDash([]);
  // Maalattu pohjaviiva ja kulmat
  ctx.lineCap = 'round';
  line(ctx, l, y - 2, l + w, y - 2, col, 5);
  const c = 16;
  ctx.strokeStyle = col;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(l, y - c - 2);
  ctx.lineTo(l, y - 2);
  ctx.moveTo(l + w, y - c - 2);
  ctx.lineTo(l + w, y - 2);
  ctx.stroke();
  // Merkkikepit lippuineen
  for (const s of [-1, 1]) {
    const fx = x + s * (w / 2);
    line(ctx, fx, y - 2, fx, y - 44, '#fbfaf6', 3);
    poly(ctx, [fx, y - 44, fx + s * 15, y - 39 + Math.sin(t * 6 + s) * 1.5, fx, y - 33]);
    fillStroke(ctx, '#ff5a1f', 'rgba(0,0,0,0.4)', 1);
  }
  // Alaspäin osoittavat nuolet
  if (!state.done) {
    const ay = y - cargo.h - 26 - pulse * 10;
    ctx.fillStyle = rgba(col, 0.95);
    for (let i = 0; i < 2; i++) {
      const yy = ay - i * 15;
      poly(ctx, [x - 13, yy - 9, x, yy, x + 13, yy - 9, x + 13, yy - 3, x, yy + 6, x - 13, yy - 3]);
      ctx.globalAlpha = 1 - i * 0.45;
      ctx.fill();
    }
  }
  ctx.restore();
}

export type WorkerPose = 'stand' | 'wave' | 'hammer' | 'coffee' | 'point' | 'cheer' | 'walk';

/** Pieni animoitu työntekijä taustalle. (x, y) on jalkojen kohta, s mittakaava. */
export function drawWorker(ctx: Ctx, x: number, y: number, s: number, pose: WorkerPose, t: number, v: number): void {
  const vest = v % 2 ? '#ffd21f' : '#ff7a1a';
  const helmet = ['#ffffff', '#f5c518', '#2f6fb5', '#e2483a'][v % 4];
  const hop = pose === 'cheer' ? -Math.abs(Math.sin(t * 9)) * 9 : 0;
  const step = pose === 'walk' ? Math.sin(t * 7) : 0;
  ctx.save();
  ctx.translate(x, y + hop * s);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  // Jalat
  line(ctx, -4, -24, -5 - step * 6, 0, '#27364a', 6);
  line(ctx, 4, -24, 5 + step * 6, 0, '#27364a', 6);
  line(ctx, -5 - step * 6, 0, -1 - step * 6, 0, '#1c2026', 5);
  line(ctx, 5 + step * 6, 0, 9 + step * 6, 0, '#1c2026', 5);
  // Vartalo ja huomioliivi
  box(ctx, -9, -50, 18, 28, 5, vest, INK, 1.6);
  ctx.fillStyle = '#e9edf0';
  ctx.fillRect(-9, -38, 18, 3);
  ctx.fillRect(-9, -30, 18, 3);
  // Kädet
  let la = [-13, -30];
  let ra = [13, -30];
  if (pose === 'wave') ra = [17 + Math.sin(t * 8) * 4, -62];
  else if (pose === 'cheer') { la = [-16, -64]; ra = [16, -64]; }
  else if (pose === 'hammer') ra = [18, -44 + Math.sin(t * 10) * 9];
  else if (pose === 'coffee') ra = [10, -52];
  else if (pose === 'point') ra = [22, -50];
  else if (pose === 'walk') { la = [-12 + step * 5, -30]; ra = [12 - step * 5, -30]; }
  line(ctx, -9, -46, la[0], la[1], vest, 5);
  line(ctx, 9, -46, ra[0], ra[1], vest, 5);
  circle(ctx, la[0], la[1], 2.6, '#e8b98f', null);
  circle(ctx, ra[0], ra[1], 2.6, '#e8b98f', null);
  if (pose === 'hammer') {
    line(ctx, ra[0], ra[1], ra[0] + 7, ra[1] - 10, '#7a5a34', 2.5);
    box(ctx, ra[0] + 3, ra[1] - 15, 9, 6, 1, '#566270', null);
  } else if (pose === 'coffee') {
    box(ctx, ra[0] - 3, ra[1] - 7, 7, 7, 1.5, '#fbfaf6', INK, 1);
  }
  // Pää ja kypärä
  circle(ctx, 0, -57, 7, '#e8b98f', INK, 1.4);
  ctx.beginPath();
  ctx.arc(0, -59, 8, Math.PI, 0);
  ctx.closePath();
  fillStroke(ctx, helmet, INK, 1.4);
  line(ctx, -9, -59, 10, -59, INK, 2);
  ctx.restore();
}

/** Kohdealueella kuljeskeleva rakennusmies: kävelee, seisoo, väistää tai makaa kolhaistuna. */
export function drawWalker(
  ctx: Ctx, x: number, state: 'walk' | 'pause' | 'dodge' | 'down', dir: number, fall: number, left: number, t: number, v: number,
): void {
  const s = 1.15;
  if (state === 'down') {
    // Kaatunut selälleen, kypärä päässä ja tähtiä pään ympärillä. Nousee pian ylös.
    const up = clamp01((0.5 - left) / 0.5);
    ctx.save();
    ctx.translate(x, 0);
    ctx.rotate(fall * (Math.PI / 2) * (1 - up));
    ctx.scale(dir < 0 ? -1 : 1, 1);
    drawWorker(ctx, 0, 0, s, 'stand', t, v);
    ctx.restore();
    if (up < 0.5) {
      const hx = x + fall * 60 * s;
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * Math.PI * 2) / 3;
        circle(ctx, hx + Math.cos(a) * 14, -14 + Math.sin(a) * 5, 3.4, '#ffe14a', INK, 1);
      }
    }
    return;
  }
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(dir < 0 ? -1 : 1, 1);
  drawWorker(ctx, 0, 0, s, state === 'dodge' ? 'cheer' : state === 'walk' ? 'walk' : 'point', state === 'dodge' ? t * 1.6 : t, v);
  ctx.restore();
}

/** Kuvausdrooni: neljä roottoria, kamera ja vilkkuva valo. Osuman jälkeen pyörii ja putoaa. */
export function drawDrone(ctx: Ctx, x: number, y: number, t: number, hit: boolean, spin: number, dir: number, s = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * (dir < 0 ? 1 : -1), s);
  ctx.rotate(hit ? spin : Math.sin(t * 3) * 0.06 + 0.12);
  ctx.lineCap = 'round';
  // Varret
  line(ctx, -16, -4, 16, -4, INK, 5);
  line(ctx, -16, -4, 16, -4, '#4b5562', 3);
  // Roottorit: pyörivä läpinäkyvä kiekko
  for (const rx of [-17, 17]) {
    line(ctx, rx, -4, rx, -9, INK, 2.5);
    const blade = hit ? 0.25 : Math.abs(Math.sin(t * 40 + rx));
    ctx.beginPath();
    ctx.ellipse(rx, -10, 11, 2.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(200,210,222,${0.35 + 0.3 * blade})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,21,27,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Runko
  box(ctx, -9, -8, 18, 10, 4, '#e9edf0', INK, 1.8);
  // Kamera alla
  box(ctx, -4, 1, 8, 6, 2, '#2b323b', INK, 1.2);
  circle(ctx, -1, 4, 1.8, '#3fa2ff', null);
  // Vilkkuva valo
  const blink = Math.sin(t * 8) > 0.2;
  circle(ctx, 6, -5, 1.8, hit ? '#ff3b30' : blink ? '#ff3b30' : '#5a1a18', null);
  if (hit) {
    // Savua ja kipinä
    circle(ctx, 0, -14, 4, 'rgba(60,60,60,0.5)', null);
  }
  ctx.restore();
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
