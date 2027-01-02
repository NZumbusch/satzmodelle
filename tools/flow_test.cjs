// End-to-end test of the practice flow in a real browser, with the SYNTHETIC demo library and a simulated microphone.
// Usage: (cd app && npx vite build)
//        python3 -I tools/make_demo_library.py /tmp/demo --zip /tmp/demo.zip
//        node tools/flow_test.cjs app/dist /tmp/demo.zip [part of a test name]   (needs Playwright)
//        BROWSER=webkit runs it in Safari's engine as an iPhone, without the tests that need a microphone
const playwright = require('playwright');
const WEBKIT = process.env.BROWSER === 'webkit';
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');

const [dir, zip, only] = [path.resolve(process.argv[2]), path.resolve(process.argv[3]), process.argv[4]];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  const f = path.join(dir, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(dir) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});

// count open microphones; "document.hidden" can be switched
const INIT = () => {
  window.__mics = 0; window.__asked = 0;
  if (!navigator.mediaDevices?.getUserMedia) return;
  const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => {
    window.__asked++;
    if (window.__noMic) throw new DOMException('', 'NotAllowedError');
    const s = await get(c);
    window.__mics++;
    for (const t of s.getTracks()) { const stop = t.stop.bind(t); t.stop = () => { if (t.readyState === 'live') window.__mics--; stop(); }; }
    return s;
  };
};
const button = (p, name, exact = true) => p.getByRole('button', { name, exact });
/** answers in the round of Satzmodelle: what the bass does, the name, then the variant where there are several */
const LEAPS = 'Sprünge, sinkend', FOURTHS = 'Quartfall, Parallelismus', SIXTHS = 'Fauxbourdon, 7-6';
const parallelismus = async (p) => { await button(p, LEAPS).click(); await button(p, FOURTHS).click(); const v = button(p, 'Parallelismus'); if (await v.count()) await v.click(); };
const attempts = (p) => p.evaluate(() => new Promise((res) => {
  const o = indexedDB.open('satzmodelle');
  o.onsuccess = () => { const q = o.result.transaction('attempts').objectStore('attempts').getAll(); q.onsuccess = () => { o.result.close(); res(q.result.sort((a, b) => a.startedAt.localeCompare(b.startedAt))); }; };
}));
const recordings = (p) => p.evaluate(() => new Promise((res) => {
  const o = indexedDB.open('satzmodelle');
  o.onsuccess = () => { const q = o.result.transaction('recordings').objectStore('recordings').getAll(); q.onsuccess = () => { o.result.close(); res(q.result.map((r) => ({ id: r.id, modelId: r.modelId, size: r.blob.size, duration: r.duration }))); }; };
}));
const settings = (p, change) => p.evaluate((c) => {
  const k = 'satzmodelle.settings.v2', s = JSON.parse(localStorage.getItem(k) ?? '{}');
  localStorage.setItem(k, JSON.stringify({ ...s, ...c }));
}, change).then(() => p.reload());
const ready = (p) => p.locator('.task .icon.big').waitFor();
const loaded = (p) => p.locator('.task .icon.big:not([disabled])').waitFor();
async function record(p, ms = 700) {
  await p.locator('.takes .rec').click();
  await p.locator('.takes .live').waitFor();
  await p.waitForTimeout(ms);
  await p.locator('.takes .live').click();
  await p.locator('.takes li.on').waitFor();
}
const submit = async (p) => { await button(p, 'Abgeben').click(); await p.getByRole('heading', { name: 'Vergleichen' }).waitFor(); };
const next = async (p) => { await p.locator('.nextbar .go').click(); };
/** The questions of a round with their scores, from the history. */
async function lookBack(p, kind, n) {
  await to(p, 'history');
  await p.locator('.arow', { hasText: kind }).first().click();
  await button(p, 'Aufgaben und Noten ansehen').click();
  await p.locator('.card li').nth(n - 1).waitFor();
  assert.equal(await p.locator('.card li').count(), n);
  await p.locator('.card li button').first().click();
  await p.locator('.score svg').first().waitFor();
  await hear(p, false);
  await p.getByRole('button', { name: /^Akkord 1 hören/ }).first().click();
}
/** one page of the settings */
const setting = async (p, page) => { await to(p, 'settings'); await p.locator(`[data-page=${page}]`).click(); };
/** the right degrees of the bass in a solution */
const bassOf = (p) => p.locator('.steps [data-good]').evaluateAll((x) => x.map((e) => e.dataset.good));
/** opens everything that is folded up on a screen */
/** Stops what sounds: the button for playing is the one for stopping meanwhile. */
async function quiet(p) {
  await p.locator('.bar .play').waitFor();
  if (await button(p, 'Stopp').count()) await button(p, 'Stopp').click({ timeout: 3000 }).catch(() => {});
}
async function hear(p, cadence) {
  await quiet(p);
  await p.getByRole('checkbox', { name: 'Kadenz', exact: true }).setChecked(cadence);
  await button(p, cadence ? 'Mit Kadenz hören' : 'Ohne Kadenz hören').click();
}
const unfold = async (p) => { const closed = p.locator('details.fold:not([open]) > summary'); while (await closed.count()) await closed.first().click(); };
/** The navigation: open beside the screen where there is room, else a drawer, behind the way back on deeper screens. */
const menu = async (p) => {
  for (let i = 0; i < 5 && !(await p.locator('.side.fixed').count()); i++) {
    if (await p.locator('.side.open').count()) return;
    const open = button(p, 'Menü'); const deep = !(await open.count());
    await (deep ? button(p, 'Zurück') : open).click();
    await p.waitForTimeout(300);
    if (deep && await p.locator('dialog[open], [role=dialog], [role=alertdialog]').count()) return;
  }
};
const to = async (p, id) => { await menu(p); await p.locator(`[data-nav=${id}]`).click(); };
const style = async (p, id) => { await menu(p); await p.locator(`[data-style=${id}]`).click(); if (await p.locator('.side.open:not(.fixed)').count()) { await p.keyboard.press('Escape'); await p.locator('.side:not(.open)').waitFor({ state: 'attached' }); } };
const area = async (p, id) => { await to(p, 'start'); await p.locator(`[data-area=${id}]`).click(); };
async function start(p, kind = 'Frei üben') {
  await area(p, 'replay');
  await p.getByRole('radio', { name: new RegExp('^' + kind) }).click();
  await p.locator('.go .btn.big').click();
  await ready(p);
}
async function openPiece(p, title) {
  await area(p, 'replay');
  await button(p, 'Bibliothek').click();
  const gate = button(p, 'Trotzdem anzeigen');
  await gate.or(p.getByRole('searchbox')).first().waitFor();
  if (await gate.count()) await gate.click();
  await p.locator('.item', { hasText: title }).first().click();
}
const practisePiece = async (p, title) => { await openPiece(p, title); await button(p, 'Dieses Modell üben').click(); await ready(p); };
const dialog = (p) => p.locator('dialog[open]');
const openConcert = async (p) => { await area(p, 'concerts'); await p.locator('.item', { hasText: 'Demo-Konzert' }).click(); };
const group = (p, name) => p.getByRole('group', { name });
const part = (p, label) => p.locator(`[data-part="${label}"]`);
const library = { filter: { order: 'library' } };

const tests = {
  async 'practise, submit one take, compare, rate, summary, history'(p) {
    await settings(p, library);
    await start(p);
    assert.equal(await p.locator('.practice').getByText('Demo-Kadenzen').count(), 0, 'category is hidden');
    assert.equal(await button(p, 'Abgeben').isDisabled(), true);
    await record(p); await record(p); await record(p);
    await button(p, 'Aufnahme 3 verwerfen').click();
    await p.getByRole('radio', { name: /Aufnahme 1/ }).click();
    await submit(p);
    const [r] = await recordings(p);
    assert.equal((await recordings(p)).length, 1);
    assert.ok(r.size > 0);
    let [a] = await attempts(p);
    assert.deepEqual([a.state, a.takeCount, a.recordingIds, r.modelId], ['submitted', 3, [r.id], a.modelId]);
    assert.equal(await p.locator('.nextbar .go').isDisabled(), true, 'next needs a rating');
    await button(p, 'Geschafft').click(); await button(p, 'Teilweise').click();
    await p.locator('.nextbar .go:not([disabled])').waitFor();
    [a] = await attempts(p);
    assert.deepEqual([a.state, a.rating], ['rated', 'partly']);
    await next(p); await ready(p);
    assert.equal(await p.locator('.takes li').count(), 0, 'no earlier recordings');
    while (await p.locator('.task').count()) {
      const title = await p.locator('.count').innerText();
      await button(p, 'Überspringen').click();
      // between two pieces neither the task nor the summary is there for a moment
      await p.waitForFunction((x) => (document.querySelector('.task') && document.querySelector('.count')?.innerText !== x) || document.body.innerText.includes('Sitzung beendet'), title);
    }
    await p.getByText('0 geschafft, 1 teilweise, 0 noch nicht').waitFor();
    await p.locator('.arow').first().click();
    await p.getByRole('heading', { name: 'Vergleichen' }).waitFor();
    await button(p, 'Zurück').click();
    await p.getByText('Sitzung beendet').waitFor();
    await to(p, 'history');
    assert.equal(await p.locator('.arow').count(), (await attempts(p)).length);
  },

  async 'own recording plays at 100 %, whatever the default speed'(p) {
    await settings(p, { defaultSpeed: 0.7, ...library });
    await start(p); await loaded(p);
    await p.locator('.task .badge', { hasText: '70 %' }).waitFor();
    await record(p);
    assert.equal(await p.locator('.takes .player .badge').count(), 0);
    await submit(p);
    await p.getByRole('tab', { name: 'Meine Aufnahme' }).waitFor();
    assert.equal(await p.locator('.left .player .badge', { hasText: '%' }).count(), 0);
  },

  async 'nothing plays while recording, and recording stops playback'(p) {
    await practisePiece(p, 'Kleine Kadenz'); await loaded(p);
    await p.locator('.task .icon.big').click();
    await p.locator('.task').getByRole('button', { name: 'Pause' }).waitFor();
    await p.locator('.takes .rec').click(); await p.locator('.takes .live').waitFor();
    await p.locator('.task').getByRole('button', { name: 'Abspielen' }).waitFor();
    assert.equal(await p.locator('.task .icon.big').isDisabled(), true);
    assert.equal(await p.locator('.keybtn').isDisabled(), true);
    await p.locator('body').press('Space');
    await p.waitForTimeout(150);
    assert.equal(await p.locator('.task').getByRole('button', { name: 'Pause' }).count(), 0);
    assert.equal(await button(p, 'Abgeben').isDisabled(), true, 'cannot submit while recording');
  },

  async 'double tap opens one microphone and releases it'(p) {
    await start(p);
    await p.locator('.takes .rec').evaluate((b) => { b.click(); b.click(); });
    await p.locator('.takes .live').waitFor();
    assert.equal(await p.evaluate(() => window.__asked), 1);
    await p.waitForTimeout(400);
    await p.locator('.takes .live').click(); await p.locator('.takes li.on').waitFor();
    assert.equal(await p.evaluate(() => window.__mics), 0);
  },

  async 'going to the background stops and keeps the take'(p) {
    await start(p);
    await p.locator('.takes .rec').click(); await p.locator('.takes .live').waitFor();
    await p.waitForTimeout(500);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.locator('.takes li.on').waitFor();
    assert.equal(await p.evaluate(() => window.__mics), 0);
  },

  async 'leaving with takes asks; the rest of the session can be continued'(p) {
    await settings(p, library);
    await start(p);
    const first = (await attempts(p))[0].modelId;
    await p.locator('.takes .rec').click(); await p.locator('.takes .live').waitFor();
    await button(p, 'Zurück').click();
    await dialog(p).getByRole('button', { name: 'Weiter üben' }).click();
    assert.equal(await p.locator('.takes .live').count(), 1);
    await button(p, 'Zurück').click();
    await dialog(p).getByRole('button', { name: 'Verlassen' }).click();
    await to(p, 'stats');
    await p.getByRole('tab', { name: 'Nachspielen' }).waitFor();
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => window.__mics), 0);
    assert.deepEqual((await attempts(p)).map((a) => a.state), ['abandoned']);
    assert.equal((await recordings(p)).length, 0);
    await to(p, 'start');
    await button(p, 'Fortsetzen').click(); await ready(p);
    const list = await attempts(p);
    assert.equal(list.length, 2);
    assert.notEqual(list[1].modelId, first);
    await p.reload(); // the app is closed in the middle of an exercise
    await button(p, 'Fortsetzen').click(); await ready(p);
    assert.deepEqual((await attempts(p)).map((a) => a.state), ['abandoned', 'abandoned', 'practising']);
  },

  async 'leaving while comparing: rate later from the history'(p) {
    await start(p); await record(p); await submit(p);
    await to(p, 'history');
    await p.locator('.arow', { hasText: 'Nicht bewertet' }).click();
    await p.getByText('Noch nicht bewertet.').waitFor();
    await p.getByRole('tab', { name: 'Meine Aufnahme' }).waitFor();
    await button(p, 'Geschafft').click();
    await p.locator('dd.yes').waitFor();
    assert.equal((await attempts(p))[0].rating, 'yes');
    await button(p, 'Zurück').click();
    await p.locator('.arow').waitFor(); // back in the history, not in the overview
  },

  async 'repeating a session with one exercise starts a new attempt with its conditions'(p) {
    await settings(p, { filter: { order: 'library', warmups: false }, sessionSize: 1, exam: { plays: 1, timerMin: 5, timerAllow: 'none' } });
    await start(p, 'Prüfung');
    await button(p, 'Überspringen').click();
    await button(p, 'Neuer Durchgang').click(); await ready(p);
    const a = (await attempts(p)).at(-1);
    assert.equal((await attempts(p)).length, 2);
    assert.deepEqual([a.state, a.kind, a.conditions.timerMin, a.conditions.plays], ['practising', 'exam', 5, 1]);
    await p.getByText(/Hilfen in 4:5\d/).waitFor();
  },

  async 'exam: limited plays, locked hints and giving up, tally of recordings'(p) {
    await settings(p, { exam: { plays: 1, timerMin: 5, timerAllow: 'skeleton' }, filter: { order: 'library', warmups: false } });
    await start(p, 'Prüfung'); await loaded(p);
    assert.equal(await p.getByRole('button', { name: /^Aufgeben/ }).isDisabled(), true);
    assert.equal(await button(p, 'Anfang zeigen').isDisabled(), true);
    await button(p, 'Gerüst zeigen').click();
    await p.locator('[data-hint=skeleton] .player').waitFor();
    await p.locator('.task .icon.big').click(); await p.waitForTimeout(200); await p.locator('.task .icon.big').click();
    await p.getByText('Keine Durchgänge mehr').waitFor();
    assert.equal(await p.locator('.task .icon.big').isDisabled(), true);
    await record(p, 400); await button(p, 'Aufnahme 1 verwerfen').click(); await record(p, 400);
    assert.equal(await p.locator('.tally i').count(), 2, 'discarded recordings stay counted');
    await submit(p);
    const [a] = await attempts(p);
    assert.deepEqual([a.playCount, a.takeCount, a.hints, a.help], [1, 2, ['skeleton'], 15]);
  },

  async 'exam conditions do not apply when practising from the library'(p) {
    await settings(p, { start: 'exam', exam: { plays: 1, timerMin: 20, timerAllow: 'none' } });
    await practisePiece(p, 'Kleine Kadenz');
    assert.equal(await button(p, 'Anfang zeigen').isDisabled(), false);
    const [a] = await attempts(p);
    assert.deepEqual([a.kind, a.conditions.plays, a.conditions.timerMin], ['free', 0, 0]);
  },

  async 'hints in any order, fixed places; the solution does not depend on the settings'(p) {
    await settings(p, { hints: { order: ['start', 'degrees', 'skeleton'], enabled: { start: false, degrees: true, skeleton: true } } });
    await practisePiece(p, 'Kleine Kadenz');
    const order = () => p.locator('[data-hint]').evaluateAll((x) => x.map((e) => e.dataset.hint));
    assert.deepEqual(await order(), ['degrees', 'skeleton']);
    await button(p, 'Gerüst zeigen').click();
    await p.locator('[data-hint=skeleton] .player').waitFor();
    assert.deepEqual(await order(), ['degrees', 'skeleton']);
    assert.equal(await p.getByText('Partitur').count(), 0);
    await button(p, 'Aufgeben').click();
    await dialog(p).getByRole('button', { name: 'Aufgeben' }).click();
    await p.getByRole('heading', { name: 'Partitur' }).waitFor();
    await p.locator('dd', { hasText: 'Kleine Kadenz' }).waitFor();
    const [a] = await attempts(p);
    assert.deepEqual([a.rating, a.gaveUp], ['no', true]);
    assert.equal(await button(p, 'Geschafft').count(), 0, 'rating is fixed');
  },

  async 'all hints and "geschafft" is not secure'(p) {
    for (let i = 0; i < 2; i++) {
      await practisePiece(p, 'Kleine Kadenz');
      for (const h of ['Anfang', 'Stufen', 'Gerüst']) await button(p, `${h} zeigen`).click();
      await record(p, 300); await submit(p); await button(p, 'Geschafft').click(); await p.locator('.nextbar .go:not([disabled])').click();
    }
    await to(p, 'stats');
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
    assert.match(await p.locator('.legend li', { hasText: /^sicher/ }).innerText(), /0$/);
  },

  async 'space plays the exercise, not the skeleton'(p) {
    await practisePiece(p, 'Kleine Kadenz'); await loaded(p);
    await button(p, 'Gerüst zeigen').click();
    await p.locator('[data-hint=skeleton] .icon.big:not([disabled])').waitFor();
    await p.locator('body').press('Space');
    await p.locator('.task').getByRole('button', { name: 'Pause' }).waitFor();
    assert.equal(await p.locator('[data-hint=skeleton]').getByRole('button', { name: 'Pause' }).count(), 0);
  },

  async 'transposing: pictures of notes say which key they are in'(p) {
    await practisePiece(p, 'Kleine Kadenz'); await loaded(p);
    await button(p, 'Anfang zeigen').click();
    assert.equal(await p.getByText(/^Noten in .*, du hörst/).count(), 0);
    await p.locator('.task').getByRole('button', { name: 'Wiedergabe-Optionen' }).click();
    await p.locator('.task').getByRole('button', { name: 'Höher' }).click();
    await p.getByText(/^Noten in .*, du hörst/).first().waitFor();
  },

  async 'without a microphone the exercise can still be submitted'(p) {
    await start(p);
    assert.equal(await button(p, 'Ohne Aufnahme abgeben').count(), 0);
    await p.evaluate(() => { window.__noMic = true; });
    await p.locator('.takes .rec').click();
    await button(p, 'Ohne Aufnahme abgeben').click();
    await dialog(p).getByRole('button', { name: 'Ohne Aufnahme abgeben' }).click();
    await p.getByText('Ohne Aufnahme abgegeben.').waitFor();
    assert.equal((await attempts(p))[0].withoutRecording, true);
  },

  async 'concert: plays are limited, count when they start, and survive a restart'(p) {
    await openConcert(p);
    await group(p, 'Ganzes').getByRole('button', { name: '1×' }).click();
    await group(p, 'Jeder Abschnitt').getByRole('button', { name: '2×' }).click();
    await button(p, 'Diktat beginnen').click();
    assert.equal(await p.getByRole('heading', { name: 'Lösung' }).count(), 0, 'no solution while writing');
    await part(p, 'Ganzes').getByRole('button').click();
    await part(p, 'Ganzes').getByText('keine Durchgänge mehr').waitFor();
    assert.equal(await part(p, 'Solo 1').getByRole('button').isDisabled(), true, 'one recording at a time');
    assert.equal(await p.locator('input[type=range]').count(), 0, 'no seeking');
    await button(p, 'Stopp').click();
    assert.equal(await part(p, 'Ganzes').getByRole('button').isDisabled(), true, 'a stopped play is used up');
    await part(p, 'Tutti 1').getByRole('button').click(); // runs to its end
    await part(p, 'Tutti 1').getByText('noch 1 von 2').waitFor();
    await part(p, 'Tutti 1').locator('progress').waitFor({ state: 'detached' });
    await p.reload();
    await area(p, 'concerts'); await p.getByText('läuft').waitFor();
    await p.locator('.item', { hasText: 'Demo-Konzert' }).click();
    await part(p, 'Tutti 1').getByText('noch 1 von 2').waitFor();
    assert.equal(await part(p, 'Ganzes').getByRole('button').isDisabled(), true);
  },

  async 'concert: finishing opens the solution, a new attempt starts again'(p) {
    await openConcert(p);
    await group(p, 'Ganzes').getByRole('button', { name: 'unbegrenzt' }).click();
    await button(p, 'Diktat beginnen').click();
    await part(p, 'Ganzes').getByRole('button').click();
    await button(p, 'Pause').click();
    await button(p, 'Weiter').click();
    await part(p, 'Ganzes').getByText('1× gehört').waitFor();
    await button(p, 'Fertig').click();
    await dialog(p).getByRole('button', { name: 'Weiter schreiben' }).click();
    assert.equal(await p.getByRole('heading', { name: 'Lösung' }).count(), 0);
    await button(p, 'Fertig').click();
    await dialog(p).getByRole('button', { name: 'Fertig' }).click();
    await p.getByRole('button', { name: 'Lösung' }).locator('img').waitFor();
    await p.getByText('Ganzes 1× · Abschnitte zusammen 0×').waitFor();
    await button(p, 'Neuer Versuch').click();
    assert.equal(await p.getByRole('heading', { name: 'Lösung' }).count(), 0);
    await button(p, 'Diktat beginnen').click();
    await part(p, 'Ganzes').getByText('0× gehört').waitFor();
  },

  async 'concert: a whole movement is tapped along, put right and compared'(p) {
    await to(p, 'start'); await style(p, 'classic');
    await area(p, 'concerts'); await p.locator('.item', { hasText: 'Demo-Satz' }).click();
    await p.getByRole('checkbox', { name: 'Kadenzen' }).check();
    await button(p, 'Beginnen').click();
    await p.getByText('Zu finden: Tonarten 3 · Besondere Akkorde 1 · Kadenzen 4').waitFor();
    const keys = group(p, 'Tonarten');
    assert.equal(await keys.getByRole('button', { name: 'G-Dur' }).isDisabled(), true, 'nothing sounds yet');
    await p.getByRole('button', { name: /abspielen/ }).click();
    await p.waitForFunction(() => parseFloat(document.querySelector('.head')?.style.left) > 7);
    await button(p, 'Neapolitaner').click();
    await keys.getByRole('button', { name: 'F-Dur' }).click();
    await button(p, 'Rückgängig').click();
    await button(p, 'Pause').click();
    // afterwards: a place on the time line, the key, then its edge
    const at = async (share) => { const b = await p.locator('.track').boundingBox(); await p.locator('.track').click({ position: { x: b.width * share, y: 10 } }); };
    for (const [share, name] of [[0.27, 'G-Dur'], [0.52, 'a-Moll'], [0.9, 'C-Dur']]) { await at(share); await keys.getByRole('button', { name, exact: true }).click(); }
    const edge = p.getByRole('slider', { name: 'Beginn von C-Dur' });
    const before = Number(await edge.getAttribute('aria-valuenow'));
    await edge.press('ArrowLeft');
    await p.waitForFunction((n) => Number(document.querySelector('.edge:last-of-type')?.getAttribute('aria-valuenow')) < n, before);
    await p.reload();
    await area(p, 'concerts'); await p.locator('.item', { hasText: 'Demo-Satz' }).click();
    await p.getByRole('slider').nth(2).waitFor(); // the taps are kept
    await button(p, 'Fertig').click();
    await dialog(p).getByRole('button', { name: 'Fertig' }).click();
    await p.getByRole('heading', { name: 'Ergebnis' }).waitFor();
    assert.deepEqual(await p.locator('.points b').allInnerTexts().then((x) => x.slice(0, 3)), ['3/3', '1/1', '0/4']);
    await p.locator('.finding.missed').first().click();
    await p.locator('.bars svg').first().waitFor();
    await to(p, 'stats'); await p.getByRole('tab', { name: 'Ganze Stücke' }).click();
    await p.getByRole('cell', { name: '4', exact: true }).waitFor();
  },

  async 'concert: in the very hard level nothing can be changed after the only play'(p) {
    await to(p, 'start'); await style(p, 'classic');
    await area(p, 'concerts'); await p.locator('.item', { hasText: 'Demo-Satz' }).click();
    await button(p, 'sehr schwer').click();
    await button(p, 'Beginnen').click();
    await p.getByRole('button', { name: /abspielen/ }).click();
    await group(p, 'Tonarten').getByRole('button', { name: 'G-Dur' }).click();
    await button(p, 'Stopp').click();
    await p.getByText('Jetzt lässt sich nichts mehr ändern.').waitFor();
    assert.equal(await p.getByRole('button', { name: /abspielen/ }).isDisabled(), true);
    assert.equal(await group(p, 'Tonarten').getByRole('button', { name: 'F-Dur' }).isDisabled(), true);
    assert.equal(await p.getByRole('slider').count(), 0);
  },

  async 'classical style: models on the piano, one and three in a row, and progressions'(p) {
    await to(p, 'start'); await style(p, 'classic');
    assert.equal(await p.locator('[data-area=replay]').count(), 0, 'only what the style has');
    await area(p, 'concerts'); await p.getByText('Demo-Satz').waitFor();
    assert.equal(await p.getByText('Demo-Konzert').count(), 0);
    await button(p, 'Ein Stück in Barock ansehen').click(); await p.getByText('Demo-Konzert').waitFor();
    await style(p, 'classic');
    await area(p, 'hearing');
    assert.equal(await p.getByRole('button', { name: 'Vivaldi-Abschnitte' }).count(), 0);
    await button(p, 'Satzmodelle').click(); await button(p, 'mittel').click();
    await p.getByRole('button', { name: /Aufgaben starten/ }).click();
    const models = group(p, 'Welches Modell?');
    assert.equal(await models.getByRole('button').count(), 8);
    await models.getByRole('button', { name: 'Prinner' }).click();
    await p.locator('.sheet svg').first().waitFor();
    await p.getByText('Nur das Gerüst').click(); await p.locator('.sheet svg').first().waitFor();
    await button(p, 'Weiter').click(); await p.getByText('Aufgabe 2 von').waitFor();
    await button(p, 'Auswahl ändern').click();
    await button(p, 'sehr schwer').click(); await p.getByRole('button', { name: /Aufgaben starten/ }).click();
    for (const n of ['Meyer', 'Fonte', 'Ponte']) await p.getByRole('button', { name: n, exact: true }).click();
    await button(p, 'Prüfen').click(); await p.locator('.sheet svg').first().waitFor();
    await button(p, 'Auswahl ändern').click();
    // special chords: one, then two in a row
    await button(p, 'Besondere Akkorde').click(); await button(p, 'mittel').click(); await p.getByRole('button', { name: /Aufgaben starten/ }).click();
    const chords = group(p, 'Welcher besondere Akkord?');
    assert.equal(await chords.getByRole('button').count(), 5);
    await chords.getByRole('button', { name: 'Übermässiger Sextakkord' }).click(); await p.locator('.sheet svg').first().waitFor();
    await button(p, 'Auswahl ändern').click(); await button(p, 'sehr schwer').click(); await p.getByRole('button', { name: /Aufgaben starten/ }).click();
    for (const n of ['Deutscher Sextakkord', 'Neapolitaner']) await p.getByRole('button', { name: n, exact: true }).click();
    await button(p, 'Prüfen').click(); await p.locator('.sheet svg').first().waitFor();
    await button(p, 'Auswahl ändern').click();
    await button(p, 'Folgen').click(); await p.getByRole('button', { name: /Aufgaben starten/ }).click();
    await p.getByRole('button', { name: 'Anhalten' }).or(p.getByRole('button', { name: 'Stopp' })).first().waitFor();
    // another style while an exercise of this one was the last
    await button(p, 'Auswahl ändern').click(); await button(p, 'Satzmodelle').click(); await to(p, 'start');
    await style(p, 'baroque'); await area(p, 'hearing'); await p.locator('.kind.on', { hasText: 'Satzmodelle' }).waitFor();
    await to(p, 'history'); await p.locator('.arow').first().click();
    await button(p, 'Aufgaben und Noten ansehen').click();
    await p.locator('li > button[aria-expanded]').first().click(); await p.locator('.sheet svg').first().waitFor();
  },

  async 'concert: giving up shows no solution; attempts can be deleted'(p) {
    await openConcert(p);
    await button(p, 'Diktat beginnen').click();
    assert.equal(await button(p, 'Versuch abbrechen').count(), 0, 'nothing to give up before the first play');
    await part(p, 'Tutti 1').getByRole('button').click();
    await button(p, 'Versuch abbrechen').click();
    await dialog(p).getByRole('button', { name: 'Versuch abbrechen' }).click();
    await button(p, 'Diktat beginnen').waitFor();
    assert.equal(await p.getByRole('heading', { name: 'Lösung' }).count(), 0);
    await p.getByText('abgebrochen').waitFor();
    await area(p, 'concerts'); await p.locator('.item', { hasText: 'Demo-Konzert' }).getByText('neu', { exact: true }).waitFor();
    await p.locator('.item', { hasText: 'Demo-Konzert' }).click();
    await button(p, 'Diktat beginnen').click();
    await part(p, 'Tutti 1').getByRole('button').click();
    await button(p, 'Fertig').click(); await dialog(p).getByRole('button', { name: 'Fertig' }).click();
    const del = p.getByRole('button', { name: /^Versuch vom .* löschen$/ });
    await del.nth(1).waitFor();
    assert.equal(await del.count(), 2);
    for (const left of [1, 0]) {
      await del.first().click();
      await dialog(p).getByRole('button', { name: 'Löschen' }).click();
      await dialog(p).waitFor({ state: 'detached' });
      await p.waitForFunction((n) => document.querySelectorAll('.past li').length === n, left);
    }
    await button(p, 'Diktat beginnen').waitFor();
    await area(p, 'concerts'); await p.locator('.item', { hasText: 'Demo-Konzert' }).getByText('neu', { exact: true }).waitFor();
  },

  async 'degrees: a round of bass notes with feedback, then the result'(p) {
    await area(p, 'hearing');
    await button(p, '10 Aufgaben starten').click();
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      await button(p, 'Stufe 5').click();
      const text = await p.getByRole('status').innerText();
      assert.match(text, /^(Richtig|Falsch)\s+Stufe [145]/);
      await button(p, 'Stufe 1').click(); // only plays now
      assert.equal(await p.getByRole('status').innerText(), text);
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    await p.getByRole('heading', { name: /von 10 richtig/ }).waitFor();
    await p.getByText('verwechselt mit 5').first().waitFor();
    await button(p, 'Noch eine Runde').click();
    await p.getByText('Aufgabe 1 von 10').waitFor();
  },

  async 'degrees: progressions with modulation'(p) {
    await area(p, 'hearing');
    await button(p, 'Folgen').click();
    await button(p, 'eigene Wahl').click();
    await p.getByRole('checkbox', { name: 'Manche Folgen modulieren' }).check();
    await button(p, '10 Aufgaben starten').click();
    assert.equal(await button(p, 'Prüfen').isDisabled(), true);
    for (const d of ['1', '4', '5', '6', '1']) await button(p, `Stufe ${d}`).click();
    assert.equal(await button(p, 'Prüfen').isDisabled(), false, 'no question left that would tell about a modulation');
    // the new key begins in the band below the degrees
    const keys = p.locator('.band .part'), dots = p.locator('.band button.dot'), begin = async (i) => button(p, `Ab Akkord ${i} neue Tonart`).click();
    assert.deepEqual([await keys.count(), await dots.count()], [1, 4]);
    await begin(4);
    await button(p, 'Abbrechen').click({ position: { x: 300, y: 5 } });
    assert.equal(await keys.count(), 1, 'closed without a choice');
    await begin(4);
    await p.getByRole('menuitemradio', { name: /^nach V, / }).click();
    assert.deepEqual([await keys.count(), await dots.count()], [2, 3]);
    await begin(3);
    assert.equal(await p.getByRole('menuitemradio').count(), 0, 'a chosen key only moves');
    await begin(4);
    const edge = p.getByRole('slider', { name: /^Grenze vor / }), at = () => edge.getAttribute('aria-valuenow');
    const drag = async (chords) => {
      const e = await edge.boundingBox(), b = await p.locator('.band').boundingBox(), x = e.x + e.width / 2, y = e.y + 12;
      await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + (chords * b.width) / 5, y, { steps: 4 }); await p.mouse.up();
    };
    await drag(-2);
    assert.equal(await at(), '2');
    await drag(1);
    assert.equal(await at(), '3');
    await drag(3);
    assert.equal(await keys.count(), 1, 'dragged out: joined');
    await begin(4);
    await p.getByRole('menuitemradio', { name: /^nach V, / }).click();
    await p.getByRole('button', { name: /^Ab Akkord 4 in .+, ändern$/ }).click();
    await p.getByRole('menuitemradio', { name: /^in .+ bleiben$/ }).click();
    assert.equal(await keys.count(), 1, 'the same key: joined');
    await begin(4);
    await p.getByRole('menuitemradio', { name: /^nach V, / }).click();
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT.replace('.png', '1.png'), fullPage: true });
    await button(p, 'Prüfen').click();
    assert.match(await p.getByRole('status').innerText(), /Bleibt in|Moduliert nach/);
    assert.match((await bassOf(p)).join(), /^[1-7=,]+$/);
    assert.match(await p.locator('.steps .cols .chord').first().innerText(), /^[IV]+/);
    await p.getByRole('checkbox', { name: 'Bass hervorheben' }).check();
    await p.locator('.steps button').first().click();
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
    await button(p, 'Weiter').click();
    await p.getByText('Aufgabe 2 von 10').waitFor();
    assert.equal(await p.getByRole('checkbox', { name: 'Bass hervorheben' }).count(), 0);
    await button(p, 'Auswahl ändern').click();
    await button(p, '10 Aufgaben starten').waitFor();
  },

  async 'degrees: very hard progressions with diminutions'(p) {
    await area(p, 'hearing');
    await button(p, 'Basstöne').click();
    assert.equal(await button(p, 'sehr schwer').count(), 0);
    await button(p, 'Folgen').click();
    await button(p, 'sehr schwer').click();
    await button(p, '10 Aufgaben starten').click();
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      assert.equal(await p.locator('.score').count(), 0);
      const slots = await p.locator('.slot').count();
      for (let k = 0; k < slots; k++) await button(p, 'Stufe 1').click();
      await button(p, 'Prüfen').click();
      assert.equal(await p.locator('.score').count(), 1);
      await p.getByRole('checkbox', { name: 'Ohne Verzierungen' }).check();
      await p.getByRole('checkbox', { name: 'Ohne Verzierungen' }).uncheck();
      await p.locator('.steps button').first().click();
      if (process.env.SHOT && i < 4) await p.screenshot({ path: process.env.SHOT.replace('.png', `${i}.png`), fullPage: true });
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    await p.getByRole('heading', { name: /von 10 richtig/ }).waitFor();
  },

  async 'degrees: very hard progressions through three keys'(p) {
    await p.evaluate(() => { let seed = 5; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; });
    await area(p, 'hearing');
    await button(p, 'Folgen').click();
    await button(p, 'sehr schwer').click();
    await button(p, '10 Aufgaben starten').click();
    const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
    let three = 0;
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      assert.equal(await p.locator('.slot').count(), 8);
      const q = await p.evaluate(() => JSON.parse(localStorage.getItem('satzmodelle.round.v1.list'))[JSON.parse(localStorage.getItem('satzmodelle.round.v1.state')).at]);
      for (const [d] of q.accepted) {
        if (d < 10) { await button(p, `Stufe ${d}`).click(); continue; }
        await button(p, `Stufe ${d % 10}`).click({ button: 'right' });
        await p.getByRole('group', { name: 'Vorzeichen' }).getByRole('button').nth(d > 20 ? 0 : 2).click();
      }
      const changes = q.target ? [{ target: q.target, from: q.newFrom }, ...(q.second ? [{ target: q.second.target, from: q.second.newFrom }] : [])] : [];
      // the later one first: the order does not matter
      for (const c of changes.reverse()) {
        await button(p, `Ab Akkord ${c.from + 1} neue Tonart`).click();
        await p.getByRole('menuitemradio', { name: new RegExp(c.target === 1 ? '^in .+ bleiben$' : `^nach ${ROMAN[c.target]}, `) }).click();
      }
      if (q.second && q.second.target === 1) {
        // home was chosen while nothing was between: the same key, so it was joined
        assert.equal(await p.locator('.band .part').count(), 2);
        await button(p, `Ab Akkord ${q.second.newFrom + 1} neue Tonart`).click();
        await p.getByRole('menuitemradio', { name: /^in .+ bleiben$/ }).click();
      }
      assert.equal(await p.locator('.band .part').count(), changes.length + 1);
      if (process.env.SHOT && q.second) await p.screenshot({ path: process.env.SHOT.replace('.png', `${i}a.png`) });
      await button(p, 'Prüfen').click();
      await p.getByText(/^Richtig/).waitFor();
      if (process.env.SHOT && q.second) await p.screenshot({ path: process.env.SHOT.replace('.png', `${i}b.png`) });
      if (q.second) { three++; await p.locator('.verdict h2').getByText(/, dann nach /).waitFor(); }
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    assert.ok(three > 0);
    await p.getByRole('heading', { name: '10 von 10 richtig' }).waitFor();
  },

  async 'degrees: progressions with large leaps and accidentals'(p) {
    // always the same questions: by chance a round can be without a raised fourth
    await p.evaluate(() => { let seed = 7; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; });
    await area(p, 'hearing');
    await button(p, 'Folgen').click();
    await button(p, 'mittel').click();
    await p.getByRole('checkbox', { name: 'Grosse Sprünge im Bass' }).check();
    await button(p, '10 Aufgaben starten').click();
    let raised = 0;
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      const slots = await p.locator('.slot').count();
      for (let k = 0; k < slots; k++) {
        // a long press offers the accidentals, and does not answer by itself
        await button(p, 'Stufe 4').click({ delay: 600 });
        if (process.env.SHOT && i === 1 && k === 1) await p.screenshot({ path: process.env.SHOT.replace('.png', '1.png') });
        await button(p, 'Stufe ♯4').click();
        assert.equal(await p.locator('.slot', { hasText: '♯4' }).count(), k + 1);
        assert.equal(await p.getByRole('group', { name: 'Vorzeichen' }).count(), 0);
      }
      await button(p, 'Prüfen').click();
      const at = (await bassOf(p)).findIndex((x, k, all) => x === '♯4' && all[k + 1] === '5');
      if (at >= 0) {
        raised++;
        const chords = await p.locator('.steps .cols .chord').allInnerTexts();
        assert.match(chords.slice(at, at + 2).join(' – '), /\(V6(\/5)?\) – V/);
        if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
      }
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    assert.ok(raised > 0);
    await p.getByText(/♯4/).first().waitFor();
    await button(p, 'Auswahl ändern').click();
    assert.equal(await p.getByRole('checkbox', { name: 'Grosse Sprünge im Bass' }).isChecked(), true);
  },

  async 'degrees: weak spots come back, are listed and can be practised'(p) {
    await area(p, 'hearing');
    await button(p, 'Basstöne').click();
    await button(p, 'eigene Wahl').click();
    await p.getByRole('group', { name: 'Stufen' }).getByRole('button', { name: '4', exact: true }).click();
    assert.equal(await p.getByRole('checkbox', { name: 'Schwächen öfter üben' }).isChecked(), true);
    await button(p, '10 Aufgaben starten').click();
    let wrong = 0;
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      await button(p, 'Stufe 5').click();
      if (!/^Richtig/.test(await p.getByRole('status').innerText())) wrong++;
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    assert.ok(wrong >= 5, 'mistakes come at least as often as the rest');
    await to(p, 'stats');
    await p.getByRole('tab', { name: 'Hören' }).click();
    await p.getByText('Als Nächstes üben').waitFor();
    await p.locator('.next', { hasText: 'Basstöne' }).getByText('verwechselt mit 5').first().waitFor();
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
    await button(p, 'Gezielt üben: Stufe 1 in «Basstöne»').click();
    await p.getByText('Gezielt: Stufe 1.').waitFor();
    await p.getByText('Aufgabe 1 von 8').waitFor();
    assert.equal(await button(p, 'Stufe 4').count(), 0, 'only what gets confused');
  },

  async 'degrees: right notes in the old key are seen as such and practised'(p) {
    await area(p, 'hearing');
    await button(p, 'Folgen').click();
    await button(p, 'schwer').click();
    await button(p, '10 Aufgaben starten').click();
    let missed = 0, tested = 0;
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      // the numbers of the notes in the key the progression starts in, as somebody hears them who misses the modulation
      const old = await p.evaluate(() => {
        const x = JSON.parse(localStorage.getItem('satzmodelle.round.v1.list'))[JSON.parse(localStorage.getItem('satzmodelle.round.v1.state')).at], { key, harmonies } = x.phrase;
        const scale = key.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
        return { away: !!x.target && !x.also, list: harmonies.map((h) => { const v = h.voices[0], step = (((v.l - key.l) % 7) + 7) % 7; return { step: step + 1, alter: (((v.m - key.pc - scale[step] + 6) % 12) + 12) % 12 - 6 }; }) };
      });
      for (const [k, d] of old.list.entries()) {
        await p.locator('.slot').nth(k).click();
        if (!d.alter) await button(p, `Stufe ${d.step}`).click();
        else { await button(p, `Stufe ${d.step}`).click({ button: 'right' }); await p.getByRole('button', { name: `Stufe ${d.alter > 0 ? '♯' : '♭'}${d.step}`, exact: true }).click(); }
      }
      await button(p, 'Prüfen').click();
      if (old.away) { missed++; await p.getByRole('status').getByText(/Deine Töne stimmen, nur zählst du weiter in/).waitFor(); tested++; if (process.env.SHOT && tested === 1) await p.screenshot({ path: process.env.SHOT.replace('.png', '-1.png'), fullPage: true }); }
      else await p.getByText(/^Richtig/).waitFor();
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    assert.ok(missed >= 3);
    await p.locator('.next').getByText('In der alten Tonart weitergezählt').waitFor();
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT.replace('.png', '-2.png'), fullPage: true });
    await to(p, 'stats');
    await p.locator('.next.first').getByText('In der alten Tonart weitergezählt').waitFor();
    assert.equal(await p.locator('.next').count(), 1, 'one mistake, not a list of wrong degrees');
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT.replace('.png', '-3.png'), fullPage: true });
    await button(p, 'Gezielt üben: In der alten Tonart weitergezählt').click();
    await p.getByText('Aufgabe 1 von 8').waitFor();
    await p.getByText(/^Diese Folge moduliert nach/).waitFor();
    await button(p, 'Ab Akkord 4 neue Tonart').click();
    assert.equal(await p.locator('.band .part').count(), 2, 'the key is known, no menu');
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT.replace('.png', '-4.png'), fullPage: true });
  },

  async 'degrees: a round of Satzmodelle with the bass'(p) {
    await area(p, 'hearing');
    await button(p, 'Satzmodelle').click();
    await button(p, 'eigene Wahl').click();
    await button(p, '10 Aufgaben starten').click();
    const right = { Quintfall: '14736251', Parallelismus: '156341451', Fauxbourdon: '176543451' };
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      assert.equal(await button(p, 'Prüfen').isDisabled(), true);
      // the first answer is a guess: afterwards the solution names the model
      await parallelismus(p);
      const n = await p.locator('.slot').count();
      for (const d of right.Parallelismus.slice(0, n)) await button(p, `Stufe ${d}`).click();
      await button(p, 'Prüfen').click();
      const text = await p.getByRole('status').innerText();
      const name = await p.locator('.verdict h2').innerText();
      assert.equal((await bassOf(p)).join(''), right[name]);
      assert.equal(/^Richtig/.test(text), name === 'Parallelismus');
      await button(p, 'Basston 2 hören').click();
      await button(p, 'Akkord 2 hören').click();
      await unfold(p);
      await button(p, 'Schrittweise ab').click(); // only plays now
      await button(p, SIXTHS).click();
      assert.equal(await p.getByRole('status').innerText(), text);
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    await p.getByRole('heading', { name: /[0-4] von 10 richtig/ }).waitFor();
    await p.getByText('verwechselt mit Parallelismus').first().waitFor();
    await button(p, 'Auswahl ändern').click();
    await button(p, '10 Aufgaben starten').waitFor();
    await lookBack(p, 'Satzmodelle', 10);
  },

  async 'degrees: passages answered on paper, with the solution as a score'(p) {
    await area(p, 'hearing');
    await button(p, 'Vivaldi-Abschnitte').click();
    await button(p, 'eigene Wahl').click();
    await unfold(p);
    await button(p, 'abwechselnd').click();
    await button(p, 'beide').click();
    await button(p, 'schwer zu hören').click();
    await button(p, 'Barockensemble').click();
    await unfold(p);
    await p.getByRole('group', { name: 'Continuo' }).getByRole('button', { name: 'wechselnd' }).click();
    await p.getByRole('checkbox', { name: 'Dynamik' }).check();
    await p.getByRole('checkbox', { name: 'Tutti als ganzes Ritornell' }).check();
    await button(p, '5 Aufgaben starten').click();
    for (let i = 1; i <= 5; i++) {
      await p.getByText(`Aufgabe ${i} von 5 · ${i % 2 ? 'Tutti' : 'Solo mit Modulation'}`).waitFor();
      // nothing is shown before it was heard
      assert.equal(await button(p, 'Lösung zeigen').isDisabled(), true);
      assert.equal(await p.locator('.score').count(), 0);
      await hear(p, false);
      await p.getByText('1-mal gehört').waitFor();
      await button(p, 'Lösung zeigen').click();
      if (!(i % 2)) assert.equal(await p.locator('.part strong', { hasText: 'Halbschluss' }).count(), 0, 'only tuttis are whole ritornellos');
      const decorated = await p.locator('.score path').count();
      await p.getByRole('checkbox', { name: 'Ohne Verzierungen' }).check();
      assert.ok(await p.locator('.score path').count() < decorated);
      await p.getByRole('checkbox', { name: 'Bass hervorheben' }).check();
      await button(p, 'Akkord 1 hören').first().click();
      await button(p, 'Kadenz hören').first().click();
      assert.equal(await button(p, i < 5 ? 'Weiter' : 'Zum Ergebnis').count(), 0);
      await p.getByRole('group', { name: 'Bass richtig?' }).getByRole('button', { name: i < 3 ? 'alles' : 'teilweise' }).click();
      await p.getByRole('group', { name: 'Modelle erkannt?' }).getByRole('button', { name: 'alles' }).click();
      await button(p, i < 5 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    await p.getByText('Bass ganz richtig: 2 von 5').waitFor();
    await p.getByText('Modelle erkannt: 5 von 5').waitFor();
    await lookBack(p, 'Vivaldi-Abschnitte', 5);
    await p.getByRole('checkbox', { name: 'Ohne Verzierungen' }).check();
  },

  async 'degrees: each style keeps its own round that was left'(p) {
    const left = p.locator('.card.left');
    const begin = async (kind) => { await button(p, kind).click(); await p.getByRole('button', { name: /Aufgaben starten/ }).click(); await p.locator('.card').getByText('Aufgabe 1 von').waitFor(); await p.getByText(/gehört|noch/).first().waitFor(); };
    await style(p, 'classic'); await area(p, 'hearing');
    await begin('Satzmodelle'); await to(p, 'hearing'); await left.waitFor();
    // as it was stored when all styles shared one place
    await p.evaluate(() => { for (const k of ['head', 'state', 'list']) { const a = `satzmodelle.round.v1.classic.${k}`; localStorage.setItem(`satzmodelle.round.v1.${k}`, localStorage.getItem(a)); localStorage.removeItem(a); } });
    await p.reload(); await area(p, 'hearing'); await left.waitFor();
    await style(p, 'baroque'); await p.locator('.kind', { hasText: 'Vivaldi' }).waitFor(); assert.equal(await left.count(), 0);
    await begin('Folgen'); await to(p, 'hearing'); await left.getByText('Folgen').waitFor();
    await style(p, 'classic'); await left.getByText('Satzmodelle').waitFor();
    await button(p, 'Fortsetzen').click(); await p.getByText('Aufgabe 1 von').waitFor(); await p.locator('.model', { hasText: 'Prinner' }).waitFor();
  },

  async 'degrees: a round goes on after the app was closed, with the plays that are left'(p) {
    await area(p, 'hearing');
    await button(p, 'Folgen').click();
    await unfold(p);
    await group(p, 'Wie oft darfst du hören?').getByRole('button', { name: '2×', exact: true }).click();
    await button(p, '10 Aufgaben starten').click();
    await p.getByText('noch 1 von 2').waitFor();
    for (let k = 0; k < 3; k++) await button(p, 'Stufe 1').click();
    await button(p, 'Prüfen').click();
    await hear(p, true); // as often as one likes with the solution
    await hear(p, true);
    await button(p, 'Weiter').click();
    await p.getByText('Aufgabe 2 von 10').waitFor();
    await button(p, 'Stufe 4').click();
    await p.reload();
    await area(p, 'hearing');
    await p.getByText('Folgen, leicht · Aufgabe 2 von 10').waitFor();
    await button(p, 'Fortsetzen').click();
    await p.getByText('Aufgabe 2 von 10').waitFor();
    await p.getByText('keine Durchgänge mehr').waitFor(); // it is played again when it opens
    await quiet(p);
    assert.equal(await button(p, 'Mit Kadenz hören').isDisabled(), true);
    assert.equal(await p.locator('.slot').first().innerText(), '4');
    for (let k = 1; k < 3; k++) await button(p, 'Stufe 5').click();
    await button(p, 'Prüfen').click();
    await p.locator('.score svg').first().waitFor();
    await hear(p, false);
    await p.locator('.sounding').first().waitFor();
    await button(p, 'Stopp').click();
    await p.waitForFunction(() => !document.querySelector('.sounding'));
    await to(p, 'history');
    await p.getByText('2 von 10 beantwortet').waitFor();
    assert.equal(await p.locator('.arow').count(), 1, 'still the same round');
  },

  async 'degrees: after a mistake the own answer can be heard, and five similar questions come'(p) {
    await area(p, 'hearing');
    await button(p, 'Satzmodelle').click();
    await button(p, 'eigene Wahl').click();
    await p.getByRole('checkbox', { name: 'Schwächen öfter üben' }).uncheck();
    await button(p, '10 Aufgaben starten').click();
    for (let i = 1; ; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      await parallelismus(p);
      const n = await p.locator('.slot').count();
      for (let k = 0; k < n; k++) await button(p, 'Stufe 1').click();
      await button(p, 'Prüfen').click();
      await button(p, 'Deine Antwort hören').click();
      await p.locator('.sounding').first().waitFor();
      if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
      const more = button(p, '5 ähnliche Aufgaben einschieben');
      if (await more.count()) {
        await more.click();
        await more.waitFor({ state: 'detached' });
        await button(p, 'Weiter').click();
        await p.getByText(`Aufgabe ${i + 1} von 15`).waitFor();
        break;
      }
      await button(p, 'Weiter').click();
    }
  },

  async 'degrees: models hidden in passages'(p) {
    await area(p, 'hearing');
    await button(p, 'Satzmodelle').click();
    await button(p, 'sehr schwer').click();
    await button(p, '10 Aufgaben starten').click();
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      assert.equal(await p.locator('.score').count(), 0);
      await parallelismus(p);
      await button(p, 'Prüfen').click();
      assert.ok(await p.locator('.score').count() >= 3);
      await button(p, 'Nur das Modell').click();
      if (i === 1) {
        if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
        await p.getByRole('checkbox', { name: 'Ohne Verzierungen' }).check();
        await unfold(p); await button(p, 'Schrittweise ab').click();
        await button(p, SIXTHS).click();
        await button(p, 'Fauxbourdon').click();
      }
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    await p.getByRole('heading', { name: /von 10 richtig/ }).waitFor();
    await lookBack(p, 'Satzmodelle', 10);
  },

  async 'degrees: models against the clock'(p) {
    await area(p, 'hearing');
    await button(p, 'Satzmodelle').click();
    await p.getByRole('checkbox', { name: 'Auf Zeit' }).check();
    await button(p, '10 Aufgaben starten').click();
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      assert.equal(await button(p, 'Mit Kadenz hören').count(), 0, 'one play only');
      await button(p, LEAPS).click();
      if (i === 1) { // nothing counts while the cadence sounds
        assert.equal(await p.getByRole('status').count(), 0);
        await p.waitForTimeout(5200);
      }
      while (!(await p.getByRole('status').count())) { await button(p, LEAPS).click(); await p.waitForTimeout(150); }
      await p.getByText(/Erkannt nach \d+,\d s, beim \d\. von \d Basstönen/).waitFor();
      if (i === 2) { await button(p, 'Auswahl ändern').click(); break; }
      await button(p, 'Weiter').click();
    }
    await to(p, 'history');
    await p.getByText('2 von 10 beantwortet').waitFor();
  },

  async 'degrees: against the clock at the hard level the variant is asked too'(p) {
    await area(p, 'hearing');
    await button(p, 'Satzmodelle').click();
    await p.getByRole('checkbox', { name: 'Auf Zeit' }).check();
    await button(p, 'schwer').click();
    await button(p, '10 Aufgaben starten').click();
    await p.getByText('Aufgabe 1 von 10').waitFor();
    await button(p, LEAPS).click();
    assert.equal(await button(p, FOURTHS).count(), 0, 'nothing counts while the cadence sounds');
    while (!(await button(p, FOURTHS).count())) { await button(p, LEAPS).click(); await p.waitForTimeout(150); }
    await p.waitForFunction(() => !document.querySelector('.sounding'));
    assert.equal(await p.getByRole('status').count(), 0, 'the name is still open');
    await p.waitForTimeout(1500); // does not count
    await button(p, FOURTHS).click();
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
    await button(p, 'Parallelismus').click();
    const text = await p.getByRole('status').innerText();
    assert.match(text, /Zu früh getippt|Erkannt nach [01],\d s/);
  },

  async 'degrees: chords before a model, with the time from the model on'(p) {
    await area(p, 'hearing');
    await button(p, 'Satzmodelle').click();
    await p.getByRole('checkbox', { name: 'Auf Zeit' }).check();
    await button(p, 'eigene Wahl').click();
    await p.getByRole('checkbox', { name: 'Akkorde vor dem Modell' }).check();
    await button(p, '10 Aufgaben starten').click();
    let lead = 0;
    for (let i = 1; i <= 4; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      // the explanation opens by itself the first time, then it waits behind the question mark
      if (i > 1) await button(p, 'Erklärung: Satzmodelle auf Zeit').click();
      await p.getByText('Die Zeit läuft erst ab dem Modell').waitFor();
      while (!(await p.getByRole('status').count())) {
        await button(p, LEAPS).click();
        if (await button(p, FOURTHS).count()) await button(p, FOURTHS).click();
        await p.waitForTimeout(300);
      }
      const text = await p.getByRole('status').innerText();
      if (/Akkorde vor dem Modell: [2-5]/.test(text)) {
        assert.ok(!/^Richtig/.test(text), 'a tap before the model is no right answer');
        assert.match(text, /Zu früh getippt/);
        assert.ok(!/Erkannt nach/.test(text));
        assert.ok(await p.locator('.score .faded').count() > 5);
        if (!lead++ && process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
        await button(p, 'Nur das Modell').click();
      } else assert.match(text, /Erkannt nach 0,\d s/);
      await button(p, 'Weiter').click();
    }
    assert.ok(lead > 0);
    await button(p, 'Auswahl ändern').click();
    await p.getByRole('checkbox', { name: 'Auf Zeit' }).uncheck();
    await button(p, 'schwer').click();
    await button(p, '10 Aufgaben starten').click();
    await p.getByText('Gefragt ist nur das Modell').waitFor();
  },

  async 'degrees: where am I, with modulation'(p) {
    await area(p, 'hearing');
    await button(p, 'Wo bin ich?').click();
    await button(p, 'mittel').click();
    await button(p, '10 Aufgaben starten').click();
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      assert.equal(await p.locator('.score').count(), 0);
      await button(p, 'Stufe 5').click();
      assert.equal(await button(p, 'Prüfen').isDisabled(), true);
      assert.equal(await p.locator('.tonality').count(), 6);
      await p.locator('.tonality', { hasText: 'Ausgangstonart' }).click();
      await button(p, 'Prüfen').click();
      await p.getByRole('status').getByText(/Stufe [1-7] in .+-(Dur|Moll)/).first().waitFor();
      await unfold(p);
      await button(p, 'Stufe 1').click(); // only plays now
      await p.locator('.tonality').first().click();
      assert.equal(await p.locator('.tonality.good').count(), 1);
      if (process.env.SHOT && await p.locator('.tonality.bad').count()) await p.screenshot({ path: process.env.SHOT, fullPage: true });
      await p.getByRole('button', { name: /^Akkord 1 hören/ }).click();
      const whole = p.getByRole('checkbox', { name: 'Den ganzen Abschnitt bis hierher zeigen' });
      if (await whole.count()) { await whole.check(); await p.getByText('Bass hervorheben').waitFor(); assert.equal(await p.getByText('Die letzten Akkorde').count(), 0); }
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    await p.getByRole('heading', { name: /von 10 richtig/ }).waitFor();
    await lookBack(p, 'Wo bin ich?', 10);
    await to(p, 'stats'); await p.getByText('Als Nächstes üben').waitFor(); await p.locator('[data-kind=where] summary').click(); await p.locator('.more').getByText('neue Tonart bemerkt').first().waitFor(); await p.locator('.more').getByText(/^Tonart der [IV]+\. Stufe/).first().waitFor();
  },

  async 'degrees: where does it go'(p) {
    await area(p, 'hearing');
    await button(p, 'Wohin geht es?').click();
    await button(p, 'sehr schwer').click();
    await button(p, '10 Aufgaben starten').click();
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      assert.equal(await p.locator('.score').count(), 0);
      assert.equal(await p.locator('.tonality').count(), 6);
      await p.locator('.tonality').nth(i % 6).click();
      await p.getByRole('status').getByText(/Schlussakkord: (Dur|Moll)|Die alte 1 ist am Ende/).waitFor();
      assert.equal(await p.locator('.tonality.good').count(), 1);
      if (process.env.SHOT && await p.locator('.tonality.bad').count()) await p.screenshot({ path: process.env.SHOT, fullPage: true });
      await unfold(p);
      await p.locator('.tonality').first().click(); // only plays now
      await button(p, 'Alte 1, dann der Schlussakkord').click();
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    await p.getByRole('heading', { name: /von 10 richtig/ }).waitFor();
    await lookBack(p, 'Wohin geht es?', 10);
    await to(p, 'stats'); await p.locator('[data-kind=goal] summary').click(); await p.locator('.more').getByText(/^Tonart der [IV]+\. Stufe/).first().waitFor();
  },

  async 'degrees: where am I, on notes outside the key'(p) {
    await area(p, 'hearing');
    await button(p, 'Wo bin ich?').click();
    await button(p, 'schwer').click();
    await button(p, '10 Aufgaben starten').click();
    for (let i = 1; i <= 10; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      await button(p, 'Stufe 4').click({ delay: 600 });
      await p.getByRole('group', { name: 'Vorzeichen' }).getByRole('button', { name: 'Stufe ♯4', exact: true }).click();
      assert.equal(await button(p, 'Stufe ♯4').getAttribute('aria-pressed'), 'true');
      if (process.env.SHOT && i === 1) await p.screenshot({ path: process.env.SHOT.replace('.png', '1.png'), fullPage: true });
      await p.locator('.tonality').first().click();
      await button(p, 'Prüfen').click();
      const said = await p.getByRole('status').getByText(/Stufe [♯♭]?[1-7] in .+-(Dur|Moll)/).first().innerText();
      if (process.env.SHOT && /[♯♭]/.test(said)) await p.screenshot({ path: process.env.SHOT, fullPage: true });
      await button(p, i < 10 ? 'Weiter' : 'Zum Ergebnis').click();
    }
    await lookBack(p, 'Wo bin ich?', 10);
  },

  async 'concert: mistakes are counted and show in the progress'(p) {
    await openConcert(p);
    await button(p, 'Diktat beginnen').click();
    assert.equal(await p.getByRole('heading', { name: 'Fehler' }).count(), 0);
    await part(p, 'Tutti 1').getByRole('button').click();
    await button(p, 'Fertig').click(); await dialog(p).getByRole('button', { name: 'Fertig' }).click();
    const row = p.locator('.mistake', { hasText: 'Basston falsch' });
    await button(p, 'Basston falsch: einer mehr').click(); await row.getByText('1', { exact: true }).waitFor();
    await button(p, 'Basston falsch: einer mehr').click(); await row.getByText('2', { exact: true }).waitFor();
    await button(p, 'Basston falsch: einer weniger').click(); await row.getByText('1', { exact: true }).waitFor();
    await p.waitForTimeout(500); // the count is shown before it is stored
    await p.reload();
    await openConcert(p); await row.getByText('1', { exact: true }).waitFor();
    await unfold(p);
    await p.locator('.aims .chip').first().click();
    await p.getByText('Aufgabe 1 von 5').waitFor();
    await button(p, 'Zurück').click(); await row.waitFor();
    await to(p, 'stats');
    await p.getByText('notiert in einem Diktat').waitFor();
  },

  async 'listening rounds and dictations: levels, history, progress, backup'(p) {
    await area(p, 'hearing');
    await button(p, 'Satzmodelle').click();
    assert.equal(await p.getByRole('group', { name: 'Modelle' }).count(), 0, 'details only under own choice');
    await button(p, '10 Aufgaben starten').click();
    for (let i = 1; i <= 3; i++) {
      await p.getByText(`Aufgabe ${i} von 10`).waitFor();
      assert.equal(await p.locator('.slot').count(), 0, 'easy: only what the bass does');
      await button(p, LEAPS).click(); await button(p, 'Prüfen').click(); await button(p, 'Weiter').click();
    }
    // an unfinished round and an unfinished dictation
    await openConcert(p);
    await button(p, 'Diktat beginnen').click();
    await part(p, 'Tutti 1').getByRole('button').click();
    await part(p, 'Tutti 1').locator('.muted', { hasText: 'noch' }).waitFor();
    await to(p, 'start');
    await p.getByText('Zuletzt Satzmodelle, leicht').waitFor();
    await p.getByText('Angefangenes Diktat').waitFor();
    await p.getByRole('button', { name: 'Fortsetzen: Demo-Konzert' }).click();
    await button(p, 'Fertig').click(); await dialog(p).getByRole('button', { name: 'Fertig' }).click();
    await to(p, 'history');
    const check = async () => {
      assert.equal(await p.locator('.arow').count(), 2);
      await p.getByText('3 von 10 beantwortet').waitFor();
      await p.locator('.arow', { hasText: 'Satzmodelle' }).click();
      await p.getByText('Ganzes 0× · Abschnitte zusammen 1×').waitFor();
      await p.getByRole('main').getByRole('button', { name: 'Ganze Stücke', exact: true }).click();
      assert.equal(await p.locator('.arow').count(), 1);
      await to(p, 'stats');
      await p.getByRole('tab', { name: 'Hören' }).click();
      await p.locator('[data-kind=model] summary').getByText('leicht').waitFor();
      await p.getByRole('tab', { name: 'Ganze Stücke' }).click();
      await p.getByText(/^1 von \d+ Konzerten geschrieben/).waitFor();
    };
    await check();
    await setting(p, 'backup');
    const [d] = await Promise.all([p.waitForEvent('download'), button(p, 'Sicherung als Datei speichern').click()]);
    const file = path.join(require('os').tmpdir(), `flow-l-${process.pid}.zip`);
    await d.saveAs(file);
    await button(p, 'OK').click();
    await setting(p, 'erase');
    await button(p, 'Fortschritt zurücksetzen').click(); await dialog(p).getByRole('button', { name: 'Fortschritt zurücksetzen' }).click();
    await dialog(p).waitFor({ state: 'detached' });
    await to(p, 'history'); await p.getByText('Noch nichts geübt.').waitFor();
    await setting(p, 'backup'); await unfold(p);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), button(p, 'Aus Datei wiederherstellen').click()]);
    await fc.setFiles(file);
    await button(p, 'OK').click();
    fs.rmSync(file);
    await to(p, 'history');
    await check();
  },

  async 'piano sound of one\'s own: imported, chosen, removed'(p) {
    const { zipSync, strToU8 } = require('../app/node_modules/fflate'), samples = path.join(__dirname, '../app/public/samples/piano');
    const zip = (about, notes) => Buffer.from(zipSync({ 'sound.json': strToU8(JSON.stringify(about)), ...Object.fromEntries(notes.map((n) => [`${n}.mp3`, new Uint8Array(fs.readFileSync(path.join(samples, `${n}.mp3`)))])) }));
    const add = async (buffer) => {
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), button(p, 'Material hinzufügen (ZIP)').click()]);
      await fc.setFiles({ name: 'klang.zip', mimeType: 'application/zip', buffer });
    };
    await setting(p, 'sound');
    assert.equal(await group(p, 'Klavierklang').count(), 0, 'no choice without a sound of one\'s own');
    await setting(p, 'material');
    await add(zip({ format: 1, id: 'x', name: 'Leer' }, [])); await p.getByText('kein vollständiges Klangpaket').waitFor(); await button(p, 'OK').click();
    await add(zip({ format: 1, id: 'probe', name: 'Probeklavier' }, [48, 60, 72])); await p.getByText('„Probeklavier“ ist importiert').waitFor(); await button(p, 'OK').click();
    await p.reload(); await setting(p, 'sound');
    const sounds = group(p, 'Klavierklang'), chosen = (name) => sounds.getByRole('button', { name, pressed: true }).waitFor();
    await chosen('Probeklavier');
    await sounds.getByRole('button', { name: 'Flügel' }).click(); await chosen('Flügel');
    await sounds.getByRole('button', { name: 'Probeklavier' }).click(); await chosen('Probeklavier');
    await setting(p, 'material');
    await p.locator('li', { hasText: 'Probeklavier' }).getByRole('button', { name: 'Paket entfernen' }).click();
    await dialog(p).getByRole('button', { name: 'Paket entfernen' }).click();
    await p.locator('li', { hasText: 'Probeklavier' }).waitFor({ state: 'detached' });
    await setting(p, 'sound'); assert.equal(await sounds.count(), 0);
  },

  async 'settings: on a phone a list, then one page, and back'(p) {
    await p.setViewportSize({ width: 412, height: 915 }); await p.locator('.side:not(.fixed)').waitFor({ state: 'attached' });
    await to(p, 'settings');
    await p.locator('[data-page=look]', { hasText: 'Automatisch' }).click();
    assert.equal(await p.locator('[data-page]').count(), 0);
    await button(p, 'Dunkel').click();
    await button(p, 'Zurück').click();
    await p.locator('[data-page=look]', { hasText: 'Dunkel' }).waitFor();
    await p.locator('[data-page=replay]').click();
    // explanations wait behind the question mark
    const text = p.getByText('Während der Aufgabe auch den Namen');
    assert.equal(await text.count(), 0);
    await button(p, 'Erklärung: Blindmodus').click();
    await text.waitFor();
    await p.getByRole('checkbox', { name: 'Stufen' }).uncheck();
    await button(p, 'Zurück').click();
    await p.locator('[data-page=replay]', { hasText: '2 Hilfen' }).waitFor();
    // the navigation is a drawer here; the system's back closes it, a tap beside it too
    await button(p, 'Menü').click(); await p.goBack(); await p.locator('.side:not(.open)').waitFor({ state: 'attached' });
    await p.locator('[data-page=replay]').waitFor();
    await button(p, 'Menü').click(); await p.mouse.click(400, 500); await p.locator('.side:not(.open)').waitFor({ state: 'attached' });
    await to(p, 'start');
    await p.locator('.area').first().waitFor();
  },

  async 'navigation: the other style opens in place, and a round is left only when its screen is'(p) {
    await p.locator('.side.fixed [data-nav=replay]').waitFor();
    await to(p, 'hearing'); await p.locator('.side [data-nav=hearing][aria-current=page]').waitFor();
    await p.locator('[data-style=classic]').click();
    await p.locator('.kind', { hasText: 'Besondere' }).waitFor();
    assert.equal(await p.locator('.side [data-nav=replay]').count(), 0);
    await p.getByRole('button', { name: /Aufgaben starten/ }).click(); await button(p, 'Zurück').waitFor();
    await to(p, 'hearing'); await p.getByRole('button', { name: /Aufgaben starten/ }).waitFor();
    await to(p, 'concerts'); await p.locator('[data-style=classic]').click(); await p.locator('.area').first().waitFor();
    // a piece needs the width: the navigation gives way
    await p.locator('[data-style=baroque]').click(); await to(p, 'concerts');
    await p.locator('.item').first().click(); await button(p, 'Zurück').waitFor();
    assert.equal(await p.locator('.side.fixed').count(), 0);
    await button(p, 'Zurück').click(); await p.locator('.side.fixed').waitFor();
  },

  async 'settings: reverberation and bass of each hall, with a sample'(p) {
    await setting(p, 'sound');
    await button(p, 'Barockensemble').click();
    await unfold(p);
    const halls = p.getByRole('group', { name: 'Hall und Bass anpassen' });
    await halls.getByRole('button', { name: 'Barockkirche' }).click();
    await button(p, 'Stopp').waitFor();
    await p.getByRole('slider', { name: 'Hall' }).fill('40');
    await p.getByRole('slider', { name: 'Bass' }).fill('5');
    await p.locator('output', { hasText: '+5 dB' }).waitFor();
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
    await button(p, 'Stopp').click();
    await halls.getByRole('button', { name: 'Konzertsaal' }).click();
    await p.locator('output', { hasText: '100 %' }).waitFor();
    await p.reload();
    await setting(p, 'sound'); await unfold(p);
    await halls.getByRole('button', { name: 'Barockkirche' }).click();
    await p.locator('output', { hasText: '40 %' }).waitFor();
    await button(p, 'Zurücksetzen').click();
    await p.locator('output', { hasText: '100 %' }).waitFor();
  },

  async 'browser version: runs offline, with its instruments'(p) {
    // everything is kept: the app itself and all samples
    const samples = fs.readdirSync(path.join(dir, 'samples'), { recursive: true }).filter((f) => f.endsWith('.mp3')).length;
    const kept = () => p.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat());
    for (let i = 0; (await kept()).filter((u) => u.endsWith('.mp3')).length < samples; i++) { assert.ok(i < 150, 'samples are kept'); await p.waitForTimeout(200); }
    assert.ok((await kept()).some((u) => u.endsWith('index.html')));
    await p.context().setOffline(true);
    await p.reload();
    await area(p, 'hearing');
    await unfold(p);
    const missing = [];
    p.on('console', (m) => { if (/samples missing/.test(m.text())) missing.push(m.text()); });
    await button(p, 'Barockensemble').click();
    await button(p, 'Satzmodelle').click();
    await p.getByRole('checkbox', { name: 'Auf Zeit' }).check();
    await button(p, '10 Aufgaben starten').click();
    await p.waitForTimeout(5500);
    while (!(await p.getByRole('status').count())) { await button(p, LEAPS).click(); await p.waitForTimeout(150); }
    await p.getByText(/Erkannt nach/).waitFor();
    assert.deepEqual(missing, []);
  },

  async 'backup, reset, restore'(p) {
    await start(p); await record(p); await submit(p); await button(p, 'Geschafft').click(); await next(p); await ready(p);
    await setting(p, 'backup');
    const before = (await attempts(p)).filter((a) => a.state === 'rated');
    const [d] = await Promise.all([p.waitForEvent('download'), button(p, 'Sicherung als Datei speichern').click()]);
    const file = path.join(require('os').tmpdir(), `flow-${process.pid}-${Date.now()}.zip`);
    await d.saveAs(file);
    await button(p, 'OK').click();
    await p.locator('[data-page=erase]').click();
    await button(p, 'Alle Daten löschen').click(); await dialog(p).getByRole('button', { name: 'Alle Daten löschen' }).click();
    await p.waitForTimeout(300);
    assert.equal((await attempts(p)).length + (await recordings(p)).length, 0);
    await p.locator('[data-page=backup]').click(); await unfold(p);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), button(p, 'Aus Datei wiederherstellen').click()]);
    await fc.setFiles(file);
    await button(p, 'OK').click();
    fs.rmSync(file);
    assert.deepEqual((await attempts(p)).filter((a) => a.state === 'rated'), before);
    assert.equal((await recordings(p)).length, 1);
  },
};

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://localhost:${server.address().port}/`;
  const b = WEBKIT ? null : await playwright.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  let failed = 0;
  const run = async ([name, f]) => {
    // WebKit stores no files in a private window, and an ordinary context is one
    const profile = WEBKIT && fs.mkdtempSync(path.join(require('os').tmpdir(), 'flow-webkit-'));
    const ctx = WEBKIT ? await playwright.webkit.launchPersistentContext(profile, { ...playwright.devices['iPhone 15'], acceptDownloads: true }) : await b.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['microphone'], acceptDownloads: true });
    const p = await ctx.newPage();
    p.setDefaultTimeout(WEBKIT ? 15000 : 8000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => { errors.push(`native dialog: ${d.message()}`); d.accept(); });
    try {
      await p.addInitScript(INIT);
      await p.goto(url);
      // without material only what works without it
      await p.locator('.area').first().waitFor();
      assert.deepEqual(await p.locator('.area').evaluateAll((x) => x.map((e) => e.dataset.area)), ['hearing']);
      assert.equal(await p.locator('.side [data-nav=concerts], .side [data-nav=replay]').count(), 0);
      await setting(p, 'material');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), button(p, 'Material hinzufügen (ZIP)').click()]);
      await fc.setFiles(zip);
      await button(p, 'OK').waitFor();
      assert.match(await p.getByRole('dialog').innerText(), /Konzert/, 'the import worked');
      await button(p, 'OK').click();
      await f(p);
      assert.deepEqual(errors, []);
      console.log(`ok    ${name}`);
    } catch (e) {
      failed++;
      console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 12).join('\n      ')}${errors.length ? `\n      page: ${errors}` : ''}`);
      if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `fail-${failed}.png`) }).catch(() => {});
    }
    await ctx.close();
    if (profile) fs.rmSync(profile, { recursive: true, force: true });
  };
  const queue = Object.entries(tests).filter(([n]) => (!only || n.includes(only)) && (!WEBKIT || /^(degrees|browser|concert|listening)/.test(n)));
  await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await run(queue.shift()); }));
  await b?.close();
  server.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
