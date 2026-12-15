/* QuickDeal Pro 6.1 — calculation engine.
   Pure functions, no DOM. Base and sale currency: EUR.
   FX convention: EUR per 1 unit of the purchase currency.
   All money is kept unrounded internally; only displayed/required prices are rounded. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.QD = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '6.1.1';
  const SCHEMA = 2;
  const MAX_SAVED = 30;

  // ---------- numbers ----------
  const isBlank = v => v === null || v === undefined || String(v).trim() === '';
  const toNumber = v => (typeof v === 'number' ? v : Number(String(v ?? '').trim().replace(',', '.')));
  const valid = v => !isBlank(v) && typeof v !== 'object' && Number.isFinite(toNumber(v)) && toNumber(v) >= 0;
  const n = v => (valid(v) ? toNumber(v) : 0);
  const positive = v => valid(v) && n(v) > 0;
  const percent = v => valid(v) && n(v) < 100;
  const integer = v => valid(v) && Number.isInteger(n(v));
  const roundUp = v => Math.ceil(v * 100 - 1e-8) / 100;
  const roundDown = v => Math.floor(v * 100 + 1e-8) / 100;
  const requiredPrice = (landed, margin, deduction, unitFactor) =>
    roundUp(landed / unitFactor / (1 - margin) / (1 - deduction));

  // ---------- reference lists ----------
  const TERMS = ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];
  const CURRENCIES = ['EUR', 'USD', 'BRL', 'GBP', 'ZAR', 'CLP', 'PEN', 'MXN', 'COP', 'DOP', 'MAD', 'EGP', 'XOF', 'ARS', 'INR', 'CAD', 'AUD', 'CHF', 'CNY'];
  const isCurrencyCode = c => /^[A-Z]{3}$/.test(String(c || ''));
  const UNITS = ['fcl', 'pallet', 'box', 'kg'];
  const ROLES = ['origin', 'freight', 'insurance', 'pre', 'clearance', 'transport', 'local'];
  const PRE_BORDER = ['origin', 'freight', 'insurance', 'pre'];
  const POST_TERMS = ['CPT', 'CIP', 'DAP', 'DPU'];

  // Suggested buyer responsibility per cost role. A starting point only:
  // the contract and the named place decide. Every cost can be forced on/off.
  const BUYER_PAYS = {
    origin: ['EXW', 'FCA', 'FAS'],
    freight: ['EXW', 'FCA', 'FAS', 'FOB'],
    insurance: ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CPT'],
    pre: ['EXW', 'FCA', 'FAS', 'FOB'],
    clearance: ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU'],
    transport: ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP'],
    local: TERMS
  };
  const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const BAD_KEYS = ['__proto__', 'constructor', 'prototype'];
  const safeKey = k => typeof k === 'string' && k.trim() !== '' && !BAD_KEYS.includes(k);
  const suggested = (role, term) => (own(BUYER_PAYS, role) ? BUYER_PAYS[role] : TERMS).includes(term);
  // Auto rule for one cost line in a quote. Under CPT/CIP/DAP/DPU with documented post-border carriage
  // already in the price (post > 0), inland transport is not suggested again (avoids double counting).
  const autoActive = (c, q) => (c.role === 'transport' && POST_TERMS.includes(q.term) && positive(q.post) ? false : suggested(c.role, q.term));
  const active = (c, q) => (c.mode === 'yes' ? true : c.mode === 'no' ? false : autoActive(c, q));
  const route = (p, origin) => (p && own(p.routes, origin) ? p.routes[origin] : null);

  // ---------- seed / master data ----------
  const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const clone = x => JSON.parse(JSON.stringify(x));
  const format = (kg = '', b = '', p = 22) => ({ id: uid(), kg, b, p, mode: 'pallet', direct: '', avg: '', avgSell: '' });
  const preset = (b, kg, p = 22) => ({ id: uid(), name: `${b} × ${p}P · ${kg} kg`, formats: [format(kg, b, p)] });

  // key, English name, role, illustrative demo value (EUR per FCL) — NOT market data.
  const COST_SEED = [
    ['origin', 'Origin charges', 'origin', 500],
    ['freight', 'Ocean freight', 'freight', 5700],
    ['insurance', 'Insurance', 'insurance', 100],
    ['release', 'Container release', 'clearance', 1500],
    ['handling', 'Handling', 'local', 450],
    ['qc', 'Quality control', 'local', 150],
    ['inland', 'Inland transport', 'transport', 650],
    ['storage', 'Storage', 'local', 250]
  ];
  const EXTRA_COSTS = [
    ['ripening', 'Ripening', 'local'],
    ['inspection', 'Inspection', 'local'],
    ['repack', 'Repack', 'local'],
    ['prefee', 'Other pre-border', 'pre'],
    ['other', 'Other', 'local']
  ];
  const cost = (key, name, role, value = '') => ({ id: uid(), key, name, role, value, unit: 'fcl', mode: 'auto' });
  const costs = (demo = false) => COST_SEED.map(([key, name, role, v]) => cost(key, name, role, demo ? v : ''));

  // key, English name, icon, variety, EU entry-price regime (needs verified tariff input)
  const PRODUCT_SEED = [
    ['limes', 'Limes', '🍋‍🟩', 'Tahiti', false],
    ['mango', 'Mango', '🥭', 'Kent', false],
    ['avocado', 'Avocado', '🥑', 'Hass', false],
    ['grapes', 'Grapes', '🍇', '', true],
    ['mandarins', 'Mandarins', '🍊', '', true],
    ['ginger', 'Ginger', '🫚', '', false],
    ['lemons', 'Lemons', '🍋', '', true],
    ['oranges', 'Oranges', '🍊', '', true],
    ['sweetpotato', 'Sweet potato', '🍠', '', false]
  ];
  const DEFAULT_KEYS = ['origin', 'term', 'place', 'currency', 'margin', 'duty', 'specific', 'dutyNote', 'dutyDate', 'loss', 'discount', 'deduction', 'post', 'costs'];
  const defaults = (over = {}) => ({
    origin: '', term: 'EXW', place: '', currency: 'EUR', margin: 10,
    duty: '', specific: '', dutyNote: '', dutyDate: '',
    loss: 0, discount: 0, deduction: 0, post: '', costs: costs(false), ...over
  });

  function product(key, name, icon = '📦', variety = '', entryPrice = false) {
    const p = { id: uid(), key: key || null, name, icon, variety, entryPrice: !!entryPrice, loads: [], defaultLoad: '', routes: {}, defaults: defaults() };
    if (key === 'mango') {
      p.loads = [preset(252, 4), preset(240, 4), preset(260, 4)];
      // Demo only: duty 0 is unverified (no verification date) and flagged in the UI.
      p.defaults = defaults({ origin: 'Brazil', duty: 0, specific: 0, costs: costs(true) });
    }
    if (key === 'limes') {
      p.loads = [preset(252, 4.5), preset(240, 4.5)];
      p.defaults = defaults({ origin: 'Brazil' });
    }
    p.defaultLoad = p.loads[0]?.id || '';
    return p;
  }

  const line = (formatId, buy = '') => ({ id: uid(), format: formatId, size: '', buy, sell: '', bu: 'box', su: 'box', margin: '' });

  function quote(p, opts = {}) {
    const base = (opts.origin && route(p, opts.origin)) || p.defaults;
    const load = p.loads.find(l => l.id === p.defaultLoad) || p.loads[0];
    const formats = clone(load ? load.formats : [format('', '', 22)]).map(f => ({ ...f, avg: '', avgSell: '' }));
    const d = clone(base);
    return {
      ...d, pid: p.id, variety: p.variety || '', supplier: '', fx: d.currency === 'EUR' ? 1 : '',
      formats, rows: formats.map(f => line(f.id, opts.demo ? 3.5 : '')), loadId: load ? load.id : '',
      palletLimit: 22, pack: '', packWeek: '', etd: '', eta: '', daysMin: '', daysMax: '', clearDays: ''
    };
  }

  function seed() {
    const products = PRODUCT_SEED.map(a => product(...a));
    const mango = products.find(p => p.key === 'mango');
    return { app: 'quickdeal', version: VERSION, schema: SCHEMA, lang: 'es', products, quote: quote(mango, { demo: true }), saved: [] };
  }

  // Put a loading preset into a quote, keeping the article rows of formats with the same kg/box.
  function applyLoad(q, load) {
    const used = new Set();
    const formats = clone(load.formats).map(f => ({ ...f, id: uid(), avg: '', avgSell: '' }));
    const rows = formats.flatMap(f => {
      const match = (q.formats || []).find(z => n(z.kg) === n(f.kg) && !used.has(z.id));
      if (match) used.add(match.id);
      const list = match ? q.rows.filter(r => r.format === match.id) : [];
      return list.length ? list.map(r => ({ ...clone(r), id: uid(), format: f.id })) : [line(f.id)];
    });
    return { ...q, formats, rows, loadId: load.id };
  }
  // Same quote, every saved loading preset of the product: what changes with 240 / 252 / 260 per pallet.
  function comparePresets(q, prod) {
    return (prod.loads || []).map(l => ({ load: l, d: compute(applyLoad(q, l), prod) }));
  }

  const pickDefaults = q => clone(Object.fromEntries(DEFAULT_KEYS.map(k => [k, q[k] === undefined ? '' : q[k]])));
  const NUM_KEYS = ['margin', 'duty', 'specific', 'loss', 'discount', 'deduction', 'post'];
  const cmpNum = v => (isBlank(v) ? '' : Number.isFinite(toNumber(v)) ? toNumber(v) : String(v));
  // Compare as values, so a typed "10" equals a stored 10 (no false "draft" badge).
  const comparable = q => {
    const d = pickDefaults(q);
    NUM_KEYS.forEach(k => { d[k] = cmpNum(d[k]); });
    d.costs = (d.costs || []).map(c => ({ ...c, value: cmpNum(c.value) }));
    return JSON.stringify(d);
  };
  const differs = (q, base) => comparable(q) !== comparable(base);
  const formatsKey = fs => JSON.stringify((fs || []).map(f => [n(f.kg), f.mode, n(f.b), n(f.p), n(f.direct)]));

  // ---------- main calculation ----------
  function compute(q, prod) {
    const fs = (q.formats || []).map(f => {
      const pallets = n(f.p);
      const boxes = f.mode === 'direct' ? n(f.direct) : n(f.b) * pallets;
      return { ...f, pallets, boxes, weight: boxes * n(f.kg) };
    });
    const sum = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);
    const boxes = sum(fs, 'boxes'), kg = sum(fs, 'weight'), pallets = sum(fs, 'pallets');
    const eur = q.currency === 'EUR';
    const fx = eur ? 1 : n(q.fx);
    const loss = n(q.loss) / 100, discount = n(q.discount) / 100, deduction = n(q.deduction) / 100, margin = n(q.margin) / 100;
    const ddp = q.term === 'DDP';
    const postTerm = POST_TERMS.includes(q.term);
    const list = q.costs || [];
    const act = list.map(c => active(c, q));

    const errors = [];
    const loadOK = fs.length > 0 && fs.every(f => positive(f.kg) && (f.mode === 'direct'
      ? integer(f.direct) && n(f.direct) > 0 && (isBlank(f.p) || integer(f.p))
      : integer(f.b) && n(f.b) > 0 && integer(f.p) && n(f.p) > 0));
    if (!loadOK) errors.push(['load', 'load']);
    const costsOK = list.every((c, i) => !act[i] || valid(c.value)) &&
      !list.some((c, i) => act[i] && c.unit === 'pallet' && n(c.value) > 0 && fs.some(f => !f.pallets));
    if (!costsOK) errors.push(['costs', 'cost']);
    if (!eur && (!isCurrencyCode(q.currency) || !positive(q.fx))) errors.push(['fx', 'deal']);
    if (!ddp && (!valid(q.duty) || !valid(q.specific))) errors.push(['duty', 'cost']);
    if (postTerm && !valid(q.post)) errors.push(['post', 'cost']);
    if (![q.loss, q.discount, q.deduction, q.margin].every(percent)) errors.push(['percent', 'deal']);

    // Shared (per FCL) costs are allocated by net weight; unit costs directly.
    const share = (c, i, f) => {
      if (!act[i] || !kg) return 0;
      const v = n(c.value);
      if (c.unit === 'box') return v * f.boxes;
      if (c.unit === 'kg') return v * f.weight;
      if (c.unit === 'pallet') return v * f.pallets;
      return v * f.weight / kg;
    };
    const preBorder = f => list.reduce((s, c, i) => s + (PRE_BORDER.includes(c.role) ? share(c, i, f) : 0), 0);
    const postBorder = f => list.reduce((s, c, i) => s + (PRE_BORDER.includes(c.role) ? 0 : share(c, i, f)), 0);
    const costRows = list.map((c, i) => ({ ...c, active: act[i], suggested: autoActive(c, q), total: fs.reduce((s, f) => s + share(c, i, f), 0) }));
    const expenses = sum(costRows, 'total');

    // Cost per sellable box. Customs value (simplified, per purchased box):
    // goods net of discount + pre-border costs − documented post-border transport included in price.
    function parts(f, buy, unit) {
      if (!f || !f.boxes) return null;
      const goods = n(buy) * (unit === 'kg' ? n(f.kg) : 1) * fx * (1 - discount);
      const pre = preBorder(f) / f.boxes, dest = postBorder(f) / f.boxes;
      const wShare = kg ? f.weight / kg / f.boxes : 0;
      const post = postTerm ? n(q.post) * wShare : 0;
      const customs = Math.max(0, goods + pre - post);
      const duty = ddp ? 0 : customs * n(q.duty) / 100 + n(q.specific) * wShare;
      const k = 1 / (1 - loss);
      return { goods: goods * k, freight: pre * k, destination: dest * k, duty: duty * k, customs, total: (goods + pre + dest + duty) * k };
    }

    // Maximum purchase price that still reaches the margin at a given net sale (per box). Rounded DOWN.
    function reverse(f, target, netBox, unit) {
      const allowed = netBox * (1 - target);
      const zero = parts(f, 0, unit);
      if (!zero || zero.total > allowed + 1e-9) return null;
      const per = fx * (1 - discount) * (unit === 'kg' ? n(f.kg) : 1);
      if (!(per > 0)) return null;
      let lo = 0, hi = allowed / per + 1;
      for (let i = 0; i < 80; i++) {
        const mid = (lo + hi) / 2;
        if (parts(f, mid, unit).total <= allowed + 1e-12) lo = mid; else hi = mid;
      }
      return roundDown(lo);
    }

    const rows = (q.rows || []).map(r => {
      const f = fs.find(x => x.id === r.format);
      const ownMargin = !isBlank(r.margin);
      const marginOK = !ownMargin || percent(r.margin);
      const sellOK = isBlank(r.sell) || valid(r.sell);
      const target = ownMargin && marginOK ? n(r.margin) / 100 : margin;
      const unitF = r.su === 'kg' ? n(f && f.kg) : 1;
      const auto = isBlank(r.sell) || n(r.sell) === 0;
      const baseOK = !errors.length && !!f && f.boxes > 0 && marginOK && sellOK && unitF > 0;
      const buyInvalid = !isBlank(r.buy) && !positive(r.buy);
      const ready = baseOK && positive(r.buy);
      const c = ready ? parts(f, r.buy, r.bu) : null;
      const ref = ready ? requiredPrice(c.total, target, deduction, unitF) : null;
      const breakEven = ready ? requiredPrice(c.total, 0, deduction, unitF) : null;
      const sale = auto ? ref : n(r.sell);
      const net = sale === null ? null : sale * unitF * (1 - deduction);
      let max = baseOK && !auto ? reverse(f, target, n(r.sell) * unitF * (1 - deduction), r.bu) : null;
      const impossible = baseOK && !auto && (max === null || max < 0.01);
      if (impossible) max = null;
      const profit = ready ? net - c.total : null;
      const actual = ready && net > 0 ? (net - c.total) / net * 100 : null;
      const empty = isBlank(r.buy) && isBlank(r.sell) && isBlank(r.margin) && isBlank(r.size);
      return { ...r, f, target, ownMargin, marginOK, sellOK, unitF, baseOK, buyInvalid, ready, empty, c, ref, breakEven, auto, sale, net, max, impossible, profit, actual };
    });

    // Consolidated container: needs one purchase basis per format (single article or weighted average).
    const totals = fs.map(f => {
      const rr = rows.filter(r => r.format === f.id && !r.empty); // a blank extra article never blocks the container total
      const useAvg = rr.length > 1 && positive(f.avg);
      const single = rr.length === 1 && rr[0].ready;
      if (errors.length || !(useAvg || single)) return { id: f.id, ready: false };
      const c = useAvg ? parts(f, f.avg, 'box') : rr[0].c;
      const sellable = f.boxes * (1 - loss);
      let netBox = null, kind = null;
      if (rr.length > 1 && positive(f.avgSell)) { netBox = n(f.avgSell) * (1 - deduction); kind = 'avg'; }
      else if (single && rr.length === 1) { netBox = rr[0].net; kind = rr[0].auto ? 'ref' : 'manual'; }
      return { id: f.id, ready: true, c, landed: c.total * sellable, sellable, netBox, kind, profit: netBox === null ? null : (netBox - c.total) * sellable };
    });
    const allReady = totals.length > 0 && totals.every(t => t.ready);
    const total = allReady ? sum(totals, 'landed') : null;
    let profit = null, profitKind = null;
    if (allReady && totals.every(t => t.netBox !== null)) {
      profit = sum(totals, 'profit');
      profitKind = totals.every(t => t.kind === 'ref') ? 'ref' : 'sale';
    } else if (allReady) {
      profit = total / (1 - margin) - total;
      profitKind = 'target';
    }

    const palletLimit = positive(q.palletLimit) ? n(q.palletLimit) : 22;
    const warnings = [];
    if (pallets > palletLimit) warnings.push('pallets');
    if (kg > 25000) warnings.push('weight');
    if (!String(q.place || '').trim()) warnings.push('place');
    if (!ddp && valid(q.duty) && !q.dutyDate) warnings.push('dutyUnverified');
    if (prod && prod.entryPrice && !ddp) warnings.push('entryPrice');

    return { fs, boxes, kg, pallets, palletLimit, fx, errors, warnings, costRows, expenses, rows, totals, total, profit, profitKind, margin, loss, deduction, ddp, postTerm };
  }

  // ---------- dates ----------
  function parseDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return null;
    const d = new Date(`${s}T00:00:00Z`);
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s ? d : null;
  }
  function addDays(date, days) {
    const d = parseDate(date);
    if (!d || !integer(days)) return '';
    d.setUTCDate(d.getUTCDate() + n(days));
    return d.toISOString().slice(0, 10);
  }
  function isoWeek(date) {
    const d = parseDate(date);
    if (!d) return null;
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    const y = d.getUTCFullYear();
    return { week: Math.ceil(((d - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7), year: y };
  }
  const week = date => { const w = isoWeek(date); return w ? `W${String(w.week).padStart(2, '0')} / ${w.year}` : '—'; };
  const weeksInYear = y => isoWeek(`${y}-12-28`).week;
  // Accepts "2027-W03", "2027W3", "W03/2027", "3/2027". Returns the Monday (YYYY-MM-DD) or ''.
  function parseWeek(text) {
    const s = String(text || '').trim().toUpperCase();
    let y, w, m = s.match(/^(\d{4})-?W(\d{1,2})$/);
    if (m) { y = +m[1]; w = +m[2]; }
    else { m = s.match(/^W?(\d{1,2})\s*[/ -]\s*(\d{4})$/); if (!m) return ''; w = +m[1]; y = +m[2]; }
    if (y < 1970 || y > 2200 || w < 1 || w > weeksInYear(y)) return '';
    const jan4 = new Date(Date.UTC(y, 0, 4));
    jan4.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() || 7) - 1) + (w - 1) * 7);
    return jan4.toISOString().slice(0, 10);
  }
  function schedule(q) {
    const pack = q.pack || parseWeek(q.packWeek);
    const etd = parseDate(q.etd) ? q.etd : '';
    const etaFrom = q.eta || addDays(etd, q.daysMin);
    const etaTo = q.eta || addDays(etd, isBlank(q.daysMax) ? q.daysMin : q.daysMax);
    const clear = isBlank(q.clearDays) ? 0 : q.clearDays;
    const availFrom = addDays(etaFrom, clear), availTo = addDays(etaTo, clear);
    const issues = [];
    if ([q.daysMin, q.daysMax, q.clearDays].some(v => !isBlank(v) && !integer(v))) issues.push('days');
    if (integer(q.daysMin) && integer(q.daysMax) && n(q.daysMin) > n(q.daysMax)) issues.push('transit');
    if (!isBlank(q.packWeek) && !q.pack && !parseWeek(q.packWeek)) issues.push('week');
    if (pack && etd && pack > etd) issues.push('packAfterEtd');
    if (etd && etaFrom && etaFrom < etd) issues.push('etaBeforeEtd');
    return { pack, etd, etaFrom, etaTo, availFrom, availTo, issues };
  }

  // ---------- storage schema: migration + strict validation of imported data ----------
  const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
  const numOrBlank = v => (isBlank(v) || typeof v === 'object' ? '' : Number.isFinite(toNumber(v)) ? toNumber(v) : '');
  const UNIT_MAP = { FCL: 'fcl', Pallet: 'pallet', Caja: 'box', Kg: 'kg', fcl: 'fcl', pallet: 'pallet', box: 'box', kg: 'kg' };
  const seedKey = (name, table) => (table.find(x => x[1].toLowerCase() === String(name || '').toLowerCase()) || [])[0] || null;
  const fail = code => { const e = new Error(code); e.code = code; throw e; };

  function normCost(c, legacy) {
    if (!c || typeof c !== 'object') fail('cost');
    const key = typeof c.key === 'string' ? c.key : legacy ? seedKey(c.name, COST_SEED.concat(EXTRA_COSTS)) : null;
    return { id: str(c.id, 80) || uid(), key, name: str(c.name, 80), role: ROLES.includes(c.role) ? c.role : 'local',
      value: numOrBlank(c.value), unit: own(UNIT_MAP, c.unit) ? UNIT_MAP[c.unit] : 'fcl', mode: ['auto', 'yes', 'no'].includes(c.mode) ? c.mode : 'auto' };
  }
  function normDefaults(d, legacy) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.costs)) fail('defaults');
    return {
      origin: str(d.origin, 80), term: TERMS.includes(d.term) ? d.term : 'EXW', place: str(d.place, 120),
      currency: str(d.currency, 8).toUpperCase() || 'EUR', margin: numOrBlank(d.margin),
      duty: numOrBlank(d.duty), specific: numOrBlank(d.specific), dutyNote: str(d.dutyNote, 300), dutyDate: parseDate(d.dutyDate) ? d.dutyDate : '',
      loss: numOrBlank(d.loss), discount: numOrBlank(d.discount), deduction: numOrBlank(d.deduction), post: numOrBlank(d.post),
      costs: d.costs.slice(0, 60).map(c => normCost(c, legacy))
    };
  }
  function normFormat(f) {
    if (!f || typeof f !== 'object') fail('format');
    return { id: str(f.id, 80) || uid(), kg: numOrBlank(f.kg), b: numOrBlank(f.b), p: numOrBlank(f.p),
      mode: f.mode === 'direct' ? 'direct' : 'pallet', direct: numOrBlank(f.direct), avg: numOrBlank(f.avg), avgSell: numOrBlank(f.avgSell) };
  }
  function normProduct(p, legacy) {
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || typeof p.name !== 'string' || !Array.isArray(p.loads)) fail('product');
    const loads = p.loads.slice(0, 50).map(l => {
      if (!l || !Array.isArray(l.formats) || !l.formats.length || l.formats.length > 12) fail('preset');
      return { id: str(l.id, 80) || uid(), name: str(l.name, 80) || 'Preset', formats: l.formats.map(normFormat) };
    });
    const seenLoads = new Set();
    loads.forEach(l => { if (seenLoads.has(l.id)) l.id = uid(); seenLoads.add(l.id); l.formats.forEach(f => { f.id = uid(); }); });
    const routes = {};
    if (p.routes && typeof p.routes === 'object' && !Array.isArray(p.routes)) {
      for (const [k, v] of Object.entries(p.routes).slice(0, 30)) if (safeKey(k)) routes[str(k, 80)] = normDefaults(v, legacy);
    }
    const key = typeof p.key === 'string' ? p.key : legacy ? seedKey(p.name, PRODUCT_SEED) : null;
    return { id: p.id.slice(0, 80), key, name: str(p.name, 80), icon: str(p.icon ?? p.emoji, 16) || '📦', variety: str(p.variety, 80),
      entryPrice: typeof p.entryPrice === 'boolean' ? p.entryPrice : !!(PRODUCT_SEED.find(x => x[0] === key) || [])[4],
      loads, defaultLoad: loads.some(l => l.id === p.defaultLoad) ? p.defaultLoad : (loads[0] ? loads[0].id : ''),
      routes, defaults: normDefaults(p.defaults, legacy) };
  }
  function normQuote(q, products, legacy) {
    if (!q || typeof q !== 'object' || !products.some(p => p.id === q.pid)) fail('quote');
    if (!Array.isArray(q.formats) || !q.formats.length || q.formats.length > 12) fail('formats');
    const formats = q.formats.map(normFormat);
    if (new Set(formats.map(f => f.id)).size !== formats.length) fail('ids');
    if (!Array.isArray(q.rows) || !q.rows.length || q.rows.length > 60) fail('rows');
    const rows = q.rows.map(r => {
      if (!r || !formats.some(f => f.id === r.format)) fail('row');
      return { id: str(r.id, 80) || uid(), format: r.format, size: str(r.size, 60) === 'Mix' ? '' : str(r.size, 60), buy: numOrBlank(r.buy),
        sell: numOrBlank(r.sell) === 0 ? '' : numOrBlank(r.sell), bu: r.bu === 'kg' ? 'kg' : 'box', su: r.su === 'kg' ? 'kg' : 'box', margin: numOrBlank(r.margin) };
    });
    const d = normDefaults(q, legacy);
    const date = v => (parseDate(v) ? v : '');
    return { ...d, pid: q.pid, variety: str(q.variety, 80), supplier: str(q.supplier, 120), fx: numOrBlank(q.fx), formats, rows,
      loadId: str(q.loadId, 80), palletLimit: numOrBlank(q.palletLimit) === '' ? 22 : numOrBlank(q.palletLimit),
      pack: date(q.pack), packWeek: str(q.packWeek, 12), etd: date(q.etd), eta: date(q.eta),
      daysMin: numOrBlank(q.daysMin), daysMax: numOrBlank(q.daysMax), clearDays: numOrBlank(q.clearDays) };
  }
  function migrate(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('format');
    const legacy = raw.version === 6.1 && raw.schema === undefined;
    if (!legacy && raw.schema !== SCHEMA) fail('schema');
    if (!Array.isArray(raw.products) || !raw.products.length || raw.products.length > 200) fail('products');
    const products = raw.products.map(p => normProduct(p, legacy));
    if (new Set(products.map(p => p.id)).size !== products.length) fail('ids');
    const q = normQuote(raw.quote, products, legacy);
    const saved = (Array.isArray(raw.saved) ? raw.saved.slice(0, MAX_SAVED) : []).map(s => {
      try { return { id: str(s.id, 80) || uid(), at: str(s.at, 30), label: str(s.label, 120), quote: normQuote(s.quote, products, legacy) }; }
      catch { return null; } // a saved quote whose product was deleted is dropped, never the whole backup
    }).filter(Boolean);
    const seenSaved = new Set();
    saved.forEach(s => { if (seenSaved.has(s.id)) s.id = uid(); seenSaved.add(s.id); });
    return { app: 'quickdeal', version: VERSION, schema: SCHEMA, lang: raw.lang === 'en' ? 'en' : 'es', products, quote: q, saved, dirty: raw.dirty === true };
  }

  return {
    VERSION, SCHEMA, MAX_SAVED, applyLoad, comparePresets, TERMS, CURRENCIES, UNITS, ROLES, POST_TERMS, COST_SEED, EXTRA_COSTS, PRODUCT_SEED, DEFAULT_KEYS,
    isBlank, n, valid, positive, percent, integer, roundUp, roundDown, requiredPrice, isCurrencyCode,
    uid, clone, format, preset, cost, costs, product, line, quote, seed, defaults, pickDefaults, differs, formatsKey,
    suggested, autoActive, active, route, safeKey, compute, parseDate, addDays, isoWeek, week, weeksInYear, parseWeek, schedule, migrate
  };
});
