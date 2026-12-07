/** Henkilökohtaiset ennätykset ja asetukset. Kestää puuttuvan tai rikkinäisen localStoragen. */
export interface Records {
  bestScore: number;
  bestStreak: number;
  bestMachine: number;
  rounds: number;
}
export interface Settings {
  muted: boolean;
}
export interface SubmitResult {
  newBestScore: boolean;
  newBestStreak: boolean;
  newBestMachine: boolean;
  previousBest: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY = 'nostouotila.peli.v1';
const EMPTY: Records = { bestScore: 0, bestStreak: 0, bestMachine: -1, rounds: 0 };

const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export class Store {
  private storage: StorageLike | null;
  private mem: { records: Records; settings: Settings };

  constructor(storage?: StorageLike | null) {
    this.storage = storage === undefined ? Store.detect() : storage;
    this.mem = this.read();
  }

  private static detect(): StorageLike | null {
    try {
      const ls = (globalThis as { localStorage?: StorageLike }).localStorage;
      if (!ls) return null;
      const probe = '__nu_probe__';
      ls.setItem(probe, '1');
      (ls as Storage).removeItem?.(probe);
      return ls;
    } catch {
      return null;
    }
  }

  private read(): { records: Records; settings: Settings } {
    const fallback = { records: { ...EMPTY }, settings: { muted: false } };
    if (!this.storage) return fallback;
    try {
      const raw = this.storage.getItem(KEY);
      if (!raw) return fallback;
      const p = JSON.parse(raw) as { records?: Partial<Records>; settings?: Partial<Settings> };
      return {
        records: {
          bestScore: Math.max(0, num(p.records?.bestScore, 0)),
          bestStreak: Math.max(0, num(p.records?.bestStreak, 0)),
          bestMachine: Math.min(5, Math.max(-1, num(p.records?.bestMachine, -1))),
          rounds: Math.max(0, num(p.records?.rounds, 0)),
        },
        settings: { muted: p.settings?.muted === true },
      };
    } catch {
      return fallback;
    }
  }

  private write(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(KEY, JSON.stringify(this.mem));
    } catch {
      /* tallennus ei onnistu (yksityinen selaus, täysi levy) – jatketaan muistissa */
    }
  }

  get records(): Records {
    return { ...this.mem.records };
  }
  get settings(): Settings {
    return { ...this.mem.settings };
  }

  setMuted(muted: boolean): void {
    this.mem.settings.muted = muted;
    this.write();
  }

  /** Tallentaa kierroksen tuloksen. Palauttaa tiedon siitä, mitkä ennätykset paranivat. */
  submit(result: { score: number; bestStreak: number; machineIndex: number }): SubmitResult {
    const r = this.mem.records;
    const previousBest = r.bestScore;
    const out = {
      newBestScore: result.score > r.bestScore && result.score > 0,
      newBestStreak: result.bestStreak > r.bestStreak,
      newBestMachine: result.machineIndex > r.bestMachine,
      previousBest,
    };
    r.bestScore = Math.max(r.bestScore, result.score);
    r.bestStreak = Math.max(r.bestStreak, result.bestStreak);
    r.bestMachine = Math.max(r.bestMachine, result.machineIndex);
    r.rounds += 1;
    this.write();
    return out;
  }
}
