/* QuickDeal Pro 6.1 — user interface. Plain JS, no framework, no network calls. */
'use strict';
(() => {
  const E = window.QD;
  const KEY = 'quickdeal-pro6.1';
  const app = document.getElementById('app');

  // ---------- state & storage ----------
  let storageOK = true;
  // If stored data cannot be read, nothing is overwritten until the user has seen a notice and could export it.
  let loadIssue = null, rawStored = null, rawCopied = false;
  function loadState() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch { storageOK = false; return E.seed(); }
    if (!raw) return E.seed();
    try { return E.migrate(JSON.parse(raw)); }
    catch {
      rawStored = raw;
      let schema = null;
      try { schema = JSON.parse(raw).schema; } catch { /* not JSON */ }
      loadIssue = typeof schema === 'number' && schema > E.SCHEMA ? 'newer' : 'corrupt';
      try { localStorage.setItem(KEY + '-unreadable-' + Date.now(), raw); rawCopied = true; } catch { /* storage full: original stays untouched until the user acts */ }
      return E.seed();
    }
  }
  let state = loadState();
  let lang = state.lang === 'en' ? 'en' : 'es';
  let tab = 'deal', mode = 'forward', saveTimer = null;
  // state.dirty is stored with the quote, so a relaunched PWA still asks before discarding edits.
  const open = new Set();
  const ui = { presetName: '', newCost: 'other' };

  const saveBlocked = () => loadIssue === 'newer' || (!!loadIssue && !rawCopied);
  function clearLoadIssue() { loadIssue = null; rawStored = null; rawCopied = false; }
  function persist(now = true) {
    clearTimeout(saveTimer);
    if (saveBlocked()) return; // never overwrite data we could not back up, or data from a newer version
    const write = () => {
      try { localStorage.setItem(KEY, JSON.stringify(state)); if (!storageOK) { storageOK = true; renderFooter(); } }
      catch { if (storageOK) { storageOK = false; renderFooter(); } }
    };
    if (now) write(); else saveTimer = setTimeout(write, 300);
  }
  const flush = () => { if (saveTimer) persist(true); };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

  // ---------- helpers ----------
  const q = () => state.quote;
  const p = () => state.products.find(x => x.id === q().pid) || state.products[0];
  const tr = (es, en) => (lang === 'en' ? en : es);
  const L = pair => (lang === 'en' ? pair[1] : pair[0]);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const locale = () => (lang === 'es' ? 'es-ES' : 'en-IE');
  const money = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? '—'
    : x.toLocaleString(locale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d }));
  const num = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(+x) ? '—' : Number(x).toLocaleString(locale(), { maximumFractionDigits: d }));
  const pct = m => num(m * 100, 1) + ' %';
  const cur = () => q().currency || '—';

  const NAMES = {
    products: { limes: ['Limas', 'Limes'], mango: ['Mango', 'Mango'], avocado: ['Aguacate', 'Avocado'], grapes: ['Uvas', 'Grapes'],
      mandarins: ['Mandarinas', 'Mandarins'], ginger: ['Jengibre', 'Ginger'], lemons: ['Limones', 'Lemons'], oranges: ['Naranjas', 'Oranges'], sweetpotato: ['Batata', 'Sweet potato'] },
    costs: { origin: ['Gastos en origen', 'Origin charges'], freight: ['Flete marítimo', 'Ocean freight'], insurance: ['Seguro', 'Insurance'],
      release: ['Liberación del contenedor', 'Container release'], handling: ['Manipulación', 'Handling'], qc: ['Control de calidad', 'Quality control'],
      inland: ['Transporte interior', 'Inland transport'], storage: ['Almacenaje', 'Storage'], ripening: ['Maduración', 'Ripening'],
      inspection: ['Inspección', 'Inspection'], repack: ['Reembalaje', 'Repack'], prefee: ['Otro antes de frontera', 'Other pre-border'], other: ['Otro', 'Other'] },
    roles: { origin: ['Origen', 'Origin'], freight: ['Flete principal', 'Main freight'], insurance: ['Seguro', 'Insurance'], pre: ['Otro antes de frontera', 'Other pre-border'],
      clearance: ['Liberación / despacho', 'Release / clearance'], transport: ['Transporte interior', 'Inland transport'], local: ['Destino', 'Destination'] },
    units: { fcl: ['FCL', 'FCL'], pallet: ['pallet', 'pallet'], box: ['caja', 'box'], kg: ['kg', 'kg'] }
  };
  const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const pname = x => (has(NAMES.products, x.key) ? L(NAMES.products[x.key]) : x.name) || tr('Sin nombre', 'Unnamed');
  const cname = c => (has(NAMES.costs, c.key) ? L(NAMES.costs[c.key]) : c.name) || tr('Sin nombre', 'Unnamed');
  const unitName = u => L(has(NAMES.units, u) ? NAMES.units[u] : [u, u]);
  const FORMAT_COLORS = ['#158a70', '#4583ab', '#c69842', '#806ca5', '#3aa6a0', '#b5677d'];

  const ICON = {
    deal: '<rect x="5" y="2.5" width="14" height="19" rx="3"/><path d="M8.5 6.5h7v3h-7zM9 13.2h.01M12 13.2h.01M15 13.2h.01M9 16.8h.01M12 16.8h.01M15 16.8h.01"/>',
    load: '<path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="m3.5 7.5 8.5 4 8.5-4M12 11.5v9"/>',
    cost: '<path d="M6 3h12v18l-2.4-1.6L13.2 21l-2.4-1.6L8.4 21 6 19.4z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 17h.01"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    share: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12"/>',
    save: '<path d="M6 3h12v18l-6-4-6 4z"/>'
  };
  const icon = (k, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON[k]}</svg>`;

  // ---------- small components ----------
  let fid = 0;
  const attr = o => Object.entries(o).filter(([, v]) => v !== false && v !== null && v !== undefined).map(([k, v]) => (v === true ? k : `${k}="${esc(v)}"`)).join(' ');
  const btn = (label, action, cls = '', extra = {}) => `<button type="button" ${attr({ class: cls || null, 'data-action': action, ...extra })}>${label}</button>`;
  const badNumber = v => !E.isBlank(v) && !E.valid(v);
  function field(label, path, value, o = {}) {
    const id = 'f' + (++fid);
    const numeric = !o.type || o.type === 'num';
    const a = {
      id, 'data-path': path, type: numeric ? 'text' : o.type, value: value ?? '',
      inputmode: numeric ? 'decimal' : o.inputmode || null, autocomplete: 'off', enterkeyhint: 'done',
      placeholder: o.placeholder || null, disabled: !!o.disabled, 'aria-invalid': numeric && badNumber(value) ? 'true' : null,
      'aria-label': o.aria || null, spellcheck: numeric ? 'false' : null, maxlength: o.max || null
    };
    return `<div class="field${o.cls ? ' ' + o.cls : ''}">${label !== null ? `<label for="${id}">${label}</label>` : ''}<input ${attr(a)}>${o.hint ? `<small>${o.hint}</small>` : ''}</div>`;
  }
  function select(label, path, value, options, o = {}) {
    const id = 'f' + (++fid);
    const opts = options.map(x => { const [k, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(k)}"${String(k) === String(value) ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
    return `<div class="field${o.cls ? ' ' + o.cls : ''}">${label !== null ? `<label for="${id}">${label}</label>` : ''}<select ${attr({ id, 'data-path': path, disabled: !!o.disabled, 'aria-label': o.aria || null })}>${opts}</select>${o.hint ? `<small>${o.hint}</small>` : ''}</div>`;
  }
  const grid = (...s) => `<div class="grid">${s.join('')}</div>`;
  const section = (s, cls = '') => `<section${cls ? ` class="${cls}"` : ''}>${s}</section>`;
  const details = (id, title, s) => `<details data-detail="${id}"${open.has(id) ? ' open' : ''}><summary>${title}</summary><div>${s}</div></details>`;
  const kpi = (title, val, sub = '', cls = '') => `<div class="kpi"><small>${title}</small><div class="big ${cls}">${val}</div>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const live = (key, html, tag = 'div', cls = '') => `<${tag} data-live="${key}"${cls ? ` class="${cls}"` : ''}>${html}</${tag}>`;
  const unitOptions = () => [['box', tr('Caja', 'Box')], ['kg', 'Kg']];

  const compute = () => E.compute(q(), p());

  // ---------- messages ----------
  const ERR = {
    load: () => tr('Completa cajas, pallets y kg por caja', 'Complete boxes, pallets and kg per box'),
    costs: () => tr('Confirma los costes activos (0 si no aplica)', 'Confirm active costs (0 if not applicable)'),
    fx: () => tr('Introduce un código ISO de moneda y el tipo de cambio', 'Enter an ISO currency code and the exchange rate'),
    duty: () => tr('Confirma los derechos de aduana (vacío ≠ 0)', 'Confirm customs duties (blank ≠ 0)'),
    post: () => tr('Indica el transporte posfrontera incluido (0 si no hay)', 'Enter included post-border transport (0 if none)'),
    percent: () => tr('Revisa margen, merma, descuento y deducción (0 a <100 %)', 'Review margin, loss, discount and deduction (0 to <100 %)')
  };
  const WARN = {
    pallets: d => tr(`Más pallets (${d.pallets}) que el límite nominal (${d.palletLimit}). Revisa la estiba.`, `More pallets (${d.pallets}) than the nominal limit (${d.palletLimit}). Check stowage.`),
    weight: () => tr('Peso neto sobre 25 t: verifica peso bruto y límites de transporte.', 'Net weight above 25 t: check gross weight and transport limits.'),
    place: () => tr('Falta el lugar pactado del Incoterm (necesario para confirmar la operación).', 'Incoterm named place missing (needed to confirm the deal).'),
    dutyUnverified: () => tr('Derechos sin fecha de verificación: trátalos como ilustrativos.', 'Duties have no verification date: treat them as illustrative.'),
    entryPrice: () => tr('Producto con precio de entrada / arancel especial: introduce un dato verificado en TARIC.', 'Product under entry-price / special tariff: enter a verified TARIC figure.')
  };
  const WARN_TAB = { pallets: 'load', weight: 'load', place: 'cost', dutyUnverified: 'cost', entryPrice: 'cost' };
  const SCHED = {
    days: () => tr('Los días deben ser números enteros.', 'Days must be whole numbers.'),
    transit: () => tr('El tránsito mínimo supera al máximo.', 'Minimum transit exceeds maximum.'),
    week: () => tr('Semana ISO no válida (ej. W03/2027).', 'Invalid ISO week (e.g. W03/2027).'),
    packAfterEtd: () => tr('El empaque es posterior al ETD.', 'Packing is after ETD.'),
    etaBeforeEtd: () => tr('El ETA es anterior al ETD.', 'ETA is before ETD.')
  };

  // ---------- live fragments (no inputs inside, so typing never loses focus) ----------
  const LIVE = {
    head: () => `<h2>${esc(pname(p()))} ${esc(q().variety)}</h2><small>${esc(q().origin || tr('Origen pendiente', 'Origin pending'))} · ${esc(q().term)}${q().place ? ' ' + esc(q().place) : ''}</small>`,
    results: d => resultBlock(d),
    quick: () => [5, 8, 10, 15].map(m => btn(m + ' %', 'margin:' + m, E.n(q().margin) === m && E.valid(q().margin) ? 'primary' : '', { 'aria-pressed': String(E.n(q().margin) === m) })).join(''),
    route: () => routeNotice(),
    loadLink: d => `<b>${num(d.boxes, 0)} ${tr('cajas', 'boxes')} · ${num(d.pallets, 0)}P</b><small>${num(d.kg, 0)} kg${d.fs.length > 1 ? ` · ${d.fs.length} ${tr('formatos', 'formats')}` : ''}</small>`,
    costLink: d => `<b>${money(d.expenses, 0)}</b><small>${tr('Costes adicionales, sin derechos', 'Additional costs, excl. duties')}</small>`,
    row: (d, i) => rowResult(d.rows[i]),
    sens: d => sensitivity(d),
    fcl: d => fclBlock(d),
    palletMap: d => palletMap(d),
    loadTotals: d => `<div><small>Pallets</small><b class="number">${num(d.pallets, 0)}</b></div><div><small>${tr('Cajas', 'Boxes')}</small><b class="number">${num(d.boxes, 0)}</b></div><div><small>${tr('Kg netos', 'Net kg')}</small><b class="number">${num(d.kg, 0)}</b></div>`,
    loadWarn: d => d.warnings.filter(w => w === 'pallets' || w === 'weight').map(w => `<p class="warning">${WARN[w](d)}</p>`).join('') + (d.errors.some(e => e[0] === 'load') ? `<p class="warning">${ERR.load()}</p>` : ''),
    format: (d, i) => d.fs[i] ? `${num(d.fs[i].boxes, 0)} ${tr('cajas', 'boxes')} · ${num(d.fs[i].weight, 0)} kg · ${num(d.fs[i].pallets, 0)}P` : '',
    timeline: () => timeline(),
    fxinv: () => (E.positive(q().fx) ? `≈ 1 EUR = ${num(1 / E.n(q().fx), 4)} ${esc(cur())}.` : ''),
    cmp: () => compareBlock(),
    dock: d => dockBar(d),
    presets: () => {
      const P = p(), Q = q();
      return P.loads.map(l => {
        const sel = Q.loadId === l.id;
        const edited = sel && E.formatsKey(Q.formats) !== E.formatsKey(l.formats);
        return btn(`${l.id === P.defaultLoad ? '★ ' : ''}${esc(l.name)}${edited ? ` · <em>${tr('modificado', 'modified')}</em>` : ''}`, 'preset:' + l.id, sel ? 'primary' : '', { 'aria-pressed': String(sel) });
      }).join('');
    },
    costTotal: d => money(d.expenses, 0),
    costline: (d, i) => costSummary(d.costRows[i]),
    draft: () => draftChip(),
    customs: d => customsBlock(d),
    cur: () => esc(cur()),
    pname: () => `<span aria-hidden="true">${esc(p().icon)}</span>${esc(pname(p()))}`
  };
  function refresh() {
    const d = compute();
    document.querySelectorAll('[data-live]').forEach(el => {
      const [k, i] = el.dataset.live.split(':');
      if (!LIVE[k]) return;
      const html = LIVE[k](d, Number(i));
      if (el._html !== html) { el.innerHTML = html; el._html = html; }
    });
  }

  // ---------- quote tab ----------
  function resultBlock(d) {
    const r = d.rows[0];
    if (!r) return '';
    let out = '';
    if (mode === 'reverse') {
      out += `<h2>${tr('Compra máxima', 'Maximum purchase')}</h2>`;
      out += kpi(tr('Precio máximo al exportador', 'Maximum supplier price'), r.max === null ? '—' : `${esc(cur())} ${num(r.max)}`,
        `/ ${unitName(r.bu)} · ${tr('margen', 'margin')} ${pct(r.target)} · ${tr('redondeado a la baja', 'rounded down')}`, 'green');
      if (r.impossible) out += `<p class="warning">${tr('Ni comprando a 0 se alcanza el margen: los costes superan el coste permitido.', 'Even at zero purchase the margin is not reached: costs exceed the allowed cost.')}</p>`;
      else if (r.max !== null) out += `<small>${tr('Incluye derechos sobre el valor en aduana.', 'Includes duty on the customs value.')}</small>` + btn(tr('Usar como precio de compra', 'Use as purchase price'), 'use-max', 'secondary full');
      else if (!d.errors.length && r.auto) out += `<small>${tr('Introduce el precio de venta conocido.', 'Enter the known selling price.')}</small>`;
    } else {
      const short = r.ready && !r.auto && r.actual !== null && r.actual < r.target * 100 - 1e-9;
      out += `<div class="hero-res"><small>${tr('Precio de venta REF', 'REF selling price')}</small><div class="hero-num green">${money(r.ref)}</div><small>/ ${unitName(r.su)} · ${tr('margen objetivo', 'target margin')} ${pct(r.target)}</small></div>`
        + `<div class="grid three kpis">`
        + kpi(`Landed / ${unitName('box')}`, money(r.c?.total), r.ready ? `${money(r.c.total / E.n(r.f.kg))} / kg` : '', 'mid')
        + kpi(`${tr('Beneficio', 'Profit')} / ${unitName('box')}`, money(r.profit), r.ready ? (r.auto ? tr('al REF', 'at REF') : tr('a tu precio', 'at your price')) : '', 'mid' + (r.profit < 0 ? ' red' : ''))
        + kpi(tr('Margen', 'Margin'), r.actual === null ? '—' : num(r.actual, 1) + ' %', r.ready ? (r.auto ? tr('al REF', 'at REF') : tr('a tu precio', 'at your price')) : '', 'mid' + (r.actual !== null && r.actual < 0 ? ' red' : short ? ' warning' : ''))
        + '</div>';
      if (r.ready) {
        out += `<p class="be">${tr('Punto de equilibrio', 'Break-even')}: <b>${money(r.breakEven)}</b> / ${unitName(r.su)} <span class="muted">· ${tr('margen 0 %', '0 % margin')}</span></p>`;
        const parts = [['goods', tr('Exportador', 'Supplier'), '#158a70'], ['freight', tr('Origen y flete', 'Origin & freight'), '#4583ab'], ['duty', tr('Derechos', 'Duties'), '#c69842'], ['destination', tr('Destino', 'Destination'), '#806ca5']];
        out += `<div class="bar" role="img" aria-label="${esc(tr('Distribución del coste por caja', 'Cost per box breakdown') + ': ' + parts.map(([k, l]) => `${l} ${money(r.c[k])}`).join(', '))}">${parts.map(([k, , c]) => `<span style="width:${Math.max(0, r.c[k] / r.c.total * 100)}%;background:${c}"></span>`).join('')}</div>`;
        out += `<div class="legend">${parts.map(([k, l, c]) => `<div><span class="dot" style="background:${c}"></span>${l} <b>${money(r.c[k])}</b></div>`).join('')}</div>`;
        if (short) out += `<p class="warning spaced">${tr('Para llegar al objetivo faltan', 'Short of target by')} ${money(Math.max(0, r.ref - r.sale))} / ${unitName(r.su)}</p>`;
      } else if (!d.errors.length) {
        out += `<p class="hint">${r.buyInvalid ? tr('El precio del exportador no es válido.', 'Supplier price is not valid.') : !r.marginOK ? tr('Revisa el margen específico del artículo.', 'Review the article margin.') : tr('Introduce el precio del exportador.', 'Enter the supplier price.')}</p>`;
      }
    }
    if (d.errors.length) out += `<div class="notice" role="alert">${d.errors.map(([k, t]) => `<div class="row between"><span>${ERR[k]()}</span>${btn('→', 'nav:' + t, '', { 'aria-label': tr('Ir a corregir', 'Go to fix') })}</div>`).join('')}</div>`;
    const w = d.warnings.filter(x => ['place', 'dutyUnverified', 'entryPrice', 'pallets', 'weight'].includes(x));
    if (w.length) out += `<details class="warns" data-detail="warns"${open.has('warns') ? ' open' : ''}><summary><span>⚠ ${w.length} ${w.length === 1 ? tr('aviso', 'note') : tr('avisos', 'notes')} · ${tr('revisar antes de cerrar', 'check before closing')}</span></summary><div class="notice soft">${w.map(k => `<div class="row between"><span>${WARN[k](d)}</span>${btn('→', 'nav:' + WARN_TAB[k], '', { 'aria-label': tr('Revisar', 'Review') })}</div>`).join('')}</div></details>`;
    return out;
  }
  function rowResult(r) {
    if (!r) return '';
    if (!r.ready) return `<p class="hint">${r.buyInvalid ? tr('Precio no válido', 'Invalid price') : !r.marginOK ? tr('Margen no válido', 'Invalid margin') : tr('Pendiente de precio o datos', 'Waiting for price or data')}</p>`;
    return `<p class="rowres">Landed <b>${money(r.c.total)}</b> / ${unitName('box')} · REF <b class="green">${money(r.ref)}</b> / ${unitName(r.su)}<br>${r.auto ? tr('Margen al REF', 'Margin at REF') : tr('Margen a tu precio', 'Margin at your price')}: <b>${r.actual === null ? '—' : num(r.actual, 1) + ' %'}</b>${r.ownMargin ? ` · ${tr('objetivo propio', 'own target')} ${pct(r.target)}` : ''}</p>`;
  }
  function fclBlock(d) {
    const label = d.profitKind === 'sale' ? tr('Beneficio estimado (precios de venta)', 'Estimated profit (selling prices)')
      : d.profitKind === 'ref' ? tr('Beneficio al precio REF', 'Profit at REF price')
      : tr('Beneficio proyectado al margen general', 'Projected profit at general margin');
    let out = `<div class="grid spaced">${kpi(tr('Coste landed total FCL', 'Total FCL landed cost'), money(d.total, 0))}${kpi(label, money(d.profit, 0), '', d.profit < 0 ? 'red' : '')}</div>`;
    if (d.total === null && !d.errors.length && d.rows.some(r => r.ready)) out += `<small>${tr('Con varios calibres en un formato, indica la compra media ponderada por formato (pestaña Carga). No se usa una media simple.', 'With several sizes in one format, enter the weighted average purchase per format (Loading tab). A simple mean is never used.')}</small>`;
    if (d.profitKind === 'target') out += `<small>${tr('Proyección: no hay ventas ponderadas reales por formato.', 'Projection: no actual weighted sales per format.')}</small>`;
    return out;
  }
  function sensitivity(d) {
    const r = d.rows[0];
    if (!r || !r.ready) return `<p class="hint">${tr('Disponible cuando haya un resultado.', 'Available once there is a result.')}</p>`;
    const ms = [0, 5, 8, 10, 12, 15, 20];
    const kgF = E.n(r.f.kg);
    return `<table><thead><tr><th>${tr('Margen', 'Margin')}</th><th>€ / ${unitName('box')}</th><th>€ / kg</th></tr></thead><tbody>${ms.map(m => `<tr${Math.abs(m / 100 - r.target) < 1e-9 ? ' class="hl"' : ''}><td>${m} %</td><td>${money(E.requiredPrice(r.c.total, m / 100, d.deduction, 1))}</td><td>${money(E.requiredPrice(r.c.total, m / 100, d.deduction, kgF))}</td></tr>`).join('')}</tbody></table><small>${tr('Precio bruto de venta necesario, redondeado al alza. Incluye la deducción de venta.', 'Required gross selling price, rounded up. Includes the sales deduction.')}</small>`;
  }
  function routeNotice() {
    const o = q().origin, P = p();
    const base = E.route(P, o);
    if (!o || !base || !E.differs(q(), base)) return '';
    return `<div class="notice soft row between"><span>${tr('Hay defaults guardados para', 'Saved defaults exist for')} ${esc(o)}.</span>${btn(tr('Aplicar', 'Apply'), 'apply-route', 'secondary')}</div>`;
  }
  function currencyBlock() {
    const Q = q();
    if (Q.currency === 'EUR') return '';
    const listed = E.CURRENCIES.includes(Q.currency);
    return `<div class="spaced fxbox">${!listed ? field(tr('Código ISO de moneda', 'ISO currency code'), 'currencyCode', Q.currency, { type: 'text', max: 3, placeholder: 'NZD', inputmode: 'text' }) : ''}
      ${field(`1 ${live('cur', esc(cur()), 'span')} = EUR`, 'fx', Q.fx, { hint: `${live('fxinv', LIVE.fxinv(), 'span')} ${tr('Tipo manual (EUR por 1 unidad), sin tipos en vivo: verifícalo antes de cerrar.', 'Manual rate (EUR per 1 unit), no live rates: verify before closing.')}` })}</div>`;
  }
  function compareBlock() {
    const list = E.comparePresets(q(), p());
    const ok = list.filter(x => x.d.rows[0] && x.d.rows[0].ready);
    if (!ok.length) return `<p class="hint">${tr('Disponible cuando haya un resultado con un solo artículo.', 'Available once there is a result with one article.')}</p>`;
    return `<table><thead><tr><th>Preset</th><th>${tr('Cajas', 'Boxes')}</th><th>Landed</th><th>REF</th></tr></thead><tbody>${ok.map(({ load, d }) => `<tr${load.id === q().loadId ? ' class="hl"' : ''}><td>${esc(load.name)}</td><td>${num(d.boxes, 0)}</td><td>${money(d.rows[0].c.total)}</td><td>${money(d.rows[0].ref)}</td></tr>`).join('')}</tbody></table><small>${tr('Mismo precio, costes por FCL repartidos entre más o menos cajas. Toca un preset en Carga para usarlo.', 'Same price, per-FCL costs spread over more or fewer boxes. Pick a preset in Loading to use it.')}</small>`;
  }
  function savedList() {
    const list = state.saved || [];
    if (!list.length) return '';
    const body = list.map(sv => {
      const prod = state.products.find(x => x.id === sv.quote.pid);
      const d = prod ? E.compute(sv.quote, prod) : null, r = d && d.rows[0];
      const when = sv.at ? new Date(sv.at).toLocaleString(locale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
      return `<div class="saved"><div class="grow"><b>${esc(sv.label)}</b><small>${esc(when)} · ${esc(sv.quote.term)} · ${r && r.ready ? `Landed ${money(r.c.total)} · REF ${money(r.ref)}` : tr('incompleta', 'incomplete')}</small></div>${btn(tr('Abrir', 'Open'), 'open-saved:' + sv.id, 'secondary')}${btn('×', 'del-saved:' + sv.id, 'danger', { 'aria-label': tr('Eliminar', 'Delete') + ' ' + sv.label })}</div>`;
    }).join('');
    return details('saved', `${tr('Cotizaciones guardadas', 'Saved quotes')} (${list.length})`, body + `<small>${tr('Se guardan en este dispositivo (máx. 30). Útil para comparar ofertas de varios exportadores.', 'Stored on this device (max. 30). Handy for comparing offers from several exporters.')}</small>`);
  }
  function dealPage() {
    const Q = q(), P = p(), r = Q.rows[0];
    const currencyOptions = [...new Set([...E.CURRENCIES, ...(Q.currency && !E.CURRENCIES.includes(Q.currency) ? [Q.currency] : [])])].map(c => [c, c]).concat([['OTHER', tr('Otra…', 'Other…')]]);
    const currencyValue = E.CURRENCIES.includes(Q.currency) || E.isCurrencyCode(Q.currency) ? Q.currency : 'OTHER';
    const mainInputs = mode === 'forward'
      ? grid(field(`${tr('Precio exportador', 'Supplier price')} (${live('cur', esc(cur()), 'span')})`, 'rows.0.buy', r.buy, { cls: 'hero' }), select(tr('Unidad de compra', 'Purchase unit'), 'rows.0.bu', r.bu, unitOptions()))
      : grid(field(tr('Precio de venta conocido (EUR)', 'Known selling price (EUR)'), 'rows.0.sell', r.sell, { cls: 'hero' }), select(tr('Unidad de venta', 'Selling unit'), 'rows.0.su', r.su, unitOptions()))
        + select(tr('Unidad de la compra máxima', 'Maximum purchase unit'), 'rows.0.bu', r.bu, unitOptions());
    const s1 = `<div class="row"><div class="fruit" aria-hidden="true">${esc(P.icon)}</div>${live('head', LIVE.head(), 'div', 'grow')}${btn(tr('Nueva', 'New'), 'new', '', { 'aria-label': tr('Nueva cotización', 'New quote') })}</div>
      <div class="seg spaced" role="group" aria-label="${esc(tr('Tipo de cálculo', 'Calculation type'))}">${btn(tr('Precio de venta', 'Selling price'), 'mode:forward', mode === 'forward' ? 'active' : '', { 'aria-pressed': String(mode === 'forward') })}${btn(tr('Compra máxima', 'Maximum purchase'), 'mode:reverse', mode === 'reverse' ? 'active' : '', { 'aria-pressed': String(mode === 'reverse') })}</div>
      <div class="spaced">${select(tr('Producto', 'Product'), 'pid', Q.pid, state.products.map(x => [x.id, `${x.icon} ${pname(x)}`]))}</div>
      <div class="spaced">${grid(select('Incoterm', 'term', Q.term, E.TERMS), select(tr('Moneda de compra', 'Purchase currency'), 'currency', currencyValue, currencyOptions))}</div>
      ${currencyBlock()}
      <div class="spaced">${mainInputs}</div>
      <div class="marginrow spaced"><label for="margin-exact">${tr('Margen objetivo', 'Target margin')}</label><div class="suffix"><input ${attr({ id: 'margin-exact', 'data-path': 'margin', type: 'text', inputmode: 'decimal', value: Q.margin, autocomplete: 'off', enterkeyhint: 'done', 'aria-invalid': badNumber(Q.margin) || E.n(Q.margin) >= 100 ? 'true' : null })}><span aria-hidden="true">%</span></div></div>
      ${live('quick', LIVE.quick(), 'div', 'grid four')}`;
    const s2 = `${live('route', LIVE.route())}${live('results', '', 'div', 'results')}
      ${mode === 'forward' ? `<div class="spaced">${grid(field(tr('Tu precio de venta (EUR)', 'Your selling price (EUR)'), 'rows.0.sell', r.sell, { placeholder: 'REF' }), select(tr('Unidad de venta', 'Selling unit'), 'rows.0.su', r.su, unitOptions()))}<small>${tr('Vacío o 0 = precio REF automático al margen objetivo.', 'Blank or 0 = automatic REF price at the target margin.')}</small></div>` : ''}`;
    const rows = Q.rows.map((row, i) => `<div class="item">
        ${grid(field(tr('Artículo / calibre', 'Article / size'), `rows.${i}.size`, row.size, { type: 'text', placeholder: tr('ej. 10', 'e.g. 10'), max: 60 }), select(tr('Formato', 'Format'), `rows.${i}.format`, row.format, Q.formats.map((f, j) => [f.id, `F${j + 1} · ${f.kg === '' ? '?' : f.kg} kg`])))}
        ${grid(field(`${tr('Compra', 'Buy')} (${esc(cur())})`, `rows.${i}.buy`, row.buy), select(tr('Unidad', 'Unit'), `rows.${i}.bu`, row.bu, unitOptions()), field(tr('Venta EUR (vacío = REF)', 'Sell EUR (blank = REF)'), `rows.${i}.sell`, row.sell), select(tr('Unidad', 'Unit'), `rows.${i}.su`, row.su, unitOptions()))}
        ${field(tr('Margen específico (%)', 'Article margin (%)'), `rows.${i}.margin`, row.margin, { placeholder: tr('General', 'General') })}
        ${live('row:' + i, '')}
        <div class="row">${btn(tr('Duplicar', 'Duplicate'), 'dup-row:' + i, 'secondary')}${btn(tr('Eliminar', 'Delete'), 'del-row:' + i, 'danger', { disabled: Q.rows.length === 1 })}</div></div>`).join('') + btn(tr('Añadir calibre', 'Add size'), 'add-row', 'secondary full');
    const advanced = grid(field(tr('Variedad', 'Variety'), 'variety', Q.variety, { type: 'text', max: 80 }), field(tr('Origen', 'Origin'), 'origin', Q.origin, { type: 'text', max: 80 }),
      field(tr('Exportador', 'Supplier'), 'supplier', Q.supplier, { type: 'text', max: 120 }), field(tr('Lugar pactado (Incoterm)', 'Named place (Incoterm)'), 'place', Q.place, { type: 'text', max: 120 }),
      field(tr('Merma (%)', 'Loss (%)'), 'loss', Q.loss), field(tr('Descuento compra (%)', 'Purchase discount (%)'), 'discount', Q.discount),
      field(tr('Deducción venta (%)', 'Sales deduction (%)'), 'deduction', Q.deduction))
      + `<small>${tr('Cambiar el origen borra los derechos para volver a verificarlos.', 'Changing the origin clears duties so they are verified again.')}</small>`;
    const s3 = `<button type="button" class="linkrow" data-action="nav:load">${icon('load', 'ico big-ico')}${live('loadLink', '', 'span')}<span class="arrow" aria-hidden="true">›</span></button>
      <button type="button" class="linkrow" data-action="nav:cost">${icon('cost', 'ico big-ico')}${live('costLink', '', 'span')}<span class="arrow" aria-hidden="true">›</span></button>
      ${details('sizes', `${tr('Artículos y calibres', 'Articles & sizes')} (${Q.rows.length})`, rows)}
      ${details('advanced', tr('Opciones avanzadas', 'Advanced options'), advanced)}
      ${P.loads.length > 1 ? details('cmp', tr('Comparar presets de carga', 'Compare loading presets'), live('cmp', '')) : ''}
      ${details('sens', tr('Sensibilidad de precio', 'Price sensitivity'), live('sens', ''))}
      ${live('fcl', '')}
      <div class="grid actions">${btn(icon('share') + ' ' + tr('Compartir', 'Share'), 'share', 'primary')}${btn(icon('copy') + ' ' + tr('Copiar', 'Copy'), 'copy', 'secondary')}</div>
      ${btn(icon('save') + ' ' + tr('Guardar cotización', 'Save quote'), 'save-quote', 'full')}
      ${savedList()}`;
    return section(s1) + section(s2) + section(s3);
  }

  // ---------- loading tab ----------
  function palletMap(d) {
    const limit = d.palletLimit, cells = Math.min(40, Math.max(limit, Math.ceil(d.pallets)));
    const blocks = [];
    d.fs.forEach((f, i) => { for (let j = 0; j < Math.floor(f.pallets) && blocks.length < cells; j++) blocks.push(FORMAT_COLORS[i % FORMAT_COLORS.length]); });
    const cols = Math.max(1, Math.ceil(cells / 2));
    return `<div class="pallets" style="--cols:${cols}" role="img" aria-label="${esc(`${num(d.pallets, 0)} pallets / ${tr('límite nominal', 'nominal limit')} ${limit}`)}">${Array.from({ length: cells }, (_, i) => `<div class="pallet${i >= limit ? ' over' : ''}" style="--pallet:${blocks[i] || 'var(--empty)'}"></div>`).join('')}</div>`;
  }
  function timeline() {
    const s = E.schedule(q());
    const range = (a, b) => (!a ? '—' : a === b || !b ? E.week(a) : `${E.week(a)} – ${E.week(b)}`);
    return `<ol class="steps"><li><small>${tr('Empaque', 'Packing')}</small><b>${s.pack ? E.week(s.pack) : '—'}</b></li><li><small>ETD</small><b>${s.etd ? E.week(s.etd) : '—'}</b></li><li><small>ETA</small><b>${range(s.etaFrom, s.etaTo)}</b></li><li><small>${tr('Disponible para venta', 'Available for sale')}</small><b>${range(s.availFrom, s.availTo)}</b></li></ol>`
      + s.issues.map(k => `<p class="warning">${SCHED[k]()}</p>`).join('')
      + `<small>${tr('Fechas opcionales. Sin previsiones de mercado.', 'Dates are optional. No market forecasts.')}</small>`;
  }
  function loadPage() {
    const Q = q(), P = p();
    const presets = P.loads.length
      ? live('presets', '', 'div', 'presets')
      : `<p class="hint">${tr('Este producto no tiene presets de carga confirmados. Introduce los datos y guárdalos como preset.', 'This product has no confirmed loading presets. Enter the data and save it as a preset.')}</p>`;
    const s1 = `<div class="row between"><h2>${tr('Contenedor', 'Container')}</h2></div>
      ${live('palletMap', '')}
      <small>${tr("Reefer 40' · esquema ilustrativo, no es un plan de estiba ni una certificación.", "40' reefer · illustrative layout, not a stowage plan or a certification.")}</small>
      ${live('loadTotals', '', 'div', 'grid three spaced')}
      ${live('loadWarn', '')}
      <div class="spaced">${field(tr('Límite nominal de pallets', 'Nominal pallet limit'), 'palletLimit', Q.palletLimit, { hint: tr('22 por defecto. Referencia, no garantía física.', '22 by default. A reference, not a physical guarantee.') })}</div>
      <h3 class="spaced">${tr('Presets', 'Presets')}</h3>${presets}`;
    const fmts = Q.formats.map((f, i) => {
      const multi = Q.rows.filter(r => r.format === f.id).length > 1;
      return `<div class="item"><h3><span class="dot" style="background:${FORMAT_COLORS[i % FORMAT_COLORS.length]}"></span>${tr('Formato', 'Format')} ${i + 1}</h3>
        ${grid(field(tr('Kg netos / caja', 'Net kg / box'), `formats.${i}.kg`, f.kg), select(tr('Método', 'Method'), `formats.${i}.mode`, f.mode, [['pallet', tr('Por pallets', 'By pallets')], ['direct', tr('Total de cajas', 'Total boxes')]]))}
        ${grid(field(f.mode === 'pallet' ? 'Pallets' : tr('Pallets (opcional)', 'Pallets (optional)'), `formats.${i}.p`, f.p), f.mode === 'pallet' ? field(tr('Cajas / pallet', 'Boxes / pallet'), `formats.${i}.b`, f.b) : field(tr('Total de cajas', 'Total boxes'), `formats.${i}.direct`, f.direct))}
        ${live('format:' + i, '', 'p', 'muted')}
        ${multi ? grid(field(`${tr('Compra media ponderada', 'Weighted avg. purchase')} (${esc(cur())}/${unitName('box')})`, `formats.${i}.avg`, f.avg), field(`${tr('Venta media ponderada', 'Weighted avg. sale')} (EUR/${unitName('box')})`, `formats.${i}.avgSell`, f.avgSell)) + `<small>${tr('Necesario para consolidar varios calibres. Nunca se usa una media simple.', 'Needed to consolidate several sizes. A simple mean is never used.')}</small>` : ''}
        ${btn(tr('Eliminar formato', 'Remove format'), 'del-format:' + i, 'danger', { disabled: Q.formats.length === 1 })}</div>`;
    }).join('');
    const s2 = `<h2>${tr('Formatos de caja', 'Box formats')}</h2>${fmts}${btn(tr('Añadir formato', 'Add format'), 'add-format', 'secondary full')}
      <div class="spaced">${field(tr('Nombre del preset', 'Preset name'), 'ui.presetName', ui.presetName, { type: 'text', max: 80, placeholder: tr('ej. 252 × 22P · 4 kg', 'e.g. 252 × 22P · 4 kg') })}</div>
      ${btn(tr('Guardar como nuevo preset', 'Save as new preset'), 'save-preset', 'primary full')}
      ${btn(tr('Actualizar preset seleccionado', 'Update selected preset'), 'update-preset', 'full', { disabled: !P.loads.some(l => l.id === Q.loadId) })}`;
    const s3 = `<h2>${tr('Calendario del envío', 'Shipment timeline')}</h2>
      ${grid(field(tr('Fecha de empaque', 'Packing date'), 'pack', Q.pack, { type: 'date' }), field(tr('o semana ISO', 'or ISO week'), 'packWeek', Q.packWeek, { type: 'text', placeholder: 'W03/2027', max: 12, inputmode: 'text' }),
        field('ETD', 'etd', Q.etd, { type: 'date' }), field(tr('ETA confirmada', 'Confirmed ETA'), 'eta', Q.eta, { type: 'date' }),
        field(tr('Tránsito mín. (días)', 'Min. transit (days)'), 'daysMin', Q.daysMin), field(tr('Tránsito máx. (días)', 'Max. transit (days)'), 'daysMax', Q.daysMax),
        field(tr('Liberación (días)', 'Clearance (days)'), 'clearDays', Q.clearDays))}
      ${live('timeline', '')}${btn(tr('Volver a cotizar', 'Back to quote'), 'nav:deal', 'primary full')}`;
    return section(s1) + section(s2) + section(s3);
  }

  // ---------- costs tab ----------
  function costSummary(c) {
    if (!c) return '';
    const auto = c.mode === 'auto' ? ` · Auto: ${c.suggested ? tr('comprador', 'buyer') : tr('vendedor', 'seller')}` : '';
    return `EUR / ${unitName(c.unit)} · ${c.active ? money(c.total, 0) : tr('Excluido', 'Excluded')}${auto}`;
  }
  function draftChip() {
    const isDraft = E.differs(q(), p().defaults);
    return isDraft
      ? `<div class="chip draft row between"><span><b>${tr('Borrador', 'Draft')}</b> · ${tr('esta cotización difiere de los defaults guardados', 'this quote differs from the saved defaults')}</span>${btn(tr('Guardar defaults', 'Save defaults'), 'save-defaults', 'secondary')}</div>`
      : `<div class="chip saved"><b>✓</b> ${tr('Coincide con los defaults guardados de', 'Matches the saved defaults of')} ${esc(pname(p()))}</div>`;
  }
  function customsBlock(d) {
    const r = d.rows[0];
    if (d.ddp) return `<p class="hint">${tr('DDP: el vendedor paga los derechos; no se suman por defecto.', 'DDP: the seller pays duties; none are added by default.')}</p>`;
    if (!r || !r.ready) return `<p class="hint">${tr('Valor en aduana: disponible cuando haya resultado.', 'Customs value: available once there is a result.')}</p>`;
    return `<div class="grid">${kpi(tr('Valor en aduana estimado', 'Estimated customs value'), money(r.c.customs), `/ ${unitName('box')} ${tr('comprada', 'purchased')}`)}${kpi(tr('Derechos', 'Duties'), money(r.c.duty), `/ ${unitName('box')} ${tr('vendible', 'sellable')}`)}</div>`;
  }
  function costPage() {
    const Q = q(), P = p();
    const buyer = E.ROLES.filter(x => E.suggested(x, Q.term)).map(x => L(NAMES.roles[x]).toLowerCase());
    const seller = E.ROLES.filter(x => !E.suggested(x, Q.term)).map(x => L(NAMES.roles[x]).toLowerCase());
    const disabledDuty = Q.term === 'DDP';
    const s1 = `<div class="row between"><h2>${tr('Costes de importación', 'Import costs')}</h2>${live('costTotal', '', 'b', 'number')}</div>
      ${live('draft', '')}
      <div class="incoterm">${grid(select('Incoterm', 'term', Q.term, E.TERMS), field(tr('Lugar pactado', 'Named place'), 'place', Q.place, { type: 'text', max: 120, placeholder: tr('ej. Rotterdam', 'e.g. Rotterdam') }))}
      <p class="small"><b>${esc(Q.term)}</b> · ${tr('Comprador (sugerido)', 'Buyer (suggested)')}: ${esc(buyer.join(', '))}${Q.term !== 'DDP' ? ', ' + tr('derechos', 'duties') : ''}. ${tr('Vendedor', 'Seller')}: ${esc(seller.join(', ') || tr('ninguno', 'none'))}${Q.term === 'DDP' ? ', ' + tr('derechos', 'duties') : ''}.</p>
      <small>${tr('Sugerencia inicial, no determinación legal: decide el contrato y el lugar pactado. Puedes incluir o excluir cada coste.', 'A starting suggestion, not a legal determination: the contract and named place decide. You can include or exclude each cost.')}</small></div>
      <p class="spaced small">${tr('Añade solo costes no incluidos en el precio del exportador. Los costes por FCL se reparten por peso neto; los de caja, kg o pallet, de forma directa. IVA recuperable excluido.', 'Add only costs not included in the supplier price. Per-FCL costs are allocated by net weight; per box, kg or pallet costs directly. Recoverable VAT excluded.')}</p>
      ${Q.costs.map((c, i) => `<div class="costline"><div class="costhead"><b>${esc(cname(c))}</b>${live('costline:' + i, '', 'small')}</div>
        ${grid(field(`EUR / ${unitName(c.unit)}`, `costs.${i}.value`, c.value, { aria: `${cname(c)}, EUR / ${unitName(c.unit)}`, placeholder: tr('confirmar', 'confirm') }),
          select(tr('Incluir', 'Include'), `costs.${i}.mode`, c.mode, [['auto', `Auto (${E.autoActive(c, Q) ? tr('sí', 'yes') : 'no'})`], ['yes', tr('Sí', 'Yes')], ['no', 'No']], { aria: `${tr('Incluir', 'Include')} ${cname(c)}` }))}</div>`).join('')}
      ${btn(tr('Poner 0 en los costes activos vacíos', 'Set blank active costs to 0'), 'zero-costs', 'secondary full')}
      ${btn(tr('Configurar conceptos y unidades', 'Configure items and units'), 'nav:settings', 'full')}`;
    const s2 = `<h2>${tr('Aduana y derechos', 'Customs & duties')}</h2>
      <small>${esc(pname(P))} · ${esc(Q.origin || tr('origen pendiente', 'origin pending'))}</small>
      ${P.entryPrice ? `<p class="warning spaced">${WARN.entryPrice()}</p>` : ''}
      <div class="spaced">${grid(field(tr('Derecho ad valorem (%)', 'Ad valorem duty (%)'), 'duty', Q.duty, { disabled: disabledDuty, placeholder: tr('verificar', 'verify') }), field(tr('Derecho específico (€/FCL)', 'Specific duty (€/FCL)'), 'specific', Q.specific, { disabled: disabledDuty, placeholder: tr('verificar', 'verify') }))}</div>
      ${E.POST_TERMS.includes(Q.term) ? `<div class="spaced">${field(tr('Transporte posfrontera incluido en el precio (€/FCL)', 'Post-border transport included in price (€/FCL)'), 'post', Q.post, { hint: tr('Solo si está documentado; se resta del valor en aduana.', 'Only if documented; deducted from the customs value.') })}</div>` : ''}
      <div class="verify spaced"><h3>${tr('Verificación', 'Verification')}</h3>${grid(field(tr('Fecha de verificación', 'Verification date'), 'dutyDate', Q.dutyDate, { type: 'date' }), field(tr('Código NC / fuente / condiciones', 'CN code / source / conditions'), 'dutyNote', Q.dutyNote, { type: 'text', max: 300, placeholder: 'TARIC 0804 50 00…' }))}
      <small>${tr('Se guarda aparte de los supuestos de coste. Al cambiar el derecho se borra la fecha.', 'Kept apart from cost assumptions. Changing the duty clears the date.')}</small></div>
      ${live('customs', '', 'div', 'spaced')}
      <p class="small spaced">${tr('Modelo simplificado: valor en aduana = mercancía neta de descuento + costes antes de frontera − transporte posfrontera documentado. No es una determinación aduanera. La liberación del contenedor no son derechos.', 'Simplified model: customs value = goods net of discount + pre-border costs − documented post-border transport. Not a customs determination. Container release is not a duty.')}</p>
      <div class="links"><a href="https://trade.ec.europa.eu/access-to-markets/en/home" target="_blank" rel="noopener">Access2Markets ↗</a><a href="https://ec.europa.eu/taxation_customs/dds2/taric/taric_consultation.jsp" target="_blank" rel="noopener">TARIC ↗</a></div>
      ${btn(tr('Volver a cotizar', 'Back to quote'), 'nav:deal', 'primary full')}`;
    return section(s1) + section(s2);
  }

  // ---------- settings tab ----------
  function settingsPage() {
    const P = p(), Q = q();
    const routes = Object.keys(P.routes || {});
    const s1 = `<h2>${tr('Catálogo de productos', 'Product catalog')}</h2>
      <div class="catalog">${state.products.map(x => `<button type="button" data-action="product:${esc(x.id)}" class="${x.id === P.id ? 'active' : ''}" aria-pressed="${x.id === P.id}">${x.id === P.id ? live('pname', LIVE.pname(), 'span', 'pn') : `<span class="pn"><span aria-hidden="true">${esc(x.icon)}</span>${esc(pname(x))}</span>`}</button>`).join('')}${btn('+ ' + tr('Añadir', 'Add'), 'add-product')}</div>
      <div class="spaced">${grid(field(tr('Nombre', 'Name'), 'product.name', pname(P), { type: 'text', max: 80 }), field(tr('Icono', 'Icon'), 'product.icon', P.icon, { type: 'text', max: 16 }), field(tr('Variedad por defecto', 'Default variety'), 'product.variety', P.variety, { type: 'text', max: 80 }))}</div>
      <label class="check spaced"><input type="checkbox" data-path="product.entryPrice"${P.entryPrice ? ' checked' : ''}> ${tr('Sujeto a precio de entrada / arancel especial (exige dato verificado)', 'Subject to entry price / special tariff (needs verified input)')}</label>
      <div class="row spaced">${btn(tr('Duplicar', 'Duplicate'), 'dup-product', 'secondary')}${btn(tr('Eliminar', 'Delete'), 'del-product', 'danger', { disabled: state.products.length === 1 })}</div>
      <h3 class="spaced">${tr('Presets de carga', 'Loading presets')}</h3>
      ${P.loads.length ? P.loads.map(l => `<div class="preset-line">${field(null, `preset.${l.id}.name`, l.name, { type: 'text', max: 80, aria: tr('Nombre del preset', 'Preset name') })}<div class="row">${btn(l.id === P.defaultLoad ? '★' : '☆', 'preset-default:' + l.id, '', { 'aria-label': tr('Predeterminado', 'Default'), 'aria-pressed': String(l.id === P.defaultLoad) })}${btn(tr('Editar', 'Edit'), 'preset-edit:' + l.id)}${btn(tr('Duplicar', 'Duplicate'), 'preset-dup:' + l.id)}${btn('×', 'preset-del:' + l.id, 'danger', { 'aria-label': tr('Eliminar preset', 'Delete preset') })}</div></div>`).join('') : `<p class="hint">${tr('Sin presets confirmados.', 'No confirmed presets.')}</p>`}
      ${btn(tr('Crear preset en Carga', 'Create preset in Loading'), 'nav:load', 'secondary full')}`;
    const s2 = `<h2>${tr('Conceptos de coste de esta cotización', 'Cost items of this quote')}</h2>
      ${Q.costs.map((c, i) => `<div class="item">${field(tr('Concepto', 'Item'), `costs.${i}.name`, cname(c), { type: 'text', max: 80 })}
        ${grid(field('EUR', `costs.${i}.value`, c.value), select(tr('Unidad', 'Unit'), `costs.${i}.unit`, c.unit, E.UNITS.map(u => [u, unitName(u)])))}
        ${select(tr('Tipo', 'Category'), `costs.${i}.role`, c.role, E.ROLES.map(x => [x, L(NAMES.roles[x])]))}
        ${btn(tr('Eliminar', 'Delete'), 'del-cost:' + i, 'danger')}</div>`).join('')}
      ${grid(select(tr('Nuevo concepto', 'New item'), 'ui.newCost', ui.newCost, E.EXTRA_COSTS.map(([k]) => [k, L(NAMES.costs[k])])), `<div class="field end">${btn(tr('Añadir', 'Add'), 'add-cost', 'secondary')}</div>`)}`;
    const s3 = `<h2>${tr('Defaults', 'Defaults')}</h2>${live('draft', '')}
      <p class="small">${tr('Guardan Incoterm, moneda, margen, costes, derechos y su verificación. No guardan precios de compra ni FX. Las ediciones de una cotización no cambian los defaults hasta que los guardes.', 'They store Incoterm, currency, margin, costs, duties and their verification. They do not store purchase prices or FX. Quote edits do not change defaults until you save them.')}</p>
      ${btn(`${tr('Guardar defaults de', 'Save defaults for')} ${esc(pname(P))}`, 'save-defaults', 'primary full')}
      ${Q.origin ? btn(`${tr('Guardar defaults solo para origen', 'Save defaults for origin only')}: ${esc(Q.origin)}`, 'save-route', 'secondary full') : `<small class="spaced">${tr('Indica un origen para guardar defaults por ruta.', 'Set an origin to save route defaults.')}</small>`}
      ${routes.length ? `<h3 class="spaced">${tr('Defaults por origen', 'Defaults by origin')}</h3>${routes.map(o => `<div class="row between spaced"><span>${esc(o)}</span>${btn('×', 'del-route:' + o, 'danger', { 'aria-label': tr('Eliminar', 'Delete') + ' ' + o })}</div>`).join('')}` : ''}
      ${btn(tr('Restablecer cotización a defaults', 'Reset quote to defaults'), 'reset-quote', 'full')}`;
    const s4 = `<h2>${tr('Copia de seguridad', 'Backup & restore')}</h2>
      <p class="small">${tr('Los datos se guardan solo en este navegador y dispositivo. Sin cuenta, sin sincronización, sin analítica.', 'Data is stored only in this browser and device. No account, no sync, no analytics.')}</p>
      ${btn(tr('Descargar copia JSON', 'Download JSON backup'), 'export', 'secondary full')}
      ${btn(tr('Copiar copia JSON', 'Copy JSON backup'), 'export-copy', 'full')}
      <label class="spaced" for="import">${tr('Restaurar copia (reemplaza todo)', 'Restore backup (replaces everything)')}</label><input id="import" type="file" accept="application/json,.json">
      ${btn(tr('Borrar todos los datos', 'Erase all data'), 'reset-all', 'danger full')}`;
    return section(s1) + section(s2) + section(s3) + section(s4);
  }

  // ---------- shell ----------
  function footerHTML() {
    const issue = loadIssue === 'newer'
      ? tr('Los datos guardados son de una versión más nueva de QuickDeal y no se pueden abrir aquí. Se muestran los datos iniciales y no se guardará nada para no sobrescribirlos. Abre la versión nueva o restaura una copia.', 'The saved data comes from a newer QuickDeal version and cannot be opened here. Initial data is shown and nothing will be saved, so it is not overwritten. Open the newer version or restore a backup.')
      : rawCopied
        ? tr('Los datos guardados no se pudieron leer. Se muestran los datos iniciales; se guardó aparte una copia de los originales.', 'The saved data could not be read. Initial data is shown; a copy of the original was kept aside.')
        : tr('Los datos guardados no se pudieron leer ni copiar. No se guardará nada hasta que restaures una copia o borres los datos. Copia antes los datos originales.', 'The saved data could not be read or copied. Nothing will be saved until you restore a backup or erase the data. Copy the original data first.');
    return `${loadIssue ? `<div class="notice" role="alert"><span>${issue}</span>${btn(tr('Ver datos originales', 'View original data'), 'raw-export', 'secondary')}</div>` : ''}QuickDeal Pro ${E.VERSION} · ${tr('Datos iniciales ilustrativos (flete, costes, derechos y FX). Sin IVA recuperable. Verifica antes de cerrar una operación.', 'Initial data is illustrative (freight, costs, duties and FX). Excludes recoverable VAT. Verify before closing a deal.')}${storageOK ? '' : `<p class="warning">${tr('No se puede guardar en este navegador (¿modo privado?). Los cambios se perderán al cerrar. Exporta una copia.', 'Cannot save in this browser (private mode?). Changes will be lost on close. Export a backup.')}</p>`}`;
  }
  function renderFooter() { const f = document.querySelector('footer'); if (f) f.innerHTML = footerHTML(); }
  // Remember which copy of a duplicated field had focus (same data-path appears in two places).
  function focusKey(el) {
    if (!el || el === document.body) return null;
    let sel = null;
    if (el.dataset && el.dataset.path) sel = `[data-path="${CSS.escape(el.dataset.path)}"]`;
    else if (el.dataset && el.dataset.action) sel = `[data-action="${CSS.escape(el.dataset.action)}"]`;
    else if (el.id) sel = '#' + CSS.escape(el.id);
    if (!sel) return null;
    return { sel, idx: Math.max(0, [...app.querySelectorAll(sel)].indexOf(el)) };
  }
  // Always-visible answer: landed, REF and margin on every tab (hidden while the result card itself is on screen).
  function dockBar(d) {
    const r = d.rows[0];
    if (!r) return '';
    if (d.errors.length) return btn(`<span class="dk-warn">⚠ ${ERR[d.errors[0][0]]()}</span><span class="arrow" aria-hidden="true">›</span>`, 'fix:' + d.errors[0][1], 'dockbtn warn');
    if (mode === 'reverse') return btn(`<span><small>${tr('Compra máxima', 'Maximum purchase')}</small><b class="green">${r.max === null ? '—' : esc(cur()) + ' ' + num(r.max)}</b></span><span><small>${tr('Venta', 'Sale')}</small><b>${r.auto ? '—' : money(r.sale)}</b></span><span><small>${tr('Margen', 'Margin')}</small><b>${pct(r.target)}</b></span>`, 'show-result', 'dockbtn', { 'aria-label': tr('Ver resultado', 'Show result') });
    return btn(`<span><small>Landed</small><b>${money(r.c ? r.c.total : null)}</b></span><span><small>REF</small><b class="green">${money(r.ref)}</b></span><span><small>${tr('Margen', 'Margin')}</small><b>${r.actual === null ? '—' : num(r.actual, 1) + ' %'}</b></span>`, 'show-result', 'dockbtn', { 'aria-label': tr('Ver resultado', 'Show result') });
  }
  let resultObserver = null;
  function watchResult() {
    if (resultObserver) { resultObserver.disconnect(); resultObserver = null; }
    const dock = app.querySelector('.dockbar'), res = app.querySelector('[data-live="results"]');
    if (!dock) return;
    dock.classList.remove('hide');
    if (!res || !('IntersectionObserver' in window)) return;
    resultObserver = new IntersectionObserver(([e]) => dock.classList.toggle('hide', e.isIntersecting), { threshold: 0.25 });
    resultObserver.observe(res);
  }
  function render() {
    const fk = focusKey(document.activeElement);
    fid = 0;
    document.documentElement.lang = lang;
    const tabs = [['deal', tr('Cotizar', 'Quote')], ['load', tr('Carga', 'Loading')], ['cost', tr('Costes', 'Costs')], ['settings', tr('Ajustes', 'Settings')]];
    app.innerHTML = `<header><img src="icon.svg" alt="" width="38" height="38"><div class="brand"><h1>quickdeal<span>.</span></h1><small>FRESH PRODUCE · PROCUREMENT</small></div><div class="spacer"></div>
      ${btn(lang.toUpperCase(), 'lang', 'hbtn', { 'aria-label': tr('Idioma: español. Cambiar a inglés', 'Language: English. Switch to Spanish') })}${btn(icon('help'), 'help', 'hbtn', { 'aria-label': tr('Ayuda', 'Help') })}</header>
      <div class="dock">${live('dock', '', 'div', 'dockbar')}<nav aria-label="${esc(tr('Secciones', 'Sections'))}">${tabs.map(([v, t]) => `<button type="button" data-action="nav:${v}" class="${tab === v ? 'active' : ''}"${tab === v ? ' aria-current="page"' : ''}>${icon(v)}<span>${t}</span></button>`).join('')}</nav></div>
      <div class="page">${tab === 'deal' ? dealPage() : tab === 'load' ? loadPage() : tab === 'cost' ? costPage() : settingsPage()}</div>
      <footer>${footerHTML()}</footer>`;
    refresh();
    watchResult();
    if (fk) { const all = app.querySelectorAll(fk.sel); const el = all[fk.idx] || all[0]; if (el) el.focus({ preventScroll: true }); }
  }

  // ---------- mutations ----------
  async function guard(message) { return !state.dirty || await ask(message); }
  async function switchProduct(id) {
    const x = state.products.find(z => z.id === id);
    if (!x || x.id === q().pid) return;
    if (!await guard(tr('La cotización actual tiene cambios. ¿Descartarlos y cambiar de producto?', 'The current quote has changes. Discard them and switch product?'))) return;
    state.quote = E.quote(x); state.dirty = false; mode = 'forward'; open.clear();
  }
  async function changeCurrency(v) {
    const Q = q();
    const next = v === 'OTHER' ? '' : v;
    if (next === Q.currency) return;
    const priced = Q.rows.some(r => !E.isBlank(r.buy)) || Q.formats.some(f => !E.isBlank(f.avg));
    if (priced && !await ask(tr('Al cambiar la moneda se borran el tipo de cambio y los precios de compra para no reinterpretarlos. ¿Continuar?', 'Changing currency clears the exchange rate and purchase prices so they are not reinterpreted. Continue?'))) return;
    Q.currency = next; Q.fx = next === 'EUR' ? 1 : '';
    Q.rows.forEach(r => { r.buy = ''; }); Q.formats.forEach(f => { f.avg = ''; });
    state.dirty = true;
    if (priced) toast(tr('Moneda cambiada: introduce de nuevo FX y precios.', 'Currency changed: enter FX and prices again.'));
  }
  function setValue(path, v) {
    const Q = q(), P = p();
    if (path.startsWith('ui.')) { ui[path.slice(3)] = v; return; }
    if (path === 'pid') return switchProduct(v);
    if (path === 'currency') return changeCurrency(v);
    if (path.startsWith('product.')) {
      const k = path.slice(8);
      if (k === 'name') { P.name = v; P.key = null; } else if (k === 'entryPrice') P.entryPrice = !!v; else P[k] = v;
      return;
    }
    if (path.startsWith('preset.')) { const [, id, k] = path.split('.'); const l = P.loads.find(x => x.id === id); if (l && k === 'name') l.name = v; return; }
    if (path === 'currencyCode') return; // applied when the field is committed (see commitText), never per keystroke
    const keys = path.split('.');
    let obj = Q;
    for (const k of keys.slice(0, -1)) { obj = obj == null ? null : obj[k]; if (obj == null) return; }
    const last = keys[keys.length - 1];
    if (keys[0] === 'costs' && last === 'name') { obj.name = v; obj.key = null; state.dirty = true; return; }
    if (keys[0] === 'formats' && last === 'mode' && obj.mode !== v) {
      const boxes = obj.mode === 'direct' ? E.n(obj.direct) : E.n(obj.b) * E.n(obj.p);
      if (v === 'direct') obj.direct = boxes || ''; else obj.b = E.positive(obj.p) && boxes ? boxes / E.n(obj.p) : '';
    }
    obj[last] = v;
    state.dirty = true;
  }
  // Rules applied when a text field is committed (blur / Done). Never re-renders the page,
  // so a tap on a button right after typing still lands on that button.
  async function commitText(path, el) {
    const Q = q(), old = el.dataset.old ?? '', now = el.value;
    if (path === 'currencyCode') {
      const code = now.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
      const before = Q.currency;
      if (code !== before) await changeCurrency(code);
      if (q().currency !== before) { persist(); render(); return; } // currency controls (select, FX box) must follow
      el.value = q().currency; el.dataset.old = el.value;
      syncFromState();
      refresh();
      return;
    }
    if (old === now) return;
    if (path === 'origin' && (!E.isBlank(Q.duty) || !E.isBlank(Q.specific))) {
      Q.duty = ''; Q.specific = ''; Q.dutyDate = '';
      toast(tr('Origen cambiado: confirma de nuevo los derechos.', 'Origin changed: confirm duties again.'));
    }
    if ((path === 'duty' || path === 'specific') && Q.dutyDate) {
      Q.dutyDate = '';
      const dd = app.querySelector('[data-path="dutyDate"]'); if (dd) dd.value = '';
      toast(tr('Derecho modificado: vuelve a fecharlo al verificarlo.', 'Duty changed: date it again once verified.'));
    }
    el.dataset.old = now;
  }
  // Bring quote inputs back in line with the state without re-rendering (keeps the next tap working).
  function syncFromState() {
    app.querySelectorAll('input[data-path]').forEach(x => {
      const path = x.dataset.path;
      if (x === document.activeElement || /^(ui|product|preset)\./.test(path) || ['currencyCode', 'file'].includes(path) || x.type === 'checkbox') return;
      let v = q();
      for (const k of path.split('.')) { v = v == null ? undefined : v[k]; }
      if (v !== undefined && String(v) !== x.value) x.value = v;
    });
  }
  function syncTwins(el) {
    app.querySelectorAll(`[data-path="${CSS.escape(el.dataset.path)}"]`).forEach(x => {
      if (x === el || x.type === 'file') return;
      if (x.type === 'range') x.value = Math.min(30, E.n(el.value)); else if (x.type === 'checkbox') x.checked = el.checked; else if (x.value !== el.value) x.value = el.value;
    });
  }
  async function choosePreset(id, confirmFirst = true) {
    const P = p(), Q = q(), l = P.loads.find(x => x.id === id);
    if (!l) return false;
    const curL = P.loads.find(x => x.id === Q.loadId);
    const edited = curL ? E.formatsKey(Q.formats) !== E.formatsKey(curL.formats) : state.dirty;
    if (confirmFirst && edited && !await ask(tr('La carga actual tiene cambios sin guardar como preset. ¿Reemplazarla?', 'The current loading has changes not saved as a preset. Replace it?'))) return false;
    state.quote = E.applyLoad(Q, l);
    state.dirty = true;
    return true;
  }

  async function savePreset(replace) {
    const P = p(), Q = q(), d = compute();
    if (d.errors.some(e => e[0] === 'load')) { toast(ERR.load()); return; }
    const existing = P.loads.find(x => x.id === Q.loadId);
    if (replace && !existing) return;
    if (replace && !await ask(tr(`¿Actualizar el preset «${existing.name}» con la carga actual?`, `Update preset “${existing.name}” with the current loading?`))) return;
    const name = ui.presetName.trim() || (replace ? existing.name : d.fs.map(f => f.mode === 'pallet' ? `${E.n(f.b)} × ${E.n(f.p)}P · ${E.n(f.kg)} kg` : `${E.n(f.direct)} ${tr('cajas', 'boxes')} · ${E.n(f.kg)} kg`).join(' + '));
    const l = { id: replace ? existing.id : E.uid(), name, formats: E.clone(Q.formats.map(f => ({ ...f, avg: '', avgSell: '' }))) };
    if (replace) P.loads = P.loads.map(x => (x.id === l.id ? l : x)); else P.loads.push(l);
    if (!P.defaultLoad) P.defaultLoad = l.id;
    Q.loadId = l.id; ui.presetName = '';
    toast(tr('Preset guardado en el catálogo', 'Preset saved to the catalog'));
  }
  async function saveDefaults(route) {
    const P = p(), Q = q();
    const data = E.pickDefaults(Q);
    if (route) {
      if (!Q.origin) return;
      if (!E.safeKey(Q.origin)) { toast(tr('Ese nombre de origen no se puede usar.', 'That origin name cannot be used.')); return; }
      if (E.route(P, Q.origin) && !await ask(tr(`¿Reemplazar los defaults de ${Q.origin}?`, `Replace the defaults for ${Q.origin}?`))) return;
      P.routes[Q.origin] = data;
    } else {
      if (!await ask(tr(`¿Guardar esta cotización como defaults de ${pname(P)}? Reemplaza los anteriores.`, `Save this quote as the defaults for ${pname(P)}? Replaces the previous ones.`))) return;
      P.defaults = data; P.variety = Q.variety;
    }
    toast(tr('Defaults guardados', 'Defaults saved'));
  }

  // ---------- copy, backup ----------
  function quoteText() {
    const d = compute(), Q = q(), P = p();
    const rows = d.rows.filter(r => !r.empty);
    if (d.errors.length || !rows.length || rows.some(r => !r.ready)) { toast(tr('Completa la cotización antes de copiarla', 'Complete the quote before copying')); return; }
    const lines = [
      `QUICKDEAL | ${pname(P)} ${Q.variety}`.trim(),
      `${Q.origin || '—'} | ${Q.term}${Q.place ? ' ' + Q.place : ''}${Q.supplier ? ' | ' + Q.supplier : ''}`,
      `${num(d.boxes, 0)} ${tr('cajas', 'boxes')} | ${num(d.kg, 0)} kg | ${num(d.pallets, 0)}P`,
      ...rows.map(r => [r.size || '—', `${num(E.n(r.f.kg))} kg`, `${tr('COMPRA', 'BUY')} ${cur()} ${num(E.n(r.buy))}/${unitName(r.bu)}`, `LANDED ${money(r.c.total)}/${unitName('box')}`, `REF ${money(r.ref)}/${unitName(r.su)}`, `${tr('VENTA', 'SELL')} ${money(r.sale)}/${unitName(r.su)}`, `${tr('MARGEN', 'MARGIN')} ${num(r.actual, 1)} %`].join(' | ')),
      d.total !== null ? `${tr('Total landed FCL', 'Total FCL landed')}: ${money(d.total, 0)}` : tr('Total FCL: falta compra media ponderada', 'FCL total: weighted average purchase missing'),
      Q.term === 'DDP' ? 'DDP' : `${tr('Derechos', 'Duties')}: ${num(E.n(Q.duty))} % + ${money(E.n(Q.specific), 0)}/FCL${Q.dutyDate ? ` (${tr('verificado', 'verified')} ${Q.dutyDate})` : ` (${tr('sin verificar', 'unverified')})`}`,
      Q.currency !== 'EUR' ? `FX ${tr('manual', 'manual')}: 1 ${Q.currency} = ${num(E.n(Q.fx), 6)} EUR` : '',
      tr('Valores orientativos: verificar flete, derechos y FX antes de cerrar.', 'Indicative values: verify freight, duties and FX before closing.')
    ].filter(Boolean).join('\n');
    return lines;
  }
  async function copyQuote() {
    const t = quoteText();
    if (t) await copyText(t, tr('Cotización copiada', 'Quote copied'), tr('Copia la cotización', 'Copy the quote'));
  }
  async function shareQuote() {
    const t = quoteText();
    if (!t) return;
    if (navigator.share) {
      try { await navigator.share({ title: 'QuickDeal', text: t }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    await copyText(t, tr('Cotización copiada (compartir no disponible aquí)', 'Quote copied (sharing not available here)'), tr('Copia la cotización', 'Copy the quote'));
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `quickdeal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function restoreFile(file) {
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('size');
      const next = E.migrate(JSON.parse(await file.text()));
      E.compute(next.quote);
      if (!await ask(tr('¿Reemplazar todos los datos actuales por la copia?', 'Replace all current data with the backup?'))) return;
      state = next; lang = state.lang; tab = 'deal'; mode = 'forward'; state.dirty = false; open.clear(); clearLoadIssue();
      persist(); render(); toast(tr('Copia restaurada', 'Backup restored'));
    } catch { toast(tr('Copia no válida o incompatible. No se ha cambiado nada.', 'Invalid or incompatible backup. Nothing was changed.')); }
  }

  // ---------- in-page dialogs (native confirm/prompt are blocked in some web views) ----------
  function ask(message, okLabel) {
    const dlg = document.getElementById('confirm');
    if (!dlg || !dlg.showModal) return Promise.resolve(window.confirm(message));
    return new Promise(resolve => {
      dlg.querySelector('.msg').textContent = message;
      dlg.querySelector('[data-answer="no"]').textContent = tr('Cancelar', 'Cancel');
      dlg.querySelector('[data-answer="yes"]').textContent = okLabel || tr('Aceptar', 'OK');
      const finish = () => { dlg.removeEventListener('close', finish); resolve(dlg.returnValue === 'yes'); };
      dlg.returnValue = '';
      dlg.addEventListener('close', finish);
      dlg.showModal();
      dlg.querySelector('[data-answer="yes"]').focus();
    });
  }
  function showText(title, textValue) {
    const dlg = document.getElementById('help');
    dlg.querySelector('.help-body').innerHTML = `<h2>${esc(title)}</h2><textarea readonly rows="10">${esc(textValue)}</textarea><small>${tr('Mantén pulsado para seleccionar y copiar.', 'Press and hold to select and copy.')}</small>`;
    dlg.querySelector('.close').textContent = tr('Cerrar', 'Close');
    if (dlg.showModal) dlg.showModal(); else window.prompt(title, textValue);
  }
  async function copyText(textValue, okMsg, title) {
    try { await navigator.clipboard.writeText(textValue); toast(okMsg); }
    catch { showText(title, textValue); }
  }

  // ---------- toast & help ----------
  let toastTimer;
  function toast(msg, action) {
    const el = document.getElementById('toast');
    el.innerHTML = `<span>${esc(msg)}</span>${action ? btn(esc(action[0]), action[1], 'toastbtn') : ''}`;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), action ? 9000 : 3500);
  }
  function showHelp() {
    const dlg = document.getElementById('help');
    dlg.querySelector('.help-body').innerHTML = `<h2>${tr('Cómo usar QuickDeal', 'How to use QuickDeal')}</h2><ol>
      <li>${tr('Elige producto, Incoterm y moneda.', 'Pick product, Incoterm and currency.')}</li>
      <li>${tr('Escribe el precio del exportador: verás el landed y el precio de venta REF al momento.', 'Type the supplier price: landed cost and REF selling price appear instantly.')}</li>
      <li>${tr('Revisa carga y costes con los dos accesos de abajo.', 'Check loading and costs with the two shortcuts below.')}</li>
      <li>${tr('Compra máxima: escribe el precio de venta conocido y obtén lo máximo que puedes pagar.', 'Maximum purchase: type the known selling price to get the most you can pay.')}</li></ol>
      <p>${tr('Un campo vacío nunca se toma como 0: confirma los costes con 0 cuando no apliquen.', 'A blank field is never treated as 0: confirm costs as 0 when they do not apply.')}</p>
      <p>${tr('Instalar en iPhone: Safari → Compartir → Añadir a pantalla de inicio.', 'Install on iPhone: Safari → Share → Add to Home Screen.')}</p>`;
    dlg.querySelector('.close').textContent = tr('Cerrar', 'Close');
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }

  // ---------- events ----------
  app.addEventListener('focusin', e => { const el = e.target; if (el.dataset && el.dataset.path) el.dataset.old = el.value; });
  app.addEventListener('input', e => {
    const el = e.target, path = el.dataset && el.dataset.path;
    if (!path || el.tagName === 'SELECT' || ['checkbox', 'file', 'date'].includes(el.type)) return;
    setValue(path, el.value);
    if (el.inputMode === 'decimal') el.setAttribute('aria-invalid', String(badNumber(el.value)));
    syncTwins(el);
    persist(false); refresh();
  });
  app.addEventListener('change', async e => {
    const el = e.target;
    if (el.id === 'import') { restoreFile(el.files[0]); el.value = ''; return; }
    const path = el.dataset && el.dataset.path;
    if (!path) return;
    if (el.tagName === 'SELECT' || el.type === 'checkbox') {
      await setValue(path, el.type === 'checkbox' ? el.checked : el.value);
      persist(); render(); return;
    }
    if (el.type === 'date') { setValue(path, el.value); persist(); refresh(); return; }
    if (el.type === 'range') return;
    await commitText(path, el);
    persist(); refresh();
  });
  app.addEventListener('toggle', e => { const d = e.target; if (d.tagName === 'DETAILS' && d.dataset.detail) { if (d.open) open.add(d.dataset.detail); else open.delete(d.dataset.detail); } }, true);

  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-action]');
    if (!b || b.disabled) return;
    const raw = b.dataset.action, at = raw.indexOf(':');
    const action = at < 0 ? raw : raw.slice(0, at), arg = at < 0 ? '' : raw.slice(at + 1), i = Number(arg);
    const Q = q(), P = p();
    switch (action) {
      case 'nav': tab = arg; if (arg === 'deal' && document.activeElement) document.activeElement.blur(); render(); scrollTo(0, 0); return;
      case 'mode': mode = arg; break;
      case 'lang': lang = lang === 'es' ? 'en' : 'es'; state.lang = lang; break;
      case 'help': showHelp(); return;
      case 'close-help': { const dlg = document.getElementById('help'); if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); return; }
      case 'reload': location.reload(); return;
      case 'new':
        if (!await ask(tr('¿Empezar una cotización nueva con los defaults del producto?', 'Start a new quote with the product defaults?'))) return;
        state.quote = E.quote(P); state.dirty = false; mode = 'forward'; open.clear(); break;
      case 'margin':
        Q.margin = i; state.dirty = true;
        if (!E.isBlank(Q.rows[0].margin)) toast(tr(`El primer artículo mantiene su margen propio (${Q.rows[0].margin} %).`, `The first article keeps its own margin (${Q.rows[0].margin} %).`));
        break;
      case 'use-max': { const r = compute().rows[0]; if (r.max > 0) { Q.rows[0].buy = r.max; mode = 'forward'; state.dirty = true; } break; }
      case 'product': await switchProduct(arg); break;
      case 'add-row': Q.rows.push(E.line(Q.formats[0].id)); open.add('sizes'); state.dirty = true; break;
      case 'dup-row': Q.rows.splice(i + 1, 0, { ...E.clone(Q.rows[i]), id: E.uid() }); state.dirty = true; break;
      case 'del-row':
        if (Q.rows.length > 1 && (E.isBlank(Q.rows[i].buy) || await ask(tr('¿Eliminar este calibre?', 'Delete this size?')))) { Q.rows.splice(i, 1); state.dirty = true; }
        break;
      case 'preset': await choosePreset(arg); break;
      case 'preset-edit': if (await choosePreset(arg)) tab = 'load'; break;
      case 'preset-default': P.defaultLoad = arg; toast(tr('Preset predeterminado', 'Default preset set')); break;
      case 'preset-dup': { const l = P.loads.find(x => x.id === arg); if (l) P.loads.splice(P.loads.indexOf(l) + 1, 0, { ...E.clone(l), id: E.uid(), name: l.name + tr(' (copia)', ' (copy)'), formats: E.clone(l.formats).map(f => ({ ...f, id: E.uid() })) }); break; }
      case 'preset-del':
        if (!await ask(tr('¿Eliminar este preset del catálogo?', 'Delete this preset from the catalog?'))) return;
        P.loads = P.loads.filter(l => l.id !== arg);
        if (Q.loadId === arg) Q.loadId = '';
        if (P.defaultLoad === arg) P.defaultLoad = P.loads[0] ? P.loads[0].id : '';
        break;
      case 'add-format': { const f = E.format('', '', ''); Q.formats.push(f); Q.rows.push(E.line(f.id)); state.dirty = true; break; }
      case 'del-format':
        if (Q.formats.length > 1 && await ask(tr('¿Eliminar este formato y sus calibres?', 'Remove this format and its sizes?'))) {
          const [f] = Q.formats.splice(i, 1);
          Q.rows = Q.rows.filter(r => r.format !== f.id);
          if (!Q.rows.length) Q.rows.push(E.line(Q.formats[0].id));
          state.dirty = true;
        }
        break;
      case 'save-preset': await savePreset(false); break;
      case 'update-preset': await savePreset(true); break;
      case 'add-product': {
        if (!await guard(tr('La cotización actual tiene cambios. ¿Descartarlos?', 'The current quote has changes. Discard them?'))) return;
        const x = E.product(null, tr('Nuevo producto', 'New product'));
        state.products.push(x); state.quote = E.quote(x); state.dirty = false; break;
      }
      case 'dup-product': {
        if (!await guard(tr('La cotización actual tiene cambios. ¿Descartarlos?', 'The current quote has changes. Discard them?'))) return;
        const x = E.clone(P); x.id = E.uid(); x.key = null; x.name = pname(P) + tr(' (copia)', ' (copy)');
        const map = {}; x.loads.forEach(l => { const nid = E.uid(); map[l.id] = nid; l.id = nid; });
        x.defaultLoad = map[P.defaultLoad] || (x.loads[0] ? x.loads[0].id : '');
        state.products.push(x); state.quote = E.quote(x); state.dirty = false; break;
      }
      case 'del-product':
        if (state.products.length < 2 || !await ask(tr(`¿Eliminar ${pname(P)} con sus presets, defaults y cotizaciones guardadas?`, `Delete ${pname(P)} with its presets, defaults and saved quotes?`))) return;
        state.products = state.products.filter(x => x.id !== P.id);
        state.saved = (state.saved || []).filter(x => x.quote.pid !== P.id);
        state.quote = E.quote(state.products[0]); state.dirty = false; break;
      case 'add-cost': { const [k, name, role] = E.EXTRA_COSTS.find(x => x[0] === ui.newCost) || E.EXTRA_COSTS[E.EXTRA_COSTS.length - 1]; Q.costs.push(E.cost(k, name, role, '')); state.dirty = true; toast(tr('Concepto añadido: confirma su importe en Costes.', 'Item added: confirm its amount in Costs.')); break; }
      case 'del-cost': if (!await ask(tr(`¿Eliminar «${cname(Q.costs[i])}» de esta cotización?`, `Delete “${cname(Q.costs[i])}” from this quote?`))) return; Q.costs.splice(i, 1); state.dirty = true; break;
      case 'zero-costs': {
        const d = compute();
        const blanks = Q.costs.filter((c, k) => d.costRows[k].active && E.isBlank(c.value));
        if (!blanks.length) { toast(tr('No hay costes activos vacíos.', 'No blank active costs.')); return; }
        if (!await ask(tr(`¿Confirmar 0 € en ${blanks.length} coste(s) vacío(s): ${blanks.map(cname).join(', ')}?`, `Confirm €0 for ${blanks.length} blank cost(s): ${blanks.map(cname).join(', ')}?`))) return;
        blanks.forEach(c => { c.value = 0; }); state.dirty = true; break;
      }
      case 'save-defaults': await saveDefaults(false); break;
      case 'save-route': await saveDefaults(true); break;
      case 'apply-route': {
        const base = E.route(P, Q.origin); if (!base) return;
        const newCur = base.currency !== Q.currency;
        if (!await ask(tr(`¿Aplicar los defaults de ${Q.origin}? Reemplaza costes, derechos y condiciones de esta cotización.${newCur ? ` La moneda pasa a ${base.currency}: se borran FX y precios de compra.` : ''}`, `Apply the ${Q.origin} defaults? Replaces costs, duties and terms of this quote.${newCur ? ` Currency changes to ${base.currency}: FX and purchase prices are cleared.` : ''}`))) return;
        const keepFx = newCur ? (base.currency === 'EUR' ? 1 : '') : Q.fx;
        Object.assign(Q, E.clone(base)); Q.fx = keepFx;
        if (newCur) { Q.rows.forEach(r => { r.buy = ''; }); Q.formats.forEach(f => { f.avg = ''; }); }
        state.dirty = true; break;
      }
      case 'del-route': if (!E.route(P, arg) || !await ask(tr(`¿Eliminar los defaults de ${arg}?`, `Delete the defaults for ${arg}?`))) return; delete P.routes[arg]; break;
      case 'reset-quote':
        if (!await ask(tr('¿Restablecer esta cotización a los defaults guardados? Se pierden los cambios.', 'Reset this quote to the saved defaults? Changes are lost.'))) return;
        state.quote = E.quote(P, { origin: Q.origin }); state.dirty = false; break;
      case 'copy': copyQuote(); return;
      case 'share': shareQuote(); return;
      case 'fix': tab = arg; render(); scrollTo(0, 0); return;
      case 'show-result': {
        if (tab !== 'deal') { tab = 'deal'; render(); }
        const res = app.querySelector('[data-live="results"]');
        if (res) res.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        return;
      }
      case 'save-quote': {
        const label = `${pname(P)} ${Q.variety}`.trim() + (Q.supplier ? ' · ' + Q.supplier : '') + (Q.origin ? ' · ' + Q.origin : '');
        state.saved = [{ id: E.uid(), at: new Date().toISOString(), label, quote: E.clone(Q) }, ...(state.saved || [])].slice(0, E.MAX_SAVED);
        state.dirty = false; open.add('saved');
        toast(tr('Cotización guardada en este dispositivo', 'Quote saved on this device'));
        break;
      }
      case 'open-saved': {
        const sv = (state.saved || []).find(x => x.id === arg);
        if (!sv || !state.products.some(x => x.id === sv.quote.pid)) return;
        if (!await guard(tr('La cotización actual tiene cambios sin guardar. ¿Abrir la guardada igualmente?', 'The current quote has unsaved changes. Open the saved one anyway?'))) return;
        state.quote = E.clone(sv.quote); state.dirty = false; mode = 'forward';
        toast(tr('Cotización abierta', 'Quote opened'));
        scrollTo(0, 0);
        break;
      }
      case 'del-saved': {
        const sv = (state.saved || []).find(x => x.id === arg);
        if (!sv || !await ask(tr(`¿Eliminar la cotización guardada «${sv.label}»?`, `Delete the saved quote “${sv.label}”?`))) return;
        state.saved = state.saved.filter(x => x.id !== arg);
        break;
      }
      case 'export': download(); return;
      case 'raw-export': if (rawStored) copyText(rawStored, tr('Datos originales copiados', 'Original data copied'), tr('Datos originales', 'Original data')); return;
      case 'export-copy': copyText(JSON.stringify(state), tr('Copia JSON copiada al portapapeles', 'JSON backup copied to the clipboard'), tr('Copia JSON', 'JSON backup')); return;
      case 'reset-all':
        if (!await ask(tr('¿Borrar todos los productos, presets y defaults y volver a los datos iniciales? Exporta antes una copia.', 'Erase all products, presets and defaults and return to the initial data? Export a backup first.'))) return;
        state = E.seed(); state.lang = lang; state.dirty = false; tab = 'deal'; open.clear(); clearLoadIssue(); break;
      default: return;
    }
    persist(); render();
  });

  // ---------- start ----------
  document.getElementById('help').addEventListener('click', e => { if (e.target.id === 'help') { const dlg = e.target; if (dlg.close) dlg.close(); } });
  document.getElementById('confirm').addEventListener('click', e => {
    const b = e.target.closest('[data-answer]');
    if (b) e.currentTarget.close(b.dataset.answer);
  });
  if (!loadIssue) persist();
  render();
  if (loadIssue) toast(tr('No se pudieron abrir los datos guardados. Revisa el aviso al final de la página.', 'Saved data could not be opened. See the notice at the bottom of the page.'));
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js').catch(err => console.warn('Service worker not registered', err));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) toast(tr('Nueva versión disponible.', 'New version available.'), [tr('Recargar', 'Reload'), 'reload']);
    });
  }
  window.__quickdeal = { get state() { return state; }, compute }; // for automated tests only
})();
