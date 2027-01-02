// Layout check: screenshots of every screen at several tablet sizes, using the SYNTHETIC demo library.
// Usage: (cd app && npx vite build && npx vite preview --port 4173 &)
//        python3 -I tools/make_demo_library.py /tmp/demo --zip /tmp/demo.zip
//        node tools/layout_screenshots.cjs /tmp /tmp/shots   (expects /tmp/demo.zip and /tmp/demo/...; needs Playwright)
// Never run this against a real library: screenshots must contain synthetic demo data only.
const { chromium } = require('playwright');
const S = process.argv[2], OUT = process.argv[3];
const sizes = (process.argv[4] || '1280x800,800x1280,962x601,601x962,1180x820,820x1180,1366x1024,1024x1366').split(',');
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  for (const sz of sizes) {
    const [w, h] = sz.split('x').map(Number);
    const ctx = await b.newContext({ viewport: { width: w, height: h }, permissions: ['microphone'] });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:4173/');
    const menu = async () => {
      for (let i = 0; i < 5 && !(await p.locator('.side.fixed').count()); i++) {
        const open = p.getByRole('button', { name: 'Menü', exact: true });
        if (await open.count()) { await open.click(); return; }
        await p.getByRole('button', { name: 'Zurück', exact: true }).click(); await p.waitForTimeout(50);
      }
    };
    const to = async (id) => { await menu(); await p.locator(`[data-nav=${id}]`).click(); await p.waitForTimeout(250); };
    const style = async (id) => { await menu(); await p.locator(`[data-style=${id}]`).click(); await p.keyboard.press('Escape'); await p.waitForTimeout(250); };
    const area = async (id) => { await to('start'); await p.locator(`[data-area=${id}]`).click(); };
    const shot0 = async (n) => p.screenshot({ path: `${OUT}/${n}-${sz}.png`, fullPage: true });
    await p.locator('.area').first().waitFor();
    await shot0('0welcome');
    await to('settings'); await p.locator('[data-page=material]').click();
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Material hinzufügen (ZIP)' }).click()]);
    await fc.setFiles(S + '/demo.zip');
    await p.getByRole('button', { name: 'OK' }).click();
    const shot = async (n, fullPage = true) => {
      await p.screenshot({ path: `${OUT}/${n}-${sz}.png`, fullPage });
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) errs.push(`${n}: ${over} px too wide`);
      const cut = await p.evaluate(() => [...document.querySelectorAll('.bar button')].filter((b) => b.checkVisibility() && (b.scrollWidth > b.clientWidth || (b.parentElement.children.length === 1 && [...b.closest('.bar').children].some((r) => r.children.length > 1)))).map((b) => b.textContent.trim()));
      if (cut.length) errs.push(`${n}: answers cut off or alone in a row: ${cut.join(', ')}`);
    };
    await area('replay');
    await shot('1replay');
    await p.getByRole('radio', { name: /^Prüfung/ }).click();
    await shot('1replay-exam');
    // practice: model with everything, two markers, two takes, all hints; then compare
    await p.getByRole('button', { name: 'Bibliothek' }).first().click();
    await p.getByRole('button', { name: 'Trotzdem anzeigen' }).click();
    await shot('3library');
    await p.getByText('Kleine Kadenz').click();
    await p.waitForTimeout(800);
    await shot('4detail');
    await p.getByRole('button', { name: 'Dieses Modell üben' }).click();
    await p.locator('.task .icon.big:not([disabled])').waitFor();
    await p.locator('.task').getByRole('button', { name: /Marker setzen/ }).click();
    const box = await p.locator('.task canvas').boundingBox();
    await p.mouse.click(box.x + box.width * 0.4, box.y + 30);
    await p.mouse.click(box.x + box.width * 0.7, box.y + 30);
    await p.locator('.task').getByRole('button', { name: /Marker setzen/ }).click();
    await shot('2practice', false);
    for (let i = 0; i < 2; i++) {
      await p.locator('.takes .rec').click();
      await p.locator('.takes .live').waitFor();
      await p.waitForTimeout(400);
      await p.locator('.takes .live').click();
      await p.locator('.takes li.on').waitFor();
    }
    for (const h of ['Anfang', 'Stufen', 'Gerüst']) await p.getByRole('button', { name: `${h} zeigen` }).click();
    await p.waitForTimeout(600);
    await shot('2practice-hints');
    await p.getByRole('button', { name: 'Abgeben' }).click();
    await p.getByRole('tab', { name: 'Meine Aufnahme' }).waitFor();
    await p.getByRole('button', { name: 'Teilweise' }).click();
    await p.waitForTimeout(600);
    await shot('3compare', false);
    await p.locator('.nextbar .go').click();
    await p.locator('.arow').waitFor();
    await shot('3summary');
    await p.locator('.arow').click();
    await p.getByRole('tab', { name: 'Meine Aufnahme' }).waitFor();
    await p.waitForTimeout(400);
    await shot('3attempt');
    await to('stats');
    await shot('7stats');
    await area('replay');
    await p.getByRole('button', { name: 'Bibliothek' }).first().click();
    await p.getByRole('button', { name: 'Eigene Übung erstellen' }).click();
    await shot('5editor');
    await area('concerts');
    await shot('8concerts');
    await p.getByText('Demo-Konzert').click();
    await shot('8concert-setup');
    await p.getByRole('button', { name: 'Diktat beginnen' }).click();
    await p.getByRole('button', { name: 'Solo 1 abspielen' }).click();
    await p.waitForTimeout(700);
    await shot('8concert');
    await p.getByRole('button', { name: 'Fertig' }).click();
    await p.locator('dialog[open]').getByRole('button', { name: 'Fertig' }).click();
    await p.waitForTimeout(400);
    await shot('8concert-done');
    await to('start');
    await style('classic');
    await area('concerts');
    await p.getByText('Demo-Satz').click();
    await shot('8movement-setup');
    await p.getByRole('button', { name: 'Beginnen' }).click();
    await p.getByRole('button', { name: /abspielen/ }).click();
    await p.waitForTimeout(1500);
    await p.getByRole('button', { name: 'G-Dur' }).click();
    await p.getByRole('button', { name: 'Pause' }).click();
    await p.locator('.edge').first().click();
    await shot('8movement');
    await p.getByRole('button', { name: 'Fertig' }).click();
    await p.locator('dialog[open]').getByRole('button', { name: 'Fertig' }).click();
    await p.locator('.finding').first().click();
    await p.locator('.bars svg').first().waitFor();
    await p.waitForTimeout(400);
    await shot('8movement-done');
    await area('hearing');
    await p.getByRole('button', { name: 'Satzmodelle', exact: true }).click();
    await shot('8galant-setup');
    await p.getByRole('button', { name: /Aufgaben starten/ }).click();
    await shot('8galant');
    await p.getByRole('button', { name: 'Prinner' }).click();
    await p.locator('.sheet svg').first().waitFor();
    await shot('8galant-done');
    await to('start');
    await style('baroque');
    await area('hearing');
    await shot('9hearing');
    await p.getByRole('button', { name: 'Folgen' }).click();
    await p.getByRole('button', { name: 'eigene Wahl' }).click();
    await p.getByRole('checkbox', { name: 'Manche Folgen modulieren' }).check();
    await shot('9degrees-setup');
    await p.getByRole('button', { name: '10 Aufgaben starten' }).click();
    for (const d of ['1', '4', '5']) await p.getByRole('button', { name: `Stufe ${d}`, exact: true }).click();
    await shot('9degrees');
    for (const d of ['5', '1']) await p.getByRole('button', { name: `Stufe ${d}`, exact: true }).click();
    await p.getByRole('button', { name: 'Ab Akkord 4 neue Tonart' }).click();
    await shot('9degrees-key');
    await p.getByRole('menuitemradio', { name: /^nach V, / }).click();
    await shot('9degrees-lines');
    await p.getByRole('button', { name: 'Prüfen' }).click();
    await shot('9degrees-answer');
    await p.getByRole('button', { name: 'Auswahl ändern' }).click();
    await p.getByRole('button', { name: 'Satzmodelle', exact: true }).click();
    await p.getByRole('button', { name: 'eigene Wahl' }).click();
    await p.getByRole('button', { name: 'Monte (5-6 chromatisch)', exact: true }).click();
    await shot('9models-setup');
    await p.getByRole('button', { name: '10 Aufgaben starten' }).click();
    await p.getByRole('button', { name: 'Sprünge, sinkend', exact: true }).click();
    await p.getByRole('button', { name: 'Quartfall, Parallelismus', exact: true }).click();
    for (const d of '156341451'.slice(0, await p.locator('.slot').count())) await p.getByRole('button', { name: `Stufe ${d}`, exact: true }).click();
    await shot('9models');
    await p.getByRole('button', { name: 'Prüfen' }).click();
    await shot('9models-answer');
    await p.getByRole('button', { name: 'Auswahl ändern' }).click();
    await p.getByRole('button', { name: 'Vivaldi-Abschnitte', exact: true }).click();
    await p.getByRole('button', { name: 'eigene Wahl' }).click();
    await p.getByRole('button', { name: 'beide', exact: true }).click();
    await shot('9phrases-setup');
    await p.getByRole('button', { name: '5 Aufgaben starten' }).click();
    await p.getByRole('button', { name: 'Mit Kadenz hören' }).click();
    await p.getByRole('button', { name: 'Lösung zeigen' }).click();
    await shot('9phrases-solution');
    await p.getByRole('checkbox', { name: 'Ohne Verzierungen' }).check();
    await shot('9phrases-plain');
    // some made-up rounds, so that history and progress have something to show
    await p.evaluate(() => new Promise((res) => {
      const o = indexedDB.open('satzmodelle');
      o.onsuccess = () => {
        const tx = o.result.transaction('rounds', 'readwrite');
        for (let i = 0; i < 9; i++) {
          const at = new Date(Date.now() - (9 - i) * 7e7).toISOString(), ok = 4 + Math.min(5, i);
          const base = { startedAt: at, endedAt: new Date(Date.parse(at) + 4e5).toISOString(), updatedAt: at, of: 10, n: 10, ok };
          tx.objectStore('rounds').put(i % 3 === 2
            ? { id: `m${i}`, kind: 'model', level: 'medium', bass: ok, ...base, items: [{ id: 'fifths7', n: 4, ok: 3, mixed: { parallel: 1 } }, { id: 'down76', n: 3, ok: 1, mixed: { fauxbourdon: 2 } }, { id: 'fauxbourdon', n: 3, ok: 3, mixed: {} }] }
            : { id: `b${i}`, kind: 'chord', level: 'easy', ...base, items: [{ id: '1', n: 3, ok: 3, mixed: {} }, { id: '4', n: 4, ok: 2, mixed: { 5: 1, 1: 1 } }, { id: '5', n: 3, ok: ok - 5 > 0 ? 3 : 1, mixed: { 4: 2 } }] });
        }
        tx.oncomplete = () => { o.result.close(); res(); };
      };
    }));
    await p.reload();
    await p.locator('.area').first().waitFor();
    await shot('0start');
    await to('history');
    await shot('7history');
    await to('stats');
    await p.getByRole('tab', { name: 'Hören' }).click();
    await shot('7progress-hearing');
    await p.getByRole('tab', { name: 'Ganze Stücke' }).click();
    await shot('7progress-concerts');
    await to('settings');
    await shot('6settings');
    const phone = w < 860;
    for (const page of ['sound', 'replay', 'look', 'material', 'backup', 'about', 'erase']) {
      await p.locator(`[data-page=${page}]`).click();
      if (page === 'sound') { await p.getByRole('button', { name: 'Barockensemble', exact: true }).click(); await p.locator('details.fold > summary').click(); }
      await shot(`6settings-${page}`);
      if (phone) await p.getByRole('button', { name: 'Zurück', exact: true }).click();
    }
    if (errs.length) console.log(sz, errs);
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
