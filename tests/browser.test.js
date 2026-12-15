/* QuickDeal Pro 6.1 — browser tests with Playwright (Chromium/Chrome with iPhone emulation; WebKit if installed).
   Run: node tests/browser.test.js
   Needs the `playwright` package and a browser. Set CHROME_PATH to use a local Chrome. Screenshots go to tests/screenshots. */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(__dirname, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  if (url.pathname.endsWith('/')) file = path.join(file, 'index.html');
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const results = [];
let failed = 0;
async function test(name, fn) {
  try { await fn(); results.push(['PASS', name]); }
  catch (e) { failed++; results.push(['FAIL', name, String(e.message || e).split('\n')[0]]); }
}
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const answer = async (page, yes) => { await page.locator('#confirm[open]').waitFor(); await page.locator(`#confirm [data-answer="${yes ? 'yes' : 'no'}"]`).click(); await page.locator('#confirm[open]').waitFor({ state: 'detached' }).catch(() => {}); await page.waitForTimeout(150); };
const text = async (page, sel) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ');

async function run(browserType, label, launchOpts) {
  let browser;
  try { browser = await browserType.launch(launchOpts); }
  catch (e) { results.push(['SKIP', `${label}: browser not available (${String(e.message).split('\n')[0]})`]); return; }
  const base = `http://localhost:${server.address().port}/`;
  const iphone = devices['iPhone 13'];
  const newPage = async (opts = {}) => {
    const ctx = await browser.newContext({ ...(browserType === webkit ? iphone : { viewport: iphone.viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: iphone.userAgent }), ...opts });
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', e => page.errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
    page.on('dialog', d => (page.dialogAnswer === false ? d.dismiss() : d.accept()));
    return { ctx, page };
  };

  await test(`${label}: loads with no errors and shows the demo REF €5.76`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.waitForSelector('[data-live="results"] .kpi');
    const r = await text(page, '[data-live="results"]');
    assert(/5,76/.test(r), 'REF 5,76 visible: ' + r);
    assert(/5,18/.test(r), 'landed 5,18 visible');
    assert(page.errors.length === 0, 'console errors: ' + page.errors.join(' | '));
    await page.screenshot({ path: path.join(SHOTS, `${label}-quote-390.png`), fullPage: true });
    await ctx.close();
  });

  await test(`${label}: typing a price updates the result instantly (no stale value)`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    const buy = page.locator('[data-path="rows.0.buy"]').first();
    await buy.fill('4');
    const r = await text(page, '[data-live="results"]');
    assert(/6,31/.test(r), 'REF should be 6,31 for buy 4: ' + r);
    await ctx.close();
  });

  await test(`${label}: tapping a button right after typing works`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    const buy = page.locator('[data-path="rows.0.buy"]').first();
    await buy.tap();
    await page.keyboard.press('Backspace');
    await page.keyboard.type('6');
    await page.locator('[data-action="margin:15"]').tap();
    const val = await page.locator('#margin-exact').inputValue();
    assert(val === '15', 'margin set to 15 after tap, got ' + val);
    await page.locator('[data-path="rows.0.buy"]').first().tap();
    await page.keyboard.type('5');
    await page.locator('[data-action="mode:reverse"]').tap();
    assert(await page.locator('[data-action="mode:reverse"]').getAttribute('aria-pressed') === 'true', 'reverse mode active');
    await ctx.close();
  });

  await test(`${label}: reverse price — sale €5.76 gives max €3.50`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('[data-action="mode:reverse"]').click();
    await page.locator('[data-path="rows.0.sell"]').first().fill('5.76');
    const r = await text(page, '[data-live="results"]');
    assert(/EUR 3,5/.test(r), 'max 3,50: ' + r);
    await page.locator('[data-path="rows.0.sell"]').first().fill('1');
    assert(/Ni comprando a 0/.test(await text(page, '[data-live="results"]')), 'impossible warning');
    await ctx.close();
  });

  await test(`${label}: duplicate inputs stay in sync`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('details[data-detail="sizes"] summary').click();
    await page.locator('[data-path="rows.0.buy"]').first().fill('3.8');
    const second = await page.locator('[data-path="rows.0.buy"]').nth(1).inputValue();
    assert(second === '3.8', 'twin input synced: ' + second);
    await ctx.close();
  });

  await test(`${label}: decimal comma is accepted`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('[data-path="rows.0.buy"]').first().fill('3,5');
    assert(/5,76/.test(await text(page, '[data-live="results"]')), 'comma price works');
    await ctx.close();
  });

  await test(`${label}: ES/EN switch translates UI, seed labels and accessibility labels`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('[data-action="lang"]').click();
    const body = await page.locator('body').innerText();
    for (const w of ['Quote', 'Loading', 'Costs', 'Settings', 'Selling price', 'Maximum purchase', 'Target margin']) assert(body.includes(w), 'missing EN: ' + w);
    for (const w of ['Cotizar', 'Precio de venta', 'Margen objetivo', 'Nueva']) assert(!body.includes(w), 'Spanish left in EN: ' + w);
    assert(await page.locator('[data-action="help"]').getAttribute('aria-label') === 'Help', 'aria label translated');
    await page.locator('nav [data-action="nav:cost"]').click();
    const costs = await page.locator('body').innerText();
    assert(costs.includes('Ocean freight') && costs.includes('Customs & duties'), 'cost seed labels in EN');
    await page.locator('nav [data-action="nav:settings"]').click();
    assert((await page.locator('.catalog').innerText()).includes('Avocado'), 'product seed names in EN');
    await page.locator('[data-action="lang"]').click();
    assert((await page.locator('.catalog').innerText()).includes('Aguacate'), 'product seed names in ES');
    await ctx.close();
  });

  await test(`${label}: currency switch clears FX and prices, then recalculates`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.selectOption('[data-path="currency"]', 'USD');
    await answer(page, true);
    assert(await page.locator('[data-path="rows.0.buy"]').first().inputValue() === '', 'buy cleared');
    assert(await page.locator('[data-path="fx"]').inputValue() === '', 'fx blank, not guessed');
    assert(/tipo de cambio/i.test(await text(page, '[data-live="results"]')), 'fx error shown');
    await page.locator('[data-path="fx"]').fill('0.9');
    await page.locator('[data-path="rows.0.buy"]').first().fill('4');
    assert(/Landed/.test(await text(page, '[data-live="results"]')) && /5,28/.test(await text(page, '[data-live="results"]')), 'USD result: landed 3.6+1.6775=5.28');
    await ctx.close();
  });

  await test(`${label}: cancelling a currency switch keeps the prices`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.selectOption('[data-path="currency"]', 'BRL');
    await answer(page, false);
    assert(await page.locator('[data-path="currency"]').inputValue() === 'EUR', 'still EUR');
    assert(await page.locator('[data-path="rows.0.buy"]').first().inputValue() === '3.5', 'price kept');
    await ctx.close();
  });

  await test(`${label}: switching product with unsaved edits asks first`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('[data-path="rows.0.buy"]').first().fill('4.2');
    const limes = await page.locator('[data-path="pid"] option', { hasText: 'Limas' }).getAttribute('value');
    await page.selectOption('[data-path="pid"]', limes);
    await answer(page, false);
    assert((await text(page, '[data-live="head"]')).includes('Mango'), 'still Mango after cancel');
    assert(await page.locator('[data-path="rows.0.buy"]').first().inputValue() === '4.2', 'edit kept');
    await page.selectOption('[data-path="pid"]', limes);
    await answer(page, true);
    assert((await text(page, '[data-live="head"]')).includes('Limas'), 'switched to Limas');
    await ctx.close();
  });

  await test(`${label}: edits persist across reload; defaults change only when saved`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('#margin-exact').fill('12');
    await page.locator('#margin-exact').blur();
    await page.waitForTimeout(400);
    await page.reload();
    assert(await page.locator('#margin-exact').inputValue() === '12', 'margin persisted');
    await page.locator('nav [data-action="nav:cost"]').click();
    assert((await text(page, '[data-live="draft"]')).includes('Borrador'), 'draft badge shown');
    const saved = await page.evaluate(() => window.__quickdeal.state.products.find(p => p.key === 'mango').defaults.margin);
    assert(saved === 10, 'defaults untouched until saved, got ' + saved);
    await page.locator('[data-live="draft"] [data-action="save-defaults"]').click();
    await answer(page, true);
    assert((await text(page, '[data-live="draft"]')).includes('Coincide'), 'saved badge');
    await ctx.close();
  });

  await test(`${label}: loading — mixed formats, presets and pallet limit`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('nav [data-action="nav:load"]').click();
    await page.locator('[data-path="formats.0.b"]').fill('240');
    await page.locator('[data-path="formats.0.p"]').fill('10');
    await page.locator('[data-action="add-format"]').click();
    await page.locator('[data-path="formats.1.kg"]').fill('10');
    await page.locator('[data-path="formats.1.p"]').fill('12');
    await page.locator('[data-path="formats.1.b"]').fill('100');
    const t = await text(page, '[data-live="loadTotals"]');
    assert(/22/.test(t) && /3600/.test(t.replace(/\D+/g, ' ').replace(/ /g, '')) || /3\.?600/.test(t), 'totals 22 / 3600: ' + t);
    assert(/21\.?600/.test(t), 'kg 21600: ' + t);
    assert(await page.locator('.pallet').count() === 22, '22 pallet cells');
    await page.locator('[data-path="formats.1.p"]').fill('14');
    assert(/límite nominal/.test(await text(page, '[data-live="loadWarn"]')), 'over-limit warning');
    await page.screenshot({ path: path.join(SHOTS, `${label}-loading.png`), fullPage: true });
    await ctx.close();
  });

  await test(`${label}: dates — ISO week and year rollover in the timeline`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('nav [data-action="nav:load"]').click();
    await page.locator('[data-path="etd"]').fill('2026-12-20');
    await page.locator('[data-path="daysMin"]').fill('15');
    await page.locator('[data-path="daysMax"]').fill('20');
    await page.locator('[data-path="clearDays"]').fill('2');
    await page.locator('[data-path="packWeek"]').fill('W51/2026');
    const t = await text(page, '[data-live="timeline"]');
    assert(t.includes('W51 / 2026') && t.includes('W01 / 2027') && t.includes('W02 / 2027'), 'timeline: ' + t);
    await ctx.close();
  });

  await test(`${label}: costs — Incoterm toggles, manual override and blank ≠ 0`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('nav [data-action="nav:cost"]').click();
    await page.selectOption('.incoterm [data-path="term"]', 'CIF');
    assert(/3000|3\.000/.test(await text(page, '[data-live="costTotal"]')), 'CIF total 3000');
    await page.selectOption('[data-path="costs.1.mode"]', 'yes');
    assert(/8700|8\.700/.test(await text(page, '[data-live="costTotal"]')), 'forced freight 8700');
    await page.locator('[data-path="costs.4.value"]').fill('');
    await page.locator('nav [data-action="nav:deal"]').click();
    assert(/Confirma los costes/.test(await text(page, '[data-live="results"]')), 'blank cost blocks the price');
    await ctx.close();
  });

  await test(`${label}: changing the origin clears duties for re-verification`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('details[data-detail="advanced"] summary').click();
    const o = page.locator('[data-path="origin"]');
    await o.click(); await o.fill('Peru'); await o.blur();
    assert(/derechos/i.test(await text(page, '[data-live="results"]')), 'duty error after origin change');
    await ctx.close();
  });

  await test(`${label}: backup export, restore, and corrupt backup rejected`, async () => {
    const { ctx, page } = await newPage({ acceptDownloads: true });
    await page.goto(base);
    await page.locator('nav [data-action="nav:settings"]').click();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    const file = path.join(SHOTS, 'backup-test.json');
    await dl.saveAs(file);
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert(data.schema === 2 && data.products.length === 9, 'backup content');
    data.quote.margin = 14;
    fs.writeFileSync(file, JSON.stringify(data));
    await page.setInputFiles('#import', file);
    await answer(page, true);
    await page.waitForTimeout(300);
    assert(await page.locator('#margin-exact').inputValue() === '14', 'restored margin 14');
    const bad = path.join(SHOTS, 'corrupt.json');
    fs.writeFileSync(bad, '{"schema":2,"products":[{"id":1}]');
    await page.locator('nav [data-action="nav:settings"]').click();
    await page.setInputFiles('#import', bad);
    await page.waitForTimeout(300);
    assert(/no válida/.test(await page.locator('#toast').innerText()), 'corrupt rejected');
    assert(await page.evaluate(() => window.__quickdeal.state.quote.margin) == 14, 'state unchanged');
    fs.rmSync(file); fs.rmSync(bad);
    await ctx.close();
  });

  await test(`${label}: storage failure (private mode) shows a warning and the app still works`, async () => {
    const { ctx, page } = await newPage();
    await ctx.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('quota', 'QuotaExceededError'); }; });
    await page.goto(base);
    assert(/No se puede guardar/.test(await page.locator('footer').innerText()), 'storage warning');
    assert(/5,76/.test(await text(page, '[data-live="results"]')), 'still calculates');
    await ctx.close();
  });

  await test(`${label}: keyboard navigation reaches tabs and controls`, async () => {
    const { ctx, page } = await newPage({ hasTouch: false, isMobile: false });
    await page.goto(base);
    let found = false;
    for (let i = 0; i < 12 && !found; i++) {
      await page.keyboard.press('Tab');
      found = await page.evaluate(() => document.activeElement && document.activeElement.dataset.action === 'nav:cost');
    }
    assert(found, 'Tab reaches the Costs tab');
    await page.keyboard.press('Enter');
    assert(await page.locator('nav [data-action="nav:cost"]').getAttribute('aria-current') === 'page', 'Enter activates tab');
    assert(await page.evaluate(() => document.activeElement && document.activeElement.dataset.action === 'nav:cost'), 'focus kept after re-render');
    await ctx.close();
  });

  await test(`${label}: bottom dock shows the live answer on other tabs and opens the result`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('nav [data-action="nav:cost"]').click();
    const dock = page.locator('[data-live="dock"]');
    assert(await dock.isVisible(), 'dock visible on Costs');
    assert(/5,18/.test(await dock.innerText()) && /5,76/.test(await dock.innerText()), 'dock shows landed and REF: ' + await dock.innerText());
    await page.locator('[data-path="costs.1.value"]').fill('6700');
    assert(/5,36/.test(await dock.innerText()), 'dock updates live while typing a cost: ' + await dock.innerText());
    await page.locator('[data-path="costs.1.value"]').fill('');
    assert(/Confirma/.test(await dock.innerText()), 'dock shows the blocking error');
    await page.locator('[data-path="costs.1.value"]').fill('5700');
    await dock.locator('button').click();
    assert(await page.locator('nav [data-action="nav:deal"]').getAttribute('aria-current') === 'page', 'dock opens the quote');
    await page.waitForTimeout(600);
    assert(await page.locator('[data-live="results"]').isVisible(), 'result visible');
    await ctx.close();
  });

  await test(`${label}: save a quote, change it, reopen the saved one`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('[data-path="rows.0.buy"]').first().fill('3.9');
    await page.locator('[data-action="save-quote"]').click();
    assert(/Guardada|guardada/.test(await page.locator('#toast').innerText()), 'saved toast');
    await page.locator('[data-path="rows.0.buy"]').first().fill('4.4');
    const openBtn = page.locator('[data-action^="open-saved:"]').first();
    await openBtn.click();
    await answer(page, true);
    assert(await page.locator('[data-path="rows.0.buy"]').first().inputValue() === '3.9', 'saved quote reopened');
    await ctx.close();
  });

  await test(`${label}: compare presets and copy/share the quote text`, async () => {
    const { ctx, page } = await newPage({ permissions: ['clipboard-read', 'clipboard-write'] });
    await page.goto(base);
    await page.locator('details[data-detail="cmp"] summary').click();
    const t = await text(page, '[data-live="cmp"]');
    assert(/5280/.test(t.replace(/\./g, '')) && /5,85/.test(t) && /5,70/.test(t), 'compare table: ' + t);
    await page.locator('[data-action="copy"]').click();
    await page.waitForTimeout(200);
    const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    assert(/LANDED/.test(clip) && /REF/.test(clip), 'clipboard has the quote text');
    await ctx.close();
  });

  await test(`${label}: choosing a preset after editing the loading asks, then applies it`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('nav [data-action="nav:load"]').click();
    await page.locator('[data-path="formats.0.b"]').fill('250');
    assert(/modificado/.test(await text(page, '[data-live="presets"]')), 'modified marker');
    const alt = page.locator('[data-live="presets"] button').nth(1);
    await alt.click();
    await answer(page, true);
    assert(await page.locator('[data-path="formats.0.b"]').inputValue() === '240', 'preset 240 applied');
    assert(page.errors.length === 0, 'no page errors: ' + page.errors.join(' | '));
    await ctx.close();
  });

  await test(`${label}: unsaved edits are still protected after a reload`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.locator('[data-path="rows.0.buy"]').first().fill('4.1');
    await page.locator('[data-path="rows.0.buy"]').first().blur();
    await page.waitForTimeout(400);
    await page.reload();
    const limes = await page.locator('[data-path="pid"] option', { hasText: 'Limas' }).getAttribute('value');
    await page.selectOption('[data-path="pid"]', limes);
    await answer(page, false);
    assert(await page.locator('[data-path="rows.0.buy"]').first().inputValue() === '4.1', 'edit kept after reload');
    await ctx.close();
  });

  await test(`${label}: custom currency code is applied on commit and clears FX and prices`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.selectOption('[data-path="currency"]', 'OTHER');
    await answer(page, true);
    const code = page.locator('[data-path="currencyCode"]');
    await code.fill('nzd'); await code.blur();
    await page.locator('[data-path="fx"]').fill('0.55');
    await page.locator('[data-path="rows.0.buy"]').first().fill('6');
    assert(/NZD/.test(await page.locator('label[for]').filter({ hasText: 'Precio exportador' }).innerText()), 'label shows NZD');
    await code.fill('AUD'); await code.blur();
    await answer(page, true);
    assert(await page.locator('[data-path="fx"]').inputValue() === '', 'fx cleared');
    assert(await page.locator('[data-path="rows.0.buy"]').first().inputValue() === '', 'price cleared');
    await ctx.close();
  });

  await test(`${label}: unreadable stored data is not silently overwritten`, async () => {
    const { ctx, page } = await newPage();
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('quickdeal-pro6.1', '{"schema":3,"products":[]}'); } });
    await page.goto(base);
    assert(/versión más nueva/.test(await page.locator('footer').innerText()), 'newer-version notice');
    const kept = await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('quickdeal-pro6.1-unreadable-')));
    assert(kept, 'original copy kept');
    await page.locator('#margin-exact').fill('11'); await page.locator('#margin-exact').blur(); await page.waitForTimeout(400);
    assert(await page.evaluate(() => localStorage.getItem('quickdeal-pro6.1')) === '{"schema":3,"products":[]}', 'newer data not overwritten by an edit');
    await page.locator('nav [data-action="nav:settings"]').click();
    await page.locator('[data-action="reset-all"]').click();
    await answer(page, true);
    await page.waitForTimeout(400);
    assert(JSON.parse(await page.evaluate(() => localStorage.getItem('quickdeal-pro6.1'))).schema === 2, 'saving resumes after an explicit reset');
    await ctx.close();
  });

  for (const w of [320, 375, 390, 430]) {
    await test(`${label}: no horizontal overflow at ${w}px on all tabs (light and dark)`, async () => {
      for (const scheme of ['light', 'dark']) {
        const { ctx, page } = await newPage({ viewport: { width: w, height: 800 }, colorScheme: scheme });
        await page.goto(base);
        for (const t of ['deal', 'load', 'cost', 'settings']) {
          await page.locator(`nav [data-action="nav:${t}"]`).click();
          if (t === 'deal') await page.locator('details[data-detail="sizes"] summary').click();
          const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          assert(over <= 0, `${t} overflows by ${over}px (${scheme})`);
          const small = await page.evaluate(() => [...document.querySelectorAll('button, input:not([type=checkbox]):not([type=file]), select, summary')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 36).map(e => e.dataset.action || e.dataset.path || e.tagName));
          assert(!small.length, `small touch targets on ${t}: ${small.slice(0, 5).join(', ')}`);
          if (w === 320 || w === 390) await page.screenshot({ path: path.join(SHOTS, `${label}-${t}-${w}-${scheme}.png`), fullPage: true });
        }
        await ctx.close();
      }
    });
  }

  await test(`${label}: offline reload after first online load (service worker)`, async () => {
    const { ctx, page } = await newPage();
    await page.goto(base);
    await page.evaluate(async () => { const reg = await navigator.serviceWorker.ready; return !!reg.active; });
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector('[data-live="results"] .kpi');
    assert(/5,76/.test(await text(page, '[data-live="results"]')), 'works offline');
    await ctx.close();
  });

  await browser.close();
}

(async () => {
  await new Promise(r => server.listen(0, r));
  const chromePath = process.env.CHROME_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
  await run(chromium, 'chromium', chromePath ? { executablePath: chromePath } : {});
  await run(webkit, 'webkit', {});
  server.close();
  for (const [s, n, m] of results) console.log(`${s}  ${n}${m ? ' — ' + m : ''}`);
  const pass = results.filter(r => r[0] === 'PASS').length, skip = results.filter(r => r[0] === 'SKIP').length;
  console.log(`\n${pass} passed, ${failed} failed, ${skip} skipped`);
  if (failed) process.exitCode = 1;
})();
