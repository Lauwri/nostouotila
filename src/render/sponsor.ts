import { INK, box, line, text, type Ctx } from './draw';

/**
 * Taustamainos (GreenCrate.fi), sopimuksen ajan. Näkyy vain työmaiden
 * aitabannereissa, ei koneissa eikä työmaakyltissä: Nostopalvelu Uotila
 * pysyy pääosassa. Poisto sopimuksen päätyttyä: aseta SPONSOR = null.
 */
export const SPONSOR: { name: string; tagline: string } | null = {
  name: 'GreenCrate.fi',
  tagline: 'It could be your logo.',
};

/** Pieni vihreä laatikko -ikoni (kulmat ylhäällä vasemmalla). */
function crateIcon(ctx: Ctx, x: number, y: number, s: number): void {
  box(ctx, x, y, s, s, 2, '#3f8f4a', INK, 1.5);
  line(ctx, x + 2, y + 2, x + s - 2, y + s - 2, '#2a6334', 2);
  line(ctx, x + s - 2, y + 2, x + 2, y + s - 2, '#2a6334', 2);
  box(ctx, x + 1, y + s * 0.42, s - 2, s * 0.16, 0, '#5cae63', null);
}

/** Aitabanneri GreenCrate.fi-mainoksella. Hillityt värit, jotta pysyy taustalla. */
export function drawSponsorBanner(ctx: Ctx, x: number, y: number, w: number): void {
  if (!SPONSOR) return;
  ctx.save();
  ctx.globalAlpha = 0.82;
  box(ctx, x, y, w, 34, 3, '#e9eee6', INK, 2);
  box(ctx, x + 3, y + 3, w - 6, 28, 2, null, '#7fae7f', 1.2);
  crateIcon(ctx, x + 10, y + 8, 18);
  const tx = x + 36 + (w - 44) / 2;
  text(ctx, SPONSOR.name, tx, y + 13, 14, '#2f7a3a', 'center', 900);
  text(ctx, SPONSOR.tagline, tx, y + 26, 9.5, '#5d6a5f', 'center', 700);
  ctx.restore();
}
