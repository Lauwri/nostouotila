import type { CargoDef } from '../game/cargo';
import { INK, box, circle, fillStroke, hash, hgrad, line, poly, rr, shade, text, vgrad, type Ctx } from './draw';

/**
 * Kuormien kuvitus. Jokainen piirtäjä saa keskitetyn koordinaatiston:
 * x ∈ [-w/2, w/2], y ∈ [-h/2, h/2] (y alaspäin).
 */
type Painter = (ctx: Ctx, w: number, h: number, t: number) => void;

/** Piirron tila, jota kuormat voivat käyttää: joulupukki vilkuttaa onnistuneen noston jälkeen. */
export const cargoMood = { santaHappy: false };

const WOOD = '#d9a55b';
const WOOD_D = '#a8743a';

function pallet(ctx: Ctx, w: number, h: number, ph = 13): number {
  const y = h / 2 - ph;
  box(ctx, -w / 2, y, w, 4, 1, WOOD, '#6b4a22', 1.5);
  for (const k of [-1, 0, 1]) box(ctx, k * (w / 2 - 9) - 8, y + 4, 16, ph - 7, 1, WOOD_D, '#6b4a22', 1.5);
  box(ctx, -w / 2, h / 2 - 3.5, w, 3.5, 1, WOOD, '#6b4a22', 1.5);
  return y;
}

function straps(ctx: Ctx, xs: number[], y0: number, y1: number, color = '#1f5fbf'): void {
  for (const x of xs) {
    line(ctx, x, y0, x, y1, 'rgba(0,0,0,0.35)', 5);
    line(ctx, x, y0, x, y1, color, 3);
  }
}

function skids(ctx: Ctx, w: number, h: number, n = 2, sh = 8): number {
  const y = h / 2 - sh;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 14 + (i * (w - 28 - 22)) / Math.max(1, n - 1);
    box(ctx, x, y, 22, sh, 1.5, WOOD_D, '#5c3f1d', 1.5);
  }
  return y;
}

/**
 * Villapaidan kuvio: tummansininen neule, punavalkoinen kirjoneuleraita.
 * Käytetään sekä kuormana että työnjohtajan päällä.
 */
export function drawSweater(ctx: Ctx, w: number, h: number, worn = false, sleeves = true): void {
  const navy = '#1f3b73';
  const sh = h * 0.5;
  // Hihat (levällään kuormana, alas laskettuna päällä)
  const sl = worn ? 0 : 1;
  for (const s of sleeves ? [-1, 1] : []) {
    poly(ctx, [
      s * w * 0.26, -sh + 6,
      s * (w * 0.5), -sh + 10 + (1 - sl) * 4,
      s * (w * 0.5 - (worn ? 0 : 2)), worn ? sh - 6 : sh * 0.2,
      s * (w * 0.37), worn ? sh - 6 : sh * 0.3,
      s * w * 0.27, -sh + 22,
    ]);
    fillStroke(ctx, shade(navy, -0.05), INK, 2);
    // Hihansuu
    line(ctx, s * (w * 0.5 - 1), worn ? sh - 8 : sh * 0.2 - 1, s * (w * 0.37), worn ? sh - 8 : sh * 0.3 - 1, '#e9edf0', 4);
  }
  // Runko
  poly(ctx, [-w * 0.29, -sh + 4, -w * 0.1, -sh, w * 0.1, -sh, w * 0.29, -sh + 4, w * 0.3, sh, -w * 0.3, sh]);
  fillStroke(ctx, navy, INK, 2);
  // Kirjoneuleraita
  const by = -sh + h * 0.3;
  ctx.save();
  poly(ctx, [-w * 0.29, by - 7, w * 0.29, by - 7, w * 0.3, by + 9, -w * 0.3, by + 9]);
  ctx.clip();
  ctx.fillStyle = '#c8202f';
  ctx.fillRect(-w * 0.3, by - 7, w * 0.6, 16);
  ctx.fillStyle = '#ffffff';
  for (let x = -w * 0.3 + 2; x < w * 0.3; x += 9) {
    poly(ctx, [x, by + 1, x + 4.5, by - 4, x + 9, by + 1, x + 4.5, by + 6]);
    ctx.fill();
  }
  ctx.restore();
  line(ctx, -w * 0.29, by - 7, w * 0.29, by - 7, '#e9edf0', 2);
  line(ctx, -w * 0.3, by + 9, w * 0.3, by + 9, '#e9edf0', 2);
  // Pienet lumihiutaleet
  ctx.fillStyle = '#e9edf0';
  for (const [x, y] of [[-w * 0.16, sh * 0.55], [w * 0.14, sh * 0.48], [0, sh * 0.15]]) {
    circle(ctx, x, y, 2.2, '#e9edf0', null);
  }
  // Pääntie ja helma
  ctx.beginPath();
  ctx.ellipse(0, -sh + 2, w * 0.1, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e9edf0';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  box(ctx, -w * 0.3, sh - 7, w * 0.6, 7, 2, '#e9edf0', INK, 1.6);
}

const P: Record<string, Painter> = {
  joulupukki(ctx, w, h, t) {
    const happy = cargoMood.santaHappy;
    const bot = h / 2;
    // Jalakset: kiiltävät, kaartuvat eteen (oikealle)
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, bot - 4);
    ctx.lineTo(w * 0.34, bot - 4);
    ctx.quadraticCurveTo(w * 0.5, bot - 4, w * 0.48, bot - 22);
    ctx.quadraticCurveTo(w * 0.46, bot - 34, w * 0.38, bot - 30);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#e8c35a';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    for (const x of [-w * 0.3, w * 0.18]) line(ctx, x, bot - 6, x, bot - 18, INK, 4);
    // Lahjasäkki takana ja paketteja
    ctx.beginPath();
    ctx.ellipse(-w * 0.3, -h * 0.02, w * 0.17, h * 0.3, -0.15, 0, Math.PI * 2);
    fillStroke(ctx, '#9a6b3c', INK, 2);
    box(ctx, -w * 0.4, -h * 0.36, 20, 16, 2, '#3ddc6a', INK, 1.4);
    line(ctx, -w * 0.4 + 10, -h * 0.36, -w * 0.4 + 10, -h * 0.36 + 16, '#ff5a4f', 2);
    box(ctx, -w * 0.27, -h * 0.42, 18, 18, 2, '#2f6fb5', INK, 1.4);
    line(ctx, -w * 0.27, -h * 0.42 + 9, -w * 0.27 + 18, -h * 0.42 + 9, '#ffe14a', 2);
    // Reen kori: punainen, kultareunus ja kiekura edessä
    poly(ctx, [-w * 0.46, bot - 18, -w * 0.48, -h * 0.02, -w * 0.36, h * 0.02, w * 0.26, h * 0.02, w * 0.4, -h * 0.12, w * 0.42, bot - 26, w * 0.3, bot - 18]);
    fillStroke(ctx, '#c8202f', INK, 2.2);
    line(ctx, -w * 0.44, h * 0.06, w * 0.3, h * 0.06, '#e8c35a', 3);
    ctx.beginPath();
    ctx.arc(w * 0.36, -h * 0.13, 7, Math.PI * 0.2, Math.PI * 1.9);
    ctx.strokeStyle = '#e8c35a';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Joulupukki istuu korissa
    const sx = w * 0.04;
    const bob = Math.sin(t * (happy ? 9 : 2.2)) * (happy ? 2 : 0.8);
    // Vartalo
    ctx.beginPath();
    ctx.ellipse(sx, -h * 0.06 + bob, w * 0.16, h * 0.2, 0, 0, Math.PI * 2);
    fillStroke(ctx, '#d42a32', INK, 2);
    line(ctx, sx - w * 0.15, -h * 0.02 + bob, sx + w * 0.15, -h * 0.02 + bob, '#1c2026', 5);
    box(ctx, sx - 5, -h * 0.06 + bob, 10, 8, 1.5, '#e8c35a', INK, 1);
    // Käsi: vilkuttaa onnellisena, muuten pitää ohjaksista kiinni
    const shx = sx + w * 0.12;
    const shy = -h * 0.16 + bob;
    const wave = Math.sin(t * 10) * 0.5;
    const hx = happy ? shx + 14 + Math.sin(t * 10) * 6 : shx + 20;
    const hy = happy ? shy - 30 - wave * 4 : shy + 14;
    line(ctx, shx, shy, hx, hy, INK, 10);
    line(ctx, shx, shy, hx, hy, '#d42a32', 7);
    circle(ctx, hx, hy, 5, '#ffffff', INK, 1.4);
    if (!happy) line(ctx, hx, hy, w * 0.5, -h * 0.05, '#7a5a34', 1.6);
    // Pää, parta ja tonttulakki
    const hyH = -h * 0.36 + bob;
    circle(ctx, sx, hyH, 13, '#f0bf95', INK, 1.8);
    ctx.beginPath();
    ctx.moveTo(sx - 13, hyH + 1);
    ctx.quadraticCurveTo(sx - 12, hyH + 26, sx, hyH + 28);
    ctx.quadraticCurveTo(sx + 12, hyH + 26, sx + 13, hyH + 1);
    ctx.quadraticCurveTo(sx, hyH + 10, sx - 13, hyH + 1);
    fillStroke(ctx, '#ffffff', INK, 1.6);
    circle(ctx, sx + 2, hyH + 2, 3, '#ff8a80', null);
    circle(ctx, sx - 4, hyH - 3, 1.6, INK, null);
    circle(ctx, sx + 6, hyH - 3, 1.6, INK, null);
    if (happy) {
      ctx.beginPath();
      ctx.ellipse(sx + 1, hyH + 10, 4, 3, 0, 0, Math.PI);
      fillStroke(ctx, '#7a1f1f', INK, 1.2);
    }
    poly(ctx, [sx - 14, hyH - 6, sx + 14, hyH - 6, sx - 2 - Math.sin(t * 3) * 3, hyH - 30, sx - 20, hyH - 20]);
    fillStroke(ctx, '#d42a32', INK, 1.8);
    box(ctx, sx - 15, hyH - 9, 30, 7, 3, '#ffffff', INK, 1.4);
    circle(ctx, sx - 20, hyH - 20, 4.5, '#ffffff', INK, 1.3);
  },
  villapaita(ctx, w, h) {
    drawSweater(ctx, w, h);
  },
  eurolava(ctx, w, h) {
    const y = pallet(ctx, w, h);
    const top = -h / 2;
    const bw = (w - 8) / 3;
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 3; i++) {
        const bh = (y - top) / 2;
        box(ctx, -w / 2 + 4 + i * bw, top + r * bh, bw - 1, bh - 1, 2, vgrad(ctx, top + r * bh, top + (r + 1) * bh, ['#e3c391', '#c99f62']), '#6e5027', 1.5);
        line(ctx, -w / 2 + 4 + i * bw + bw / 2, top + r * bh + 2, -w / 2 + 4 + i * bw + bw / 2, top + (r + 1) * bh - 3, 'rgba(110,80,39,0.5)', 1.5);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(-w / 2 + 3, top, w - 6, y - top);
    straps(ctx, [-w * 0.24, w * 0.24], top, y + 2, '#111');
  },
  tiilet(ctx, w, h) {
    const y = pallet(ctx, w, h);
    const top = -h / 2;
    const rows = 6;
    const rh = (y - top) / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? 9 : 0;
      for (let x = -w / 2 + 3 - off; x < w / 2 - 4; x += 18) {
        const x0 = Math.max(x, -w / 2 + 3);
        const x1 = Math.min(x + 17, w / 2 - 3);
        if (x1 - x0 < 3) continue;
        box(ctx, x0, top + r * rh, x1 - x0, rh - 1, 1, hash(r * 31 + x) > 0.5 ? '#b5482f' : '#c45a3b', '#6e2415', 1);
      }
    }
    straps(ctx, [-w * 0.26, w * 0.26], top, y + 2, '#e9e9e9');
  },
  sahatavara(ctx, w, h) {
    const top = -h / 2;
    const y = skids(ctx, w, h, 3, 7);
    const rows = 4;
    const rh = (y - top) / rows;
    for (let r = 0; r < rows; r++) {
      box(ctx, -w / 2, top + r * rh, w, rh - 1, 1.5, vgrad(ctx, top + r * rh, top + (r + 1) * rh, ['#f0cf8c', '#dcae63']), '#8a6327', 1.3);
      for (let i = 0; i < 5; i++) {
        const gx = -w / 2 + 12 + hash(r * 9 + i) * (w - 24);
        line(ctx, gx, top + r * rh + rh * 0.45, gx + 16, top + r * rh + rh * 0.45, 'rgba(138,99,39,0.45)', 1);
      }
    }
    straps(ctx, [-w * 0.3, w * 0.3], top - 1, y, '#111');
    box(ctx, -w * 0.1, top + rh * 0.5 - 6, 34, 12, 2, '#ffffff', '#8a6327', 1);
    text(ctx, 'C24', -w * 0.1 + 17, top + rh * 0.5 + 0.5, 9, '#8a2b1d', 'center', 900);
  },
  kattotiilet(ctx, w, h) {
    const y = pallet(ctx, w, h);
    const top = -h / 2;
    const rows = 5;
    const rh = (y - top) / rows;
    for (let r = 0; r < rows; r++) {
      const yy = top + r * rh;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 3, yy + rh - 1);
      for (let x = -w / 2 + 3; x < w / 2 - 3; x += 11) {
        ctx.quadraticCurveTo(x + 5.5, yy - 3, Math.min(x + 11, w / 2 - 3), yy + rh - 1);
      }
      ctx.closePath();
      fillStroke(ctx, r % 2 ? '#b3472c' : '#c9573a', '#5e1f11', 1.2);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(-w / 2 + 3, top + 2, w - 6, y - top - 2);
    straps(ctx, [0], top + 2, y + 2, '#ffd21f');
  },
  sementti(ctx, w, h) {
    const y = pallet(ctx, w, h);
    const top = -h / 2;
    const rows = 4;
    const rh = (y - top) / rows;
    for (let r = 0; r < rows; r++) {
      const n = 2;
      const off = r % 2 ? 10 : 0;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 3 + i * ((w - 6) / n) + (i ? off : 0);
        const ww = (w - 6) / n - (i ? off : -off) - 1;
        box(ctx, x, top + r * rh, ww, rh - 0.5, 5, vgrad(ctx, top + r * rh, top + (r + 1) * rh, ['#d8d3c6', '#aaa497']), '#5d584d', 1.3);
        box(ctx, x + ww * 0.3, top + r * rh + rh * 0.3, ww * 0.4, rh * 0.36, 1, '#c1392b', null);
      }
    }
  },
  harkot(ctx, w, h) {
    const y = pallet(ctx, w, h);
    const top = -h / 2;
    const rows = 4;
    const cols = 3;
    const rh = (y - top) / rows;
    const cw = (w - 6) / cols;
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const x = -w / 2 + 3 + i * cw;
      box(ctx, x, top + r * rh, cw - 1, rh - 1, 1.5, vgrad(ctx, top + r * rh, top + (r + 1) * rh, ['#cfd3d6', '#a3a9ae']), '#565c62', 1.3);
      box(ctx, x + cw * 0.14, top + r * rh + rh * 0.28, cw * 0.28, rh * 0.42, 2, '#7b8187', null);
      box(ctx, x + cw * 0.56, top + r * rh + rh * 0.28, cw * 0.28, rh * 0.42, 2, '#7b8187', null);
    }
  },
  kipsilevyt(ctx, w, h) {
    const top = -h / 2;
    const y = skids(ctx, w, h, 4, 7);
    const n = 7;
    const rh = (y - top) / n;
    for (let i = 0; i < n; i++) {
      box(ctx, -w / 2, top + i * rh, w, rh - 0.4, 0.5, i % 2 ? '#f4f2ec' : '#e7e4dc', '#8d897f', 1);
    }
    box(ctx, -w / 2, top, 9, y - top, 1, '#2f7fd6', '#1b4c85', 1);
    box(ctx, w / 2 - 9, top, 9, y - top, 1, '#2f7fd6', '#1b4c85', 1);
    text(ctx, 'KIPSI 13', 0, top + (y - top) / 2, 11, '#7d7a72', 'center', 800);
  },
  sauna(ctx, w, h) {
    const top = -h / 2;
    const y = skids(ctx, w, h, 2, 9);
    const roofH = h * 0.3;
    const wallTop = top + roofH;
    // Paneeliseinä
    box(ctx, -w / 2 + 6, wallTop, w - 12, y - wallTop, 2, vgrad(ctx, wallTop, y, ['#c98a4b', '#a86a31']), '#4f2e10', 2);
    for (let yy = wallTop + 10; yy < y - 2; yy += 10) line(ctx, -w / 2 + 7, yy, w / 2 - 7, yy, 'rgba(79,46,16,0.45)', 1.2);
    // Katto
    poly(ctx, [-w / 2, wallTop + 4, 0, top + 2, w / 2, wallTop + 4, w / 2 - 4, wallTop + 10, 0, top + 12, -w / 2 + 4, wallTop + 10]);
    fillStroke(ctx, '#2c3138', INK, 2);
    poly(ctx, [-w / 2 + 8, wallTop + 9, 0, top + 13, w / 2 - 8, wallTop + 9]);
    fillStroke(ctx, '#b87a3f', '#4f2e10', 1.5);
    // Ovi ja ikkuna
    box(ctx, -w * 0.3, wallTop + 22, w * 0.2, y - wallTop - 22, 2, '#7a4a20', '#3a2109', 2);
    box(ctx, -w * 0.27, wallTop + 30, w * 0.14, 24, 2, '#9fd4ee', '#3a2109', 1.5);
    circle(ctx, -w * 0.125, wallTop + 22 + (y - wallTop - 22) * 0.55, 2.5, '#e8c04a', null);
    box(ctx, w * 0.1, wallTop + 30, w * 0.24, 30, 2, vgrad(ctx, wallTop + 30, wallTop + 60, ['#ffe6a6', '#f3b65a']), '#3a2109', 2);
    line(ctx, w * 0.22, wallTop + 30, w * 0.22, wallTop + 60, '#3a2109', 1.5);
    // Piippu
    box(ctx, w * 0.26, top + 4, 11, roofH * 0.7, 1.5, '#8f99a3', INK, 1.5);
    box(ctx, w * 0.26 - 2, top + 1, 15, 5, 1.5, '#5a646e', INK, 1.5);
  },
  palju(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    const tw = w * 0.74;
    const x0 = -w / 2;
    // Tynnyri
    poly(ctx, [x0 + 4, top + 14, x0 + tw - 4, top + 14, x0 + tw - 10, y - 4, x0 + 10, y - 4]);
    fillStroke(ctx, vgrad(ctx, top, y, ['#c98a4b', '#9a5f2a']), '#4f2e10', 2);
    for (let i = 1; i < 9; i++) {
      const xx = x0 + 4 + (i * (tw - 8)) / 9;
      line(ctx, xx, top + 15, xx - (xx - (x0 + tw / 2)) * 0.07, y - 5, 'rgba(79,46,16,0.5)', 1.2);
    }
    box(ctx, x0 + 2, top + 26, tw - 4, 6, 2, '#8f99a3', INK, 1.3);
    box(ctx, x0 + 7, y - 24, tw - 14, 6, 2, '#8f99a3', INK, 1.3);
    // Vesi ja reuna
    box(ctx, x0, top + 8, tw, 9, 4, '#b87a3f', '#4f2e10', 2);
    box(ctx, x0 + 6, top + 10, tw - 12, 4, 2, '#6ec6ea', null);
    // Kamiina ja piippu
    box(ctx, x0 + tw + 2, top + 34, w - tw - 6, y - top - 38, 4, vgrad(ctx, top + 34, y, ['#4a525b', '#22272d']), INK, 2);
    box(ctx, x0 + tw + 8, top + 46, w - tw - 18, 12, 2, '#ff8a2b', INK, 1.3);
    box(ctx, x0 + tw + (w - tw) * 0.4, top, 9, 36, 2, '#8f99a3', INK, 1.5);
    box(ctx, x0 + 12, y - 4, 16, 4, 1, '#3a2109', null);
    box(ctx, x0 + tw - 28, y - 4, 16, 4, 1, '#3a2109', null);
  },
  vene(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    // Pukit
    for (const k of [-0.28, 0.28]) {
      poly(ctx, [k * w - 16, y, k * w - 8, y - 20, k * w + 8, y - 20, k * w + 16, y]);
      fillStroke(ctx, WOOD_D, '#5c3f1d', 1.5);
    }
    // Runko
    ctx.beginPath();
    ctx.moveTo(-w / 2, top + 6);
    ctx.lineTo(w / 2, top + 2);
    ctx.quadraticCurveTo(w / 2 - 20, y - 14, w * 0.2, y - 14);
    ctx.lineTo(-w * 0.34, y - 14);
    ctx.quadraticCurveTo(-w / 2 + 6, y - 18, -w / 2, top + 6);
    ctx.closePath();
    fillStroke(ctx, vgrad(ctx, top, y - 12, ['#f7f3e8', '#d9d2bf']), INK, 2);
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4 + i * 3, top + 8 + i * 8);
      ctx.quadraticCurveTo(0, top + 12 + i * 9, w / 2 - 8 - i * 5, top + 4 + i * 8);
      ctx.strokeStyle = 'rgba(23,32,42,0.3)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    // Partalauta ja punainen raita
    ctx.beginPath();
    ctx.moveTo(-w / 2, top + 6);
    ctx.lineTo(w / 2, top + 2);
    ctx.lineTo(w / 2 - 3, top + 9);
    ctx.lineTo(-w / 2 + 2, top + 13);
    ctx.closePath();
    fillStroke(ctx, '#b3472c', INK, 1.5);
    // Airo ja hankain
    line(ctx, -w * 0.3, top + 2, w * 0.24, top - 0, '#8a6327', 4);
    box(ctx, w * 0.22, top - 4, 30, 8, 3, '#d9a55b', '#5c3f1d', 1.3);
    circle(ctx, -w * 0.05, top + 6, 3, '#8f99a3', INK, 1.2);
  },
  huussi(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    box(ctx, -w / 2 + 5, top + 20, w - 10, y - top - 22, 2, vgrad(ctx, top, y, ['#b5402c', '#8f2c1c']), '#3d0f08', 2);
    for (let x = -w / 2 + 16; x < w / 2 - 8; x += 11) line(ctx, x, top + 22, x, y - 3, 'rgba(61,15,8,0.45)', 1.2);
    // Lapekatto
    poly(ctx, [-w / 2, top + 22, -w / 2 + 2, top + 12, w / 2, top, w / 2, top + 10]);
    fillStroke(ctx, '#2c3138', INK, 2);
    // Ovi ja sydän
    box(ctx, -w * 0.28, top + 34, w * 0.56, y - top - 40, 2, '#a4372a', '#3d0f08', 2);
    box(ctx, -w * 0.28, top + 34, w * 0.56, 5, 1, '#f3efe6', null);
    box(ctx, -w * 0.28, y - 11, w * 0.56, 5, 1, '#f3efe6', null);
    ctx.fillStyle = '#1a0d0a';
    ctx.beginPath();
    const hx = 0;
    const hy = top + 62;
    ctx.moveTo(hx, hy + 9);
    ctx.bezierCurveTo(hx - 14, hy - 2, hx - 6, hy - 11, hx, hy - 3);
    ctx.bezierCurveTo(hx + 6, hy - 11, hx + 14, hy - 2, hx, hy + 9);
    ctx.fill();
    circle(ctx, w * 0.2, top + 96, 2.5, '#e8c04a', null);
    box(ctx, -w / 2 + 2, y - 4, w - 4, 4, 1, '#55351a', null);
  },
  klapit(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    const r = 7;
    for (let row = 0; row * r * 1.72 < h - 22; row++) {
      for (let x = -w / 2 + 10 + (row % 2) * r; x < w / 2 - 8; x += r * 2) {
        const cy = y - 12 - row * r * 1.72;
        circle(ctx, x, cy, r - 0.5, hash(row * 7 + x) > 0.5 ? '#e8c58a' : '#d9ad6a', '#7a5524', 1.1);
        circle(ctx, x, cy, 2.2, null, 'rgba(122,85,36,0.6)', 1);
      }
    }
    // Häkki
    box(ctx, -w / 2 + 1, top + 1, w - 2, h - 5, 3, null, '#39424c', 3);
    for (let x = -w / 2 + 18; x < w / 2 - 8; x += 17) line(ctx, x, top + 2, x, y - 5, 'rgba(57,66,76,0.75)', 1.6);
    for (let yy = top + 22; yy < y - 8; yy += 22) line(ctx, -w / 2 + 2, yy, w / 2 - 2, yy, 'rgba(57,66,76,0.75)', 1.6);
    box(ctx, -w / 2 + 8, y - 5, 16, 5, 1, '#39424c', null);
    box(ctx, w / 2 - 24, y - 5, 16, 5, 1, '#39424c', null);
  },
  laituri(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    for (const k of [-0.3, 0.3]) {
      box(ctx, k * w - 34, top + 14, 68, y - top - 14, 9, vgrad(ctx, top + 14, y, ['#3d8fe0', '#1f5aa0']), '#0f2f57', 2);
      line(ctx, k * w - 26, top + 22, k * w + 26, top + 22, 'rgba(255,255,255,0.35)', 2.5);
    }
    box(ctx, -w / 2, top + 6, w, 9, 2, '#8a6327', '#4d3513', 1.5);
    for (let x = -w / 2; x < w / 2 - 2; x += 17) {
      box(ctx, x, top, Math.min(16, w / 2 - x), 8, 1.5, vgrad(ctx, top, top + 8, ['#e2b877', '#c4924c']), '#6b4a22', 1.2);
    }
    circle(ctx, -w / 2 + 10, top + 10, 4, '#8f99a3', INK, 1.3);
    circle(ctx, w / 2 - 10, top + 10, 4, '#8f99a3', INK, 1.3);
  },
  pihakeinu(ctx, w, h, t) {
    const top = -h / 2;
    const y = h / 2;
    // Katos
    poly(ctx, [-w / 2, top + 16, -w / 2 + 12, top, w / 2 - 12, top, w / 2, top + 16]);
    fillStroke(ctx, '#2f8f5b', INK, 2);
    for (let x = -w / 2 + 24; x < w / 2 - 12; x += 24) line(ctx, x, top + 1, x - 4, top + 15, '#f3efe6', 6);
    // A-runko
    for (const s of [-1, 1]) {
      line(ctx, s * (w / 2 - 22), top + 14, s * (w / 2 - 6), y - 2, INK, 8);
      line(ctx, s * (w / 2 - 22), top + 14, s * (w / 2 - 6), y - 2, '#f3efe6', 5);
      line(ctx, s * (w / 2 - 22), top + 14, s * (w / 2 - 40), y - 2, INK, 8);
      line(ctx, s * (w / 2 - 22), top + 14, s * (w / 2 - 40), y - 2, '#f3efe6', 5);
    }
    // Keinuva penkki
    const sw = Math.sin(t * 1.6) * 3;
    line(ctx, -w * 0.26, top + 15, -w * 0.26 + sw, y - 46, '#39424c', 2);
    line(ctx, w * 0.26, top + 15, w * 0.26 + sw, y - 46, '#39424c', 2);
    box(ctx, -w * 0.32 + sw, y - 74, w * 0.64, 30, 4, '#c98a4b', '#4f2e10', 2);
    for (let i = 1; i < 5; i++) line(ctx, -w * 0.32 + sw + i * (w * 0.64 / 5), y - 73, -w * 0.32 + sw + i * (w * 0.64 / 5), y - 45, 'rgba(79,46,16,0.5)', 1.2);
    box(ctx, -w * 0.34 + sw, y - 46, w * 0.68, 9, 3, '#b87a3f', '#4f2e10', 2);
  },
  ikkuna(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    // Kuljetuspukki
    box(ctx, -w / 2, y - 9, w, 9, 2, WOOD_D, '#5c3f1d', 1.5);
    line(ctx, -w / 2 + 6, y - 8, -w / 2 + 6, top + 4, WOOD_D, 6);
    line(ctx, w / 2 - 6, y - 8, w / 2 - 6, top + 4, WOOD_D, 6);
    // Karmi ja lasit
    box(ctx, -w / 2 + 11, top, w - 22, h - 10, 2, '#fbfaf6', '#5d6770', 2.5);
    const gx = -w / 2 + 19;
    const gw = (w - 38 - 6) / 2;
    for (let i = 0; i < 2; i++) {
      const x = gx + i * (gw + 6);
      box(ctx, x, top + 8, gw, h - 27, 1, vgrad(ctx, top, y, ['#d6f0ff', '#8cc5e8', '#5e9fc9']), '#5d6770', 1.5);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      poly(ctx, [x + 5, top + 12, x + gw * 0.45, top + 12, x + 5, top + 12 + gw * 0.9]);
      ctx.fill();
    }
    // Varoitustarra
    box(ctx, -15, y - 34, 30, 13, 2, '#ff3b30', null);
    text(ctx, 'LASIA', 0, y - 27, 9, '#ffffff', 'center', 900);
  },
  ivkone(ctx, w, h, t) {
    const top = -h / 2;
    const y = h / 2;
    box(ctx, -w / 2 + 6, y - 8, w - 12, 8, 2, '#39424c', INK, 1.5);
    box(ctx, -w / 2, top + 8, w, h - 16, 5, vgrad(ctx, top, y, ['#eef2f5', '#c2cad2', '#9aa5b0']), INK, 2);
    // Puhallinritilä
    const cx = -w * 0.2;
    const cy = top + 8 + (h - 16) / 2;
    const r = Math.min(h * 0.32, w * 0.2);
    circle(ctx, cx, cy, r, '#2a3038', INK, 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 5);
    for (let i = 0; i < 5; i++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(r * 0.45, 0, r * 0.42, r * 0.16, 0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#6f7a86';
      ctx.fill();
    }
    ctx.restore();
    circle(ctx, cx, cy, r, null, '#8f99a3', 2);
    circle(ctx, cx, cy, r * 0.55, null, 'rgba(143,153,163,0.7)', 1.5);
    line(ctx, cx - r, cy, cx + r, cy, 'rgba(143,153,163,0.7)', 1.5);
    line(ctx, cx, cy - r, cx, cy + r, 'rgba(143,153,163,0.7)', 1.5);
    // Säleikkö ja huoltoluukku
    for (let i = 0; i < 6; i++) line(ctx, w * 0.1, top + 20 + i * 7, w * 0.42, top + 20 + i * 7, '#6f7a86', 2.5);
    box(ctx, w * 0.1, y - 30, 26, 14, 2, '#2f7fd6', INK, 1.3);
    // Kanavaliitokset katolla
    box(ctx, w * 0.12, top, 30, 9, 2, '#aab4bf', INK, 1.5);
    box(ctx, -w * 0.36, top, 30, 9, 2, '#aab4bf', INK, 1.5);
  },
  betonielementti(ctx, w, h) {
    const top = -h / 2;
    box(ctx, -w / 2, top + 6, w, h - 6, 2, vgrad(ctx, top, h / 2, ['#c9cdd0', '#a8adb1']), '#4c5257', 2);
    for (let i = 0; i < 26; i++) {
      circle(ctx, -w / 2 + 8 + hash(i) * (w - 16), top + 12 + hash(i + 50) * (h - 22), 1 + hash(i + 9) * 1.4, 'rgba(76,82,87,0.35)', null);
    }
    // Ikkuna-aukko
    box(ctx, -w * 0.22, top + 26, w * 0.34, h * 0.42, 1, '#6a7480', '#4c5257', 2);
    box(ctx, -w * 0.22 + 4, top + 30, w * 0.34 - 8, h * 0.42 - 8, 1, '#3f4852', null);
    // Sauma ja nostolenkit
    line(ctx, w * 0.24, top + 8, w * 0.24, h / 2 - 2, 'rgba(76,82,87,0.6)', 1.5);
    for (const k of [-0.34, 0.34]) {
      ctx.beginPath();
      ctx.arc(k * w, top + 7, 6, Math.PI, 0);
      ctx.strokeStyle = '#2a3038';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    text(ctx, 'E-12', w * 0.36, h / 2 - 14, 11, '#c1392b', 'center', 900);
  },
  siirtovessa(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    box(ctx, -w / 2 + 2, y - 8, w - 4, 8, 2, '#1c3f66', INK, 1.5);
    box(ctx, -w / 2 + 4, top + 12, w - 8, h - 20, 4, vgrad(ctx, top, y, ['#4aa3f0', '#2a78c8']), '#123a66', 2);
    // Katto
    poly(ctx, [-w / 2, top + 14, -w / 2 + 8, top, w / 2 - 8, top, w / 2, top + 14]);
    fillStroke(ctx, '#f3f6f9', '#123a66', 2);
    // Ovi
    box(ctx, -w * 0.3, top + 24, w * 0.6, h - 40, 3, '#3a8fe0', '#123a66', 2);
    for (let i = 0; i < 4; i++) line(ctx, -w * 0.2, top + 34 + i * 5, w * 0.2, top + 34 + i * 5, '#123a66', 2);
    box(ctx, w * 0.12, top + 80, 8, 14, 2, '#f3f6f9', '#123a66', 1.2);
    circle(ctx, -w * 0.05, top + 68, 8, '#f3f6f9', '#123a66', 1.3);
    text(ctx, 'WC', -w * 0.05, top + 68.5, 8, '#123a66', 'center', 900);
    // Tuuletusputki
    box(ctx, w * 0.26, top - 0, 6, 16, 2, '#123a66', null);
  },
  porras(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    const n = 6;
    const sw = w / n;
    const sh = (h - 16) / n;
    const pts = [-w / 2, y];
    for (let i = 0; i < n; i++) {
      pts.push(-w / 2 + i * sw, y - 14 - i * sh, -w / 2 + i * sw, y - 14 - (i + 1) * sh, -w / 2 + (i + 1) * sw, y - 14 - (i + 1) * sh);
    }
    pts.push(w / 2, y);
    poly(ctx, pts);
    fillStroke(ctx, vgrad(ctx, top, y, ['#d2d6d9', '#a8adb1']), '#4c5257', 2);
    for (let i = 0; i < n; i++) line(ctx, -w / 2 + i * sw + 2, y - 14 - (i + 1) * sh + 2.5, -w / 2 + (i + 1) * sw - 1, y - 14 - (i + 1) * sh + 2.5, 'rgba(255,255,255,0.5)', 2);
    for (let i = 0; i < 14; i++) circle(ctx, -w / 2 + 10 + hash(i + 3) * (w - 20), y - 4 - hash(i + 70) * 12, 1.2, 'rgba(76,82,87,0.4)', null);
    // Kuljetustuki
    line(ctx, -w / 2 + 6, top + 2, -w / 2 + 6, y - 20, WOOD_D, 6);
    line(ctx, -w / 2 + 4, top + 4, w / 2 - 20, top + 4, WOOD_D, 5);
  },
  parvekelasit(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    // L-teline
    box(ctx, -w / 2, y - 10, w, 10, 2, '#39424c', INK, 1.5);
    line(ctx, -w / 2 + 8, y - 8, -w / 2 + 8, top + 2, '#39424c', 8);
    line(ctx, -w / 2 + 8, top + 6, -w / 2 + 40, y - 10, '#39424c', 4);
    // Lasilevyt nojallaan
    for (let i = 0; i < 5; i++) {
      const x0 = -w / 2 + 22 + i * 9;
      poly(ctx, [x0, top + 4 + i * 2, x0 + w * 0.62, top + 4 + i * 2, x0 + w * 0.62 + 10, y - 11, x0 + 10, y - 11]);
      fillStroke(ctx, 'rgba(158,214,242,0.55)', '#4f86a8', 1.5);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    poly(ctx, [-w / 2 + 70, top + 16, -w / 2 + 96, top + 16, -w / 2 + 84, y - 16, -w / 2 + 66, y - 16]);
    ctx.fill();
    straps(ctx, [w * 0.12], top + 8, y - 8, '#ff9d0a');
    box(ctx, w * 0.2, top + 30, 34, 14, 2, '#ff3b30', null);
    text(ctx, 'LASIA', w * 0.2 + 17, top + 37.5, 9, '#fff', 'center', 900);
  },
  palkki(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    const fl = h * 0.24;
    const col = vgrad(ctx, top, y, ['#c2553a', '#8f3320']);
    box(ctx, -w / 2 + 4, top + fl - 1, w - 8, h - fl * 2 + 2, 0, '#7d2a19', '#3d120a', 1.5);
    box(ctx, -w / 2, top, w, fl, 1.5, col, '#3d120a', 2);
    box(ctx, -w / 2, y - fl, w, fl, 1.5, col, '#3d120a', 2);
    line(ctx, -w / 2 + 3, top + 2.5, w / 2 - 3, top + 2.5, 'rgba(255,255,255,0.35)', 1.5);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) circle(ctx, s * (w / 2 - 14 - i * 12), 0, 2.4, '#2a0d07', null);
    text(ctx, 'HEB 300', 0, 0.5, Math.min(11, h * 0.34), 'rgba(255,255,255,0.75)', 'center', 800);
  },
  moottori(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    box(ctx, -w / 2 + 4, y - 10, w - 8, 10, 2, '#39424c', INK, 1.5);
    box(ctx, -w * 0.36, y - 18, w * 0.62, 9, 2, '#1f4f8f', INK, 1.5);
    // Runko rivoituksineen
    box(ctx, -w * 0.4, top + 14, w * 0.7, h - 32, 14, vgrad(ctx, top, y, ['#4f9be8', '#2565b5', '#173f77']), '#0c2547', 2.5);
    for (let x = -w * 0.34; x < w * 0.26; x += 8) line(ctx, x, top + 18, x, y - 22, 'rgba(12,37,71,0.55)', 2.5);
    line(ctx, -w * 0.36, top + 22, w * 0.26, top + 22, 'rgba(255,255,255,0.35)', 3);
    // Tuuletinkoppa ja akseli
    box(ctx, -w / 2, top + 18, w * 0.14, h - 40, 6, '#2a3038', INK, 2);
    box(ctx, w * 0.3, top + 24, w * 0.1, h - 52, 3, '#aab4bf', INK, 2);
    box(ctx, w * 0.4, -5, w * 0.1 - 1, 12, 2, '#dfe6ec', INK, 1.5);
    // Kytkentäkotelo ja nostosilmukka
    box(ctx, -w * 0.12, top + 2, w * 0.24, 16, 3, '#39424c', INK, 2);
    ctx.beginPath();
    ctx.arc(w * 0.2, top + 13, 6, Math.PI, 0);
    ctx.strokeStyle = '#1c2026';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    box(ctx, -w * 0.06, 0, 30, 14, 2, '#e9edf0', INK, 1);
    text(ctx, '250 kW', -w * 0.06 + 15, 7.5, 8, '#17202a', 'center', 900);
  },
  vesisailio(ctx, w, h, t) {
    const top = -h / 2;
    const y = pallet(ctx, w, h, 14);
    box(ctx, -w / 2 + 5, top + 8, w - 10, y - top - 8, 8, 'rgba(240,246,250,0.92)', '#8f99a3', 2);
    // Vesi
    ctx.save();
    rr(ctx, -w / 2 + 7, top + 10, w - 14, y - top - 12, 6);
    ctx.clip();
    const wl = top + 30 + Math.sin(t * 2) * 1.5;
    ctx.fillStyle = 'rgba(86,170,226,0.75)';
    ctx.beginPath();
    ctx.moveTo(-w / 2, wl);
    for (let x = -w / 2; x <= w / 2; x += 10) ctx.lineTo(x, wl + Math.sin(x * 0.12 + t * 3) * 2);
    ctx.lineTo(w / 2, y);
    ctx.lineTo(-w / 2, y);
    ctx.fill();
    ctx.restore();
    // Häkki
    for (let x = -w / 2 + 5; x <= w / 2 - 5; x += (w - 10) / 5) line(ctx, x, top + 8, x, y, '#6f7a86', 2.5);
    for (let yy = top + 26; yy < y; yy += 22) line(ctx, -w / 2 + 5, yy, w / 2 - 5, yy, '#6f7a86', 2.5);
    box(ctx, -12, top, 24, 10, 3, '#2a3038', INK, 1.5);
    circle(ctx, w / 2 - 20, y - 12, 6, '#c1392b', INK, 1.3);
  },
  kompressori(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    box(ctx, -w / 2 + 6, y - 9, w - 12, 9, 2, '#39424c', INK, 1.5);
    // Painesäiliö
    box(ctx, -w / 2, y - 48, w, 40, 20, vgrad(ctx, y - 48, y - 8, ['#ffd84a', '#f0a81e', '#b97a0c']), '#5a3a04', 2.5);
    line(ctx, -w / 2 + 20, y - 40, w / 2 - 20, y - 40, 'rgba(255,255,255,0.5)', 3);
    line(ctx, -w * 0.2, y - 47, -w * 0.2, y - 9, 'rgba(90,58,4,0.5)', 2);
    line(ctx, w * 0.2, y - 47, w * 0.2, y - 9, 'rgba(90,58,4,0.5)', 2);
    // Koneikko
    box(ctx, -w * 0.38, top + 6, w * 0.44, h - 56, 5, vgrad(ctx, top, y - 48, ['#4a525b', '#22272d']), INK, 2);
    for (let i = 0; i < 5; i++) line(ctx, -w * 0.33, top + 14 + i * 6, -w * 0.02, top + 14 + i * 6, '#6f7a86', 2.5);
    box(ctx, w * 0.1, top + 14, w * 0.3, h - 64, 4, '#f0a81e', '#5a3a04', 2);
    circle(ctx, w * 0.19, top + 30, 8, '#f6f8fa', INK, 1.5);
    line(ctx, w * 0.19, top + 30, w * 0.19 + 5, top + 26, '#c1392b', 1.8);
    circle(ctx, w * 0.32, top + 30, 8, '#f6f8fa', INK, 1.5);
    line(ctx, w * 0.32, top + 30, w * 0.32 - 3, top + 25, '#c1392b', 1.8);
    box(ctx, -w * 0.06, top, 9, 12, 2, '#8f99a3', INK, 1.3);
  },
  kaapelikela(ctx, w, h) {
    const y = h / 2;
    const r = Math.min(w, h) / 2 - 5;
    const cy = y - 8 - r;
    // Kiilat
    poly(ctx, [-r - 4, y, -r * 0.5, y, -r * 0.62, y - 16]);
    fillStroke(ctx, WOOD_D, '#5c3f1d', 1.5);
    poly(ctx, [r + 4, y, r * 0.5, y, r * 0.62, y - 16]);
    fillStroke(ctx, WOOD_D, '#5c3f1d', 1.5);
    box(ctx, -w / 2, y - 5, w, 5, 1, WOOD_D, '#5c3f1d', 1.3);
    // Laippa
    circle(ctx, 0, cy, r, vgrad(ctx, cy - r, cy + r, ['#e6bd7c', '#b98643']), '#5c3f1d', 2.5);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      line(ctx, Math.cos(a) * r * 0.32, cy + Math.sin(a) * r * 0.32, Math.cos(a) * r * 0.97, cy + Math.sin(a) * r * 0.97, 'rgba(92,63,29,0.55)', 1.3);
    }
    circle(ctx, 0, cy, r * 0.72, null, '#1c2026', 7);
    circle(ctx, 0, cy, r * 0.72, null, '#ff8a2b', 3);
    circle(ctx, 0, cy, r * 0.3, '#8a6327', '#5c3f1d', 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      circle(ctx, Math.cos(a) * r * 0.2, cy + Math.sin(a) * r * 0.2, 2, '#39424c', null);
    }
    circle(ctx, 0, cy, r * 0.08, '#1c2026', null);
  },
  muuntaja(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    box(ctx, -w / 2 + 6, y - 9, w - 12, 9, 2, '#39424c', INK, 1.5);
    // Jäähdytysrivat
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        box(ctx, s * (w / 2 - 4 - i * 6) - 2.5, top + 44, 5, h - 60, 1.5, '#7d8894', '#39424c', 1);
      }
    }
    // Säiliö
    box(ctx, -w * 0.3, top + 36, w * 0.6, h - 46, 5, vgrad(ctx, top, y, ['#aab4bf', '#77828e', '#566270']), INK, 2.5);
    box(ctx, -w * 0.3, top + 36, w * 0.6, 8, 3, '#566270', INK, 1.5);
    // Läpiviennit (eristimet)
    for (const k of [-0.18, 0, 0.18]) {
      for (let i = 0; i < 4; i++) box(ctx, k * w - 6 + i * 0.6, top + 30 - i * 7, 12 - i * 1.2, 6, 3, '#9a4a2b', '#4a1c0c', 1.1);
      box(ctx, k * w - 1.5, top, 3, 9, 1, '#dfe6ec', INK, 1);
    }
    // Paisuntasäiliö ja kyltti
    box(ctx, -w / 2, top + 14, w * 0.2, 16, 8, '#8f99a3', INK, 1.5);
    poly(ctx, [-12, top + 66, 12, top + 66, 0, top + 46]);
    fillStroke(ctx, '#f5c518', INK, 1.5);
    line(ctx, 2, top + 52, -3, top + 58, INK, 1.8);
    line(ctx, -3, top + 58, 3, top + 58, INK, 1.8);
    line(ctx, 3, top + 58, -1, top + 64, INK, 1.8);
    text(ctx, '20 kV', 0, top + 84, 11, '#f6f8fa', 'center', 900);
  },
  ivkanava(ctx, w, h) {
    const top = -h / 2;
    const y = skids(ctx, w, h, 3, 8);
    const g = vgrad(ctx, top, y, ['#f7fafc', '#c5ced6', '#8794a1', '#b9c3cc']);
    box(ctx, -w / 2 + 6, top, w - 12, y - top, 3, g, '#4c5661', 2);
    for (let x = -w / 2 + 16; x < w / 2 - 10; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, top + 1);
      ctx.quadraticCurveTo(x + 9, (top + y) / 2, x, y - 1);
      ctx.strokeStyle = 'rgba(76,86,97,0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    // Päät: ovaalit aukot
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * (w / 2 - 7), (top + y) / 2, 7, (y - top) / 2, 0, 0, Math.PI * 2);
      fillStroke(ctx, s < 0 ? '#3a434d' : '#a9b4bf', '#4c5661', 2);
    }
    box(ctx, -w * 0.16, top - 0, 10, y - top, 1, '#9aa5b0', '#4c5661', 1.2);
    box(ctx, w * 0.16, top - 0, 10, y - top, 1, '#9aa5b0', '#4c5661', 1.2);
  },
  teline(ctx, w, h) {
    const top = -h / 2;
    const y = skids(ctx, w, h, 3, 7);
    const rows = 5;
    const rh = (y - top) / rows;
    for (let r = 0; r < rows; r++) {
      const yy = top + r * rh + rh / 2;
      line(ctx, -w / 2 + 3, yy, w / 2 - 3, yy, '#39424c', rh - 1);
      line(ctx, -w / 2 + 3, yy, w / 2 - 3, yy, r % 2 ? '#f0b41e' : '#c5ced6', rh - 3.5);
      line(ctx, -w / 2 + 6, yy - rh * 0.2, w / 2 - 6, yy - rh * 0.2, 'rgba(255,255,255,0.45)', 1.4);
      for (let x = -w / 2 + 30; x < w / 2 - 10; x += 46) circle(ctx, x + r * 5, yy, rh * 0.42, '#6f7a86', '#39424c', 1.2);
    }
    straps(ctx, [-w * 0.3, w * 0.3], top, y, '#c1392b');
  },
  harjateras(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    const n = 5;
    const rh = (h - 2) / n;
    for (let r = 0; r < n; r++) {
      const yy = top + 1 + r * rh + rh / 2;
      line(ctx, -w / 2 + 2 + (r % 2) * 5, yy, w / 2 - 2 - ((r + 1) % 2) * 6, yy, '#3a1d12', rh);
      line(ctx, -w / 2 + 3 + (r % 2) * 5, yy, w / 2 - 3 - ((r + 1) % 2) * 6, yy, r % 2 ? '#9a5234' : '#b3643f', rh - 2);
      ctx.strokeStyle = 'rgba(58,29,18,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -w / 2 + 8; x < w / 2 - 6; x += 7) {
        ctx.moveTo(x, yy - rh / 2 + 1);
        ctx.lineTo(x + 2.5, yy + rh / 2 - 1);
      }
      ctx.stroke();
    }
    for (const k of [-0.34, 0, 0.34]) box(ctx, k * w - 3, top - 1, 6, y - top + 1, 1.5, '#aab4bf', '#39424c', 1.2);
  },
  tyomaakoppi(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    box(ctx, -w / 2 + 8, y - 7, 26, 7, 1, '#39424c', null);
    box(ctx, w / 2 - 34, y - 7, 26, 7, 1, '#39424c', null);
    box(ctx, -w / 2, top, w, h - 6, 3, vgrad(ctx, top, y, ['#eef2f5', '#cfd6dc']), '#39424c', 2.5);
    for (let x = -w / 2 + 9; x < w / 2 - 4; x += 9) line(ctx, x, top + 9, x, y - 12, 'rgba(57,66,76,0.22)', 1.5);
    box(ctx, -w / 2, top, w, 9, 2, '#1f66b8', '#39424c', 2);
    box(ctx, -w / 2, y - 14, w, 8, 1, '#1f66b8', '#39424c', 2);
    // Ovi ja ikkuna
    box(ctx, -w * 0.4, top + 20, w * 0.2, h - 36, 2, '#dfe6ec', '#39424c', 2);
    box(ctx, -w * 0.37, top + 28, w * 0.14, 24, 2, '#8cc5e8', '#39424c', 1.5);
    box(ctx, -w * 0.06, top + 26, w * 0.4, 40, 2, vgrad(ctx, top + 26, top + 66, ['#d6f0ff', '#7db6d9']), '#39424c', 2);
    line(ctx, w * 0.14, top + 26, w * 0.14, top + 66, '#39424c', 1.8);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(-w * 0.04, top + 50, w * 0.16, 14);
    text(ctx, 'TYÖMAATOIMISTO', w * 0.14, y - 30, 12, '#1f66b8', 'center', 900);
  },
  putki(ctx, w, h) {
    const top = -h / 2;
    const y = skids(ctx, w, h, 3, 8);
    const cy = (top + y) / 2;
    const r = (y - top) / 2;
    // Virtausputken päät
    line(ctx, -w / 2 + 2, cy, w / 2 - 2, cy, '#39424c', r * 0.9);
    line(ctx, -w / 2 + 3, cy, w / 2 - 3, cy, '#aab4bf', r * 0.9 - 3);
    // Eriste ja suojakuori
    box(ctx, -w / 2 + 22, top + 3, w - 44, y - top - 6, 3, '#f2c744', '#7a5f10', 1.5);
    box(ctx, -w / 2 + 30, top, w - 60, y - top, 4, vgrad(ctx, top, y, ['#4a525b', '#1c2026', '#0d0f12', '#2c333a']), '#000', 2);
    line(ctx, -w / 2 + 36, top + 6, w / 2 - 36, top + 6, 'rgba(255,255,255,0.28)', 2.5);
    text(ctx, 'KAUKOLÄMPÖ DN300', 0, cy + 1, Math.min(13, r * 0.9), '#f2c744', 'center', 900);
  },
  aggregaatti(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    // Runkokehikko
    box(ctx, -w / 2, top + 4, w, h - 4, 6, null, '#1c2026', 5);
    box(ctx, -w / 2 + 7, y - 30, w - 14, 22, 3, '#22272d', INK, 1.5);
    box(ctx, -w / 2 + 9, top + 12, w * 0.5, h - 46, 4, vgrad(ctx, top, y, ['#39b56a', '#1d7f43']), '#0b3a1d', 2);
    for (let i = 0; i < 5; i++) line(ctx, -w / 2 + 16, top + 22 + i * 6, -w / 2 + w * 0.4, top + 22 + i * 6, 'rgba(11,58,29,0.6)', 2.5);
    // Ohjauspaneeli
    box(ctx, w * 0.06, top + 12, w * 0.38, h - 46, 3, '#dfe6ec', INK, 2);
    circle(ctx, w * 0.16, top + 28, 7, '#1c2026', INK, 1);
    box(ctx, w * 0.26, top + 22, 16, 12, 2, '#ffce3a', INK, 1.2);
    circle(ctx, w * 0.14, top + 48, 4, '#c1392b', INK, 1);
    circle(ctx, w * 0.24, top + 48, 4, '#39b56a', INK, 1);
    box(ctx, -w * 0.3, top - 2, 9, 12, 2, '#8f99a3', INK, 1.3);
    box(ctx, -w / 2, top + 4, w, h - 4, 6, null, '#f0a81e', 2);
  },
  kaivonrengas(ctx, w, h) {
    const top = -h / 2;
    const rh = (h - 2) / 2;
    for (let i = 0; i < 2; i++) {
      const yy = top + 1 + i * rh;
      box(ctx, -w / 2 + (i ? 0 : 3), yy, w - (i ? 0 : 6), rh - 1, 4, hgrad(ctx, -w / 2, w / 2, ['#a8adb1', '#dfe2e4', '#c3c7ca', '#8f9599']), '#4c5257', 2);
      ctx.beginPath();
      ctx.ellipse(0, yy + 5, w / 2 - (i ? 6 : 9), 4.5, 0, 0, Math.PI * 2);
      fillStroke(ctx, '#5d646a', '#4c5257', 1.3);
      for (let k = 0; k < 8; k++) circle(ctx, -w / 2 + 12 + hash(k + i * 20) * (w - 24), yy + 14 + hash(k + 40 + i) * (rh - 20), 1.3, 'rgba(76,82,87,0.4)', null);
    }
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * w * 0.3, top + 3, 5, Math.PI, 0);
      ctx.strokeStyle = '#2a3038';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  },
  lehma(ctx, w, h, t) {
    const top = -h / 2;
    const y = h / 2;
    box(ctx, -w / 2 + 8, y - 12, w - 16, 12, 3, vgrad(ctx, y - 12, y, ['#7d8894', '#566270']), INK, 2);
    // Jalat
    for (const k of [-0.3, -0.18, 0.12, 0.24]) {
      box(ctx, k * w - 9, y - 78, 18, 68, 5, '#fbfaf6', INK, 2.5);
      box(ctx, k * w - 10, y - 22, 20, 11, 3, '#2a2420', INK, 2);
    }
    // Utareet
    ctx.beginPath();
    ctx.ellipse(-w * 0.02, y - 76, 20, 13, 0, 0, Math.PI);
    fillStroke(ctx, '#ffb3c0', INK, 2);
    // Vartalo
    box(ctx, -w * 0.4, top + 46, w * 0.68, h * 0.42, 38, vgrad(ctx, top + 40, y - 70, ['#ffffff', '#e9e6df']), INK, 3);
    ctx.save();
    rr(ctx, -w * 0.4, top + 46, w * 0.68, h * 0.42, 38);
    ctx.clip();
    ctx.fillStyle = '#23201d';
    for (const [sx, sy, sr] of [[-0.3, 0.02, 30], [-0.1, -0.12, 24], [0.08, 0.06, 34], [-0.2, 0.16, 18]] as const) {
      ctx.beginPath();
      ctx.ellipse(sx * w, sy * h, sr, sr * 0.72, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Häntä
    ctx.beginPath();
    ctx.moveTo(-w * 0.39, top + 64);
    ctx.quadraticCurveTo(-w * 0.5, top + 90 + Math.sin(t * 2) * 6, -w * 0.46, top + 126);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.stroke();
    circle(ctx, -w * 0.46, top + 128, 6, '#23201d', null);
    // Pää
    box(ctx, w * 0.2, top + 16, w * 0.24, h * 0.34, 22, '#ffffff', INK, 3);
    box(ctx, w * 0.24, top + 16 + h * 0.2, w * 0.24, h * 0.16, 16, '#ffb3c0', INK, 2.5);
    circle(ctx, w * 0.32, top + 16 + h * 0.28, 3.5, '#8a4a55', null);
    circle(ctx, w * 0.41, top + 16 + h * 0.28, 3.5, '#8a4a55', null);
    circle(ctx, w * 0.3, top + 44, 5, '#17202a', null);
    circle(ctx, w * 0.31, top + 42.5, 1.6, '#fff', null);
    // Sarvet ja korvat
    for (const s of [0.22, 0.4]) {
      ctx.beginPath();
      ctx.moveTo(s * w, top + 20);
      ctx.quadraticCurveTo(s * w + (s < 0.3 ? -12 : 12), top + 4, s * w + (s < 0.3 ? -4 : 4), top + 1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#efe3c2';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(w * 0.19, top + 34, 13, 7, -0.5, 0, Math.PI * 2);
    fillStroke(ctx, '#23201d', INK, 2);
    // Kello
    box(ctx, w * 0.25, top + 16 + h * 0.36, 16, 15, 3, '#f5c518', INK, 2);
  },
  joulukuusi(ctx, w, h, t) {
    const top = -h / 2;
    const y = h / 2;
    // Jalusta
    box(ctx, -w * 0.3, y - 14, w * 0.6, 14, 3, '#b3272c', INK, 2);
    box(ctx, -11, y - 46, 22, 34, 2, '#7a4a20', INK, 2);
    // Oksakerrokset
    const tiers = 6;
    const th = (h - 60) / tiers;
    for (let i = tiers - 1; i >= 0; i--) {
      const ty = top + 22 + i * th;
      const half = (w / 2 - 4) * (0.28 + 0.72 * ((i + 1) / tiers));
      ctx.beginPath();
      ctx.moveTo(0, ty - th * 0.5);
      ctx.quadraticCurveTo(half * 0.5, ty + th * 0.5, half, ty + th * 1.02);
      ctx.quadraticCurveTo(half * 0.4, ty + th * 0.86, 0, ty + th * 0.98);
      ctx.quadraticCurveTo(-half * 0.4, ty + th * 0.86, -half, ty + th * 1.02);
      ctx.quadraticCurveTo(-half * 0.5, ty + th * 0.5, 0, ty - th * 0.5);
      fillStroke(ctx, vgrad(ctx, ty - th * 0.5, ty + th, ['#2fa35c', '#156b37']), '#0a3a1c', 2.5);
      // Valot ja pallot
      for (let k = 0; k < 4 + i; k++) {
        const u = (k + 0.5) / (4 + i);
        const bx = (u * 2 - 1) * half * 0.82;
        const by = ty + th * (0.7 + 0.12 * Math.sin(u * 9));
        const on = 0.5 + 0.5 * Math.sin(t * 4 + k * 1.9 + i);
        const col = ['#ff4b4b', '#ffd21f', '#4bb6ff', '#ff9d0a'][(k + i) % 4];
        circle(ctx, bx, by, 4.5, col, 'rgba(0,0,0,0.4)', 1);
        if (on > 0.6) circle(ctx, bx - 1.2, by - 1.2, 1.5, '#fff', null);
      }
    }
    // Tähti
    ctx.save();
    ctx.translate(0, top + 13);
    ctx.rotate(Math.sin(t * 2) * 0.08);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 6 : 14;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    fillStroke(ctx, '#ffd21f', '#7a5f10', 2);
    ctx.restore();
  },
  huvivene(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    // Kuljetuspukki
    for (const k of [-0.26, 0.2]) {
      poly(ctx, [k * w - 22, y, k * w - 12, y - 30, k * w + 12, y - 30, k * w + 22, y]);
      fillStroke(ctx, '#39424c', INK, 2);
    }
    box(ctx, -w * 0.36, y - 6, w * 0.68, 6, 2, '#39424c', INK, 1.5);
    // Runko
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 6, top + 62);
    ctx.lineTo(w / 2, top + 50);
    ctx.quadraticCurveTo(w / 2 - 30, y - 22, w * 0.24, y - 22);
    ctx.lineTo(-w * 0.4, y - 22);
    ctx.quadraticCurveTo(-w / 2 + 8, y - 26, -w / 2 + 6, top + 62);
    ctx.closePath();
    fillStroke(ctx, vgrad(ctx, top + 50, y - 20, ['#ffffff', '#e3e9ee', '#b9c4ce']), INK, 3);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#1f66b8';
    ctx.fillRect(-w / 2, top + 76, w, 9);
    ctx.fillStyle = '#b3272c';
    ctx.fillRect(-w / 2, y - 34, w, 14);
    ctx.restore();
    // Kansirakenne
    poly(ctx, [-w * 0.28, top + 60, -w * 0.2, top + 24, w * 0.16, top + 24, w * 0.3, top + 56]);
    fillStroke(ctx, '#f6f8fa', INK, 2.5);
    poly(ctx, [-w * 0.2, top + 52, -w * 0.15, top + 30, w * 0.13, top + 30, w * 0.24, top + 52]);
    fillStroke(ctx, vgrad(ctx, top + 30, top + 52, ['#35506b', '#17283a']), INK, 2);
    line(ctx, -w * 0.03, top + 30, -w * 0.03, top + 52, '#f6f8fa', 3);
    poly(ctx, [-w * 0.16, top + 24, -w * 0.12, top + 6, w * 0.06, top + 6, w * 0.1, top + 24]);
    fillStroke(ctx, '#f6f8fa', INK, 2);
    line(ctx, -w * 0.02, top + 6, -w * 0.02, top - 0, INK, 2.5);
    // Kaide
    ctx.strokeStyle = '#8f99a3';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.3, top + 54);
    ctx.lineTo(w * 0.47, top + 40);
    ctx.lineTo(w * 0.49, top + 50);
    ctx.stroke();
    text(ctx, 'M/S KYLLÄ SE KELLUU', -w * 0.08, top + 68, 11, '#17283a', 'center', 900);
  },
  ankka(ctx, w, h, t) {
    const top = -h / 2;
    const y = h / 2;
    const bob = Math.sin(t * 2.4) * 1.5;
    box(ctx, -w * 0.36, y - 10, w * 0.72, 10, 3, '#566270', INK, 2);
    // Vartalo
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, y - 70);
    ctx.quadraticCurveTo(-w / 2 - 2, top + 70, -w * 0.3, top + 96);
    ctx.quadraticCurveTo(-w * 0.1, top + 104, w * 0.02, top + 92);
    ctx.quadraticCurveTo(w * 0.44, top + 110, w / 2 - 6, y - 60);
    ctx.quadraticCurveTo(w * 0.34, y - 8, 0, y - 9);
    ctx.quadraticCurveTo(-w * 0.4, y - 8, -w / 2 + 4, y - 70);
    ctx.closePath();
    fillStroke(ctx, vgrad(ctx, top + 60, y, ['#ffe04a', '#ffc41f', '#e89f0c']), '#7a4d05', 3);
    // Siipi
    ctx.beginPath();
    ctx.ellipse(-w * 0.08, y - 62, w * 0.2, 26, -0.2, 0, Math.PI * 2);
    fillStroke(ctx, '#ffcf30', '#7a4d05', 2.5);
    // Pää
    circle(ctx, w * 0.16, top + 62 + bob, w * 0.25, vgrad(ctx, top, top + 124, ['#ffe86a', '#ffc41f']), '#7a4d05', 3);
    // Nokka
    ctx.beginPath();
    ctx.ellipse(w * 0.4, top + 74 + bob, w * 0.13, 13, 0, 0, Math.PI * 2);
    fillStroke(ctx, '#ff7a1a', '#7a2d05', 2.5);
    line(ctx, w * 0.29, top + 75 + bob, w * 0.52, top + 75 + bob, '#7a2d05', 2);
    // Silmä ja kiilto
    circle(ctx, w * 0.22, top + 50 + bob, 9, '#17202a', null);
    circle(ctx, w * 0.235, top + 47 + bob, 3.2, '#fff', null);
    ctx.beginPath();
    ctx.ellipse(w * 0.08, top + 30 + bob, 16, 7, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
  },
  kahvikuppi(ctx, w, h, t) {
    const top = -h / 2;
    const y = h / 2;
    // Tassi
    ctx.beginPath();
    ctx.ellipse(0, y - 10, w / 2 - 2, 10, 0, 0, Math.PI * 2);
    fillStroke(ctx, vgrad(ctx, y - 20, y, ['#ffffff', '#cfd6dc']), INK, 2.5);
    // Kahva
    ctx.beginPath();
    ctx.ellipse(w * 0.36, top + h * 0.5, w * 0.12, h * 0.2, 0, 0, Math.PI * 2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 17;
    ctx.stroke();
    ctx.strokeStyle = '#f6f8fa';
    ctx.lineWidth = 11;
    ctx.stroke();
    // Kuppi
    poly(ctx, [-w * 0.38, top + 30, w * 0.38, top + 30, w * 0.28, y - 14, -w * 0.28, y - 14]);
    fillStroke(ctx, hgrad(ctx, -w * 0.38, w * 0.38, ['#dfe6ec', '#ffffff', '#f6f8fa', '#c5ced6']), INK, 3);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#1f66b8';
    ctx.fillRect(-w / 2, top + 62, w, 16);
    ctx.fillRect(-w / 2, top + 86, w, 6);
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(0, top + 30, w * 0.38, 12, 0, 0, Math.PI * 2);
    fillStroke(ctx, '#f6f8fa', INK, 2.5);
    ctx.beginPath();
    ctx.ellipse(0, top + 31, w * 0.33, 8.5, 0, 0, Math.PI * 2);
    fillStroke(ctx, '#4a2a14', '#2a1508', 1.5);
    // Höyry
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const k of [-0.14, 0.02, 0.16]) {
      ctx.beginPath();
      ctx.moveTo(k * w, top + 22);
      ctx.bezierCurveTo(k * w - 8, top + 12, k * w + 8 + Math.sin(t * 2 + k * 9) * 4, top + 8, k * w + Math.sin(t * 1.6 + k * 5) * 4, top);
      ctx.stroke();
    }
  },
  tonttu(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    box(ctx, -w * 0.42, y - 12, w * 0.84, 12, 3, '#566270', INK, 2);
    // Saappaat
    box(ctx, -w * 0.36, y - 34, w * 0.32, 24, 9, '#2a2420', INK, 2.5);
    box(ctx, w * 0.04, y - 34, w * 0.32, 24, 9, '#2a2420', INK, 2.5);
    // Vartalo
    box(ctx, -w * 0.38, top + h * 0.48, w * 0.76, h * 0.42, 34, vgrad(ctx, top + h * 0.48, y - 30, ['#3a78c9', '#234f8f']), INK, 3);
    box(ctx, -w * 0.38, top + h * 0.72, w * 0.76, 14, 3, '#2a2420', INK, 2);
    box(ctx, -11, top + h * 0.72 - 2, 22, 18, 3, '#f5c518', INK, 2);
    // Parta
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, top + h * 0.42);
    ctx.quadraticCurveTo(-w * 0.3, top + h * 0.7, 0, top + h * 0.76);
    ctx.quadraticCurveTo(w * 0.3, top + h * 0.7, w * 0.34, top + h * 0.42);
    ctx.closePath();
    fillStroke(ctx, vgrad(ctx, top + h * 0.42, top + h * 0.76, ['#ffffff', '#d9dee3']), INK, 3);
    // Nenä ja posket
    circle(ctx, 0, top + h * 0.44, 15, '#f0a58a', INK, 2.5);
    circle(ctx, -w * 0.2, top + h * 0.43, 9, '#f6b9a0', null);
    circle(ctx, w * 0.2, top + h * 0.43, 9, '#f6b9a0', null);
    // Hattu
    ctx.beginPath();
    ctx.moveTo(-w * 0.42, top + h * 0.42);
    ctx.quadraticCurveTo(-w * 0.16, top + h * 0.2, w * 0.06, top + 2);
    ctx.quadraticCurveTo(w * 0.2, top + h * 0.22, w * 0.42, top + h * 0.42);
    ctx.quadraticCurveTo(0, top + h * 0.36, -w * 0.42, top + h * 0.42);
    ctx.closePath();
    fillStroke(ctx, vgrad(ctx, top, top + h * 0.42, ['#e2483a', '#a9261c']), INK, 3);
    circle(ctx, w * 0.06, top + 7, 7, '#ffffff', INK, 2);
  },
  hirvi(ctx, w, h) {
    const top = -h / 2;
    const y = h / 2;
    const bronze = vgrad(ctx, top, y, ['#c98f4f', '#8a5a2a', '#5e3b18']);
    box(ctx, -w / 2 + 6, y - 16, w - 12, 16, 3, vgrad(ctx, y - 16, y, ['#8f99a3', '#566270']), INK, 2.5);
    text(ctx, 'HIRVI', 0, y - 7.5, 10, '#e9edf0', 'center', 900);
    // Jalat
    for (const k of [-0.3, -0.2, 0.1, 0.2]) {
      poly(ctx, [k * w - 8, y - 110, k * w + 8, y - 110, k * w + 6, y - 16, k * w - 6, y - 16]);
      fillStroke(ctx, bronze, '#2e1a08', 2.5);
    }
    // Vartalo ja säkä
    ctx.beginPath();
    ctx.moveTo(-w * 0.4, y - 150);
    ctx.quadraticCurveTo(-w * 0.2, y - 176, w * 0.1, y - 186);
    ctx.quadraticCurveTo(w * 0.3, y - 176, w * 0.3, y - 130);
    ctx.quadraticCurveTo(w * 0.1, y - 92, -w * 0.3, y - 98);
    ctx.quadraticCurveTo(-w * 0.44, y - 110, -w * 0.4, y - 150);
    ctx.closePath();
    fillStroke(ctx, bronze, '#2e1a08', 3);
    // Kaula ja pää
    poly(ctx, [w * 0.14, y - 180, w * 0.32, y - 214, w * 0.44, y - 196, w * 0.3, y - 140]);
    fillStroke(ctx, bronze, '#2e1a08', 3);
    box(ctx, w * 0.26, y - 222, w * 0.24, 34, 14, bronze, '#2e1a08', 3);
    box(ctx, w * 0.36, y - 204, w * 0.14, 30, 12, bronze, '#2e1a08', 3);
    circle(ctx, w * 0.36, y - 208, 3.5, '#1c1208', null);
    line(ctx, w * 0.33, y - 176, w * 0.31, y - 158, '#2e1a08', 6);
    // Sarvet
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.3, y - 220);
      ctx.quadraticCurveTo(w * 0.3 + s * 18, y - 236, w * 0.3 + s * 44, top + 4);
      ctx.lineTo(w * 0.3 + s * 30, top + 12);
      ctx.lineTo(w * 0.3 + s * 34, top + 1);
      ctx.lineTo(w * 0.3 + s * 20, top + 13);
      ctx.lineTo(w * 0.3 + s * 20, top + 2);
      ctx.quadraticCurveTo(w * 0.3 + s * 8, y - 228, w * 0.3, y - 220);
      ctx.closePath();
      fillStroke(ctx, '#d9a865', '#2e1a08', 2.5);
    }
  },
  grillikioski(ctx, w, h, t) {
    const top = -h / 2;
    const y = h / 2;
    box(ctx, -w / 2 + 12, y - 8, 30, 8, 1, '#39424c', null);
    box(ctx, w / 2 - 42, y - 8, 30, 8, 1, '#39424c', null);
    box(ctx, -w / 2 + 6, top + 44, w - 12, h - 52, 3, vgrad(ctx, top + 44, y, ['#f6f8fa', '#d3dae0']), INK, 2.5);
    // Luukku ja tiski
    box(ctx, -w * 0.36, top + 66, w * 0.56, 54, 2, vgrad(ctx, top + 66, top + 120, ['#30404f', '#17202a']), INK, 2);
    box(ctx, -w * 0.4, top + 118, w * 0.64, 9, 2, '#aab4bf', INK, 2);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(-w * 0.32, top + 72, w * 0.2, 20);
    // Ovi
    box(ctx, w * 0.26, top + 62, w * 0.18, h - 72, 2, '#c1392b', INK, 2);
    // Markiisi
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + (i * w) / n;
      poly(ctx, [x0, top + 30, x0 + w / n, top + 30, x0 + w / n, top + 54, x0 + w / (2 * n), top + 60 + Math.sin(t * 3 + i) * 1.2, x0, top + 54]);
      fillStroke(ctx, i % 2 ? '#f6f8fa' : '#d63a2f', INK, 1.5);
    }
    // Kyltti ja makkara
    box(ctx, -w * 0.34, top, w * 0.68, 30, 6, '#ffce3a', INK, 2.5);
    text(ctx, 'GRILLI', -w * 0.06, top + 16, 20, '#b3272c', 'center', 900);
    ctx.save();
    ctx.translate(w * 0.22, top + 15);
    ctx.rotate(-0.25);
    box(ctx, -17, -6, 34, 12, 6, '#b5532d', '#5a220c', 2);
    line(ctx, -9, -3, 9, -3, 'rgba(255,255,255,0.4)', 2);
    ctx.restore();
  },
};

function cracks(ctx: Ctx, w: number, h: number, k: number, seed: number): void {
  ctx.strokeStyle = `rgba(20,20,20,${0.35 + 0.4 * k})`;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  const n = 2 + Math.round(k * 4);
  for (let i = 0; i < n; i++) {
    let x = (hash(seed + i) - 0.5) * w * 0.8;
    let y = (hash(seed + i + 20) - 0.5) * h * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += (hash(seed + i * 7 + j) - 0.5) * w * 0.22;
      y += (hash(seed + i * 11 + j) - 0.5) * h * 0.22;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

/** Piirtää kuorman keskitettynä nykyiseen koordinaatistoon. `hp` 0–100 näyttää vauriot. */
export function drawCargo(ctx: Ctx, def: CargoDef, t: number, hp = 100): void {
  const p = P[def.id];
  ctx.save();
  ctx.lineJoin = 'round';
  if (p) {
    p(ctx, def.w, def.h, t);
  } else {
    box(ctx, -def.w / 2, -def.h / 2, def.w, def.h, 4, shade('#8f99a3', 0), INK, 2);
    text(ctx, def.name, 0, 0, 12, '#17202a');
  }
  if (hp < 70) cracks(ctx, def.w, def.h, 1 - hp / 70, def.w * 3 + def.h);
  ctx.restore();
}

export const hasArt = (id: string): boolean => id in P;

/** Kuorman pääväri sirpaleita varten. */
export function debrisColors(def: CargoDef): string[] {
  switch (def.material) {
    case 'wood': return ['#d9a55b', '#a8743a', '#f0cf8c', '#7a4a20'];
    case 'metal': return ['#8f99a3', '#566270', '#c5ced6', '#39424c'];
    case 'concrete': return ['#c9cdd0', '#a8adb1', '#8f9599', '#b5482f'];
    case 'glass': return ['#d6f0ff', '#8cc5e8', '#ffffff', '#5e9fc9'];
    case 'plastic': return ['#ffc41f', '#4aa3f0', '#f6f8fa', '#e2483a'];
    case 'soft': return ['#d8d3c6', '#aaa497', '#f4f2ec', '#c1392b'];
  }
}
