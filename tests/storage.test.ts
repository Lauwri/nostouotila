import { describe, expect, it } from 'vitest';
import { Store, type StorageLike } from '../src/game/storage';

class MemStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
}

describe('paikalliset ennätykset', () => {
  it('alkaa tyhjästä', () => {
    const s = new Store(new MemStorage());
    expect(s.records).toEqual({ bestScore: 0, bestStreak: 0, bestMachine: -1, rounds: 0 });
    expect(s.settings.muted).toBe(false);
  });

  it('tallentaa parhaan tuloksen, pisimmän putken ja korkeimman koneen', () => {
    const mem = new MemStorage();
    const s = new Store(mem);
    const a = s.submit({ score: 1200, bestStreak: 4, machineIndex: 2 });
    expect(a).toEqual({ newBestScore: true, newBestStreak: true, newBestMachine: true, previousBest: 0 });
    const b = s.submit({ score: 800, bestStreak: 6, machineIndex: 1 });
    expect(b).toEqual({ newBestScore: false, newBestStreak: true, newBestMachine: false, previousBest: 1200 });
    expect(s.records).toEqual({ bestScore: 1200, bestStreak: 6, bestMachine: 2, rounds: 2 });
    // uusi istunto lukee samat tiedot
    const again = new Store(mem);
    expect(again.records).toEqual({ bestScore: 1200, bestStreak: 6, bestMachine: 2, rounds: 2 });
  });

  it('nollatulos ei ole ennätys', () => {
    const s = new Store(new MemStorage());
    expect(s.submit({ score: 0, bestStreak: 0, machineIndex: 0 }).newBestScore).toBe(false);
  });

  it('mykistys säilyy istunnosta toiseen', () => {
    const mem = new MemStorage();
    new Store(mem).setMuted(true);
    expect(new Store(mem).settings.muted).toBe(true);
    new Store(mem).setMuted(false);
    expect(new Store(mem).settings.muted).toBe(false);
  });

  it('sietää puuttuvan, rikkinäisen ja heittävän tallennustilan', () => {
    const none = new Store(null);
    expect(none.submit({ score: 500, bestStreak: 2, machineIndex: 1 }).newBestScore).toBe(true);
    expect(none.records.bestScore).toBe(500);

    const broken = new MemStorage();
    broken.setItem('nostouotila.peli.v1', '{ei json');
    expect(new Store(broken).records.bestScore).toBe(0);

    const junk = new MemStorage();
    junk.setItem('nostouotila.peli.v1', JSON.stringify({ records: { bestScore: 'paljon', bestMachine: 99, bestStreak: -4 }, settings: { muted: 'joo' } }));
    const j = new Store(junk);
    expect(j.records).toEqual({ bestScore: 0, bestStreak: 0, bestMachine: 5, rounds: 0 });
    expect(j.settings.muted).toBe(false);

    const throwing: StorageLike = {
      getItem: () => { throw new Error('estetty'); },
      setItem: () => { throw new Error('täynnä'); },
    };
    const t = new Store(throwing);
    expect(() => t.setMuted(true)).not.toThrow();
    expect(() => t.submit({ score: 100, bestStreak: 1, machineIndex: 0 })).not.toThrow();
    expect(t.records.bestScore).toBe(100);
    expect(t.settings.muted).toBe(true);
  });
});
