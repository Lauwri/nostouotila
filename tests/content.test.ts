import { describe, expect, it } from 'vitest';
import { CARGO, breakSpeed, cargoById, safeSpeed } from '../src/game/cargo';
import { ALL_EVENTS, Humor, LINES, SPEAKER_NAMES, TOTAL_LINES } from '../src/game/dialogue';
import { ENV_COUNT, SCENARIO_TITLES } from '../src/game/jobs';
import { MACHINES } from '../src/game/machines';
import { hasArt } from '../src/render/cargoArt';
import { ENVS } from '../src/render/env';
import { EVALUATIONS } from '../src/ui/evaluations';

describe('kuormat', () => {
  it('vähintään 30 erilaista kuormaa, kaikilla yksilöllinen tunnus ja nimi', () => {
    expect(CARGO.length).toBeGreaterThanOrEqual(30);
    expect(new Set(CARGO.map((c) => c.id)).size).toBe(CARGO.length);
    expect(new Set(CARGO.map((c) => c.name)).size).toBe(CARGO.length);
  });

  it('jokaisella koneella on omia kuormia ja arvot ovat järkeviä', () => {
    for (let tier = 1; tier <= MACHINES.length; tier++) {
      expect(CARGO.filter((c) => c.tier === tier).length, `taso ${tier}`).toBeGreaterThanOrEqual(4);
    }
    for (const c of CARGO) {
      expect(c.w).toBeGreaterThan(20);
      expect(c.h).toBeGreaterThan(20);
      expect(c.mass).toBeGreaterThan(0);
      expect(c.fragility).toBeGreaterThanOrEqual(0);
      expect(c.fragility).toBeLessThanOrEqual(1);
      expect(breakSpeed(c)).toBeGreaterThan(safeSpeed(c));
      expect(safeSpeed(c)).toBeGreaterThan(100);
      expect(cargoById(c.id)).toBe(c);
    }
  });

  it('jokaiselle kuormalle on piirretty oma kuvitus', () => {
    for (const c of CARGO) expect(hasArt(c.id), c.id).toBe(true);
  });
});

describe('ympäristöt ja skenaariot', () => {
  it('kuusi ympäristöä, yksi jokaiselle koneelle', () => {
    expect(ENV_COUNT).toBeGreaterThanOrEqual(6);
    expect(ENVS.length).toBe(ENV_COUNT);
    expect(new Set(ENVS.map((e) => e.name)).size).toBe(ENVS.length);
  });

  it('skenaarioiden nimet toimeksiannon mukaan', () => {
    expect(SCENARIO_TITLES).toEqual([
      'Viiden minuutin homma', 'Sauna väärinpäin', 'Perjantai 14:55', 'Pink Power', 'Halvin tarjous', 'Chrome King',
    ]);
  });
});

describe('repliikit', () => {
  it('vähintään 80 suomenkielistä repliikkiä ilman kaksoiskappaleita', () => {
    expect(TOTAL_LINES).toBeGreaterThanOrEqual(80);
    const all = ALL_EVENTS.flatMap((e) => LINES[e].map((l) => l.text));
    expect(new Set(all).size).toBe(all.length);
    for (const e of ALL_EVENTS) {
      expect(LINES[e].length, e).toBeGreaterThan(0);
      for (const l of LINES[e]) {
        expect(l.text.trim().length).toBeGreaterThan(3);
        expect(SPEAKER_NAMES[l.who]).toBeTruthy();
      }
    }
  });

  it('sisältää iskulauseen', () => {
    const all = ALL_EVENTS.flatMap((e) => LINES[e].map((l) => l.text));
    expect(all).toContain('Ei se paina kuin pari tonnia.');
  });

  it('sama tapahtuma ei toistu jäähdytysajan sisällä', () => {
    const h = new Humor(() => 0.3);
    expect(h.say('overload', 10)).not.toBeNull();
    expect(h.say('overload', 15)).toBeNull();
    expect(h.say('overload', 23.9)).toBeNull();
    expect(h.say('overload', 24.1)).not.toBeNull();
  });

  it('kaksi repliikkiä ei tule päällekkäin, ellei jälkimmäinen ole tärkeämpi', () => {
    const h = new Humor(() => 0.3);
    expect(h.say('good', 10)).not.toBeNull();
    expect(h.say('perfect', 10.5)).toBeNull();
    expect(h.say('gameOver', 10.6)?.priority).toBeGreaterThan(1);
  });

  it('repliikit eivät toistu peräkkäin', () => {
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const h = new Humor(rand);
    const seen: string[] = [];
    for (let t = 0; t < 400; t += 4) {
      const l = h.say('good', t);
      if (l) seen.push(l.text);
    }
    expect(seen.length).toBeGreaterThan(50);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    // koko valikoima tulee käyttöön ennen toistoja
    const first = seen.slice(0, LINES.good.length);
    expect(new Set(first).size).toBe(first.length);
  });

  it('reset nollaa jäähdytykset uutta kierrosta varten', () => {
    const h = new Humor(() => 0.3);
    expect(h.say('timeLow', 100)).not.toBeNull();
    expect(h.say('timeLow', 105)).toBeNull();
    h.reset();
    expect(h.say('timeLow', 1)).not.toBeNull();
  });
});

describe('tulosruudun arviot', () => {
  it('sisältää toimeksiannon esimerkkilauseet', () => {
    expect(EVALUATIONS.excellent).toContain('Kyllähän susta vielä kuski tehdään.');
    expect(EVALUATIONS.average).toContain('Ei voittoa paljon tullut, mutta tulipahan tehtyä.');
    expect(EVALUATIONS.poor).toContain('Ehkä kannattaa soittaa ammattilaiselle.');
  });
});
