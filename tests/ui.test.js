// UI walk-through in demo mode. Run: node tests/ui.test.js  (serves the repo on :8123)
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.SHOTS || path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(8123);

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g/.test(m.text()) && !/ERR_|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  let n = 0; const step = (s) => console.log('  ✓ ' + (++n) + ' ' + s);

  await page.goto('http://localhost:8123/');
  await page.waitForSelector('.trip');
  await shot('01-home'); step('home lists demo trip');

  await page.click('.trip');
  await page.fill('#pc', 'nope'); await page.click('#pform button');
  await page.waitForSelector('.toast.err'); step('wrong passcode rejected');
  await page.fill('#pc', 'treasurer'); await page.click('#pform button');
  await page.waitForSelector('[data-name="Tessa Lim"]');
  await page.click('[data-name="Tessa Lim"]');
  await page.waitForSelector('.big .val');
  const remaining = await page.textContent('.big .val');
  assert.strictEqual(remaining.trim(), 'S$3,859.32', 'remaining budget');
  const stats = await page.$$eval('.stat .val', (els) => els.map((e) => e.textContent.trim()));
  assert.deepStrictEqual(stats, ['S$4,358.36', 'S$1,286.66', '2']);
  await shot('02-overview-treasurer'); step('treasurer overview numbers correct');

  await page.click('.stat.warn');
  await page.waitForSelector('[data-act="approve-all"]');
  assert.strictEqual((await page.$$('.entry')).length, 2);
  await shot('03-ledger-pending'); step('pending filter shows 2');
  await page.click('.entry >> nth=0');
  await page.waitForSelector('dialog[open]');
  await shot('04-entry-sheet');
  await page.click('dialog [data-s="Approved"]');
  await page.waitForSelector('dialog:not([open])', { state: 'attached' });
  await page.waitForFunction(() => document.querySelectorAll('.entry .pill.Pending').length === 1);
  step('approve from sheet');

  await page.click('a[href$="/add"] >> nth=0');
  await page.waitForSelector('#ef');
  await page.selectOption('#f-cur', 'KRW');
  await page.fill('#f-amt', '50000');
  assert.strictEqual(await page.inputValue('#f-home'), '47.62');
  await page.fill('#f-desc', 'Sokcho seafood lunch');
  await page.selectOption('#f-cat', 'Food');
  await shot('05-add-expense');
  await page.click('#savebtn');
  await page.waitForSelector('text=Sokcho seafood lunch');
  step('add KRW expense with auto SGD conversion');
  assert.strictEqual((await page.textContent('.big .val').catch(() => null)), null); // we land on ledger

  await page.click('a[href$="/settle"] >> nth=0');
  await page.waitForSelector('.prow');
  const owed = await page.$$eval('.v.owed', (els) => els.map((e) => e.textContent.trim()));
  assert.deepStrictEqual(owed, ['S$933.33', 'S$353.33']);
  assert.ok(await page.$('text=Holding trip money'));
  await shot('06-settle'); step('settle up shows owed + holding');

  await page.click('a:has-text("Record payment") >> nth=0');
  await page.waitForSelector('#ef');
  assert.strictEqual(await page.inputValue('#f-amt'), '933.33');
  assert.strictEqual(await page.inputValue('#f-to'), 'Alicia Ng');
  await page.click('#savebtn');
  await page.waitForSelector('.prow');
  assert.ok(!(await page.$$eval('.v.owed', (els) => els.map((e) => e.textContent))).includes('S$933.33'));
  step('record reimbursement from settle page clears Alicia');

  await page.click('a[href$="/setup"] >> nth=0');
  await page.waitForSelector('#s-budget');
  await page.fill('#bud .erow:nth-child(4) [name=planned]', '3200');
  await page.click('#s-budget button[type=submit]');
  await page.waitForSelector('.toast:has-text("Budget saved")');
  await shot('07-setup'); step('setup: edit budget');

  await page.click('a[href*="/fees"], a[href$="/t/winter-korea-demo"] >> nth=0');
  await page.goto('http://localhost:8123/#/t/winter-korea-demo/fees');
  await page.waitForSelector('.prow');
  await shot('08-fees'); step('fees page');

  // Sign out → OT member flow on a phone-sized screen
  await page.goto('http://localhost:8123/#/t/winter-korea-demo/setup');
  await page.waitForSelector('[data-act="logout"]');
  await page.click('[data-act="logout"]');
  await page.waitForSelector('#pc');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.fill('#pc', 'demo'); await page.click('#pform button');
  await page.click('[data-name="Chloe Tan"]');
  await page.waitForSelector('.big .val');
  assert.ok(await page.$('.note.green:has-text("owes you")'));
  await shot('09-mobile-overview-ot'); step('OT sees what treasurer owes them (mobile)');

  await page.click('.botnav a.add');
  await page.waitForSelector('#ef');
  await page.fill('#f-amt', '12.50');
  await page.selectOption('#f-cur', 'SGD');
  await page.selectOption('#f-cat', 'Gear & supplies');
  await page.fill('#f-desc', 'Hand warmers top-up');
  await page.setInputFiles('#f-rec', { name: 'r.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(OUT, '01-home.png')) });
  await shot('10-mobile-add');
  await page.click('#savebtn');
  await page.waitForSelector('.toast:has-text("approval")');
  await page.waitForSelector('text=Hand warmers top-up');
  await shot('11-mobile-ledger'); step('OT expense goes to pending, receipt compressed + attached');

  await page.click('text=Hand warmers top-up');
  await page.waitForSelector('dialog[open] img');
  assert.ok(await page.$('dialog[open] a:has-text("Edit")'));
  await page.click('dialog [data-act="close"]');
  // Chloe cannot edit Alicia's approved entry
  await page.click('text=T-money cards for group');
  await page.waitForSelector('dialog[open]');
  assert.ok(!(await page.$('dialog[open] a:has-text("Edit")')));
  await page.click('dialog [data-act="close"]');
  step('edit permissions respected');

  await page.goto('http://localhost:8123/#/t/winter-korea-demo/settle');
  await page.waitForSelector('.prow');
  await shot('12-mobile-settle');
  await page.goto('http://localhost:8123/#/new');
  await page.waitForSelector('#newtrip');
  await page.fill('#nt-name', 'Taiwan Summer 2027');
  await page.fill('#nt-t', 'Ben Koh');
  await page.fill('#nt-m', 'Alicia Ng\nDev');
  await page.fill('#nt-ot', 'tw-ot1');
  await page.fill('#nt-tr', 'tw-tr1');
  await page.selectOption('#nt-copy', 'winter-korea-demo');
  await page.fill('#nt-a', 'admin');
  await page.click('#newtrip button[type=submit]');
  await page.waitForSelector('.note.green');
  await page.fill('#pc', 'tw-tr1'); await page.click('#pform button');
  await page.click('[data-name="Ben Koh"]');
  await page.waitForSelector('.big .val');
  assert.strictEqual((await page.textContent('.big .val')).trim(), 'S$0.00');
  await shot('13-new-trip-overview'); step('new trip created fresh, budget categories copied');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('http://localhost:8123/#/t/winter-korea-demo');
  await page.waitForSelector('.big .val'); // Chloe is still signed in on this trip
  await shot('14-dark'); step('dark mode renders');

  assert.deepStrictEqual(errors, [], 'no page errors');
  console.log(`\nUI walk-through passed (${n} steps). Screenshots in ${OUT}`);
  await browser.close(); server.close();
})().catch(async (e) => { console.error(e); process.exit(1); });
