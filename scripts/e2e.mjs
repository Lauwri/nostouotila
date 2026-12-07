// Selaintestit tuotantoversiolle (dist/), tarjoiltuna alihakemistosta /peli/.
// Aja: npm run build && npm run test:e2e
// Playwright ei ole projektin riippuvuus: skripti käyttää koneelle asennettua Playwrightia
// (PLAYWRIGHT_PATH tai globaali asennus).
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serveDist } from './serve-dist.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
if (!existsSync(`${root}dist/index.html`)) {
  console.error('dist/ puuttuu. Aja ensin: npm run build');
  process.exit(2);
}

function loadPlaywright() {
  const bases = [process.env.PLAYWRIGHT_PATH, root, '/opt/node-tools/node_modules/'].filter(Boolean);
  for (const b of bases) {
    try {
      return createRequire(b.endsWith('/') ? b : `${b}/`)('playwright');
    } catch {
      /* kokeillaan seuraavaa */
    }
  }
  console.error('Playwrightia ei löytynyt. Asenna se (npm i -g playwright) tai aseta PLAYWRIGHT_PATH.');
  process.exit(2);
}

const { chromium } = loadPlaywright();
const PORT = Number(process.env.PORT ?? 4319);
const URL_BASE = `http://127.0.0.1:${PORT}/peli/`;
const SHOTS = `${root}e2e-shots`;
mkdirSync(SHOTS, { recursive: true });

const VIEWPORTS = [
  { name: 'desktop', w: 1280, h: 720, touch: false, full: true },
  { name: 'laptop-small', w: 1024, h: 600, touch: false },
  { name: 'tablet-portrait', w: 768, h: 1024, touch: true },
  { name: 'phone-portrait', w: 390, h: 844, touch: true },
  { name: 'phone-small', w: 360, h: 640, touch: true },
  { name: 'phone-landscape', w: 844, h: 390, touch: true },
];
const only = process.argv[2]?.split(',');

let failures = 0;
const results = [];
function check(vp, name, ok, detail = '') {
  results.push({ vp, name, ok, detail });
  if (!ok) failures++;
  console.log(`${ok ? '  ok  ' : ' FAIL '} [${vp}] ${name}${detail ? ` – ${detail}` : ''}`);
}

const state = (page) => page.evaluate(() => {
  const g = window.__game;
  const s = g.sim;
  const c = s.cargo;
  return {
    screen: g.screen(), phase: s.phase, mode: s.mode, paused: s.paused, time: s.time,
    lifts: s.round.lifts, score: s.round.score, mistakes: s.round.mistakes, timeLeft: s.round.timeLeft,
    machine: s.machineIndex, env: s.envIndex, worn: s.sweaterWorn,
    cargo: c && { x: c.body.position.x, y: c.body.position.y, w: c.def.w, h: c.def.h, id: c.def.id, bottom: c.body.bounds.max.y },
    zone: { x: s.zone.x, y: s.zone.y, w: s.zone.w },
    tops: s.statics.filter((x) => !x.broken).map((x) => ({ l: x.body.bounds.min.x, r: x.body.bounds.max.x, t: x.body.bounds.min.y }))
      .concat(s.bases.map((b) => ({ l: b.bounds.min.x, r: b.bounds.max.x, t: b.bounds.min.y }))),
  };
});
const toScreen = (page, x, y) => page.evaluate(([a, b]) => window.__game.renderer.worldToScreen(a, b), [x, y]);

/** Osoitin: hiiri tai oikea kosketus (CDP), jotta kosketuspolku tulee testatuksi. */
async function makePointer(page, touch) {
  if (!touch) {
    return {
      down: async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); },
      move: (x, y) => page.mouse.move(x, y),
      up: () => page.mouse.up(),
    };
  }
  const cdp = await page.context().newCDPSession(page);
  const pt = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 1, radiusX: 8, radiusY: 8, force: 1 }];
  return {
    down: (x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x, y) }),
    move: (x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x, y) }),
    up: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  };
}

/** Tekee yhden noston oikeilla osoitintapahtumilla: tartu, nosta esteiden yli, laske kohteeseen, päästä irti. */
async function dragLift(page, pointer, shot) {
  let st = await state(page);
  const before = st.lifts;
  for (let i = 0; i < 80 && !(st.phase === 'idle' && st.cargo && st.time > 0.8); i++) {
    await page.waitForTimeout(100);
    st = await state(page);
  }
  if (!st.cargo) return false;
  await page.waitForTimeout(900); // mahdollinen pakettiauto ehtii paikalleen
  st = await state(page);
  let p = await toScreen(page, st.cargo.x, st.cargo.y);
  await pointer.down(p.x, p.y);
  for (let i = 0; i < 60 && st.phase !== 'carrying'; i++) {
    await page.waitForTimeout(50);
    st = await state(page);
  }
  if (st.phase !== 'carrying') {
    await pointer.up();
    return false;
  }
  let px = st.cargo.x;
  let py = st.cargo.y;
  let landed = 0;
  let shotTaken = false;
  for (let i = 0; i < 700; i++) {
    st = await state(page);
    if (st.phase !== 'carrying' || !st.cargo) break;
    const c = st.cargo;
    const z = st.zone;
    const lo = Math.min(px, z.x) - c.w / 2 - 20;
    const hi = Math.max(px, z.x) + c.w / 2 + 20;
    let top = 0;
    for (const t of st.tops) if (t.r > lo && t.l < hi) top = Math.min(top, t.t);
    const clear = Math.min(top - c.h / 2 - 46, z.y - c.h / 2 - 40);
    const atX = Math.abs(z.x - px) < 2;
    if (!atX) {
      if (c.y > clear + 14) py += Math.max(-9, clear - py);
      else px += Math.max(-8, Math.min(8, z.x - px));
    } else {
      const rest = z.y - c.h / 2 + 4;
      if (Math.abs(c.x - z.x) < 14 || c.y > clear + 20) py += Math.min(5, rest - py);
      if (c.bottom >= z.y - 3) landed++;
      else landed = 0;
      if (landed > 6) break;
    }
    p = await toScreen(page, px, py);
    await pointer.move(p.x, p.y);
    if (shot && !shotTaken && Math.abs(z.x - px) < Math.abs(z.x - c.x) + 1 && i > 40) {
      shotTaken = true;
      await page.screenshot({ path: shot });
    }
    await page.waitForTimeout(16);
  }
  await pointer.up();
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(100);
    st = await state(page);
    if (st.lifts > before || st.worn || st.phase === 'idle' || st.phase === 'failed') break;
  }
  return st.lifts > before;
}

const server = await serveDist(PORT);
const browser = await chromium.launch();

for (const vp of VIEWPORTS) {
  if (only && !only.includes(vp.name)) continue;
  console.log(`\n== ${vp.name} ${vp.w}×${vp.h}${vp.touch ? ' (kosketus)' : ''}`);
  const ctx = await browser.newContext({
    viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.touch ? 2 : 1, hasTouch: vp.touch, isMobile: vp.touch,
  });
  const page = await ctx.newPage();
  const errors = [];
  const external = [];
  const failed = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith(URL_BASE) && !r.url().startsWith('data:')) external.push(r.url()); });
  page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
  const shot = (n) => page.screenshot({ path: `${SHOTS}/${vp.name}-${n}.png` });

  await page.goto(`${URL_BASE}?debug`);
  await page.waitForFunction(() => !!window.__game);
  await page.waitForTimeout(2600);

  // --- Aloitusruutu
  const title = (await page.locator('h1.title').innerText()).replace(/\s+/g, ' ').trim();
  check(vp.name, 'otsikko on "Nosto Uotilan Nosto Palvelu"', title.toLowerCase() === 'nosto uotilan nosto palvelu', title);
  check(vp.name, 'iskulause näkyy', (await page.locator('.slogan').innerText()).trim() === 'Ei se paina kuin pari tonnia.');
  check(vp.name, 'PELAA-painike näkyy kokonaan', await page.locator('#playBtn').evaluate((b) => {
    const r = b.getBoundingClientRect();
    return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.height >= 44;
  }));
  check(vp.name, 'otsikko mahtuu ruutuun', await page.locator('h1.title').evaluate((b) => {
    const r = b.getBoundingClientRect();
    return r.left >= -2 && r.right <= innerWidth + 2 && r.top >= 0;
  }));
  check(vp.name, 'sivu ei vieri', await page.evaluate(() => {
    const e = document.scrollingElement;
    window.scrollTo(0, 200);
    return e.scrollHeight <= innerHeight && e.scrollWidth <= innerWidth && window.scrollY === 0;
  }));
  check(vp.name, 'demo pyörii taustalla', await page.evaluate(() => window.__game.sim.mode === 'attract' && window.__game.sim.time > 1));
  await shot('1-start');

  // --- Pelaaminen oikeilla osoitintapahtumilla
  await page.locator('#playBtn').click({ force: true });
  await page.waitForTimeout(700);
  let st = await state(page);
  check(vp.name, 'peli käynnistyy PELAA-painikkeesta', st.screen === 'playing' && st.mode === 'playing');
  check(vp.name, 'ohje näkyy ensimmäisellä nostolla', (await page.locator('#hint').innerText()).trim() === 'Tartu kuormaan. Vedä paikalleen. Päästä irti.');
  check(vp.name, 'HUD: pisteet, aika, nosto, kone, virheet', await page.evaluate(() => {
    const vis = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.right <= innerWidth && r.left >= 0; };
    return ['score', 'time', 'liftNo', 'machineName', 'mistakes', 'pauseBtn', 'soundBtn'].every(vis)
      && document.getElementById('liftNo').textContent === 'Nosto 1'
      && document.getElementById('machineName').textContent === 'Merlo P25.6';
  }));
  await page.waitForTimeout(900);
  await shot('2-play');
  const pointer = await makePointer(page, vp.touch);
  const ok1 = await dragLift(page, pointer, `${SHOTS}/${vp.name}-3-carry.png`);
  st = await state(page);
  check(vp.name, 'ensimmäinen nosto onnistuu vetämällä', ok1 && st.lifts === 1 && st.score >= 100, `nostot ${st.lifts}, pisteet ${st.score}`);
  await page.waitForTimeout(500);
  await shot('4-success');
  check(vp.name, 'ohje poistuu ensimmäisen noston jälkeen', await page.locator('#hint').isHidden());
  const ok2 = await dragLift(page, pointer);
  st = await state(page);
  check(vp.name, 'toinen nosto (pakettiauto) onnistuu', ok2 && st.lifts === 2, `nostot ${st.lifts}, virheet ${st.mistakes}`);

  // --- Tauko
  await page.locator('#pauseBtn').click();
  const t1 = (await state(page)).time;
  await page.waitForTimeout(500);
  const pst = await state(page);
  check(vp.name, 'tauko pysäyttää pelin', pst.paused && pst.time === t1 && await page.locator('#pause').isVisible());
  if (vp.full) await shot('5-pause');
  await page.locator('#resumeBtn').click();
  await page.waitForTimeout(300);
  check(vp.name, 'JATKA jatkaa peliä', !(await state(page)).paused && (await state(page)).time > t1);

  // --- Bonuskenttä: villapaita työnjohtajan päälle oikealla vedolla
  await page.evaluate(() => window.__game.sim.debugStartBonus());
  await page.waitForTimeout(1200);
  check(vp.name, 'bonuskenttä alkaa: ohje ja otsikko näkyvät', (await page.locator('#hint').innerText()).includes('villapaita')
    && (await page.locator('#liftNo').innerText()).trim() === 'Bonuskenttä');
  await shot('5b-bonus');
  const scoreB = (await state(page)).score;
  await dragLift(page, pointer, `${SHOTS}/${vp.name}-5c-bonus-carry.png`);
  await page.waitForFunction(() => window.__game.sim.sweaterWorn, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(700);
  await shot('5d-bonus-done');
  const bonus = await page.evaluate(() => ({
    worn: window.__game.sim.sweaterWorn, score: window.__game.sim.round.score,
    bubble: document.getElementById('bubble').hidden ? '' : document.getElementById('bubbleText').innerText,
    who: document.getElementById('bubbleWho').innerText,
  }));
  check(vp.name, 'villapaita päällä ja työnjohtajaa kutittaa', bonus.worn && /kutittaa/i.test(bonus.bubble) && /työnjohtaja/i.test(bonus.who), JSON.stringify(bonus));
  check(vp.name, 'bonuksesta tulee 500 €', bonus.score === scoreB + 500, `${scoreB} → ${bonus.score}`);
  await page.waitForFunction(() => !window.__game.sim.job?.bonus && window.__game.sim.phase === 'idle', null, { timeout: 8000 });

  if (vp.full) {
    // piilotettu välilehti pysäyttää pelin
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    check(vp.name, 'piilotettu välilehti pysäyttää pelin', (await state(page)).paused);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.locator('#resumeBtn').click();

    // kaikki kuusi konetta ja ympäristöä: automaattikuski ajaa, kuvat talteen
    await page.evaluate(() => window.__game.autoplay(true));
    const envs = new Set();
    for (let mi = 0; mi < 6; mi++) {
      await page.evaluate((i) => { window.__game.sim.round.timeLeft = 600; window.__game.jump(i); }, mi);
      await page.waitForTimeout(5200);
      st = await state(page);
      envs.add(st.env);
      check(vp.name, `kone ${mi + 1} ja sen ympäristö piirtyvät`, st.machine === mi && !!st.cargo);
      await shot(`6-machine${mi + 1}`);
    }
    check(vp.name, 'kuusi eri ympäristöä', envs.size === 6, [...envs].join(','));
    // konevaihdon animaatio
    await page.evaluate(() => { window.__game.jump(0); window.__game.sim.round.lifts = 2; });
    let sawTransition = false;
    for (let i = 0; i < 300 && !sawTransition; i++) {
      await page.waitForTimeout(100);
      st = await state(page);
      if (st.phase === 'transition') {
        sawTransition = true;
        await page.waitForTimeout(750);
        await shot('7-upgrade');
      }
    }
    check(vp.name, 'konevaihdon animaatio käynnistyy kolmannen noston jälkeen', sawTransition);
    await page.waitForTimeout(2500);
    check(vp.name, 'vaihdon jälkeen käytössä seuraava kone', (await state(page)).machine === 1);
    await page.evaluate(() => window.__game.autoplay(false));
  }

  // --- Kierroksen loppu ja tulosruutu
  const scoreBefore = (await state(page)).score;
  await page.evaluate(() => { window.__game.autoplay(false); window.__game.sim.round.timeLeft = 0.4; });
  await page.waitForFunction(() => window.__game.screen() === 'results', null, { timeout: 15000 });
  await page.waitForTimeout(900);
  await shot('8-results');
  const res = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const inView = (e) => { const r = e.getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1; };
    const primaries = [...document.querySelectorAll('#results .btn')];
    return {
      call: q('#callBtn').innerText.trim(), callHref: q('#callBtn').getAttribute('href'), again: q('#againBtn').innerText.trim(),
      primaries: primaries.length, link: q('#results .brand a').href, linkText: q('#results .brand a').innerText.trim(),
      foot: q('#results .foot').innerText.trim(), evalText: q('#resEval').innerText.trim(), score: q('#resScore').innerText.trim(),
      lifts: q('#resLifts').innerText.trim(), machine: q('#resMachine').innerText.trim(), brand: q('#results .brand strong').innerText.trim(),
      fits: inView(q('#callBtn')) && inView(q('#againBtn')) && inView(q('#resScore')) && inView(q('#results .foot')),
      hudHidden: getComputedStyle(q('#hud')).opacity === '0',
    };
  });
  check(vp.name, 'tulosruutu: "Call a Pro?" vie sivulle nostouotila.fi', res.call === 'Call a Pro? nostouotila.fi' && res.callHref === 'https://www.nostouotila.fi/', `${res.call} → ${res.callHref}`);
  check(vp.name, 'tulosruutu: "Play again" ja tasan kaksi pääpainiketta', res.again === 'Play again' && res.primaries === 2);
  check(vp.name, 'tulosruutu: linkki nostouotila.fi', res.link === 'https://www.nostouotila.fi/' && res.linkText === 'nostouotila.fi');
  check(vp.name, 'tulosruutu: alateksti', res.foot === 'Oikeissa nostoissa kannattaa luottaa ammattilaiseen.');
  check(vp.name, 'tulosruutu: pisteet, nostot, kone, arvio, brändi', res.score.endsWith('€') && Number(res.lifts) >= 2 && res.machine.startsWith('Merlo') && res.evalText.length > 8 && /uotila/i.test(res.brand), JSON.stringify([res.score, res.lifts, res.machine, res.evalText]));
  check(vp.name, 'tulosruutu mahtuu ruutuun', res.fits);
  check(vp.name, 'ennätys tallentuu (LocalStorage)', await page.evaluate((s) => {
    const raw = JSON.parse(localStorage.getItem('nostouotila.peli.v1') ?? '{}');
    return raw.records && raw.records.bestScore === s && raw.records.rounds === 1;
  }, scoreBefore));
  check(vp.name, 'uusi ennätys ilmoitetaan', scoreBefore > 0 ? await page.locator('#resRecord').isVisible() : true);

  // --- Uusi kierros alkaa heti
  await page.locator('#againBtn').click();
  await page.waitForTimeout(600);
  st = await state(page);
  check(vp.name, '"Play again" aloittaa uuden kierroksen heti', st.screen === 'playing' && st.mode === 'playing' && st.score === 0 && st.lifts === 0 && st.mistakes === 0 && st.timeLeft > 58 && st.machine === 0);

  if (vp.full) {
    // --- Liian raju ajo katkaisee puomin: kierros päättyy ja tulosruutu kertoo syyn
    await page.waitForTimeout(1200);
    st = await state(page);
    let p0 = await toScreen(page, st.cargo.x, st.cargo.y);
    await pointer.down(p0.x, p0.y);
    await page.waitForTimeout(600);
    const a = await toScreen(page, 1050, -260);
    const b = await toScreen(page, 300, -260);
    let sawWarn = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 70000) {
      const k = Math.floor((Date.now() - t0) / 550) % 2;
      await pointer.move(k ? a.x : b.x, a.y);
      await page.waitForTimeout(40);
      if (!sawWarn && await page.evaluate(() => window.__game.sim.strain > 0.36)) {
        sawWarn = true;
        await shot('8b-strain');
      }
      if (await page.evaluate(() => window.__game.sim.craneBroken)) break;
    }
    await pointer.up();
    check(vp.name, 'raju ajo näyttää rasitusvaroituksen', sawWarn);
    await page.waitForTimeout(500);
    await shot('8c-crane-break');
    check(vp.name, 'puomi katkeaa liian rajusta ajosta', await page.evaluate(() => window.__game.sim.craneBroken));
    await page.waitForFunction(() => window.__game.screen() === 'results', null, { timeout: 15000 });
    await page.waitForTimeout(800);
    await shot('8d-crane-results');
    const wr = await page.evaluate(() => ({
      banner: !document.getElementById('wreck').hidden && document.querySelector('#wreck strong').innerText.trim(),
      reason: document.getElementById('resReason').innerText.trim(),
      call: document.getElementById('callBtn').innerText.trim(),
    }));
    check(vp.name, 'tulosruutu kertoo koneen hajonneen', /kone hajosi/i.test(wr.banner || '') && /kone hajosi/i.test(wr.reason) && wr.call === 'Call a Pro? nostouotila.fi', JSON.stringify(wr));
  }

  // --- Mykistys säilyy
  if (await page.evaluate(() => window.__game.screen() === 'results')) await page.locator('#againBtn').click();
  await page.locator('#soundBtn').click();
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  await page.waitForTimeout(500);
  check(vp.name, 'mykistys säilyy latauksen yli', (await page.locator('#soundBtn').getAttribute('aria-pressed')) === 'false');
  check(vp.name, 'oma ennätys näkyy aloitusruudussa', (await page.locator('#bestScore').innerText()).replace(/\D/g, '') === String(scoreBefore));
  if (vp.full) await shot('9-start-with-record');

  check(vp.name, 'ei konsolivirheitä', errors.length === 0, errors.slice(0, 3).join(' | '));
  check(vp.name, 'ei ulkoisia latauksia', external.length === 0, external.slice(0, 3).join(' | '));
  check(vp.name, 'ei epäonnistuneita latauksia', failed.length === 0, failed.slice(0, 3).join(' | '));
  await ctx.close();
}

await browser.close();
server.close();
const total = results.length;
console.log(`\n${total - failures}/${total} tarkistusta läpi. Kuvat: e2e-shots/`);
process.exit(failures ? 1 : 0);
