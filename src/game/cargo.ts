/**
 * Kuormatyypit. Mitat ovat pelimaailman yksiköitä ja massat kuvitteellisia
 * "pelikiloja" – eivät oikeita painoja.
 */
export type Material = 'wood' | 'metal' | 'concrete' | 'glass' | 'plastic' | 'soft';

export interface CargoDef {
  id: string;
  name: string;
  /** Konetaso (1–6), jolla kuorma tulee ensimmäisen kerran vastaan. */
  tier: number;
  w: number;
  h: number;
  mass: number;
  /** 0 = kestää mitä vain, 1 = hajoaa katseesta. */
  fragility: number;
  /** Tuulen tarttumapinta suhteessa massaan, 0–1. */
  windage: number;
  material: Material;
  /** Vaikeuskerroin pisteytykseen, 0–1. */
  difficulty: number;
  /** Tasapäällinen kuorma, jonka päälle voi pinota samanlaisen. */
  stackable?: boolean;
  /** Erikoisrepliikin avain. */
  quip?: string;
}

const c = (
  id: string, name: string, tier: number, w: number, h: number, mass: number,
  fragility: number, windage: number, material: Material, difficulty: number,
  extra: Partial<CargoDef> = {},
): CargoDef => ({ id, name, tier, w, h, mass, fragility, windage, material, difficulty, ...extra });

export const CARGO: readonly CargoDef[] = [
  // Taso 1 – omakotityömaa
  c('eurolava', 'EUR-lava', 1, 100, 56, 400, 0.25, 0.25, 'wood', 0.0, { stackable: true }),
  c('tiilet', 'Tiilipaketti', 1, 92, 72, 1200, 0.4, 0.15, 'concrete', 0.15, { stackable: true }),
  c('sahatavara', 'Sahatavaranippu', 1, 180, 48, 700, 0.15, 0.3, 'wood', 0.15, { stackable: true }),
  c('kattotiilet', 'Kattotiililava', 1, 94, 76, 900, 0.55, 0.2, 'concrete', 0.25),
  c('sementti', 'Sementtisäkit', 1, 100, 66, 1000, 0.2, 0.15, 'soft', 0.1, { stackable: true }),
  c('harkot', 'Harkkolava', 1, 104, 84, 1300, 0.35, 0.15, 'concrete', 0.2, { stackable: true }),
  c('kipsilevyt', 'Kipsilevynippu', 1, 170, 36, 800, 0.6, 0.3, 'soft', 0.3, { stackable: true }),
  // Taso 2 – kesämökki
  c('sauna', 'Valmissauna', 2, 176, 144, 1800, 0.35, 0.6, 'wood', 0.45, { quip: 'sauna' }),
  c('palju', 'Kylpytynnyri', 2, 150, 96, 600, 0.4, 0.45, 'wood', 0.3),
  c('vene', 'Soutuvene', 2, 230, 64, 400, 0.45, 0.5, 'wood', 0.35, { quip: 'vene' }),
  c('huussi', 'Huussi', 2, 84, 156, 500, 0.4, 0.55, 'wood', 0.4),
  c('klapit', 'Klapihäkki', 2, 104, 100, 900, 0.2, 0.3, 'wood', 0.15, { stackable: true }),
  c('laituri', 'Laiturielementti', 2, 220, 40, 700, 0.2, 0.3, 'wood', 0.25, { stackable: true }),
  c('pihakeinu', 'Pihakeinu', 2, 170, 150, 300, 0.5, 0.6, 'wood', 0.4),
  // Taso 3 – kerrostalotyömaa
  c('ikkuna', 'Ikkunaelementti', 3, 124, 136, 300, 0.95, 0.7, 'glass', 0.6),
  c('ivkone', 'IV-kone', 3, 150, 92, 900, 0.5, 0.45, 'metal', 0.4, { quip: 'iv' }),
  c('betonielementti', 'Betonielementti', 3, 210, 124, 2300, 0.3, 0.4, 'concrete', 0.5),
  c('siirtovessa', 'Siirtovessa', 3, 80, 152, 300, 0.45, 0.7, 'plastic', 0.45, { quip: 'vessa' }),
  c('porras', 'Porraselementti', 3, 160, 116, 2200, 0.3, 0.2, 'concrete', 0.4),
  c('parvekelasit', 'Parvekelasit', 3, 150, 100, 500, 0.9, 0.6, 'glass', 0.6),
  // Taso 4 – tehdas
  c('palkki', 'Teräspalkki', 4, 280, 34, 1900, 0.05, 0.1, 'metal', 0.45, { stackable: true }),
  c('moottori', 'Teollisuusmoottori', 4, 136, 104, 3200, 0.3, 0.1, 'metal', 0.45),
  c('vesisailio', 'Vesisäiliö', 4, 116, 124, 1500, 0.45, 0.4, 'plastic', 0.4),
  c('kompressori', 'Kompressori', 4, 150, 104, 2400, 0.4, 0.2, 'metal', 0.4),
  c('kaapelikela', 'Kaapelikela', 4, 130, 130, 2000, 0.2, 0.3, 'wood', 0.4),
  c('muuntaja', 'Muuntaja', 4, 144, 136, 4200, 0.45, 0.2, 'metal', 0.55),
  c('ivkanava', 'IV-kanava', 4, 260, 70, 500, 0.4, 0.8, 'metal', 0.55),
  // Taso 5 – talvityömaa
  c('teline', 'Telinenippu', 5, 230, 60, 1100, 0.15, 0.3, 'metal', 0.5, { stackable: true }),
  c('harjateras', 'Harjateräsnippu', 5, 300, 28, 2000, 0.05, 0.1, 'metal', 0.55, { stackable: true }),
  c('tyomaakoppi', 'Työmaakoppi', 5, 220, 136, 2800, 0.35, 0.6, 'metal', 0.6),
  c('putki', 'Kaukolämpöputki', 5, 310, 46, 1300, 0.25, 0.35, 'plastic', 0.6),
  c('aggregaatti', 'Aggregaatti', 5, 136, 96, 1800, 0.4, 0.2, 'metal', 0.45),
  c('kaivonrengas', 'Kaivonrengas', 5, 124, 84, 1700, 0.5, 0.15, 'concrete', 0.5, { stackable: true }),
  // Taso 6 – Chrome King
  c('lehma', 'Jättilehmä', 6, 270, 196, 3000, 0.5, 0.6, 'plastic', 0.8, { quip: 'lehma' }),
  c('joulukuusi', 'Jättijoulukuusi', 6, 190, 320, 2200, 0.45, 0.55, 'wood', 0.95, { quip: 'kuusi' }),
  c('huvivene', 'Huvivene', 6, 330, 130, 5200, 0.45, 0.6, 'plastic', 0.85, { quip: 'vene' }),
  c('ankka', 'Jättikumiankka', 6, 230, 220, 1500, 0.3, 0.8, 'plastic', 0.85, { quip: 'ankka' }),
  c('kahvikuppi', 'Jättikahvikuppi', 6, 210, 176, 3600, 0.7, 0.5, 'concrete', 0.9, { quip: 'kuppi' }),
  c('tonttu', 'Jättitonttu', 6, 160, 290, 2600, 0.55, 0.5, 'concrete', 0.95, { quip: 'tonttu' }),
  c('hirvi', 'Hirvipatsas', 6, 270, 250, 4200, 0.45, 0.5, 'metal', 0.9, { quip: 'hirvi' }),
  c('grillikioski', 'Grillikioski', 6, 230, 180, 3400, 0.4, 0.6, 'metal', 0.8, { quip: 'kioski' }),
];

/** Bonuskentän erikoiskuorma: ei kuulu tavallisten nostojen arvontaan. */
export const SWEATER: CargoDef = c('villapaita', 'Villapaita', 0, 96, 64, 60, 0, 0.35, 'soft', 0.2);
/** Joulupukki reessään lahjasäkin kanssa (joulupukkikenttä). */
export const SANTA: CargoDef = c('joulupukki', 'Joulupukki reessä', 0, 150, 100, 700, 0.3, 0.5, 'wood', 0.35);

const BY_ID = new Map([...CARGO, SWEATER, SANTA].map((d) => [d.id, d]));
export function cargoById(id: string): CargoDef {
  const d = BY_ID.get(id);
  if (!d) throw new Error(`Tuntematon kuorma: ${id}`);
  return d;
}

/** Törmäysnopeus (yks./s), jonka alle kuorma ei vaurioidu. */
export const safeSpeed = (d: CargoDef): number => 430 - 340 * d.fragility;
/** Törmäysnopeus, jolla ehjä kuorma hajoaa kerrasta. */
export const breakSpeed = (d: CargoDef): number => safeSpeed(d) + 260 - 170 * d.fragility;
