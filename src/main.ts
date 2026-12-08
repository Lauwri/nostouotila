import './styles.css';
import { AudioEngine } from './audio/audio';
import { Bot } from './game/bot';
import { LIFTS_PER_MACHINE, MACHINES } from './game/machines';
import { Sim, type SimEvent } from './game/sim';
import { Store } from './game/storage';
import { Renderer } from './render/renderer';
import { UI, type Screen } from './ui/ui';

const FIRST_HINT = 'Tartu kuormaan. Vedä paikalleen. Päästä irti.';
const LATCH_HINT = 'Ote katkesi. Paina ruutua ja jatka nostoa.';

const store = new Store();
const ui = new UI();
const sim = new Sim();
const renderer = new Renderer(ui.canvas, sim);
const audio = new AudioEngine();
const bot = new Bot(sim, 1);

let screen: Screen = 'start';
let activePointer: number | null = null;
let attractWins = 0;
let attractAdvance = false;
let autoplay = false;
let resultsTimer = 0;
let firstLiftDone = false;
let userPaused = false;

const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const applyMotion = (): void => {
  renderer.reduced = !!motionQuery?.matches;
};
applyMotion();
motionQuery?.addEventListener?.('change', applyMotion);

audio.setMuted(store.settings.muted);
ui.setMuted(store.settings.muted);
ui.setBest(store.records);
ui.setScreen('start');
sim.startAttract();
// Kanvaasin tekstit käyttävät samaa fonttia: pyydetään se ladattavaksi heti.
for (const w of [700, 800, 900]) void document.fonts?.load(`${w} 20px "Barlow Condensed"`);

// ------------------------------------------------------------------ tilat

function startGame(): void {
  window.clearTimeout(resultsTimer);
  audio.start();
  audio.setActive(true);
  audio.setMusic(true);
  audio.click();
  screen = 'playing';
  firstLiftDone = false;
  userPaused = false;
  sim.paused = false;
  autoplay = false;
  activePointer = null;
  sim.startRound(store.records.bestScore);
  renderer.snapCamera();
  ui.setPaused(false);
  ui.setScreen('playing');
  ui.setHint(FIRST_HINT);
  ui.canvas.focus({ preventScroll: true });
}

function setPaused(p: boolean): void {
  if (screen !== 'playing' || sim.mode === 'over') return;
  if (p === userPaused) return;
  userPaused = p;
  sim.paused = p;
  if (p) {
    sim.pointerCancel();
    activePointer = null;
  }
  audio.setActive(!p && !document.hidden);
  ui.setPaused(p);
}

function toggleSound(): void {
  const muted = !store.settings.muted;
  store.setMuted(muted);
  audio.start();
  audio.setMuted(muted);
  ui.setMuted(muted);
  if (!muted) audio.click();
}

ui.onPlay = startGame;
ui.onAgain = startGame;
ui.onPause = () => setPaused(true);
ui.onResume = () => {
  audio.start();
  setPaused(false);
};
ui.onToggleSound = toggleSound;

// ------------------------------------------------------------------ pelitapahtumat

function handle(e: SimEvent): void {
  renderer.onEvent(e);
  if (screen === 'start') {
    if (e.type === 'success') {
      attractWins++;
      if (attractWins % 2 === 0) attractAdvance = true;
    } else if (e.type === 'jobStart' && attractAdvance) {
      attractAdvance = false;
      sim.debugJumpToMachine((sim.machineIndex + 1) % MACHINES.length);
      renderer.snapCamera();
    }
    return;
  }
  audio.onEvent(e);
  switch (e.type) {
    case 'say':
      ui.say(e.line);
      break;
    case 'success':
      firstLiftDone = true;
      break;
    case 'roundEnd': {
      const out = store.submit({ score: e.summary.score, bestStreak: e.summary.bestStreak, machineIndex: e.summary.machineIndex });
      audio.setMusic(false);
      activePointer = null;
      window.clearTimeout(resultsTimer);
      resultsTimer = window.setTimeout(() => {
        screen = 'results';
        ui.setBest(store.records);
        ui.showResults(e.summary, out);
      }, 1500);
      break;
    }
    default:
      break;
  }
}

// ------------------------------------------------------------------ osoitin

const pointerScreen = { x: 0, y: 0 };

function toWorld(e: PointerEvent): { x: number; y: number } {
  const r = ui.canvas.getBoundingClientRect();
  pointerScreen.x = e.clientX - r.left;
  pointerScreen.y = e.clientY - r.top;
  return renderer.screenToWorld(pointerScreen.x, pointerScreen.y);
}

const canvas = ui.canvas;
canvas.tabIndex = -1;

canvas.addEventListener('pointerdown', (e) => {
  if (screen !== 'playing' || sim.paused) return;
  e.preventDefault();
  if (activePointer !== null) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  audio.start();
  const p = toWorld(e);
  if (sim.pointerDown(p.x, p.y, e.pointerType !== 'mouse')) {
    activePointer = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* osoitin ehti jo vapautua */
    }
    canvas.style.cursor = 'grabbing';
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === activePointer) {
    const p = toWorld(e);
    sim.pointerMove(p.x, p.y);
    return;
  }
  if (e.pointerType === 'mouse' && screen === 'playing' && activePointer === null) {
    const c = sim.cargo;
    let over = false;
    if (c && sim.phase === 'idle') {
      const p = toWorld(e);
      const b = c.body.bounds;
      over = p.x > b.min.x - 44 && p.x < b.max.x + 44 && p.y > b.min.y - 44 && p.y < b.max.y + 44;
    }
    canvas.style.cursor = over ? 'grab' : '';
  }
});

function endPointer(e: PointerEvent, cancelled: boolean): void {
  if (e.pointerId !== activePointer) return;
  activePointer = null;
  canvas.style.cursor = '';
  if (cancelled) sim.pointerCancel();
  else {
    const p = toWorld(e);
    sim.pointerMove(p.x, p.y);
    sim.pointerUp();
  }
  try {
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  } catch {
    /* ei kaappausta */
  }
}

canvas.addEventListener('pointerup', (e) => endPointer(e, false));
canvas.addEventListener('pointercancel', (e) => endPointer(e, true));
canvas.addEventListener('lostpointercapture', (e) => endPointer(e, true));

// Sivu ei saa vieriä, zoomata eikä avata valikoita kesken noston.
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => {
  if (!(e.target instanceof Element) || !e.target.closest('.results')) e.preventDefault();
}, { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    if (screen === 'playing') setPaused(!userPaused);
  } else if (e.key === 'm' || e.key === 'M') {
    toggleSound();
  }
});

// ------------------------------------------------------------------ näkyvyys ja koko

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (screen === 'playing') setPaused(true);
    audio.setActive(false);
  } else if (!userPaused) {
    audio.setActive(true);
  }
  last = performance.now();
});
window.addEventListener('blur', () => {
  if (activePointer !== null) {
    sim.pointerCancel();
    activePointer = null;
  }
});
window.addEventListener('pagehide', () => audio.setActive(false));

let resizeQueued = false;
function queueResize(): void {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    renderer.resize();
  });
}
window.addEventListener('resize', queueResize);
window.addEventListener('orientationchange', queueResize);
window.visualViewport?.addEventListener('resize', queueResize);
if ('ResizeObserver' in window) new ResizeObserver(queueResize).observe(canvas);

// ------------------------------------------------------------------ pääsilmukka

let last = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (screen === 'start' || autoplay) bot.step(dt);
  else if (activePointer !== null) {
    // Kamera voi liikkua sormen alla: kohde lasketaan joka ruudulla sormen ruutupaikasta.
    const p = renderer.screenToWorld(pointerScreen.x, pointerScreen.y);
    sim.pointerMove(p.x, p.y);
  }
  sim.update(dt);
  const events = sim.drainEvents();
  for (const e of events) handle(e);

  if (screen === 'playing') {
    const r = sim.round;
    ui.update(dt, {
      score: r.score, timeLeft: r.timeLeft, liftNumber: r.liftNumber, machineIndex: sim.machineIndex,
      liftsOnMachine: r.machineIndex > sim.machineIndex ? LIFTS_PER_MACHINE : r.lifts % LIFTS_PER_MACHINE,
      mistakes: r.mistakes, multiplier: r.multiplier,
      bonus: sim.job?.bonus ? sim.bonusT : null,
    });
    const bonusLive = !!sim.job?.bonus && sim.mode === 'playing' && !sim.sweaterWorn && !sim.santaHappy && sim.bonusT > 0;
    ui.setHint(
      sim.latched ? LATCH_HINT
        : bonusLive ? (sim.job?.bonus === 'santa'
          ? `BONUS: nosta joulupukki reessään katolle! ${Math.ceil(sim.bonusT)} s`
          : `BONUS: nosta villapaita työnjohtajan päälle! ${Math.ceil(sim.bonusT)} s`)
          : !firstLiftDone && sim.mode === 'playing' ? FIRST_HINT : '',
    );
  }
  const boomSpeed = Math.min(1, Math.abs(sim.boom.angVel) / 0.8 + Math.abs(sim.boom.lenVel) / 420);
  audio.update(dt, {
    boomSpeed: sim.paused ? 0 : boomSpeed, load: sim.loadFrac, strain: sim.paused ? 0 : sim.strain, drive: sim.phase === 'transition', overloaded: sim.overloaded,
    wind: sim.wind, weather: sim.weather, machineIndex: sim.machineIndex, quiet: screen !== 'playing',
  });
  renderer.draw(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------ testikoukku (?debug)

if (new URLSearchParams(location.search).has('debug')) {
  (window as unknown as Record<string, unknown>).__game = {
    sim, renderer, store, bot,
    screen: () => screen,
    autoplay: (on: boolean) => { autoplay = on; },
    jump: (i: number) => { sim.debugJumpToMachine(i); renderer.snapCamera(); },
    cargoScreen: () => {
      const c = sim.cargo;
      return c ? renderer.worldToScreen(c.body.position.x, c.body.position.y) : null;
    },
    zoneScreen: () => renderer.worldToScreen(sim.zone.x, sim.zone.y),
  };
}
