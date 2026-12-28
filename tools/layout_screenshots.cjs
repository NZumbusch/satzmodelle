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
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Bibliothek importieren' }).click()]);
    await fc.setFiles(S + '/demo.zip');
    await p.getByRole('button', { name: 'OK' }).click();
    const shot = async (n, fullPage = true) => {
      await p.screenshot({ path: `${OUT}/${n}-${sz}.png`, fullPage });
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) errs.push(`${n}: ${over} px too wide`);
    };
    await shot('1start');
    await p.getByRole('radio', { name: /^Prüfung/ }).click();
    await shot('1start-exam');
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
    await p.getByRole('button', { name: 'Statistik' }).click();
    await shot('7stats');
    await p.getByRole('tab', { name: 'Verlauf' }).click();
    await shot('7history');
    await p.getByRole('button', { name: 'Bibliothek' }).first().click();
    await p.getByRole('button', { name: 'Eigene Übung erstellen' }).click();
    await shot('5editor');
    await p.getByRole('button', { name: 'Konzerte', exact: true }).click();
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
    await p.getByRole('button', { name: 'Stufen', exact: true }).click();
    await p.getByRole('button', { name: 'Folgen' }).click();
    await p.getByLabel('Manche Folgen modulieren').check();
    await shot('9degrees-setup');
    await p.getByRole('button', { name: '10 Aufgaben starten' }).click();
    for (const d of ['I', 'IV', 'V']) await p.getByRole('button', { name: `Stufe ${d}`, exact: true }).click();
    await shot('9degrees');
    for (const d of ['V', 'I']) await p.getByRole('button', { name: `Stufe ${d}`, exact: true }).click();
    await p.getByRole('button', { name: 'nach V', exact: true }).click();
    await p.getByRole('button', { name: 'Prüfen' }).click();
    await shot('9degrees-answer');
    await p.getByRole('button', { name: 'Auswahl ändern' }).click();
    await p.getByRole('button', { name: 'Satzmodelle', exact: true }).click();
    await p.getByRole('button', { name: 'Monte', exact: true }).click();
    await shot('9models-setup');
    await p.getByRole('button', { name: '10 Aufgaben starten' }).click();
    await p.getByRole('button', { name: 'Parallelismus', exact: true }).click();
    for (const d of '156341451') await p.getByRole('button', { name: `Stufe ${d}`, exact: true }).click();
    await shot('9models');
    await p.getByRole('button', { name: 'Prüfen' }).click();
    await shot('9models-answer');
    await p.getByRole('button', { name: 'Auswahl ändern' }).click();
    await p.getByRole('button', { name: 'Vivaldi-Abschnitte', exact: true }).click();
    await p.getByRole('button', { name: 'beide', exact: true }).click();
    await shot('9phrases-setup');
    await p.getByRole('button', { name: '5 Aufgaben starten' }).click();
    await p.getByRole('button', { name: 'Mit Kadenz hören' }).click();
    await p.getByRole('button', { name: 'Lösung zeigen' }).click();
    await shot('9phrases-solution');
    await p.getByLabel('Ohne Verzierungen hören').check();
    await shot('9phrases-plain');
    await p.getByRole('button', { name: 'Einstellungen' }).click();
    await shot('6settings');
    if (errs.length) console.log(sz, errs);
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
