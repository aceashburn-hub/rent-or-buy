import { YEARS, INPUTS, GROWTH, defaults, compare } from './model.js';
import { on, ask, boot } from './ask.js';
import { usd, near, side, facts, standard, problem } from './explain.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// [key, label, kind, help, slider]. kind: $ money, % rate, n number, or a list of [value, name] choices.
// slider: [lowest, highest, step] in the units shown. The number box beside it takes values outside the slider.
const MAIN = [['app', 'Home price growth', '%', 'A year. We start at 3%', [-2, 10, 0.25]], ['rg', 'Rent growth', '%', 'A year. We start at 3%', [0, 10, 0.25]], ['inv', 'Return on invested money', '%', 'A year, before tax. We start near the yield on high-quality bonds', [0, 12, 0.1]], ['maint', 'Routine upkeep', '%', 'Percent of the price a year. Big repairs are under More settings', [0, 3, 0.1]], ['hoa', 'HOA or condo fee', '$', 'A month']];
const SECTIONS = [
  ['The home and the loan', [['hs', 'Home size', 'sq ft', ''], ['term', 'Loan length', [[15, '15 years'], [20, '20 years'], [30, '30 years']], 'The mortgage rate usually changes with it'], ['cc', 'Buyer closing costs', '%', 'Percent of the price', [0, 6, 0.25]], ['pts', 'Loan points', '%', 'Percent of the loan'], ['pmi', 'Mortgage insurance', '%', 'Percent of the loan a year, only under 20% down'], ['bmove', 'Moving and furnishing', '$', '']]],
  ['Owning', [['ptax', 'Property tax', '%', 'Percent of value a year. A new buyer can pay more'], ['ins', 'Home insurance', '$', 'A year. Today\'s quotes are often higher'], ['big', 'Big repairs, such as a roof', '%', 'Percent of the price a year', [0, 3, 0.1]], ['util', 'Utilities when owning', '$', 'A month. The filled-in rent includes utilities'], ['sc', 'Selling costs', '%', 'Percent of the sale price', [0, 10, 0.25]]]],
  ['Renting', [['rs', 'Rental size', 'sq ft', ''], ['rins', "Renter's insurance", '$', 'A month'], ['park', 'Parking, pet and other fees', '$', 'A month'], ['dep', 'Security deposit', 'months', 'Returned at the end'], ['rup', 'Broker and move-in fees', '$', ''], ['ren', 'Fee at each renewal', '$', 'A year']]],
  ['Taxes', [['mrg', 'Federal income tax bracket', [0, 10, 12, 22, 24, 32, 35, 37].map((n) => [n / 100, n + '%']), ''], ['single', 'Tax filing status', [[0, 'Joint'], [1, 'Single']], ''], ['inc', 'Household income', '$', 'Matters only above about $510,000'], ['osalt', 'State income or sales tax', '$', 'A year'], ['oded', 'Other itemized deductions', '$', 'A year']]],
  ['Growth in other costs', [['ig', 'Home insurance', '%', 'A year. We start at 5%', [0, 15, 0.25]], ['hg', 'HOA fee', '%', 'A year. We start at 4%', [0, 12, 0.25]], ['infl', 'General inflation', '%', 'A year. We start at 2.5%', [0, 8, 0.25]]]]
];
const KIND = { price: '$', rent: '$', down: '%', rate: '%' };
const GROW = Object.keys(GROWTH.mid);
let years = 7, zipCache = {}, current = null, lastZip = '', asking = null;
let here = null, there = null, lastZip2 = '', typed2 = false; // the two zip rows being compared

const show = (key, v) => {
  const kind = KIND[key];
  if (kind === '%') return String(+(v * 100).toFixed(3));
  if (kind === '$' || kind === 'sq ft') return Math.round(v).toLocaleString('en-US');
  return String(v);
};
function parse(key) {
  if (Array.isArray(KIND[key])) return +$(key).value;
  const s = $(key).value.replace(/[$,%\s]/g, '');
  if (s === '' || !Number.isFinite(+s)) return NaN;
  return KIND[key] === '%' ? +s / 100 : +s;
}
const limits = (key) => GROW.includes(key) ? [-0.1, 0.25] : INPUTS[key].slice(1);
const suggested = (key) => GROW.includes(key) ? GROWTH.mid[key] : INPUTS[key][0];
function set(key, v) { const e = $(key); e.value = Array.isArray(KIND[key]) ? v : show(key, v); fit(e); slide(key); }
// Moves the slider to match its number box.
function slide(key) { const s = $(key + '-slider'), v = parse(key); if (s && Number.isFinite(v)) { s.value = +(v * 100).toFixed(3); s.setAttribute('aria-valuetext', show(key, v) + '%'); } }
function fit(e) { if (e.closest('.say')) e.style.width = Math.max(2, e.value.length * 0.62 + 0.9) + 'em'; }

function field([key, label, kind, help, slider]) {
  KIND[key] = kind;
  const list = Array.isArray(kind);
  const input = list ? el('select', { id: key }, ...kind.map(([value, name]) => el('option', { value }, name))) : el('input', { id: key, inputMode: 'decimal' });
  let box = el('div', { className: 'box' });
  if (kind === '$') box.append('$');
  box.append(input);
  if (!list && kind !== '$') box.append(kind);
  if (slider) {
    const [min, max, step] = slider;
    box = el('div', { className: 'slide' }, el('input', { type: 'range', id: key + '-slider', min, max, step, ariaLabel: label + ' slider' }), box);
  }
  const f = el('div', { className: 'f' }, el('label', { htmlFor: key }, label), box);
  if (help) f.append(el('small', {}, help));
  if (key === 'app') f.append(el('small', { id: 'past' }));
  return f;
}
$('mainfields').append(...MAIN.map(field));
for (const [title, rows] of SECTIONS) $('fields').append(el('fieldset', {}, el('legend', {}, title), el('div', { className: 'grid' }, ...rows.map(field))));
const KEYS = Object.keys(KIND);
for (const n of YEARS) $('years').append(el('button', { type: 'button', textContent: n + ' years', onclick: () => { years = n; clearAnswer(); draw(); } }));

async function findZip(zip) {
  const p = zip[0];
  if (!zipCache[p]) { const r = await fetch('zips/' + p + '.json'); if (r.status === 404) zipCache[p] = []; else if (!r.ok) throw 0; else zipCache[p] = await r.json(); }
  return zipCache[p].find((r) => r[0] === zip);
}
const note = (s) => s && ` Data note: ${s.charAt(0).toLowerCase() + s.slice(1)}.`.replace('census', 'Census').replace('uS ', 'US ');

async function loadZip(zip, keep) {
  lastZip = zip; here = null; nearby(); $('past').textContent = '';
  const place = $('place');
  if (!/^\d{5}$/.test(zip)) { place.textContent = 'Type a 5-digit zip code to fill in the price and rent.'; return; }
  place.textContent = 'Looking up ' + zip + '.';
  let z;
  try { z = await findZip(zip); } catch { if (lastZip === zip) place.textContent = "The figures for this zip code didn't load. Check your connection and type it again, or type your own price and rent."; return; }
  if (lastZip !== zip) return;
  if (!z) {
    // Never leave another zip code's price on the page: use the middle values nearby, or our national suggestions.
    const area = zipCache[zip[0]].filter((r) => r[0].startsWith(zip.slice(0, 3)));
    const middle = (i) => { const v = area.map((r) => r[i]).sort((a, b) => a - b), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
    if (!keep) for (const [k, i] of [['price', 2], ['rent', 3], ['ptax', 5], ['ins', 6], ['hs', 8], ['rs', 10]]) set(k, area.length ? middle(i) : suggested(k));
    place.textContent = `We have no figures for ${zip}. ` + (area.length ? `We filled in the middle home price and rent of the zip codes starting ${zip.slice(0, 3)}.` : 'We filled in national suggestions.') + ' Change either to match your own.';
  } else {
    const [, metro, price, rent, hud, ptax, ins, notes, hs, , rs] = z;
    if (!keep) for (const [k, v] of Object.entries({ price, rent, ptax, ins, hs, rs })) set(k, v);
    place.textContent = `${metro}. We filled in the typical home price${hud ? ' and the HUD rent for a three-bedroom home' : ' and typical rent'} in ${zip}. Change either to match your own.` + note(notes);
    here = z; nearby();
    if (z[12] != null) $('past').textContent = `Past growth in zip codes starting ${zip.slice(0, 3)}: ${z[12]}% a year over 10 years${z[13] != null ? `, ${z[13]}% over 20 years` : ''}, to 2025. The future can differ.`;
  }
  clearAnswer(); draw();
}

// The second zip code. A typed one stays when the first zip code changes; otherwise the nearest is used.
function nearby() {
  const list = here && here[11] ? here[11].split(' ') : [];
  $('nearby').replaceChildren(...list.map((z) => el('button', { type: 'button', textContent: z, onclick: () => { typed2 = false; $('zip2').value = z; loadZip2(z); } })));
  if (here && (!typed2 || !$('zip2').value)) { typed2 = false; $('zip2').value = list[0] || ''; }
  loadZip2($('zip2').value);
}
async function loadZip2(zip) {
  lastZip2 = zip; there = null;
  for (const b of $('nearby').children) b.setAttribute('aria-pressed', b.textContent === zip);
  let say = '';
  if (!here) say = 'Type a zip code we have figures for at the top of the page to compare it with a nearby one.';
  else if (!/^\d{5}$/.test(zip)) say = 'Type a 5-digit zip code to compare.';
  else if (zip === here[0]) say = 'This is the same zip code. Type a different one.';
  else {
    try { const z = await findZip(zip); if (lastZip2 !== zip) return; if (z) there = z; else say = `We have no figures for ${zip}. Try another one.`; }
    catch { if (lastZip2 !== zip) return; say = `The figures for ${zip} didn't load. Check your connection and type it again.`; }
  }
  $('place2').textContent = say; drawZips();
}
function drawZips() {
  $('ziptable').replaceChildren(); $('zipnote').textContent = '';
  if (!here || !there || !current) return;
  const two = [here, there].map((z) => { const [, , price, rent, , ptax, ins, , hs, , rs] = z, q = { ...current.q, price, rent, ptax, ins, hs, rs }; return { z, q, c: compare(q, current.own) }; });
  const all = (f) => two.map(f), at = (o) => o.c.mid.years[years - 1];
  pair('ziptable', all((o) => o.z[0]), [
    ['Typical home price', ...all((o) => usd(o.q.price))], ['Typical monthly rent', ...all((o) => usd(o.q.rent))],
    ['Cash needed up front to buy', ...all((o) => usd(o.c.cash))],
    ['Monthly cash to own, first year', ...all((o) => usd(o.c.mid.years[0].ownCash))], ['Monthly cash to rent, first year', ...all((o) => usd(o.c.mid.years[0].rentMonth))],
    ['Break-even year', ...all((o) => o.c.breakEven ? 'Year ' + o.c.breakEven : 'Not within 20 years')],
    [`After ${years} years`, ...all((o) => { const s = side(at(o).diff); return s.charAt(0).toUpperCase() + s.slice(1); }), 'sum']]);
  const changed = ['price', 'rent', 'ptax', 'ins', 'hs', 'rs'].some((k) => Math.abs(two[0].q[k] - current.q[k]) > 1e-9);
  const metros = here[1] === there[1] ? `Both are in ${here[1]}.` : `${here[0]} is in ${here[1]}. ${there[0]} is in ${there[1]}.`;
  $('zipnote').textContent = `${metros} Both columns use the typical price, rent, property tax, insurance and home sizes for the zip code, and your other settings.` + (changed ? ` You changed one of those figures above, so the ${here[0]} column differs from your result.` : '') + all((o) => o.z[7] ? note(o.z[7]).replace(' Data note:', ` Data note for ${o.z[0]}:`) : '').join('');
}
// A small table with two columns of figures. A row is [label, first, second, class].
function pair(id, heads, rows) {
  $(id).replaceChildren(el('thead', {}, el('tr', {}, el('td'), ...heads.map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, ...rows.map(([name, a, b, cls = '']) => el('tr', { className: cls }, el('th', { scope: 'row' }, name), el('td', {}, a), el('td', {}, b)))));
}

function read() {
  const q = defaults(), own = {}; let bad = false;
  for (const key of KEYS) {
    const v = parse(key), [lo, hi] = limits(key), wrong = !(v >= lo && v <= hi);
    const e = $(key); (e.closest('.box') || e).classList.toggle('bad', wrong); e.setAttribute('aria-invalid', wrong);
    if (wrong) { bad = true; continue; }
    if (GROW.includes(key)) { if (Math.abs(v - GROWTH.mid[key]) > 1e-9) own[key] = v; } else q[key] = v;
  }
  return bad ? null : { q, own };
}

function draw() {
  [...$('years').children].forEach((b, i) => b.setAttribute('aria-pressed', YEARS[i] === years));
  const input = read(); current = input;
  $('ask').disabled = !input || !!asking;
  if (!input) {
    $('headline').textContent = $('live').textContent = 'Check your numbers'; $('story').textContent = 'One of the entries is empty or outside its normal range. It is marked with a dashed line, here or in the settings below.';
    $('bars').hidden = $('even').hidden = true; for (const id of ['monthly', 'cash', 'monthnote', 'cashnote', 'chart', 'cashchart', 'ftchart', 'ftnote']) $(id).replaceChildren(); drawZips(); $('table').tBodies[0].replaceChildren(); return;
  }
  const { q, own } = input, c = compare(q, own), x = c.mid.years[years - 1], d = x.diff;
  $('bars').hidden = $('even').hidden = false;
  $('headline').textContent = Math.abs(d) < 500 ? "It's about even" : `${d > 0 ? 'Buying' : 'Renting'} wins by ${near(Math.abs(d))}`;
  $('live').textContent = $('headline').textContent + ` after ${years} years`;
  const ends = [c.low, c.high].map((r) => r.years[years - 1].diff);
  $('story').textContent = `If prices and rents grow slower, the result is ${side(ends[0])}. If they grow faster, it is ${side(ends[1])}.`;
  const when = (y) => y ? 'year ' + y : 'not within 20 years';
  $('evenyear').textContent = c.breakEven ? 'Year ' + c.breakEven : 'Not in 20 years';
  $('eventext').textContent = (c.breakEven ? (c.breakEven === 1 ? 'Buying is ahead from the first year.' : `Buying first comes out ahead if you stay ${c.breakEven} years.`) : 'Renting stays ahead for at least 20 years.') + (c.back ? ` Renting is ahead again from year ${c.back}.` : '') + ` With slower growth: ${when(c.breakEvenLow)}. With faster growth: ${when(c.breakEvenHigh)}.`;
  $('buyNW').textContent = near(x.buy); $('rentNW').textContent = near(x.rent);
  const top = Math.max(x.buy, x.rent, 1);
  $('buyBar').style.width = Math.max(0, x.buy / top * 100) + '%'; $('rentBar').style.width = Math.max(0, x.rent / top * 100) + '%';
  const y1 = c.mid.years[0];
  const BR = ['Buy', 'Rent'], used = (r) => r[1] || r[2], money = (r) => [r[0], usd(r[1]), usd(r[2]), r[3]];
  const u = c.upfront, p = y1.parts, xs = c.mid.years;
  pair('cash', BR, [...[['Down payment', u.down, 0], ['Closing costs', u.closing, 0], ['Loan points', u.points, 0], ['Moving and furnishing', u.moving, 0], ['Security deposit', 0, u.deposit], ['Broker and move-in fees', 0, u.fees]].filter(used), ['Total', c.cash, u.deposit + u.fees, 'sum']].map(money));
  $('cashnote').textContent = "The first month's rent is counted in the monthly cash. The result assumes the renter invests the difference.";
  pair('monthly', BR, [...[['Loan payment or rent', p.loan, p.rent], ['Property tax', p.tax, 0], ['Insurance', p.ins, p.rins], ['Mortgage insurance', p.pmi, 0], ['HOA or condo fee', p.hoa, 0], ['Upkeep and repairs', p.upkeep, 0], ['Utilities', p.util, 0], ['Parking, pet and other fees', 0, p.park]].filter(used), ['Total', y1.ownCash, y1.rentMonth, 'sum']].map(money));
  const over = xs.find((m) => m.rentMonth > m.ownCash);
  $('monthnote').textContent = (y1.saving > 0.5 ? `Tax savings could give the owner back about ${usd(y1.saving)} a month at tax time. ` : '') + (over ? (over.year === 1 ? 'Renting needs more monthly cash from the first year.' : `Renting needs more monthly cash than owning from year ${over.year}.`) : 'Owning needs more monthly cash than renting in all 20 years.');
  const ft = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(2);
  drawZips();
  const fts = YEARS.map((y) => c.mid.years[y - 1]), most = Math.max(...fts.flatMap((m) => [m.buyFt, m.rentFt]), 0.01);
  const bar = (cls, name, v) => { const i = el('i'); i.style.width = Math.max(0, v / most * 100) + '%'; return el('p', { className: cls }, i, el('span', { ariaLabel: `${name} ${ft(v)}` }, ft(v))); };
  $('ftchart').replaceChildren(...fts.map((m) => el('div', { className: 'ft' + (m.year === years ? ' now' : '') }, el('b', {}, m.year + ' years'), el('div', {}, bar('r', 'Rent', m.rentFt), bar('b', 'Buy', m.buyFt)))));
  $('ftnote').textContent = `For a ${show('hs', q.hs)} sq ft home and a ${show('rs', q.rs)} sq ft rental, averaged over the whole stay. It counts all costs, minus what you get back at the end. You can change both sizes in the settings below.`;
  const row = (name, f, cls = '') => el('tr', { className: cls }, el('th', { scope: 'row' }, name), ...YEARS.map((y) => el('td', { className: y === years ? 'on' : '' }, f(y - 1))));
  $('table').tHead.replaceChildren(el('tr', {}, el('th', { scope: 'col' }, 'After'), ...YEARS.map((y) => el('th', { scope: 'col' }, y + ' years'))));
  $('table').tBodies[0].replaceChildren(row('Net worth, buy', (i) => near(c.mid.years[i].buy)), row('Net worth, rent', (i) => near(c.mid.years[i].rent)), row('Buy minus rent', (i) => near(c.mid.years[i].diff), 'sum'),
    row('Buy minus rent, slower growth', (i) => near(c.low.years[i].diff)), row('Buy minus rent, faster growth', (i) => near(c.high.years[i].diff)),
    row('Monthly cash, buy', (i) => usd(xs[i].ownCash)), row('Monthly cash, rent', (i) => usd(xs[i].rentMonth)),
    row('Buying, per sq ft a month', (i) => ft(c.mid.years[i].buyFt)), row('Renting, per sq ft a month', (i) => ft(c.mid.years[i].rentFt)));
  if ($('more').open) charts(c);
}
function charts(c) { chart('chart', c.mid.years, 'rent', 'buy'); chart('cashchart', c.mid.years, 'rentMonth', 'ownCash'); }

function chart(id, ys, rentKey, buyKey) {
  const svg = $(id), W = svg.clientWidth, H = 320, B = 28, T = 14; if (!W) return;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const all = ys.flatMap((y) => [y[buyKey], y[rentKey]]), raw = Math.max(...all, 1) - Math.min(0, ...all), p = 10 ** Math.floor(Math.log10(raw / 4));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => raw / s <= 5), lo = Math.floor(Math.min(0, ...all) / step) * step, hi = Math.ceil(Math.max(...all) / step) * step;
  const short = (n) => (n < 0 ? '-$' : '$') + (Math.abs(n) >= 1e6 ? +(Math.abs(n) / 1e6).toFixed(2) + 'M' : +(Math.abs(n) / 1e3).toFixed(1) + 'K');
  const L = 62, X = (y) => L + (y - 1) / 19 * (W - L - 8), Y = (v) => T + (hi - v) / (hi - lo) * (H - T - B);
  const s = (tag, a, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
  const out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(s('line', { x1: L, x2: W, y1: Y(v), y2: Y(v), stroke: Math.abs(v) < step / 9 ? '#4a5154' : '#d5dadb' }), s('text', { x: L - 8, y: Y(v) + 5, 'text-anchor': 'end' }, Math.abs(v) < step / 9 ? '$0' : short(v)));
  for (const y of W < 520 ? [1, 10, 20] : [1, 5, 10, 15, 20]) out.push(s('text', { x: X(y), y: H - 4, 'text-anchor': y === 20 ? 'end' : y === 1 ? 'start' : 'middle' }, 'Year ' + y));
  out.push(s('line', { x1: X(years), x2: X(years), y1: T, y2: H - B, stroke: '#4a5154', 'stroke-dasharray': '2 5' }));
  for (const [k, color, dash] of [[rentKey, '#b5502b', '9 6'], [buyKey, '#0b6668', '']]) {
    out.push(s('path', { d: ys.map((y, i) => (i ? 'L' : 'M') + X(y.year).toFixed(1) + ' ' + Y(y[k]).toFixed(1)).join(''), fill: 'none', stroke: color, 'stroke-width': 3.5, 'stroke-dasharray': dash }), s('circle', { cx: X(years), cy: Y(ys[years - 1][k]), r: 6, fill: color }));
  }
  svg.replaceChildren(...out);
}

// ---- Claude
$('claude').hidden = !on;
function clearAnswer() { if (asking) { asking.abort(); asking = null; } $('answer').replaceChildren(); $('askstate').textContent = ''; }
$('ask').onclick = async () => {
  if (!current) return;
  clearAnswer();
  const mine = asking = new AbortController(), input = { q: current.q, own: current.own, years }, f = facts(input.q, input.own, years);
  $('ask').disabled = true; $('askstate').textContent = 'Claude is reading your numbers.';
  let text, label = 'Written by Claude, an AI. Check anything important yourself.';
  try {
    text = await ask(input, mine.signal);
    if (problem(text, f)) throw 0;
  } catch (e) {
    if (mine !== asking) return;
    text = standard(f);
    label = e?.reason === 'limit' ? "Claude has reached its limit for now. Here is the calculator's own summary." : e?.reason === 'check' ? "The check that you are a person didn't finish. Press the button to try again. Here is the calculator's own summary." : "Claude's explanation isn't available right now. Here is the calculator's own summary.";
  }
  if (mine !== asking) return;
  asking = null; $('ask').disabled = !current; $('askstate').textContent = label;
  $('answer').replaceChildren(...text.split(/\n+/).filter(Boolean).map((t) => el('p', {}, t)));
};

// ---- Events
$('form').addEventListener('submit', (e) => e.preventDefault());
$('form').addEventListener('input', (e) => {
  fit(e.target);
  if (e.target.type === 'range') { const key = e.target.id.replace('-slider', ''); set(key, e.target.value / 100); }
  else if (KIND[e.target.id]) slide(e.target.id);
  if (e.target.id === 'zip') { const z = e.target.value.replace(/\D/g, '').slice(0, 5); e.target.value = z; loadZip(z); return; }
  if (e.target.id === 'zip2') { const z = e.target.value.replace(/\D/g, '').slice(0, 5); e.target.value = z; typed2 = true; loadZip2(z); return; }
  clearAnswer(); draw();
});
$('form').addEventListener('change', (e) => { const k = e.target.id; if (KIND[k] && !Array.isArray(KIND[k])) { const v = parse(k); if (Number.isFinite(v)) set(k, v); } });
$('more').addEventListener('toggle', draw);
// A tap on a zip box selects the old zip code, so typing replaces it.
for (const id of ['zip', 'zip2']) {
  let fresh = false;
  $(id).addEventListener('focus', () => { fresh = true; $(id).select(); });
  $(id).addEventListener('click', () => { if (fresh) $(id).select(); fresh = false; });
}
$('reset').onclick = () => { for (const k of KEYS) if (k !== 'price' && k !== 'rent') set(k, suggested(k)); loadZip($('zip').value); };
new ResizeObserver(() => $('more').open && current && charts(compare(current.q, current.own))).observe($('chart'));

// While a visitor changes settings and the main answer is off the screen, a small bar repeats it.
const seen = {}, watch = new IntersectionObserver((list) => {
  for (const e of list) seen[e.target.id] = e.isIntersecting;
  $('live').hidden = seen.headline || !(seen.tune || seen.fields);
});
for (const id of ['headline', 'tune', 'fields']) watch.observe($(id));

// ---- Start
function start(saved = {}) {
  for (const k of KEYS) set(k, suggested(k));
  if (saved.values) { for (const k in saved.values) if ($(k)) { const e = $(k); e.value = saved.values[k]; fit(e); slide(k); } if (YEARS.includes(saved.years)) years = saved.years; typed2 = !!saved.typed2; }
  fit($('zip')); loadZip($('zip').value, !!saved.values);
}
const state = () => ({ years, typed2, values: Object.fromEntries(['zip', 'zip2', ...KEYS].map((k) => [k, $(k).value])) });
boot(start, state);
