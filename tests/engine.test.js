/* QuickDeal Pro 6.1 — engine acceptance tests (brief section 08).
   Run: node tests/engine.test.js   (no dependencies) */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const E = require(path.join(__dirname, '..', 'engine.js'));

let passed = 0, failed = 0;
const results = [];
function test(name, fn) {
  try { fn(); passed++; results.push(['PASS', name]); }
  catch (e) { failed++; results.push(['FAIL', name, e.message]); }
}
const near = (a, b, eps = 1e-9, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} expected ${b}, got ${a}`);
const demo = () => E.seed().quote;
const mango = s => s.products.find(p => p.key === 'mango');
const setPreset = (q, b) => { q.formats[0].b = b; };

// ---------- demo example ----------
test('Demo: 5544 boxes × 4 kg = 22176 kg, 22 pallets', () => {
  const d = E.compute(demo());
  assert.deepEqual(d.errors, []);
  assert.equal(d.boxes, 5544); assert.equal(d.kg, 22176); assert.equal(d.pallets, 22);
});
test('Demo: purchase €19404 + extras €9300 = landed FCL €28704', () => {
  const d = E.compute(demo());
  near(3.5 * 5544, 19404);
  assert.equal(d.expenses, 9300);
  near(d.total, 28704, 1e-6);
});
test('Demo: landed/box €5.177489… (unrounded) and REF €5.76 at 10% (rounded up)', () => {
  const r = E.compute(demo()).rows[0];
  near(r.c.total, 28704 / 5544, 1e-12);
  assert.equal(r.ref, 5.76);
  assert.ok(r.actual >= 10, 'margin at REF reaches the target');
  assert.equal(r.breakEven, 5.18);
});
test('Reverse: sale €5.76 → maximum buy €3.50 at 10% (rounded down)', () => {
  const q = demo(); q.rows[0].sell = 5.76;
  const r = E.compute(q).rows[0];
  assert.equal(r.max, 3.5);
  assert.equal(r.impossible, false);
});
test('Reverse result is a real maximum: +€0.01 breaks the margin', () => {
  const q = demo(); q.rows[0].sell = 5.76;
  const max = E.compute(q).rows[0].max;
  q.rows[0].buy = max; const ok = E.compute(q).rows[0];
  assert.ok(ok.actual >= 10 - 1e-9);
  q.rows[0].buy = +(max + 0.01).toFixed(2); const over = E.compute(q).rows[0];
  assert.ok(over.actual < 10);
});
test('Alternatives 240 and 260 boxes/pallet', () => {
  const q = demo(); setPreset(q, 240); let d = E.compute(q);
  assert.equal(d.boxes, 5280); assert.equal(d.kg, 21120);
  near(d.rows[0].c.total, 3.5 + 9300 / 5280, 1e-12); assert.equal(d.rows[0].ref, 5.85);
  setPreset(q, 260); d = E.compute(q);
  assert.equal(d.boxes, 5720); near(d.rows[0].c.total, 3.5 + 9300 / 5720, 1e-12); assert.equal(d.rows[0].ref, 5.70);
});

// ---------- Incoterms ----------
test('CIF excludes origin charges, ocean freight and insurance', () => {
  const q = demo(); q.term = 'CIF';
  assert.equal(E.compute(q).expenses, 3000);
});
test('FOB excludes origin charges only', () => {
  const q = demo(); q.term = 'FOB';
  assert.equal(E.compute(q).expenses, 8800);
});
test('DDP excludes duties, release, inland transport and pre-border costs', () => {
  const q = demo(); q.term = 'DDP'; q.duty = ''; q.specific = '';
  const d = E.compute(q);
  assert.ok(!d.errors.some(e => e[0] === 'duty'), 'no duty input required under DDP');
  assert.equal(d.expenses, 850);
  assert.equal(d.rows[0].c.duty, 0);
});
test('Manual override: force freight on under CIF, force storage off', () => {
  const q = demo(); q.term = 'CIF';
  q.costs.find(c => c.key === 'freight').mode = 'yes';
  q.costs.find(c => c.key === 'storage').mode = 'no';
  assert.equal(E.compute(q).expenses, 3000 + 5700 - 250);
});
test('Post-border transport for DAP is required and reduces customs value', () => {
  const q = demo(); q.term = 'DAP'; q.duty = 10;
  assert.ok(E.compute(q).errors.some(e => e[0] === 'post'));
  q.post = 0; const a = E.compute(q).rows[0];
  q.post = 1000; const b = E.compute(q).rows[0];
  near(a.c.customs - b.c.customs, 1000 / 5544, 1e-12);
  assert.ok(b.c.duty < a.c.duty);
});

// ---------- currencies ----------
test('USD with illustrative manual FX 0.90 EUR per USD', () => {
  const q = demo(); q.currency = 'USD'; q.fx = 0.9; q.rows[0].buy = 4;
  near(E.compute(q).rows[0].c.goods, 3.6, 1e-12);
});
test('BRL with illustrative manual FX 0.17 EUR per BRL', () => {
  const q = demo(); q.currency = 'BRL'; q.fx = 0.17; q.rows[0].buy = 20;
  near(E.compute(q).rows[0].c.goods, 3.4, 1e-12);
});
test('Unknown FX gives no price', () => {
  const q = demo(); q.currency = 'USD'; q.fx = '';
  const d = E.compute(q);
  assert.ok(d.errors.some(e => e[0] === 'fx'));
  assert.equal(d.rows[0].ref, null); assert.equal(d.total, null);
});
test('Invalid currency code is rejected; extensible ISO code accepted', () => {
  const q = demo(); q.currency = 'XX'; q.fx = 1;
  assert.ok(E.compute(q).errors.some(e => e[0] === 'fx'));
  q.currency = 'NZD'; assert.ok(!E.compute(q).errors.some(e => e[0] === 'fx'));
});

// ---------- duties ----------
test('Duty 0% vs 4% ad valorem on customs value (goods + pre-border)', () => {
  const q = demo(); const base = E.compute(q).rows[0].c.total;
  q.duty = 4; const r = E.compute(q).rows[0];
  const customs = 3.5 + 6300 / 5544;
  near(r.c.customs, customs, 1e-12);
  near(r.c.total, base + customs * 0.04, 1e-12);
});
test('Specific duty €/FCL allocated by weight', () => {
  const q = demo(); q.specific = 1000;
  near(E.compute(q).rows[0].c.duty, 1000 / 5544, 1e-12);
});
test('Unknown duty gives no price (blank is not zero)', () => {
  const q = demo(); q.duty = '';
  const d = E.compute(q);
  assert.ok(d.errors.some(e => e[0] === 'duty')); assert.equal(d.rows[0].ref, null);
});
test('Duty without verification date is flagged; entry-price products are flagged', () => {
  const s = E.seed(); const q = s.quote;
  assert.ok(E.compute(q, mango(s)).warnings.includes('dutyUnverified'));
  q.dutyDate = '2026-12-01'; assert.ok(!E.compute(q, mango(s)).warnings.includes('dutyUnverified'));
  const grapes = s.products.find(p => p.key === 'grapes');
  assert.ok(E.compute(E.quote(grapes), grapes).warnings.includes('entryPrice'));
});

// ---------- loss, deductions, units ----------
test('2% loss and 8% sales deduction', () => {
  const q = demo(); q.loss = 2; q.deduction = 8;
  const r = E.compute(q).rows[0];
  const landed = (28704 / 5544) / 0.98;
  near(r.c.total, landed, 1e-12);
  assert.equal(r.ref, E.roundUp(landed / 0.9 / 0.92));
  assert.ok(r.actual >= 10);
});
test('Loss: consolidated FCL cost is unchanged, cost per sellable box rises', () => {
  const q = demo(); q.loss = 2;
  near(E.compute(q).total, 28704, 1e-6);
});
test('€/kg purchase equals €/box purchase', () => {
  const q = demo(); const box = E.compute(q).rows[0].c.total;
  q.rows[0].buy = 0.875; q.rows[0].bu = 'kg';
  near(E.compute(q).rows[0].c.total, box, 1e-12);
});
test('€/kg sale price and reverse from €/kg sale', () => {
  const q = demo(); q.rows[0].su = 'kg';
  const r = E.compute(q).rows[0];
  assert.equal(r.ref, E.roundUp(28704 / 5544 / 4 / 0.9));
  q.rows[0].sell = 1.44; // = €5.76 / box
  assert.equal(E.compute(q).rows[0].max, 3.5);
});
test('Impossible reverse even at zero purchase → warning, no negative buy', () => {
  const q = demo(); q.rows[0].sell = 1;
  const r = E.compute(q).rows[0];
  assert.equal(r.max, null); assert.equal(r.impossible, true);
});
test('Per-article margin override', () => {
  const q = demo(); q.rows[0].margin = 15;
  assert.equal(E.compute(q).rows[0].ref, E.roundUp(28704 / 5544 / 0.85));
  q.rows[0].margin = 100; assert.equal(E.compute(q).rows[0].baseOK, false);
});

// ---------- loading & allocation ----------
test('Mixed 4 kg / 10 kg: 22 pallets, 3600 boxes, 21600 kg', () => {
  const q = demo(); q.formats[0].b = 240; q.formats[0].p = 10;
  const f2 = E.format(10, 100, 12); q.formats.push(f2); q.rows.push(E.line(f2.id, 9));
  const d = E.compute(q);
  assert.equal(d.pallets, 22); assert.equal(d.boxes, 3600); assert.equal(d.kg, 21600);
  assert.ok(d.total > 0);
});
test('Cost allocation sums exactly to the actual expense', () => {
  const q = demo(); q.formats[0].b = 240; q.formats[0].p = 10; q.loss = 2;
  const f2 = E.format(10, 100, 12); q.formats.push(f2); q.rows.push(E.line(f2.id, 9));
  q.costs.push({ ...E.cost('repack', 'Repack', 'local', 0.2), unit: 'box' });
  q.costs.push({ ...E.cost('other', 'Other', 'local', 15), unit: 'pallet' });
  const d = E.compute(q);
  const allocated = d.totals.reduce((s, t) => s + (t.c.freight + t.c.destination) * t.sellable, 0);
  near(allocated, d.expenses, 1e-6);
  near(d.expenses, 9300 + 0.2 * 3600 + 15 * 22, 1e-9);
});
test('Direct total boxes needs no per-calibre quantities', () => {
  const q = demo(); Object.assign(q.formats[0], { mode: 'direct', direct: 5000, p: '' });
  const d = E.compute(q);
  assert.deepEqual(d.errors, []); assert.equal(d.boxes, 5000);
});
test('Per-pallet cost without pallet count is an error', () => {
  const q = demo(); Object.assign(q.formats[0], { mode: 'direct', direct: 5000, p: '' });
  q.costs.push({ ...E.cost('other', 'Other', 'local', 10), unit: 'pallet' });
  assert.ok(E.compute(q).errors.some(e => e[0] === 'costs'));
});
test('Pallet limit is editable and only warns', () => {
  const q = demo(); q.formats[0].p = 24;
  let d = E.compute(q); assert.ok(d.warnings.includes('pallets')); assert.deepEqual(d.errors, []);
  q.palletLimit = 24; d = E.compute(q); assert.ok(!d.warnings.includes('pallets'));
});

// ---------- mixed calibres ----------
test('Several calibre prices without weighted average: no consolidated total', () => {
  const q = demo(); q.rows.push({ ...E.line(q.formats[0].id, 4.5) });
  const d = E.compute(q);
  assert.equal(d.total, null); assert.equal(d.profit, null);
  assert.ok(d.rows.every(r => r.ready && r.ref > 0));
});
test('Weighted average purchase gives consolidated landed and a target projection', () => {
  const q = demo(); q.rows.push({ ...E.line(q.formats[0].id, 4.5) }); q.formats[0].avg = 4.25;
  const d = E.compute(q);
  near(d.total, 4.25 * 5544 + 9300, 1e-6);
  assert.equal(d.profitKind, 'target'); near(d.profit, d.total / 0.9 - d.total, 1e-6);
});
test('Weighted average sale gives an actual consolidated profit', () => {
  const q = demo(); q.rows.push({ ...E.line(q.formats[0].id, 4.5) }); q.formats[0].avg = 4.25; q.formats[0].avgSell = 6.5;
  const d = E.compute(q);
  assert.equal(d.profitKind, 'sale');
  near(d.profit, 6.5 * 5544 - d.total, 1e-6);
});

// ---------- validation ----------
test('Negative, NaN, empty and non-integer inputs are invalid', () => {
  let q = demo(); q.rows[0].buy = -1; let r = E.compute(q).rows[0]; assert.equal(r.ready, false); assert.equal(r.buyInvalid, true);
  q = demo(); q.formats[0].kg = -4; assert.ok(E.compute(q).errors.some(e => e[0] === 'load'));
  q = demo(); q.formats[0].b = 252.5; assert.ok(E.compute(q).errors.some(e => e[0] === 'load'));
  q = demo(); q.formats[0].kg = 'abc'; assert.ok(E.compute(q).errors.some(e => e[0] === 'load'));
  q = demo(); q.costs[1].value = ''; assert.ok(E.compute(q).errors.some(e => e[0] === 'costs'));
  q = demo(); q.costs[1].value = 0; assert.ok(!E.compute(q).errors.some(e => e[0] === 'costs'), 'confirmed zero is legitimate');
  q = demo(); q.margin = 100; assert.ok(E.compute(q).errors.some(e => e[0] === 'percent'));
  q = demo(); q.loss = 100; assert.ok(E.compute(q).errors.some(e => e[0] === 'percent'));
  q = demo(); q.margin = ''; assert.ok(E.compute(q).errors.some(e => e[0] === 'percent'));
});
test('Extreme values stay finite', () => {
  const q = demo(); q.rows[0].buy = 1e6; q.margin = 99.9;
  const r = E.compute(q).rows[0];
  assert.ok(Number.isFinite(r.ref) && r.ref > 1e6);
});
test('Decimal comma is accepted', () => {
  const q = demo(); q.rows[0].buy = '3,5';
  assert.equal(E.compute(q).rows[0].ref, 5.76);
});
test('Non-demo products start without invented costs, loading or duties', () => {
  const s = E.seed();
  const ginger = s.products.find(p => p.key === 'ginger');
  assert.equal(ginger.loads.length, 0);
  const d = E.compute(E.quote(ginger), ginger);
  assert.ok(d.errors.some(e => e[0] === 'load'));
  assert.ok(d.errors.some(e => e[0] === 'costs'));
  assert.ok(d.errors.some(e => e[0] === 'duty'));
});
test('Limes presets 252/240 × 22 at 4.5 kg', () => {
  const limes = E.seed().products.find(p => p.key === 'limes');
  assert.deepEqual(limes.loads.map(l => [l.formats[0].b, l.formats[0].p, l.formats[0].kg]), [[252, 22, 4.5], [240, 22, 4.5]]);
});
test('Draft vs saved defaults detection', () => {
  const s = E.seed(); const p = mango(s); const q = E.quote(p);
  assert.equal(E.differs(q, p.defaults), false);
  q.margin = 12; assert.equal(E.differs(q, p.defaults), true);
});

// ---------- dates ----------
test('ISO weeks and year rollover', () => {
  assert.equal(E.week('2027-01-04'), 'W01 / 2027');
  assert.equal(E.week('2026-12-31'), 'W53 / 2026');
  assert.equal(E.week('2027-01-01'), 'W53 / 2026');
  assert.equal(E.week('2024-12-30'), 'W01 / 2025');
  assert.equal(E.week('not a date'), '—');
  assert.equal(E.week('2027-02-30'), '—');
});
test('ISO week parsing', () => {
  assert.equal(E.parseWeek('2026-W53'), '2026-12-28');
  assert.equal(E.parseWeek('W01/2027'), '2027-01-04');
  assert.equal(E.parseWeek('3/2027'), '2027-01-18');
  assert.equal(E.parseWeek('2027-W53'), '', '2027 has 52 weeks');
  assert.equal(E.parseWeek('W00/2027'), '');
});
test('Schedule across the year end, with clearance days', () => {
  const s = E.schedule({ etd: '2026-12-20', daysMin: 15, daysMax: 20, clearDays: 2 });
  assert.equal(s.etaFrom, '2027-01-04'); assert.equal(s.etaTo, '2027-01-09');
  assert.equal(s.availFrom, '2027-01-06'); assert.equal(s.availTo, '2027-01-11');
  assert.deepEqual(s.issues, []);
});
test('Schedule flags inverted ranges and bad week text', () => {
  assert.ok(E.schedule({ etd: '2027-01-10', daysMin: 20, daysMax: 15 }).issues.includes('transit'));
  assert.ok(E.schedule({ pack: '2027-01-12', etd: '2027-01-10' }).issues.includes('packAfterEtd'));
  assert.ok(E.schedule({ packWeek: 'W60/2027' }).issues.includes('week'));
  assert.equal(E.schedule({ packWeek: 'W02/2027' }).pack, '2027-01-11');
});

// ---------- storage / backup ----------
test('Seed survives a JSON round trip through migrate()', () => {
  const s = E.seed(); const m = E.migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(m.products.length, 9); assert.equal(E.compute(m.quote).rows[0].ref, 5.76);
});
test('Legacy Pro 6.0 data migrates (units, names, icons)', () => {
  const L = require(path.join(__dirname, 'fixtures', 'legacy-engine-6.0.js'));
  const m = E.migrate(JSON.parse(JSON.stringify(L.seed())));
  assert.equal(m.schema, E.SCHEMA);
  assert.ok(m.products.find(p => p.key === 'mango').icon === '🥭');
  assert.ok(m.quote.costs.every(c => E.UNITS.includes(c.unit)));
  assert.equal(E.compute(m.quote).rows[0].ref, 5.76);
});
test('Malformed backups are rejected', () => {
  const bad = [null, [], {}, { schema: 2 }, { schema: 2, products: [] }, { schema: 99, products: [{}] }];
  for (const b of bad) assert.throws(() => E.migrate(b));
  const s = JSON.parse(JSON.stringify(E.seed()));
  s.quote.pid = 'missing'; assert.throws(() => E.migrate(s));
  const t = JSON.parse(JSON.stringify(E.seed()));
  t.quote.rows[0].format = 'missing'; assert.throws(() => E.migrate(t));
  const u = JSON.parse(JSON.stringify(E.seed()));
  u.products[0].id = u.products[1].id; assert.throws(() => E.migrate(u));
});
test('Imported values are sanitised (no objects or scripts in numbers)', () => {
  const s = JSON.parse(JSON.stringify(E.seed()));
  s.quote.rows[0].buy = { evil: true }; s.quote.costs[0].unit = '<script>';
  const m = E.migrate(s);
  assert.equal(m.quote.rows[0].buy, ''); assert.equal(m.quote.costs[0].unit, 'fcl');
});

// ---------- 6.1.1: presets comparison, saved quotes ----------
test('Compare presets: 240 / 252 / 260 for the same quote', () => {
  const s = E.seed(); const p = mango(s);
  const list = E.comparePresets(s.quote, p);
  assert.deepEqual(list.map(x => x.d.boxes), [5544, 5280, 5720]);
  assert.deepEqual(list.map(x => x.d.rows[0].ref), [5.76, 5.85, 5.70]);
  assert.equal(s.quote.formats[0].b, 252, 'original quote untouched');
});
test('applyLoad keeps article rows of formats with the same kg', () => {
  const s = E.seed(); const q = s.quote; q.rows[0].size = '10'; q.rows[0].buy = 3.9;
  const out = E.applyLoad(q, mango(s).loads[1]);
  assert.equal(out.rows.length, 1); assert.equal(out.rows[0].size, '10'); assert.equal(out.rows[0].buy, 3.9);
  assert.equal(out.rows[0].format, out.formats[0].id); assert.notEqual(out.formats[0].id, mango(s).loads[1].formats[0].id);
});
test('Saved quotes survive migrate(); orphans are dropped, not the backup', () => {
  const s = JSON.parse(JSON.stringify(E.seed()));
  s.saved = [{ id: 'a', at: '2026-12-15T08:00:00Z', label: 'Mango · X', quote: s.quote }, { id: 'b', label: 'orphan', quote: { ...s.quote, pid: 'gone' } }];
  const m = E.migrate(s);
  assert.equal(m.saved.length, 1); assert.equal(m.saved[0].label, 'Mango · X');
  assert.equal(E.compute(m.saved[0].quote).rows[0].ref, 5.76);
});

// ---------- review findings (6.1.1) ----------
test('CPT/CIP/DAP with documented post-border carriage: inland transport not auto-added twice', () => {
  const q = demo(); q.term = 'CPT'; q.post = 0;
  const inland = q.costs.findIndex(c => c.key === 'inland');
  assert.equal(E.compute(q).costRows[inland].active, true);
  q.post = 600; assert.equal(E.compute(q).costRows[inland].active, false);
  q.costs[inland].mode = 'yes'; assert.equal(E.compute(q).costRows[inland].active, true, 'manual override still wins');
});
test('Draft check compares values, not text ("10" equals 10)', () => {
  const s = E.seed(); const p = mango(s); const q = E.quote(p);
  q.margin = '10'; q.costs[0].value = '500'; assert.equal(E.differs(q, p.defaults), false);
  q.margin = '10,5'; assert.equal(E.differs(q, p.defaults), true);
});
test('Prototype-like origin names cannot poison routes or units', () => {
  const s = JSON.parse(JSON.stringify(E.seed()));
  s.products[1].routes = JSON.parse('{"__proto__": {"term":"DDP","costs":[]}, "constructor": {"costs":[]}, "Peru": ' + JSON.stringify(s.products[1].defaults) + '}');
  s.quote.costs[0].unit = 'constructor';
  const m = E.migrate(s);
  assert.deepEqual(Object.keys(m.products[1].routes), ['Peru']);
  assert.equal(E.route(m.products[1], 'constructor'), null); assert.equal(E.route(m.products[1], 'toString'), null);
  assert.equal(m.quote.costs[0].unit, 'fcl');
  assert.equal(E.quote(m.products[1], { origin: 'constructor' }).term, 'EXW');
});
test('Duplicate format ids in an import are rejected', () => {
  const s = JSON.parse(JSON.stringify(E.seed()));
  s.quote.formats.push({ ...s.quote.formats[0] });
  assert.throws(() => E.migrate(s));
});
test('A blank extra article does not block the container total', () => {
  const q = demo(); q.rows.push(E.line(q.formats[0].id));
  const d = E.compute(q);
  assert.ok(d.total > 0); assert.equal(d.rows[1].empty, true);
});
test('Unsaved-edits flag survives a reload (migrate keeps it)', () => {
  const s = JSON.parse(JSON.stringify(E.seed())); s.dirty = true;
  assert.equal(E.migrate(s).dirty, true);
});

test('An article with only a size label still needs a weighted average', () => {
  const q = demo(); q.rows.push({ ...E.line(q.formats[0].id), size: '12' });
  assert.equal(E.compute(q).total, null);
});

for (const [status, name, msg] of results) console.log(`${status}  ${name}${msg ? ' — ' + msg : ''}`);
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
