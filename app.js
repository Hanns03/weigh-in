/* Weigh In: weight and waist log. Data stays on this device (localStorage). */
'use strict';
const VERSION = '1.0.0';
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
  return `<div class="mini"><div>BMI<b>${bmi}</b><i>${cat}</i></div><div>Waist : height<b>${wh}</b><i>${wh !== '–' ? (wh < 0.5 ? 'under 0.5' : '0.5 or more') : ''}</i></div><div>Goal weight<b>${goal}</b><i>${gi}</i></div></div>`;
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
function renderProgress() {
  const l = live(); const f = l[0], z = l[l.length - 1];
  return `<div class="page"><div class="head"><h1>Progress</h1></div>
    <div class="card empty">The graph of weight and waist over time comes next. Options will be shown as pictures first.</div>
    ${f && z && f !== z ? `<div class="card"><div class="cap">Since ${fmtDay(parseAt(f.at))} ${parseAt(f.at).getFullYear()}</div>
      <p style="margin:10px 0 0">Weight ${num(f.weight)} → <b>${num(z.weight)} kg</b> (${diff(z.weight - f.weight, 'kg', true)})<br>
      Waist ${num(f.waist)} → <b>${num(z.waist)} cm</b> (${diff(z.waist - f.waist, 'cm', false)})<br>
      <span class="small">${l.length} entries</span></p></div>` : ''}
  </div>`;
}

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
    <div class="small">Used for BMI, waist : height and the goal on the Weigh in page. Kept on this device only.</div>
    <div class="sec">Your data</div>
    <button class="btn wide" data-act="backup"><span>Back up now</span><span class="small">${db.lastBackup ? 'last ' + fmtWhen(localStamp(new Date(db.lastBackup))) : 'never'}</span></button>
    <button class="btn wide" data-act="restore"><span>Load your data file or restore a backup</span><span class="small">.json</span></button>
    <button class="btn wide" data-act="xlsx"><span>Export to Excel</span><span class="small">.xlsx</span></button>
    <div class="small">Backups go to OneDrive through the share sheet. Loading a file adds and updates entries; it never deletes any.</div>
    <div class="ver">Weigh In version ${VERSION}</div>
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
  if (!data || data.app !== 'weigh-in') throw new Error('This is not a Weigh In file. Choose weigh-in-data.json or a weigh-in-backup file.');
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
        let data; try { data = JSON.parse(text); } catch (e) { throw new Error(`"${f.name}" is not a Weigh In file. Choose a file that ends in .json.`); }
        const n = mergeIn(data); save(); render();
        modal(`<h2>Loaded</h2><p>${n} entries added or updated${data.settings ? ', plus your height and goals' : ''}. Nothing was deleted.</p><div class="actions"><button class="btn primary" data-act="closeModal">OK</button></div>`);
      } catch (e) { modal(`<h2>Could not load that file</h2><p>${esc(e.message)}</p><div class="actions"><button class="btn" data-act="closeModal">OK</button></div>`); }
    };
    r.onerror = () => modal(`<h2>Could not read the file</h2><p>If it is in OneDrive, make sure it has finished downloading, then try again.</p><div class="actions"><button class="btn" data-act="closeModal">OK</button></div>`);
    r.readAsText(f);
  });
  inp.click();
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
  const rows = [['Date', 'Time', 'Weight (kg)', 'Change (kg)', 'Waist (cm)', 'Change (cm)', 'BMI', 'Waist : height', 'Notes']];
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

/* ================= start ================= */
applyTheme(); render();
$('#loading').remove();
(() => {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (!standalone && !sessionStorage.getItem('wi-noinstall') && matchMedia('(pointer: coarse)').matches) {
    const n = $('#installNote');
    n.innerHTML = `<span>Open Weigh In from its Home Screen icon so your entries are kept safely.</span><button data-act="dismissInstall">OK</button>`;
    n.hidden = false;
  }
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
