import { SPEAKER_NAMES, type Spoken } from '../game/dialogue';
import { LIFTS_PER_MACHINE, MACHINES } from '../game/machines';
import { formatEuro, formatTime, gradeFor, type RoundSummary } from '../game/round';
import type { Records, SubmitResult } from '../game/storage';
import { CRANE_EVALUATIONS, EVALUATIONS } from './evaluations';

export type Screen = 'start' | 'playing' | 'results';

const REASONS: Record<RoundSummary['reason'], string> = {
  time: 'Aika loppui',
  mistakes: 'Kolme vakavaa virhettä',
  maxtime: 'Täysi työpäivä tehty',
  crane: 'Kone hajosi',
};

export interface HudState {
  score: number;
  timeLeft: number;
  liftNumber: number;
  machineIndex: number;
  liftsOnMachine: number;
  mistakes: number;
  multiplier: number;
  /** Koneen kunto 0–100. */
  craneHp: number;
  /** Varoitetaanko liian rajusta ajosta. */
  craneWarn: boolean;
  /** Bonuskentällä: jäljellä oleva bonusaika, muuten null. */
  bonus: number | null;
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Elementti puuttuu: #${id}`);
  return e as T;
}

export class UI {
  readonly app = el('app');
  readonly canvas = el<HTMLCanvasElement>('stage');
  private score = el('score');
  private scorePill = this.score.parentElement as HTMLElement;
  private time = el('time');
  private liftNo = el('liftNo');
  private machineName = el('machineName');
  private pips = Array.from(el('pips').children) as HTMLElement[];
  private pipsBox = el('pips');
  private mistakes = el('mistakes');
  private hats = Array.from(this.mistakes.querySelectorAll('svg'));
  private combo = el('combo');
  private crane = el('crane');
  private craneFill = el('craneFill');
  private craneShown = { hp: -1, warn: false, band: '' };
  private bubble = el('bubble');
  private bubbleWho = el('bubbleWho');
  private bubbleText = el('bubbleText');
  private hint = el('hint');
  private startEl = el('start');
  private pauseEl = el('pause');
  private resultsEl = el('results');
  private soundBtn = el<HTMLButtonElement>('soundBtn');

  onPlay: () => void = () => {};
  onAgain: () => void = () => {};
  onPause: () => void = () => {};
  onResume: () => void = () => {};
  onToggleSound: () => void = () => {};

  private shown = { score: -1, scoreTarget: 0, time: '', lift: -1, machine: -1, pips: -1, mistakes: -1, mult: -1, low: false };
  private bubbleT = 0;
  private bubblePriority = 0;
  private gainT = 0;
  private lastTime = 0;
  private hintText = '';

  constructor() {
    el('playBtn').addEventListener('click', () => this.onPlay());
    el('againBtn').addEventListener('click', () => this.onAgain());
    el('pauseBtn').addEventListener('click', () => this.onPause());
    el('resumeBtn').addEventListener('click', () => this.onResume());
    this.soundBtn.addEventListener('click', () => this.onToggleSound());
  }

  setScreen(s: Screen): void {
    this.app.dataset.screen = s;
    this.startEl.hidden = s !== 'start';
    this.resultsEl.hidden = s !== 'results';
    el('hud').setAttribute('aria-hidden', s === 'playing' ? 'false' : 'true');
    if (s === 'playing') {
      this.shown.score = -1;
      this.shown.scoreTarget = 0;
      this.bubble.hidden = true;
      this.bubbleT = 0;
      this.setHint('');
    }
    if (s === 'results') el('againBtn').focus({ preventScroll: true });
  }

  setMuted(muted: boolean): void {
    this.soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
    this.soundBtn.setAttribute('aria-label', muted ? 'Äänet pois – kytke päälle' : 'Äänet päällä – mykistä');
  }

  setPaused(p: boolean): void {
    this.pauseEl.hidden = !p;
    if (p) el('resumeBtn').focus({ preventScroll: true });
  }

  setBest(r: Records): void {
    el('bestScore').textContent = formatEuro(r.bestScore);
    const extra: string[] = [];
    if (r.rounds > 0) {
      extra.push(MACHINES[Math.min(r.bestMachine, MACHINES.length - 1)].name);
      if (r.bestStreak > 1) extra.push(`pisin putki ${r.bestStreak}`);
    }
    el('bestExtra').textContent = extra.join(' · ');
  }

  setHint(text: string): void {
    if (text === this.hintText) return;
    this.hintText = text;
    this.hint.hidden = text === '';
    if (text) this.hint.textContent = text;
  }

  say(line: Spoken): void {
    // Tärkeämpi repliikki saa keskeyttää, vähäpätöisempi odottaa vuoroaan.
    if (this.bubbleT > 0.9 && line.priority < this.bubblePriority) return;
    this.bubbleWho.textContent = SPEAKER_NAMES[line.who];
    this.bubbleText.textContent = line.text;
    this.bubble.hidden = false;
    this.bubble.classList.remove('out');
    this.bubble.style.animation = 'none';
    void this.bubble.offsetWidth;
    this.bubble.style.animation = '';
    this.bubbleT = Math.min(5.5, 2.2 + line.text.length * 0.045);
    this.bubblePriority = line.priority;
  }

  update(dt: number, h: HudState): void {
    const s = this.shown;
    // pisteet rullaavat kohti todellista arvoa
    if (s.score < 0) {
      s.score = h.score;
      s.scoreTarget = h.score;
      this.score.textContent = formatEuro(h.score);
    }
    if (h.score !== s.scoreTarget) {
      if (h.score > s.scoreTarget) {
        this.scorePill.classList.remove('bump');
        void this.scorePill.offsetWidth;
        this.scorePill.classList.add('bump');
      }
      s.scoreTarget = h.score;
    }
    if (s.score !== h.score) {
      const d = h.score - s.score;
      const stepv = Math.sign(d) * Math.max(1, Math.abs(d) * Math.min(1, dt * 9));
      s.score = Math.abs(d) < 1.5 ? h.score : s.score + stepv;
      this.score.textContent = formatEuro(Math.round(s.score));
    } else if (this.score.textContent === '') {
      this.score.textContent = formatEuro(h.score);
    }
    const t = formatTime(h.timeLeft);
    if (t !== s.time) {
      s.time = t;
      this.time.textContent = t;
    }
    if (h.timeLeft > this.lastTime + 1.5) this.gainT = 0.9;
    this.lastTime = h.timeLeft;
    if (this.gainT > 0) {
      this.gainT -= dt;
      this.time.classList.toggle('gain', this.gainT > 0);
    }
    const low = h.timeLeft <= 20;
    if (low !== s.low) {
      s.low = low;
      this.time.classList.toggle('low', low);
    }
    const liftKey = h.bonus !== null ? -1 : h.liftNumber;
    if (liftKey !== s.lift) {
      s.lift = liftKey;
      this.liftNo.textContent = h.bonus !== null ? 'Bonuskenttä' : `Nosto ${h.liftNumber}`;
    }
    if (h.machineIndex !== s.machine) {
      s.machine = h.machineIndex;
      this.machineName.textContent = MACHINES[h.machineIndex].name;
      this.pipsBox.hidden = h.machineIndex >= MACHINES.length - 1;
    }
    if (h.liftsOnMachine !== s.pips) {
      s.pips = h.liftsOnMachine;
      this.pips.forEach((p, i) => p.classList.toggle('on', i < Math.min(h.liftsOnMachine, LIFTS_PER_MACHINE)));
    }
    if (h.mistakes !== s.mistakes) {
      s.mistakes = h.mistakes;
      this.hats.forEach((hat, i) => hat.classList.toggle('lost', i < h.mistakes));
      this.mistakes.setAttribute('aria-label', `Vakavat virheet ${h.mistakes}/3`);
    }
    const hp = Math.round(h.craneHp);
    if (hp !== this.craneShown.hp) {
      if (hp < this.craneShown.hp - 4) {
        this.crane.classList.remove('hit');
        void this.crane.offsetWidth;
        this.crane.classList.add('hit');
      }
      this.craneShown.hp = hp;
      this.craneFill.style.width = `${Math.max(0, hp)}%`;
      this.crane.setAttribute('aria-label', `Koneen kunto ${hp} %`);
      const band = hp > 60 ? '' : hp > 30 ? 'mid' : 'low';
      if (band !== this.craneShown.band) {
        this.crane.classList.remove('mid', 'low');
        if (band) this.crane.classList.add(band);
        this.craneShown.band = band;
      }
    }
    if (h.craneWarn !== this.craneShown.warn) {
      this.craneShown.warn = h.craneWarn;
      this.crane.classList.toggle('warn', h.craneWarn);
    }
    if (h.multiplier !== s.mult) {
      const grew = h.multiplier > s.mult;
      s.mult = h.multiplier;
      this.combo.hidden = h.multiplier <= 1;
      this.combo.textContent = `KOMBO ×${h.multiplier.toLocaleString('fi-FI')}`;
      if (grew && h.multiplier > 1) {
        this.combo.classList.remove('pop');
        void this.combo.offsetWidth;
        this.combo.classList.add('pop');
      }
    }
    if (this.bubbleT > 0) {
      this.bubbleT -= dt;
      if (this.bubbleT <= 0.25) this.bubble.classList.add('out');
      if (this.bubbleT <= 0) {
        this.bubble.hidden = true;
        this.bubblePriority = 0;
      }
    }
  }

  showResults(sum: RoundSummary, out: SubmitResult, rand: () => number = Math.random): void {
    const grade = gradeFor(sum);
    const wrecked = sum.reason === 'crane';
    const list = wrecked ? CRANE_EVALUATIONS : EVALUATIONS[grade];
    el('wreck').hidden = !wrecked;
    this.resultsEl.querySelector('.card')?.classList.toggle('wrecked', wrecked);
    el('resEval').textContent = list[Math.floor(rand() * list.length) % list.length];
    el('resReason').innerHTML = `<span>Kierros ohi</span> · ${REASONS[sum.reason]}`;
    el('resScore').textContent = formatEuro(sum.score);
    el('resLifts').textContent = String(sum.lifts);
    el('resMachine').textContent = MACHINES[sum.machineIndex].name;
    el('resRecord').hidden = !out.newBestScore;
    el('resBest').textContent = out.newBestScore
      ? out.previousBest > 0 ? `Edellinen ennätys ${formatEuro(out.previousBest)}` : ''
      : `Oma ennätys ${formatEuro(out.previousBest)}`;
    this.setScreen('results');
  }
}
