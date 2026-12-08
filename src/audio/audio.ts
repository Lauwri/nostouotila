import type { Material } from '../game/cargo';
import type { Speaker } from '../game/dialogue';
import type { SimEvent } from '../game/sim';

/**
 * Kaikki äänet syntetisoidaan Web Audio API:lla – ei äänitiedostoja.
 * Ääni käynnistyy vasta käyttäjän ensimmäisestä painalluksesta.
 */
type AC = AudioContext;

const PENTA = [0, 3, 5, 7, 10];
const PROG = [0, 0, 8, 8, 3, 3, 10, 10]; // i – VI – III – VII (tahti kerrallaan)

export class AudioEngine {
  private ac: AC | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private muted = false;
  private active = false;

  // jatkuvat äänet
  private engOsc: OscillatorNode[] = [];
  private engLfo!: OscillatorNode;
  private engGain!: GainNode;
  private engFilter!: BiquadFilterNode;
  private hydGain!: GainNode;
  private hydFilter!: BiquadFilterNode;
  private hydWhine!: OscillatorNode;
  private hydWhineGain!: GainNode;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private rainGain!: GainNode;

  private ambT = 4;
  private nextNote = 0;
  private step = 0;
  private musicOn = false;
  private beepT = 0;
  private creakT = 0;
  private lastImpact = 0;
  private seed = 12345;

  get started(): boolean {
    return !!this.ac;
  }

  /** Kutsutaan käyttäjän eleestä (painallus). */
  start(): void {
    if (this.ac) {
      if (this.active && this.ac.state === 'suspended') void this.ac.resume();
      return;
    }
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ac = new Ctor();
    } catch {
      this.ac = null;
      return;
    }
    const ac = this.ac;
    this.active = true;
    this.master = ac.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    this.master.connect(comp).connect(ac.destination);
    this.sfx = ac.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);
    this.musicBus = ac.createGain();
    this.musicBus.gain.value = 0;
    this.musicBus.connect(this.master);

    // kohinapuskuri
    const len = ac.sampleRate * 2;
    this.noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // --- diesel
    this.engGain = ac.createGain();
    this.engGain.gain.value = 0;
    this.engFilter = ac.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 260;
    this.engFilter.Q.value = 1.2;
    const trem = ac.createGain();
    trem.gain.value = 0.62;
    this.engLfo = ac.createOscillator();
    this.engLfo.type = 'square';
    this.engLfo.frequency.value = 13;
    const lfoDepth = ac.createGain();
    lfoDepth.gain.value = 0.38;
    this.engLfo.connect(lfoDepth).connect(trem.gain);
    for (const [type, f, g] of [['sawtooth', 41, 0.5], ['square', 61.5, 0.2], ['sawtooth', 82.6, 0.22]] as const) {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const og = ac.createGain();
      og.gain.value = g;
      o.connect(og).connect(this.engFilter);
      o.start();
      this.engOsc.push(o);
    }
    const rumble = this.loopNoise();
    const rf = ac.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.value = 120;
    const rg = ac.createGain();
    rg.gain.value = 0.55;
    rumble.connect(rf).connect(rg).connect(this.engFilter);
    this.engFilter.connect(trem).connect(this.engGain).connect(this.sfx);
    this.engLfo.start();

    // --- hydrauliikka
    this.hydGain = ac.createGain();
    this.hydGain.gain.value = 0;
    this.hydFilter = ac.createBiquadFilter();
    this.hydFilter.type = 'bandpass';
    this.hydFilter.frequency.value = 900;
    this.hydFilter.Q.value = 1.6;
    this.loopNoise().connect(this.hydFilter).connect(this.hydGain).connect(this.sfx);
    this.hydWhine = ac.createOscillator();
    this.hydWhine.type = 'triangle';
    this.hydWhine.frequency.value = 320;
    this.hydWhineGain = ac.createGain();
    this.hydWhineGain.gain.value = 0;
    this.hydWhine.connect(this.hydWhineGain).connect(this.sfx);
    this.hydWhine.start();

    // --- tuuli ja sade
    this.windGain = ac.createGain();
    this.windGain.gain.value = 0;
    this.windFilter = ac.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.7;
    this.loopNoise().connect(this.windFilter).connect(this.windGain).connect(this.sfx);
    this.rainGain = ac.createGain();
    this.rainGain.gain.value = 0;
    const rainF = ac.createBiquadFilter();
    rainF.type = 'highpass';
    rainF.frequency.value = 2600;
    this.loopNoise().connect(rainF).connect(this.rainGain).connect(this.sfx);

    this.nextNote = ac.currentTime + 0.3;
  }

  private loopNoise(): AudioBufferSourceNode {
    const ac = this.ac!;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.loopStart = Math.random();
    src.start(0, Math.random() * 1.5);
    return src;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ac) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ac.currentTime, 0.03);
  }

  /** Tauko ja piilotettu välilehti hiljentävät kaiken. */
  setActive(on: boolean): void {
    this.active = on;
    if (!this.ac) return;
    if (on) void this.ac.resume();
    else void this.ac.suspend();
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.ac) this.musicBus.gain.setTargetAtTime(on ? 0.5 : 0, this.ac.currentTime, 0.6);
  }

  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  // ------------------------------------------------------------ perusrakennuspalat

  private tone(
    freq: number, dur: number, vol: number, type: OscillatorType = 'sine', when = 0,
    opts: { to?: number; attack?: number; bus?: GainNode; detune?: number } = {},
  ): void {
    const ac = this.ac;
    if (!ac) return;
    const t = ac.currentTime + when;
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
    if (opts.detune) o.detune.value = opts.detune;
    const g = ac.createGain();
    const a = opts.attack ?? 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(opts.bus ?? this.sfx);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  private noise(
    dur: number, vol: number, type: BiquadFilterType, freq: number, q = 1, when = 0, toFreq?: number,
  ): void {
    const ac = this.ac;
    if (!ac) return;
    const t = ac.currentTime + when;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (toFreq) f.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.03);
  }

  // ------------------------------------------------------------ yksittäiset äänet

  click(): void {
    this.tone(660, 0.06, 0.12, 'triangle');
    this.tone(990, 0.05, 0.06, 'sine', 0.02);
  }

  clunk(strength = 1): void {
    this.tone(150, 0.12, 0.34 * strength, 'sine', 0, { to: 60 });
    this.noise(0.05, 0.22 * strength, 'bandpass', 2400, 2);
    this.tone(1320, 0.09, 0.05 * strength, 'square', 0.005, { to: 900 });
  }

  impact(material: Material, speed: number): void {
    const ac = this.ac;
    if (!ac) return;
    if (ac.currentTime - this.lastImpact < 0.045) return;
    this.lastImpact = ac.currentTime;
    const v = Math.min(1, Math.max(0.12, speed / 620));
    switch (material) {
      case 'wood':
        this.tone(190, 0.13, 0.4 * v, 'triangle', 0, { to: 90 });
        this.noise(0.07, 0.3 * v, 'bandpass', 700, 1.4);
        break;
      case 'metal':
        for (const [f, g] of [[412, 0.2], [977, 0.14], [1631, 0.1], [2390, 0.06]] as const) {
          this.tone(f * (0.96 + Math.random() * 0.08), 0.5 + v * 0.5, g * v, 'sine');
        }
        this.noise(0.04, 0.26 * v, 'highpass', 2600);
        this.tone(110, 0.14, 0.3 * v, 'sine', 0, { to: 60 });
        break;
      case 'concrete':
        this.tone(96, 0.22, 0.55 * v, 'sine', 0, { to: 42 });
        this.noise(0.12, 0.28 * v, 'lowpass', 600);
        break;
      case 'glass':
        this.tone(2093, 0.3, 0.12 * v, 'sine');
        this.tone(3136, 0.2, 0.08 * v, 'sine', 0.01);
        this.tone(170, 0.1, 0.25 * v, 'sine', 0, { to: 90 });
        break;
      case 'plastic':
        this.tone(250, 0.12, 0.34 * v, 'sine', 0, { to: 140 });
        this.noise(0.05, 0.14 * v, 'bandpass', 1100, 3);
        break;
      default:
        this.tone(120, 0.16, 0.38 * v, 'sine', 0, { to: 55 });
        this.noise(0.09, 0.12 * v, 'lowpass', 380);
    }
  }

  private woodBreak(): void {
    for (let i = 0; i < 6; i++) {
      const w = i * 0.035 + Math.random() * 0.03;
      this.noise(0.08, 0.4, 'bandpass', 500 + Math.random() * 1700, 2.2, w);
      this.tone(160 + Math.random() * 160, 0.08, 0.24, 'triangle', w, { to: 70 });
    }
    this.tone(84, 0.4, 0.5, 'sine', 0, { to: 36 });
  }

  private glassBreak(): void {
    this.noise(0.5, 0.42, 'highpass', 3200);
    for (let i = 0; i < 12; i++) {
      this.tone(1700 + Math.random() * 3600, 0.16 + Math.random() * 0.24, 0.07, 'sine', Math.random() * 0.3);
    }
  }

  private crash(material: Material): void {
    if (material === 'glass') this.glassBreak();
    else if (material === 'wood') this.woodBreak();
    else if (material === 'metal') {
      this.impact('metal', 900);
      this.noise(0.5, 0.36, 'bandpass', 1400, 0.8, 0, 300);
      for (let i = 0; i < 4; i++) this.tone(300 + Math.random() * 1600, 0.6, 0.08, 'square', i * 0.05);
    } else {
      this.tone(70, 0.5, 0.6, 'sine', 0, { to: 30 });
      this.noise(0.5, 0.42, 'lowpass', 1400, 0.7, 0, 200);
      this.woodBreak();
    }
  }

  private chime(notes: number[], gap: number, vol: number, type: OscillatorType = 'triangle'): void {
    notes.forEach((n, i) => {
      const f = 440 * Math.pow(2, n / 12);
      this.tone(f, 0.34, vol, type, i * gap);
      this.tone(f * 2, 0.22, vol * 0.35, 'sine', i * gap);
    });
  }

  private success(perfect: boolean, multiplier: number): void {
    const up = Math.min(8, Math.round((multiplier - 1) * 2));
    if (perfect) this.chime([3 + up, 7 + up, 10 + up, 15 + up], 0.07, 0.2);
    else this.chime([3 + up, 10 + up], 0.09, 0.2);
    this.noise(0.25, 0.05, 'highpass', 6000, 1, 0.02);
    if (multiplier > 1) this.tone(880 * Math.pow(2, up / 12), 0.25, 0.08, 'square', 0.22, { to: 1320 * Math.pow(2, up / 12) });
  }

  private upgrade(): void {
    this.noise(0.9, 0.3, 'bandpass', 300, 0.9, 0, 3200);
    this.chime([-9, -5, -2, 3, 7], 0.11, 0.2, 'sawtooth');
    this.tone(55, 1.0, 0.4, 'sawtooth', 0.1, { to: 110, attack: 0.3 });
  }

  private creak(k: number): void {
    const f = 90 + Math.random() * 60;
    this.tone(f, 0.35, 0.1 + 0.12 * k, 'sawtooth', 0, { to: f * 0.62, attack: 0.05 });
    this.noise(0.3, 0.06 + 0.08 * k, 'bandpass', 900 + Math.random() * 700, 6, 0, 500);
  }

  private groan(): void {
    this.tone(70, 0.9, 0.3, 'sawtooth', 0, { to: 42, attack: 0.08 });
    this.tone(104, 0.7, 0.16, 'square', 0.05, { to: 66, attack: 0.08 });
    this.noise(0.6, 0.12, 'bandpass', 1300, 5, 0, 600);
  }

  private snap(): void {
    this.noise(0.08, 0.6, 'highpass', 2000);
    this.tone(1900, 0.12, 0.25, 'square', 0, { to: 400 });
    this.crash('metal');
    this.tone(48, 1.4, 0.55, 'sine', 0.05, { to: 28 });
    this.noise(1.4, 0.32, 'lowpass', 900, 0.7, 0.15, 120);
    for (let i = 0; i < 6; i++) this.impact('metal', 500 + Math.random() * 400);
  }

  private buzzer(): void {
    this.tone(196, 0.36, 0.26, 'sawtooth', 0, { to: 110 });
    this.tone(139, 0.42, 0.26, 'square', 0.03, { to: 78 });
  }

  private fanfare(): void {
    this.chime([3, 7, 10, 15, 19], 0.1, 0.22, 'square');
    this.chime([15, 19, 22], 0.0, 0.14, 'triangle');
  }

  private gameOver(): void {
    this.chime([7, 3, 0, -5], 0.16, 0.2, 'triangle');
    this.tone(58, 0.9, 0.3, 'sine', 0.5, { to: 40 });
  }

  private voice(who: Speaker): void {
    const base = { tj: 150, raksa: 120, asiakas: 250, paku: 180, naapuri: 210, pukki: 95 }[who];
    for (let i = 0; i < 4; i++) {
      this.tone(base * (1 + (Math.random() - 0.4) * 0.3), 0.06, 0.07, 'square', i * 0.065, { to: base * 0.9 });
    }
  }

  // ------------------------------------------------------------ pelitapahtumat

  onEvent(e: SimEvent): void {
    if (!this.ac) return;
    switch (e.type) {
      case 'attach':
        this.clunk(1);
        break;
      case 'release':
        this.clunk(0.6);
        break;
      case 'impact':
        if (e.speed > 60) this.impact(e.material, e.speed);
        break;
      case 'cargoBroken':
        this.crash(e.def.material);
        break;
      case 'propHit':
        this.impact('wood', 300);
        break;
      case 'propBroken':
        this.crash(e.spec.kind === 'greenhouse' || e.spec.kind === 'coffee' ? 'glass' : 'wood');
        break;
      case 'success':
        if (e.result.points > 0) this.success(e.result.perfect, e.result.multiplier);
        break;
      case 'mistake':
        this.buzzer();
        break;
      case 'workerHit':
        // Kumea tömähdys ja "uuh"
        this.tone(90, 0.25, 0.5, 'sine', 0, { to: 45 });
        this.noise(0.18, 0.3, 'lowpass', 900, 0.7);
        this.tone(220, 0.35, 0.16, 'triangle', 0.08, { to: 140 });
        break;
      case 'workerDodge':
        this.tone(660, 0.08, 0.08, 'square', 0, { to: 880 });
        break;
      case 'birdSpawn':
        // Kaukainen lokin kirkaisu varoitukseksi
        this.tone(1250, 0.16, 0.06, 'sawtooth', 0, { to: 900 });
        this.tone(1180, 0.2, 0.05, 'sawtooth', 0.2, { to: 820 });
        break;
      case 'birdHit':
        this.tone(1400, 0.12, 0.12, 'sawtooth', 0, { to: 700 });
        this.tone(120, 0.3, 0.45, 'sine', 0.02, { to: 60 });
        this.noise(0.25, 0.32, 'bandpass', 1800, 0.9, 0.02, 400);
        break;
      case 'timePenalty':
        // Nopea laskeva kellonsoitto: sekunnit valuvat pois.
        for (let i = 0; i < Math.min(5, 1 + Math.round(e.spectacle * 4)); i++) this.tone(880 - i * 90, 0.07, 0.1, 'square', 0.18 + i * 0.07);
        break;
      case 'misplaced':
        this.tone(330, 0.16, 0.14, 'triangle', 0, { to: 220 });
        break;
      case 'upgradeStart':
        this.upgrade();
        break;
      case 'upgradeEnd':
        this.clunk(1.2);
        this.noise(0.4, 0.2, 'lowpass', 900, 0.7, 0, 200);
        break;
      case 'bonusStart':
        if (e.kind === 'santa') {
          // Kulkuset
          for (let i = 0; i < 10; i++) this.tone(2300 + (i % 3) * 260, 0.05, 0.06, 'triangle', i * 0.07);
          this.chime([12, 16, 19, 24], 0.12, 0.14, 'triangle');
        } else {
          this.chime([7, 12, 16, 19, 24], 0.08, 0.18, 'square');
        }
        break;
      case 'bonusEnd':
        if (e.success) {
          this.fanfare();
          if (e.kind === 'santa') {
            // Hohohoo ja kulkuset
            for (let i = 0; i < 3; i++) this.tone(150 - i * 8, 0.22, 0.2, 'sawtooth', 0.35 + i * 0.28, { to: 110 });
            for (let i = 0; i < 12; i++) this.tone(2300 + (i % 3) * 260, 0.05, 0.05, 'triangle', 0.3 + i * 0.07);
            break;
          }
          // kikatus
          for (let i = 0; i < 7; i++) this.tone(520 + (i % 2) * 140 + Math.random() * 40, 0.07, 0.09, 'triangle', 0.35 + i * 0.085, { to: 440 });
        } else {
          this.tone(330, 0.3, 0.14, 'triangle', 0, { to: 196 });
        }
        break;
      case 'craneStrain':
        this.groan();
        break;
      case 'craneDamage':
        this.impact('metal', 600);
        this.groan();
        break;
      case 'craneBreak':
        this.snap();
        break;
      case 'timeLow':
        this.tone(880, 0.1, 0.16, 'square');
        this.tone(880, 0.1, 0.16, 'square', 0.18);
        this.tone(880, 0.1, 0.16, 'square', 0.36);
        break;
      case 'record':
        this.fanfare();
        break;
      case 'roundEnd':
        this.gameOver();
        break;
      case 'say':
        this.voice(e.line.who);
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------ jatkuva päivitys

  /**
   * @param boomSpeed 0–1 puomin liike
   * @param load 0–1 kuormitusaste
   * @param drive ajetaanko konetta (konevaihto)
   */
  update(dt: number, s: {
    boomSpeed: number; load: number; drive: boolean; overloaded: boolean; wind: number;
    weather: 'clear' | 'rain' | 'snow'; machineIndex: number; quiet: boolean; strain: number;
  }): void {
    const ac = this.ac;
    if (!ac || !this.active) return;
    const t = ac.currentTime;
    const work = Math.min(1, s.boomSpeed * 0.8 + (s.drive ? 0.9 : 0) + s.load * s.boomSpeed * 0.5);
    const big = 1 - s.machineIndex * 0.045;
    const rpm = (1 + work * 0.75) * big;
    const base = [41, 61.5, 82.6];
    this.engOsc.forEach((o, i) => o.frequency.setTargetAtTime(base[i] * rpm, t, 0.12));
    this.engLfo.frequency.setTargetAtTime(13 * rpm, t, 0.12);
    this.engFilter.frequency.setTargetAtTime(230 + work * 420, t, 0.15);
    this.engGain.gain.setTargetAtTime((s.quiet ? 0.07 : 0.13) + work * 0.1, t, 0.15);

    const hyd = Math.min(1, s.boomSpeed);
    this.hydGain.gain.setTargetAtTime(hyd * 0.1, t, 0.06);
    this.hydFilter.frequency.setTargetAtTime(700 + hyd * 900 + s.load * 300, t, 0.08);
    this.hydWhine.frequency.setTargetAtTime(260 + hyd * 240 + s.load * 160, t, 0.08);
    this.hydWhineGain.gain.setTargetAtTime(hyd * (0.012 + s.load * 0.02), t, 0.08);

    const w = Math.min(1, Math.abs(s.wind) * 1.5);
    this.windGain.gain.setTargetAtTime(0.012 + w * 0.13, t, 0.4);
    this.windFilter.frequency.setTargetAtTime(320 + w * 500, t, 0.4);
    this.rainGain.gain.setTargetAtTime(s.weather === 'rain' ? 0.045 : 0, t, 0.5);

    // Rasittunut puomi natisee.
    if (s.strain > 0.3) {
      this.creakT -= dt;
      if (this.creakT <= 0) {
        this.creakT = 0.5 - Math.min(0.3, s.strain * 0.15) + Math.random() * 0.2;
        this.creak(Math.min(1, s.strain));
      }
    } else {
      this.creakT = 0;
    }

    if (s.overloaded) {
      this.beepT -= dt;
      if (this.beepT <= 0) {
        this.beepT = 0.3;
        this.tone(1480, 0.11, 0.13, 'square');
      }
    } else {
      this.beepT = 0;
    }

    // työmaan taustaäänet: kaukaista vasarointia, peruutuspiippausta ja lintuja
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 3.5 + Math.random() * 6;
      const r = Math.random();
      if (r < 0.4) {
        const n = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) {
          this.tone(520 + Math.random() * 60, 0.06, 0.035, 'square', i * 0.21, { to: 300 });
          this.noise(0.03, 0.03, 'bandpass', 1800, 2, i * 0.21);
        }
      } else if (r < 0.6 && s.weather !== 'snow') {
        for (let i = 0; i < 3; i++) this.tone(2400 + Math.random() * 900, 0.09, 0.022, 'sine', i * 0.13, { to: 3300 + Math.random() * 600 });
      } else if (r < 0.75) {
        for (let i = 0; i < 4; i++) this.tone(1175, 0.16, 0.014, 'square', i * 0.5);
      } else {
        this.noise(1.6, 0.03, 'bandpass', 180, 0.8, 0, 90);
      }
    }
    this.music(t);
  }

  /** Hillitty taustamusiikki: basso, pehmeä näppäily ja kevyt hi-hat. */
  private music(t: number): void {
    if (!this.musicOn) {
      this.nextNote = Math.max(this.nextNote, t + 0.1);
      return;
    }
    const spb = 60 / 96 / 2; // kahdeksasosat
    if (this.nextNote < t - 0.5) this.nextNote = t + 0.05;
    while (this.nextNote < t + 0.25) {
      const when = this.nextNote - t;
      const s = this.step % 8;
      const bar = Math.floor(this.step / 8) % PROG.length;
      const root = PROG[bar] - 24; // A-molli
      const bus = this.musicBus;
      const f = (n: number) => 220 * Math.pow(2, n / 12);
      if (s === 0 || s === 3 || s === 6) this.tone(f(root), 0.3, 0.17, 'triangle', when, { bus, attack: 0.01 });
      if (s === 4) this.tone(f(root + 7), 0.2, 0.09, 'triangle', when, { bus, attack: 0.01 });
      if (s % 2 === 1 || this.rnd() < 0.35) {
        const n = PROG[bar] + PENTA[Math.floor(this.rnd() * PENTA.length)] + (this.rnd() < 0.3 ? 12 : 0);
        this.tone(f(n), 0.24, 0.05, 'sine', when, { bus, attack: 0.008 });
        this.tone(f(n) * 2.005, 0.12, 0.014, 'sine', when, { bus });
      }
      if (s % 2 === 0) {
        const ac = this.ac!;
        const src = ac.createBufferSource();
        src.buffer = this.noiseBuf;
        const hp = ac.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 7000;
        const g = ac.createGain();
        const tt = t + when;
        g.gain.setValueAtTime(s === 4 ? 0.03 : 0.014, tt);
        g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.05);
        src.connect(hp).connect(g).connect(bus);
        src.start(tt, Math.random());
        src.stop(tt + 0.08);
      }
      this.step++;
      this.nextNote += spb;
    }
  }
}
