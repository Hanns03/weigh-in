/* Weigh In: weight and waist log. Data stays on this device (localStorage). */
'use strict';
const VERSION = '1.4.0';
const KEY = 'weigh-in-db';
const STEP = { weight: 0.1, waist: 0.25 };
const FASTED_LONG = 'Fasted (no food since about 8 pm the night before), after the toilet (urine only)';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r2 = v => Math.round(v * 100) / 100;
const nowISO = () => new Date().toISOString();
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const localStamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const parseAt = at => { const [d, t] = at.split('T'); const [y, m, dd] = d.split('-').map(Number); const [h, mi] = (t || '0:0').split(':').map(Number); return new Date(y, m - 1, dd, h, mi); };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function fmtTime(d) { let h = d.getHours(); const ap = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; return `${h}:${pad(d.getMinutes())} ${ap}`; }
function fmtDay(d) { return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; }
function fmtWhen(at) {
  const d = parseAt(at), t = new Date(); const y = new Date(t); y.setDate(t.getDate() - 1);
  const same = (a, b) => a.toDateString() === b.toDateString();
  return same(d, t) ? `today ${fmtTime(d)}` : same(d, y) ? `yesterday ${fmtTime(d)}` : `${fmtDay(d)}${d.getFullYear() !== t.getFullYear() ? ' ' + d.getFullYear() : ''}`;
}
function num(v) { if (v == null) return ''; const s = r2(v).toFixed(2); return s.endsWith('0') ? r2(v).toFixed(1) : s; }
function diff(v, unit, goodUp) {
  const d = r2(v); if (Math.abs(d) < 0.005) return `<span class="same">same</span>`;
  const cls = (d > 0) === goodUp ? 'up' : 'down';
  return `<span class="${cls}">${d > 0 ? '+' : '−'}${num(Math.abs(d))}${unit ? ' ' + unit : ''}</span>`;
}

/* ================= data ================= */
let db = load();
function blank() { return { entries: [], settings: { height: null, goalWeight: null, goalWaist: null, theme: 'dark', updated: '' }, lastBackup: null }; }
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.entries) { d.settings = Object.assign(blank().settings, d.settings); return d; } } catch (e) {}
  return blank();
}
function save() { localStorage.setItem(KEY, JSON.stringify(db)); }
function live() { return db.entries.filter(e => !e.deleted).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0); }
function lastEntry() { const l = live(); return l[l.length - 1] || null; }
function lastOf(k) { const l = live(); for (let i = l.length - 1; i >= 0; i--) if (l[i][k] != null) return l[i]; return null; }

/* ================= theme ================= */
const mq = matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const t = db.settings.theme || 'dark';
  const eff = t === 'match' ? (mq.matches ? 'light' : 'dark') : t;
  document.documentElement.dataset.theme = eff;
  $('meta[name=theme-color]').content = eff === 'light' ? '#f3f5f9' : '#0e1117';
}
mq.addEventListener('change', applyTheme);

/* ================= UI ================= */
const ui = { page: 'weigh', val: { weight: null, waist: null }, fasted: true, note: '', showNote: false };
function go(p) { ui.page = p; render(); $('#main').scrollTop = 0; }
function render() {
  document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === ui.page));
  $('#main').innerHTML = { weigh: renderWeigh, progress: renderProgress, history: renderHistory, more: renderMore }[ui.page]();
  if (ui.page === 'progress') drawProgress();
}

/* ---------- Weigh in ---------- */
function startValue(k) { const l = lastOf(k); if (l) return l[k]; const g = k === 'weight' ? db.settings.goalWeight : db.settings.goalWaist; return g || (k === 'weight' ? 75 : 85); }
function shown(k) { return ui.val[k] ?? startValue(k); }
function card(k) {
  const isW = k === 'weight', unit = isW ? 'kg' : 'cm', l = lastOf(k), v = ui.val[k];
  let last;
  if (!l) last = 'No earlier entry yet · tap − / + or the number';
  else if (v == null) last = `Last ${num(l[k])} ${unit} ${fmtWhen(l.at)}`;
  else last = `Last ${num(l[k])} ${unit} ${fmtWhen(l.at)} · ${diff(v - l[k], '', isW ? true : false)}`;
  return `<div class="card">
    <div class="cap"><span class="dot" style="background:${isW ? 'var(--blue)' : 'var(--amber)'}"></span>${isW ? 'Weight' : 'Waist'}</div>
    <div class="pm">
      <button class="step" data-step="${k}" data-dir="-1" aria-label="Less">−</button>
      <button class="big ${v == null ? 'ghost' : ''} ${num(shown(k)).length > 4 ? 'long' : ''}" data-act="type" data-k="${k}">${num(shown(k))}<small>${unit}</small></button>
      <button class="step" data-step="${k}" data-dir="1" aria-label="More">+</button>
    </div>
    <div class="last">${last}</div>
  </div>`;
}
function stats(w, c) {
  const h = db.settings.height, gw = db.settings.goalWeight;
  const bmi = h && w ? (w / ((h / 100) ** 2)).toFixed(1) : '–';
  const cat = bmi === '–' ? '' : bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';
  const wh = h && c ? (c / h).toFixed(2) : '–';
  let goal = '–', gi = 'Set in More';
  if (gw && w) { const d = r2(gw - w); goal = Math.abs(d) < 0.05 ? 'Reached' : `${num(Math.abs(d))} kg`; gi = Math.abs(d) < 0.05 ? `${num(gw)} kg` : d > 0 ? 'to gain' : 'above goal'; }
  return `<div class="mini"><div>BMI<b>${bmi}</b><i>${cat}</i></div><div class="${wh === '–' ? '' : wh >= 0.6 ? 'bad' : wh >= 0.5 ? 'warn' : ''}">Waist ÷ height<b>${wh}</b><i>${wh === '–' ? '' : wh >= 0.6 ? '0.6 or more' : wh >= 0.5 ? '0.5 or more' : 'under 0.5'}</i></div><div>Goal weight<b>${goal}</b><i>${gi}</i></div></div>`;
}
function renderWeigh() {
  const now = new Date();
  const both = ui.val.weight != null && ui.val.waist != null;
  const missing = ui.val.weight == null && ui.val.waist == null ? 'fill in both' : ui.val.weight == null ? 'fill in weight' : 'fill in waist';
  return `<div class="page">
    <div class="head"><h1>Weigh in</h1><span class="when">${fmtDay(now)} · ${fmtTime(now)}</span></div>
    ${live().length ? '' : `<div class="card empty">No entries yet. To bring in your Excel history, go to <b>More</b> &gt; <b>Load your data file</b>.</div>`}
    ${card('weight')}${card('waist')}
    <div class="chips">Note
      <button class="chip ${ui.fasted ? 'on' : ''}" data-act="fasted">Fasted, after toilet</button>
      <button class="chip ${ui.showNote || ui.note ? 'on' : ''}" data-act="noteToggle">${ui.note ? 'Note added' : '+ other'}</button>
    </div>
    ${ui.showNote ? `<textarea id="noteIn" class="notetext" rows="2" placeholder="e.g. very large dinner last night">${esc(ui.note)}</textarea>` : ''}
    <button class="save" data-act="save" ${both ? '' : 'disabled'}>${both ? 'Save' : `Save (${missing})`}</button>
    ${stats(shown('weight'), shown('waist'))}
  </div>`;
}
function bump(k, dir) {
  const base = ui.val[k] ?? startValue(k);
  ui.val[k] = Math.max(0, r2(base + dir * STEP[k]));
  render();
}
function saveEntry() {
  if (ui.showNote) ui.note = ($('#noteIn')?.value || '').trim();
  const e = { id: rid(), at: localStamp(), weight: ui.val.weight, waist: ui.val.waist, fasted: ui.fasted, note: ui.note, updated: nowISO() };
  const prevW = lastOf('weight'), prevC = lastOf('waist');
  db.entries.push(e); save();
  ui.val = { weight: null, waist: null }; ui.note = ''; ui.showNote = false; ui.fasted = true;
  render();
  const parts = [`Saved ${fmtTime(parseAt(e.at))}`];
  if (prevW) parts.push(diff(e.weight - prevW.weight, 'kg', true).replace('same', 'weight same'));
  if (prevC) parts.push(diff(e.waist - prevC.waist, 'cm', false).replace('same', 'waist same'));
  toast(parts.join(' · '), () => { e.deleted = true; e.updated = nowISO(); save(); ui.val = { weight: e.weight, waist: e.waist }; ui.fasted = e.fasted; ui.note = e.note; render(); toast('Entry removed. The figures are back on screen.'); });
}

/* hold to repeat */
let holdT = null, holdI = null, held = null;
function stopHold() { clearTimeout(holdT); clearInterval(holdI); holdT = holdI = null; if (held) { held.classList.remove('held'); held = null; } }
document.addEventListener('pointerdown', ev => {
  const b = ev.target.closest('[data-step]'); if (!b) return;
  ev.preventDefault();
  const k = b.dataset.step, dir = +b.dataset.dir;
  bump(k, dir);
  held = document.querySelector(`[data-step="${k}"][data-dir="${dir}"]`); held && held.classList.add('held');
  holdT = setTimeout(() => { let n = 0; holdI = setInterval(() => { bump(k, dir); n++; const h = document.querySelector(`[data-step="${k}"][data-dir="${dir}"]`); if (h) { h.classList.add('held'); held = h; } }, 90); }, 420);
});
['pointerup', 'pointercancel', 'blur'].forEach(t => addEventListener(t, stopHold));
document.addEventListener('contextmenu', ev => { if (ev.target.closest('[data-step]')) ev.preventDefault(); });

function typeValue(k) {
  const isW = k === 'weight', unit = isW ? 'kg' : 'cm', l = lastOf(k);
  modal(`<h2>${isW ? 'Weight' : 'Waist'} (${unit})</h2>
    <input id="typeIn" class="bigin" inputmode="decimal" value="${num(shown(k))}">
    <div class="actions">${l ? `<button class="btn left" data-act="sameAsLast" data-k="${k}">Same as last (${num(l[k])})</button>` : ''}
      <button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="typeOk" data-k="${k}">OK</button></div>`);
  const i = $('#typeIn'); i.focus(); i.select();
  i.addEventListener('keydown', ev => { if (ev.key === 'Enter') acts.typeOk($('[data-act=typeOk]')); });
}
function readNum(s) { const v = parseFloat(String(s).replace(',', '.')); return isFinite(v) && v > 0 ? r2(v) : null; }

/* ---------- Progress (next version) ---------- */
function verdict(sw, sc) {
  if (sw == null || sc == null) return 'Not enough entries for a trend yet.';
  if (sw >= 0.2 && sc <= 0.25) return 'Weight rising with a steady waist: in line with lean gain.';
  if (sw >= 0.2) return 'Weight and waist both rising: some of the gain may be fat.';
  if (sw <= -0.2) return sc <= -0.25 ? 'Weight and waist both falling.' : 'Weight falling while the waist is not: worth a look at food intake.';
  return sc >= 0.25 ? 'Weight steady but the waist creeping up.' : 'Weight steady: not gaining yet.';
}
const RANGES = [['1M', 1], ['3M', 3], ['6M', 6], ['All', 0]];
function rangeStart(l) {
  const z = parseAt(l[l.length - 1].at), m = ui.range ?? 3;
  if (!m) return parseAt(l[0].at);
  const d = new Date(z.getFullYear(), z.getMonth() - m, z.getDate()); return d < parseAt(l[0].at) ? parseAt(l[0].at) : d;
}
function renderProgress() {
  const all = live().filter(e => e.weight != null);
  const head = `<div class="head ptitle"><h1>Progress</h1></div>`;
  if (all.length < 2) return `<div class="page">${head}<div class="card empty">The graphs appear once you have two or more entries.</div></div>`;
  const st = rangeStart(all), D = all.filter(e => parseAt(e.at) >= st), m = ui.range ?? 3;
  const pts = (k) => D.filter(e => e[k] != null).map(e => [parseAt(e.at) / 864e5, e[k]]);
  const sw = slopePerMonth(pts('weight')), sc = slopePerMonth(pts('waist'));
  const lbl = m ? `Last ${m === 1 ? 'month' : m + ' months'}` : `Since ${fmtDay(parseAt(all[0].at))} ${parseAt(all[0].at).getFullYear()}`;
  const z = D[D.length - 1], f = D[0];
  const ch = (k, unit, goodUp) => f !== z && z[k] != null && f[k] != null ? diff(z[k] - f[k], unit, goodUp) + ` since ${parseAt(f.at).getDate()} ${MONTHS[parseAt(f.at).getMonth()]}` : '';
  return `<div class="page">${head}
    <div class="seg rng">${RANGES.map(([t, v]) => `<button class="${m === v ? 'on' : ''}" data-act="range" data-v="${v}">${t}</button>`).join('')}</div>
    <div class="card trend"><div class="cap">${lbl}</div><div class="verdict">${verdict(sw, sc).replace(/\.$/, '')}</div>
      <div class="small">${sw == null ? '' : `${sgn(sw, 2)} kg and ${sgn(sc, 2)} cm per month · `}${D.length} entries</div></div>
    <div class="card gcard"><div class="cap"><span class="dot" style="background:var(--blue)"></span>Weight<span class="gsum" style="color:var(--blue)">${num(z.weight)} kg ${ch('weight', '', true) ? '· ' + ch('weight', '', true) : ''}</span></div>
      <div class="graph" id="gW"></div></div>
    <div class="card gcard"><div class="cap"><span class="dot" style="background:var(--amber)"></span>Waist<span class="gsum" style="color:var(--amber)">${num(z.waist)} cm ${ch('waist', '', false) ? '· ' + ch('waist', '', false) : ''}</span></div>
      <div class="graph" id="gC"></div></div>
  </div>`;
}
function weekly(D, k) {
  const m = new Map();
  for (const e of D) { if (e[k] == null) continue; const key = ymd(mondayOf(parseAt(e.at))); (m.get(key) || m.set(key, { t: +mondayOf(parseAt(e.at)) + 3.5 * 864e5, v: [] }).get(key)).v.push(e[k]); }
  return [...m.values()].map(o => ({ t: o.t, v: avg(o.v) }));
}
function drawGraph(el, D, k, col, goal, unit, st, end, H = 230) {
  const W = el.clientWidth || 340, L = 36, R = 10, T = 10, B = 24;
  const vals = D.map(e => e[k]).filter(v => v != null); if (goal) vals.push(goal);
  let lo = Math.floor(Math.min(...vals) - 0.3), hi = Math.ceil(Math.max(...vals) + 0.3); if (hi - lo < 2) hi = lo + 2;
  const step = hi - lo > 8 ? 2 : 1;
  const X = t => L + (t - st) / Math.max(1, end - st) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  let g = '';
  for (let v = lo; v <= hi; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/><text x="2" y="${Y(v) + 4}" class="gt">${v}</text>`;
  const span = (end - st) / 864e5, mx = [];
  for (let d = new Date(new Date(st).getFullYear(), new Date(st).getMonth() + 1, 1); +d <= end; d.setMonth(d.getMonth() + (span > 400 ? 2 : 1))) {
    const x = X(+d); g += `<line x1="${x}" x2="${x}" y1="${T}" y2="${H - B}" class="gl"/><text x="${x + 3}" y="${H - 7}" class="gt">${MONTHS[d.getMonth()]}</text>`; mx.push(x);
  }
  if (span <= 45) for (let d = mondayOf(new Date(st)); +d <= end; d.setDate(d.getDate() + 7)) { const x = X(+d); if (+d >= st && x < W - R - 8 && !mx.some(m => Math.abs(m - x) < 30)) g += `<text x="${x - 4}" y="${H - 7}" class="gt">${d.getDate()}</text>`; }
  if (goal) g += `<line x1="${L}" x2="${W - R}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="${col}" stroke-dasharray="6 5" opacity=".8"/><text x="${W - R - 4}" y="${Y(goal) - 5}" text-anchor="end" fill="${col}" class="gt">goal ${num(goal)} ${unit}</text>`;
  const pts = D.filter(e => e[k] != null);
  for (const e of pts) g += `<circle cx="${X(+parseAt(e.at))}" cy="${Y(e[k])}" r="3.4" fill="${col}" opacity=".45"/>`;
  const w = weekly(pts, k);
  if (w.length > 1) g += `<polyline points="${w.map(p => `${X(p.t)},${Y(p.v)}`).join(' ')}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
  const z = pts[pts.length - 1]; if (z) g += `<circle cx="${X(+parseAt(z.at))}" cy="${Y(z[k])}" r="6" fill="${col}" class="gz"/>`;
  g += `<g class="cur" hidden><line class="cl" y1="${T}" y2="${H - B}"/><circle class="cd" r="7" fill="${col}"/></g>`;
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg><div class="tip" hidden></div>`;
  el._g = { X, Y, pts, k, unit, L, W, R };
}
function drawProgress() {
  const all = live().filter(e => e.weight != null); if (all.length < 2 || !$('#gW')) return;
  const st = +rangeStart(all), D = all.filter(e => +parseAt(e.at) >= st), end = +parseAt(all[all.length - 1].at);
  const css = getComputedStyle(document.documentElement);
  // fit both graphs in the screen: measure everything else, share what is left
  $('#gW').innerHTML = $('#gC').innerHTML = '';
  const main = $('#main'), cs = getComputedStyle(main);
  const room = main.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - main.querySelector('.page').offsetHeight - 2;
  const H = Math.max(120, Math.min(260, Math.floor(room / 2)));
  drawGraph($('#gW'), D, 'weight', css.getPropertyValue('--blue').trim(), db.settings.goalWeight, 'kg', st, end, H);
  drawGraph($('#gC'), D, 'waist', css.getPropertyValue('--amber').trim(), db.settings.goalWaist, 'cm', st, end, H);
}
function readAt(clientX, el) {
  const g = el._g; if (!g || !g.pts.length) return;
  const x = clientX - el.getBoundingClientRect().left;
  let best = null, bd = 1e9; for (const e of g.pts) { const d = Math.abs(g.X(+parseAt(e.at)) - x); if (d < bd) { bd = d; best = e; } }
  for (const gr of document.querySelectorAll('.graph')) showAt(gr, best);
}
function showAt(el, e) {
  const g = el._g; if (!g) return; const cur = el.querySelector('.cur'), tip = el.querySelector('.tip');
  if (!e || e[g.k] == null) { cur.setAttribute('hidden', ''); tip.hidden = true; return; }
  const x = g.X(+parseAt(e.at)), y = g.Y(e[g.k]);
  cur.removeAttribute('hidden'); cur.querySelector('.cl').setAttribute('x1', x); cur.querySelector('.cl').setAttribute('x2', x);
  cur.querySelector('.cd').setAttribute('cx', x); cur.querySelector('.cd').setAttribute('cy', y);
  tip.innerHTML = `<b>${num(e[g.k])} ${g.unit}</b> ${fmtDay(parseAt(e.at))}${e.note ? ' · ' + esc(e.note) : ''}`; tip.hidden = false;
  const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(g.W - tw, x - tw / 2)) + 'px';
}
document.addEventListener('pointerdown', ev => { const el = ev.target.closest('.graph'); if (el) { readAt(ev.clientX, el); el.setPointerCapture?.(ev.pointerId); } });
document.addEventListener('pointermove', ev => { const el = ev.target.closest('.graph'); if (el && ev.buttons) readAt(ev.clientX, el); });
addEventListener('resize', () => { if (ui.page === 'progress') drawProgress(); });

/* ---------- History ---------- */
function renderHistory() {
  const l = live();
  if (!l.length) return `<div class="page"><div class="head"><h1>History</h1></div><div class="card empty">No entries yet.</div></div>`;
  const prev = {}; const rows = [];
  l.forEach((e, i) => { rows.push({ e, pw: i ? l[i - 1].weight : null, pc: i ? l[i - 1].waist : null }); });
  rows.reverse();
  let out = '', month = '';
  for (const { e, pw, pc } of rows) {
    const d = parseAt(e.at), m = `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
    if (m !== month) { if (month) out += '</div>'; out += `<div class="month">${m}</div><div class="list">`; month = m; }
    const note = [e.fasted ? 'Fasted, after toilet' : '', e.note].filter(Boolean).join(' · ');
    out += `<button class="hrow" data-act="edit" data-id="${e.id}">
      <div class="d">${fmtDay(d)}<br><span class="t">${fmtTime(d)}</span></div>
      <div class="v">${num(e.weight)} kg<span>${pw != null && e.weight != null ? diff(e.weight - pw, '', true) : '&nbsp;'}</span></div>
      <div class="v">${e.waist != null ? num(e.waist) + ' cm' : '–'}<span>${pc != null && e.waist != null ? diff(e.waist - pc, '', false) : '&nbsp;'}</span></div>
      ${note ? `<div class="n">${esc(note)}</div>` : ''}</button>`;
  }
  return `<div class="page"><div class="head"><h1>History</h1><span class="when">${l.length} entries</span></div>
    <div class="small">Tap an entry to change or delete it.</div>${out}</div></div>`;
}
function editEntry(id) {
  const e = db.entries.find(x => x.id === id); if (!e) return;
  modal(`<h2>Change entry</h2>
    <label>Date and time</label><input id="eAt" type="datetime-local" value="${e.at}">
    <div class="two"><div><label>Weight (kg)</label><input id="eW" inputmode="decimal" value="${num(e.weight)}"></div>
      <div><label>Waist (cm)</label><input id="eC" inputmode="decimal" value="${num(e.waist)}"></div></div>
    <label class="check"><input id="eF" type="checkbox" ${e.fasted ? 'checked' : ''}> Fasted, after toilet</label>
    <label>Note</label><input id="eN" type="text" value="${esc(e.note)}">
    <div class="actions"><button class="btn danger left" data-act="del" data-id="${id}">Delete</button>
      <button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" data-act="editOk" data-id="${id}">Save</button></div>`);
}

/* ---------- More ---------- */
function renderMore() {
  const s = db.settings, t = s.theme || 'dark';
  const f = (id, label, v, unit) => `<div class="field"><span>${label}</span><span><input id="${id}" data-set="${id}" inputmode="decimal" value="${v ?? ''}" placeholder="–"> ${unit}</span></div>`;
  return `<div class="page"><div class="head"><h1>More</h1></div>
    <div class="sec">Appearance</div>
    <div class="seg">${[['dark', 'Dark'], ['light', 'Light'], ['match', 'Match phone']].map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-act="theme" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="sec">Your details</div>
    <div class="list">${f('height', 'Height', s.height, 'cm')}${f('goalWeight', 'Goal weight', s.goalWeight, 'kg')}${f('goalWaist', 'Goal waist', s.goalWaist, 'cm')}</div>
    <div class="small">Used for BMI, waist ÷ height and the goal on the Weigh in page. Kept on this device only.</div>
    <div class="sec">Your data</div>
    <button class="btn wide" data-act="backup"><span>Back up now</span><span class="small">${db.lastBackup ? 'last ' + fmtWhen(localStamp(new Date(db.lastBackup))) : 'never'}</span></button>
    <button class="btn wide" data-act="restore"><span>Load your data file or restore a backup</span><span class="small">.json</span></button>
    <button class="btn wide" data-act="xlsx"><span>Export to Excel</span><span class="small">.xlsx</span></button>
    <button class="btn wide health" data-act="health"><span>Health export${db.healthExported ? '' : ' <span class="newtag">● new</span>'}</span><span class="small">.md + .csv</span></button>
    <div class="small">Health export saves a summary and a CSV to OneDrive, ready to upload to your Claude health chat. Backups go to OneDrive through the share sheet. Loading a file adds and updates entries; it never deletes any.</div>
    <div class="ver">My Weigh In version ${VERSION}</div>
  </div>`;
}

/* ================= files ================= */
async function saveFile(name, blob) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  if (window.showSaveFilePicker) {
    try { const h = await showSaveFilePicker({ suggestedName: name }); const w = await h.createWritable(); await w.write(blob); await w.close(); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
async function backup() {
  const obj = { app: 'weigh-in', kind: 'backup', format: 1, exported: nowISO(), version: VERSION, settings: db.settings, entries: db.entries };
  const ok = await saveFile(`weigh-in-backup-${localStamp().slice(0, 10)}.json`, new Blob([JSON.stringify(obj)], { type: 'application/json' }));
  if (ok) { db.lastBackup = nowISO(); save(); render(); toast('Backup made. Keep it in your OneDrive folder.'); }
}
function mergeIn(data) {
  if (!data || data.app !== 'weigh-in') throw new Error('This is not a My Weigh In file. Choose weigh-in-data.json or a weigh-in-backup file.');
  let n = 0;
  for (const e of data.entries || []) {
    const i = db.entries.findIndex(x => x.id === e.id);
    if (i < 0) { db.entries.push(e); n++; } else if ((e.updated || '') > (db.entries[i].updated || '')) { db.entries[i] = e; n++; }
  }
  const s = data.settings;
  if (s && ((s.updated || '') > (db.settings.updated || '') || db.settings.height == null)) {
    for (const k of ['height', 'goalWeight', 'goalWaist']) if (s[k] != null) db.settings[k] = s[k];
    db.settings.updated = s.updated || nowISO();
  }
  return n;
}
function pickRestore() {
  document.querySelectorAll('input.restore-pick').forEach(x => x.remove());
  const inp = document.createElement('input'); inp.type = 'file'; inp.className = 'restore-pick'; inp.hidden = true;
  document.body.appendChild(inp);
  inp.addEventListener('change', () => {
    const f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const text = String(r.result || '').replace(/^﻿/, '').trim();
        if (!text) throw new Error('The file is empty. If it is in OneDrive, it may not have finished downloading yet.');
        let data; try { data = JSON.parse(text); } catch (e) { throw new Error(`"${f.name}" is not a My Weigh In file. Choose a file that ends in .json.`); }
        const n = mergeIn(data); save(); render();
        modal(`<h2>Loaded</h2><p>${n} entries added or updated${data.settings ? ', plus your height and goals' : ''}. Nothing was deleted.</p><div class="actions"><button class="btn primary" data-act="closeModal">OK</button></div>`);
      } catch (e) { modal(`<h2>Could not load that file</h2><p>${esc(e.message)}</p><div class="actions"><button class="btn" data-act="closeModal">OK</button></div>`); }
    };
    r.onerror = () => modal(`<h2>Could not read the file</h2><p>If it is in OneDrive, make sure it has finished downloading, then try again.</p><div class="actions"><button class="btn" data-act="closeModal">OK</button></div>`);
    r.readAsText(f);
  });
  inp.click();
}

async function saveFiles(list) {
  const files = list.map(([name, blob]) => new File([blob], name, { type: blob.type }));
  if (navigator.canShare && navigator.canShare({ files }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  if (window.showDirectoryPicker) {
    try { const d = await showDirectoryPicker({ mode: 'readwrite' }); for (const f of files) { const h = await d.getFileHandle(f.name, { create: true }); const w = await h.createWritable(); await w.write(f); await w.close(); } return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); await new Promise(r => setTimeout(r, 400)); }
  return true;
}

/* ================= Health export (for the Claude health project) ================= */
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const f1 = v => v == null ? '–' : (Math.round(v * 10) / 10).toFixed(1);
const f2 = v => v == null ? '–' : v.toFixed(2);
const sgn = (v, d = 1) => { if (v == null) return '–'; const a = Math.abs(v).toFixed(d); return (v < 0 && +a > 0 ? '−' : '+') + a; };
const f3 = v => v == null ? '–' : v.toFixed(3);
function whBand(r) { return r == null ? '' : r >= 0.6 ? 'high (0.6+)' : r >= 0.5 ? 'increased (0.5–0.59)' : 'healthy (under 0.5)'; }
function bmiOf(w) { const h = db.settings.height; return h && w ? w / ((h / 100) ** 2) : null; }
function whOf(c) { const h = db.settings.height; return h && c ? c / h : null; }
function slopePerMonth(pts) { // least squares, x in days
  if (pts.length < 3) return null;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), mx = avg(xs), my = avg(ys);
  let n = 0, d = 0; for (let i = 0; i < xs.length; i++) { n += (xs[i] - mx) * (ys[i] - my); d += (xs[i] - mx) ** 2; }
  return d ? n / d * 30.44 : null;
}
function atOrBefore(l, date) { const t = ymd(date); let r = null; for (const e of l) { if (e.at.slice(0, 10) <= t) r = e; else break; } return r; }
function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function healthData() {
  const l = live().filter(e => e.weight != null);
  const S = db.settings, last = l[l.length - 1], first = l[0], now = new Date();
  const src = e => e.imported ? 'Excel' : 'app';
  const L = [];
  L.push('# My Weigh In: body weight and waist summary', '');
  L.push(`Exported ${fmtDay(now)} ${now.getFullYear()}, ${fmtTime(now)} from the My Weigh In phone app. ${l.length} entries, ${fmtDay(parseAt(first.at))} ${parseAt(first.at).getFullYear()} to ${fmtDay(parseAt(last.at))} ${parseAt(last.at).getFullYear()} (${l.filter(e => e.imported).length} brought in from the old Excel log, ${l.filter(e => !e.imported).length} entered in the app).`, '');
  L.push('## How to read this', '');
  L.push('- **Goal:** put on body weight and muscle while the waist holds steady or comes down towards the goal waist. Weight rising with a steady waist suggests lean gain; weight and waist rising together suggests some fat gain.');
  L.push(`- **Height:** ${S.height ?? 'not set'} cm. **Goal weight:** ${S.goalWeight ?? 'not set'} kg. **Goal waist:** ${S.goalWaist ?? 'not set'} cm.`);
  L.push('- **Measuring routine:** first thing in the morning on the same scale and tape. Entries marked *fasted* mean: no food since about 8 pm the night before, and measured after the toilet (urine only, not a bowel movement). Excel entries from mid-August onwards have no note, so whether the routine was followed is not recorded for them.');
  L.push('- **Precision:** weight to 0.1 kg (occasionally 0.05 kg); waist to 0.1 to 0.5 cm depending on entry. Day-to-day changes under about 0.5 kg or 1 cm are normal noise from water, food and measuring; weekly and monthly averages are more reliable.');
  L.push('- **Waist ÷ height:** waist divided by height. Under 0.5 healthy, 0.5 to 0.59 increased risk, 0.6 and over high risk. **BMI** is shown for completeness but cannot tell muscle from fat.');
  const gaps = l.slice(1).map((e, i) => [(parseAt(e.at) - parseAt(l[i].at)) / 864e5, l[i], e]).sort((a, b) => b[0] - a[0]);
  L.push(`- **Gaps:** entries are not daily (on average one every ${f1((parseAt(last.at) - parseAt(first.at)) / 864e5 / Math.max(1, l.length - 1))} days).${gaps.length && gaps[0][0] > 21 ? ` Longest gap: ${Math.round(gaps[0][0])} days, ${fmtDay(parseAt(gaps[0][1].at))} to ${fmtDay(parseAt(gaps[0][2].at))} ${parseAt(gaps[0][2].at).getFullYear()}.` : ''}`, '');
  // headline
  L.push('## Headline', '');
  L.push('| | Date | Weight (kg) | Waist (cm) | Waist ÷ height | BMI |', '|---|---|---|---|---|---|');
  L.push(`| Latest | ${fmtDay(parseAt(last.at))} ${parseAt(last.at).getFullYear()} | ${num(last.weight)} | ${num(last.waist)} | ${f2(whOf(last.waist))} ${whBand(whOf(last.waist))} | ${f1(bmiOf(last.weight))} |`);
  const lastD = parseAt(last.at);
  for (const [label, back] of [['4 weeks earlier', 'w4'], ['3 months earlier', 'm3'], ['First entry', null]]) {
    let target = null;
    if (back === 'w4') { target = new Date(lastD.getFullYear(), lastD.getMonth(), lastD.getDate() - 28); }
    if (back === 'm3') { target = new Date(lastD.getFullYear(), lastD.getMonth() - 3, 1); target.setDate(Math.min(lastD.getDate(), new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate())); }
    const e = back == null ? first : atOrBefore(l, target);
    if (!e || e === last) continue;
    L.push(`| ${label} | ${fmtDay(parseAt(e.at))} ${parseAt(e.at).getFullYear()} | ${num(e.weight)} (since: ${sgn(r2(last.weight - e.weight))}) | ${num(e.waist)} (since: ${sgn(r2(last.waist - e.waist))}) | ${f2(whOf(e.waist))} | ${f1(bmiOf(e.weight))} |`);
  }
  L.push('', 'Changes are latest value minus the earlier value.');
  if (S.goalWeight) L.push('', `Goal weight ${S.goalWeight} kg: ${last.weight >= S.goalWeight ? 'reached' : num(r2(S.goalWeight - last.weight)) + ' kg to gain'}.${S.goalWaist ? ` Goal waist ${S.goalWaist} cm: ${last.waist <= S.goalWaist ? 'reached' : num(r2(last.waist - S.goalWaist)) + ' cm above goal'}.` : ''}`);
  // trend
  const since = new Date(lastD.getTime() - 91 * 864e5), t3 = l.filter(e => parseAt(e.at) >= since);
  const sw = slopePerMonth(t3.map(e => [parseAt(e.at) / 864e5, e.weight])), sc = slopePerMonth(t3.filter(e => e.waist != null).map(e => [parseAt(e.at) / 864e5, e.waist]));
  L.push('', `**Trend over the last 3 months** (straight-line fit through ${t3.length} entries): weight ${sw == null ? '–' : sgn(sw, 2) + ' kg per month'}, waist ${sc == null ? '–' : sgn(sc, 2) + ' cm per month'}.`);
  const v = verdict(sw, sc);
  L.push(`**Plain reading:** ${v}`, '', 'Rule used: weight counts as rising at +0.2 kg per month or more and falling at −0.2 kg per month or less (steady in between); the waist counts as steady between −0.25 and +0.25 cm per month.', '');
  // weekly
  L.push('## Week by week (last 12 weeks, Monday to Sunday, newest first)', '');
  L.push('| Week starting | Entries | Avg weight (kg) | Weight range | Avg waist (cm) | Waist ÷ height |', '|---|---|---|---|---|---|');
  const thisMon = mondayOf(now);
  for (let i = 0; i < 12; i++) {
    const a = new Date(thisMon); a.setDate(a.getDate() - 7 * i); const b = new Date(a); b.setDate(b.getDate() + 7);
    const es = l.filter(e => { const d = parseAt(e.at); return d >= a && d < b; }), sofar = now >= a && now < b ? ' (so far)' : '';
    const ws = es.map(e => e.weight), cs = es.map(e => e.waist).filter(x => x != null);
    L.push(`| ${fmtDay(a)}${sofar} | ${es.length} | ${f1(avg(ws))} | ${es.length ? num(Math.min(...ws)) + '–' + num(Math.max(...ws)) : '–'} | ${f1(avg(cs))} | ${f3(whOf(avg(cs)))} |`);
  }
  // monthly
  L.push('', '## Month by month (oldest first)', '');
  L.push('| Month | Entries | Source | Avg weight (kg) | Change vs previous month with data | Avg waist (cm) | Change vs previous month with data | Waist ÷ height | BMI |', '|---|---|---|---|---|---|---|---|---|');
  const months = {}; for (const e of l) (months[e.at.slice(0, 7)] ||= []).push(e);
  let pw = null, pc = null;
  const nowM = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  for (let y = +first.at.slice(0, 4), mo = +first.at.slice(5, 7); `${y}-${pad(mo)}` <= last.at.slice(0, 7); mo === 12 ? (y++, mo = 1) : mo++) {
    const m = `${y}-${pad(mo)}`, es = months[m] || [], label = `${MONTHS_LONG[mo - 1]} ${y}${m === nowM ? ' (so far)' : ''}`;
    if (!es.length) { L.push(`| ${label} | 0 | – | – | – | – | – | – | – |`); continue; }
    const aw = avg(es.map(e => e.weight)), ac = avg(es.map(e => e.waist).filter(x => x != null));
    const srcs = [...new Set(es.map(src))].join(' + ');
    L.push(`| ${label} | ${es.length} | ${srcs} | ${f1(aw)} | ${pw == null ? '' : sgn(aw - pw)} | ${f1(ac)} | ${pc == null ? '' : sgn(ac - pc)} | ${f3(whOf(ac))} | ${f1(bmiOf(aw))} |`);
    pw = aw; pc = ac;
  }
  // notes
  const notes = l.filter(e => e.note);
  L.push('', '## Notes on unusual days', '');
  if (!notes.length) L.push('None.');
  for (const e of notes) L.push(`- ${fmtDay(parseAt(e.at))} ${parseAt(e.at).getFullYear()}: ${num(e.weight)} kg, ${num(e.waist)} cm. ${e.note}`);
  // full log
  L.push('', '## Full log (newest first)', '');
  L.push('| Date | Time | Weight (kg) | Waist (cm) | Waist ÷ height | BMI | Fasted | Source | Note |', '|---|---|---|---|---|---|---|---|---|');
  for (const e of [...l].reverse()) { const d = parseAt(e.at); L.push(`| ${ymd(d)} | ${fmtTime(d)} | ${num(e.weight)} | ${num(e.waist)} | ${f3(whOf(e.waist))} | ${f1(bmiOf(e.weight))} | ${e.fasted ? 'yes' : e.imported ? 'not recorded' : 'no'} | ${src(e)} | ${(e.note || '').replace(/\|/g, '/')} |`); }
  L.push('', 'The matching CSV file has the same entries, one row each, for analysis.');
  const q = v => /[",\r\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '');
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const C = ['date,time,timezone,weight_kg,waist_cm,height_cm,waist_to_height,bmi,fasted,source,note'];
  for (const e of l) { const d = parseAt(e.at); C.push([ymd(d), `${pad(d.getHours())}:${pad(d.getMinutes())}`, tz, num(e.weight), e.waist == null ? '' : num(e.waist), S.height ?? '', whOf(e.waist)?.toFixed(3) ?? '', bmiOf(e.weight)?.toFixed(1) ?? '', e.fasted ? 'yes' : e.imported ? 'not_recorded' : 'no', src(e), e.note || ''].map(q).join(',')); }
  return { md: L.join('\n') + '\n', csv: '\uFEFF' + C.join('\r\n') + '\r\n' };
}
async function healthExport() {
  if (!live().length) { toast('No entries to export yet.'); return; }
  const { md, csv } = healthData(), day = localStamp().slice(0, 10);
  const ok = await saveFiles([[`weigh-in-health-summary-${day}.md`, new Blob([md], { type: 'text/markdown' })], [`weigh-in-health-${day}.csv`, new Blob([csv], { type: 'text/csv' })]]);
  if (ok) { db.healthExported = nowISO(); save(); render(); toast('Health export saved. Upload both files to your Claude health chat.'); }
}

/* Excel export (.xlsx written here, no outside libraries) */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(files) {
  const enc = new TextEncoder(); const parts = []; const central = []; let off = 0;
  for (const [name, text] of files) {
    const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(h.buffer), nb, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const cs = central.reduce((a, b) => a + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function xlsx(rows) {
  const x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = n => String.fromCharCode(65 + n);
  const sheet = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
    if (v == null || v === '') return ''; const ref = col(ci) + (ri + 1); const st = ri === 0 ? ' s="1"' : '';
    return typeof v === 'number' ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([
    ['[Content_Types].xml', X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', X + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Weigh In" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', X + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ['xl/worksheets/sheet1.xml', X + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="12" customWidth="1"/><col min="2" max="8" width="13" customWidth="1"/><col min="9" max="9" width="60" customWidth="1"/></cols><sheetData>${sheet}</sheetData></worksheet>`]
  ]);
}
function exportXlsx() {
  const h = db.settings.height;
  const rows = [['Date', 'Time', 'Weight (kg)', 'Change (kg)', 'Waist (cm)', 'Change (cm)', 'BMI', 'Waist ÷ height', 'Notes']];
  const l = live();
  l.forEach((e, i) => {
    const p = l[i - 1], d = parseAt(e.at);
    rows.push([e.at.slice(0, 10), fmtTime(d), e.weight, p && e.weight != null ? r2(e.weight - p.weight) : '', e.waist ?? '', p && e.waist != null && p.waist != null ? r2(e.waist - p.waist) : '',
      h && e.weight ? +(e.weight / ((h / 100) ** 2)).toFixed(1) : '', h && e.waist ? +(e.waist / h).toFixed(3) : '',
      [e.fasted ? FASTED_LONG : '', e.note].filter(Boolean).join('. ')]);
  });
  saveFile(`weigh-in-${localStamp().slice(0, 10)}.xlsx`, xlsx(rows));
}

/* ================= modal, toast ================= */
function modal(html) { $('#toast').hidden = true; const m = $('#modal'); m.innerHTML = `<div class="modal">${html}</div>`; m.hidden = false; }
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }
$('#modal').addEventListener('click', ev => { if (ev.target.id === 'modal') closeModal(); });
let toastT = null, toastUndo = null;
function toast(html, undo) {
  const t = $('#toast'); toastUndo = undo || null;
  t.innerHTML = `<span>${html}</span>${undo ? '<button data-act="undo">Undo</button>' : ''}`; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; toastUndo = null; }, undo ? 7000 : 3500);
}

/* ================= actions ================= */
const acts = {
  fasted() { ui.fasted = !ui.fasted; keepNote(); render(); },
  noteToggle() { keepNote(); ui.showNote = !ui.showNote; render(); if (ui.showNote) $('#noteIn').focus(); },
  save() { saveEntry(); },
  type(b) { keepNote(); typeValue(b.dataset.k); },
  typeOk(b) { const v = readNum($('#typeIn').value); if (v == null) return; ui.val[b.dataset.k] = v; closeModal(); render(); },
  sameAsLast(b) { const k = b.dataset.k; ui.val[k] = lastOf(k)[k]; closeModal(); render(); },
  closeModal() { closeModal(); },
  undo() { const u = toastUndo; $('#toast').hidden = true; toastUndo = null; u && u(); },
  edit(b) { editEntry(b.dataset.id); },
  editOk(b) {
    const e = db.entries.find(x => x.id === b.dataset.id); const w = readNum($('#eW').value), c = readNum($('#eC').value), at = $('#eAt').value;
    if (w == null || !at) { toast('Fill in the date and the weight.'); return; }
    Object.assign(e, { at: at.slice(0, 16), weight: w, waist: c, fasted: $('#eF').checked, note: $('#eN').value.trim(), updated: nowISO() });
    save(); closeModal(); render(); toast('Entry changed.');
  },
  del(b) {
    const e = db.entries.find(x => x.id === b.dataset.id); e.deleted = true; e.updated = nowISO(); save(); closeModal(); render();
    toast(`Deleted ${fmtDay(parseAt(e.at))}.`, () => { e.deleted = false; e.updated = nowISO(); save(); render(); });
  },
  theme(b) { db.settings.theme = b.dataset.v; save(); applyTheme(); render(); },
  backup() { backup(); },
  restore() { pickRestore(); },
  xlsx() { exportXlsx(); },
  health() { healthExport(); },
  range(b) { ui.range = +b.dataset.v; render(); },
  dismissInstall() { $('#installNote').hidden = true; sessionStorage.setItem('wi-noinstall', '1'); }
};
function keepNote() { const n = $('#noteIn'); if (n) ui.note = n.value.trim(); }
document.addEventListener('click', ev => {
  const nav = ev.target.closest('[data-nav]'); if (nav) { keepNote(); go(nav.dataset.nav); return; }
  const b = ev.target.closest('[data-act]'); if (b && acts[b.dataset.act]) acts[b.dataset.act](b);
});
document.addEventListener('change', ev => {
  const k = ev.target.dataset && ev.target.dataset.set; if (!k) return;
  db.settings[k] = readNum(ev.target.value); db.settings.updated = nowISO(); save(); toast('Saved.');
});
setInterval(() => { if (ui.page === 'weigh' && !$('#modal').innerHTML && document.activeElement?.id !== 'noteIn') { keepNote(); render(); } }, 60000);

/* ================= starter screen (1.4.0) ================= */
/* Shows at least 2.4 s from launch (about 2.1 s of hold), then fades in 0.3 s. A tap skips it. */
function hideSplash() {
  const s = $('#splash'); if (!s || s.dataset.going) return;
  s.dataset.going = '1';
  const go = () => { s.classList.add('out'); setTimeout(() => { s.remove(); const c = $('#splashCss'); if (c) c.remove(); }, 320); };
  s.addEventListener('click', go, { once: true });
  setTimeout(go, Math.max(0, 2100 - performance.now()));
}

/* ================= start ================= */
applyTheme(); render();
hideSplash();
(() => {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (!standalone && !sessionStorage.getItem('wi-noinstall') && matchMedia('(pointer: coarse)').matches) {
    const n = $('#installNote');
    n.innerHTML = `<span>Open My Weigh In from its Home Screen icon so your entries are kept safely.</span><button data-act="dismissInstall">OK</button>`;
    n.hidden = false;
  }
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
