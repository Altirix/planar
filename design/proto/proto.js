// The clickable design. Every board starts it in its own state. Nothing here talks to a printer: the numbers are made up.
(() => {
const D = window.PROTO_DATA, IC = D.icons, FIL = D.fil;
const ic = n => `<svg class="ic" viewBox="0 0 20 20" aria-hidden="true">${IC[n]}</svg>`;
const btn = (t, k = '', a = '') => `<button class="btn ${k}" ${a}>${t}</button>`;
const ib = (i, t, k = '', a = '') => btn(ic(i) + t, k, a);
const sq = (i, t, k = '', a = '') => `<button class="btn sq ${k}" aria-label="${t}" title="${t}" ${a}>${ic(i)}</button>`;
const dots = s => `<span class="dots">${s.map(c => `<i style="--c:${FIL[c]}"></i>`).join('')}</span>`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const parse = h => { const t = document.createElement('template'); t.innerHTML = h; return t.content; };
const clock = () => new Date().toTimeString().slice(0, 8);
const COLS = 12, ROWS = 12;

// Each panel lists the only sizes it comes in, as columns by rows. Narrow windows use 4, 8 and 12 columns, wide ones 3, 6, 9 and 12.
const PANELS = {
  stage:   { name: 'Camera and print', icon: 'nozzle', sizes: [[6, 6], [6, 8], [9, 6], [9, 7], [9, 8], [12, 7], [12, 8]] },
  heat:    { name: 'Heat', icon: 'heat', sizes: [[3, 4], [6, 4], [9, 4], [12, 4]] },
  macros:  { name: 'Macros', icon: 'macro', sizes: [[3, 3], [3, 4], [3, 6], [6, 3], [6, 4], [3, 8], [6, 6], [12, 3]] },
  z:       { name: 'Nozzle height', icon: 'layers', sizes: [[3, 2], [3, 3], [6, 2]] },
  fans:    { name: 'Fans and light', icon: 'fan', sizes: [[3, 2], [3, 3], [6, 2]] },
  console: { name: 'Console', icon: 'term', sizes: [[3, 3], [3, 4], [3, 5], [6, 3], [3, 6], [6, 4], [9, 3], [6, 6]] },
  move:    { name: 'Move', icon: 'move', sizes: [[3, 5], [3, 6], [6, 5]] },
  mesh:    { name: 'Bed mesh', icon: 'mesh', sizes: [[3, 4], [3, 5], [6, 6]] },
  queue:   { name: 'Queue', icon: 'folder', sizes: [[3, 3], [3, 4], [6, 3], [6, 4]] },
  unit:    { name: 'Lanes', icon: 'lanes', sizes: [[3, 4], [6, 4], [9, 4], [12, 4], [3, 6], [6, 6]] },
  feed:    { name: 'Filament', icon: 'spool', sizes: [[3, 2], [6, 2]] },
};
const wide = [['stage', 1, 1, 9, 8], ['heat', 1, 9, 9, 4], ['macros', 10, 1, 3, 3], ['z', 10, 4, 3, 2], ['fans', 10, 6, 3, 2], ['console', 10, 8, 3, 5]];
const free = [['stage', 1, 1, 9, 8], ['heat', 1, 9, 9, 4], ['move', 10, 1, 3, 5], ['feed', 10, 6, 3, 2], ['fans', 10, 8, 3, 2], ['console', 10, 10, 3, 3]];
// A printer with a filament unit starts with its lanes on the page
const lanes = { wide: [['stage', 1, 1, 9, 8], ['unit', 1, 9, 6, 4], ['heat', 7, 9, 3, 4], ['macros', 10, 1, 3, 3], ['z', 10, 4, 3, 2], ['fans', 10, 6, 3, 2], ['console', 10, 8, 3, 5]], narrow: [['stage', 1, 1, 8, 8], ['unit', 1, 9, 8, 4], ['macros', 9, 1, 4, 3], ['z', 9, 4, 4, 2], ['heat', 9, 6, 4, 4], ['fans', 9, 10, 4, 3]] };
const thin = l => l.map(([i, x, y, w, h]) => [i, x > 1 ? 9 : 1, y, w > 3 ? 8 : 4, h]);
const obj = l => l.map(([id, x, y, w, h]) => ({ id, x, y, w, h }));
const start = (p, unit) => { if (unit) return { wide: obj(lanes.wide), narrow: obj(lanes.narrow), phone: ['unit', 'heat', 'macros', 'z', 'fans', 'console'] }; const l = p === 2 ? free : wide; return { wide: obj(l), narrow: obj(thin(l)), phone: p === 2 ? ['move', 'heat', 'macros', 'fans', 'console'] : ['heat', 'macros', 'z', 'fans', 'console'] }; };
const sizesOf = (id, cls) => {
  if (cls === 'wide') return PANELS[id].sizes;
  const seen = new Set();
  return PANELS[id].sizes.map(([w, h]) => [w > 9 ? 12 : w > 3 ? 8 : 4, h]).filter(s => !seen.has(s + '') && seen.add(s + ''));
};
const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = r => r.x >= 1 && r.y >= 1 && r.x + r.w - 1 <= COLS && r.y + r.h - 1 <= ROWS;
// Put one panel where it is asked for. The others stay if they can, else they move, else they shrink. No room for one of them: null.
function place(list, me, cls) {
  if (!inside(me)) return null;
  const done = [me];
  for (const o of list.filter(i => i.id !== me.id).sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (!done.some(d => hits(d, o))) { done.push(o); continue; }
    const area = o.w * o.h, tries = [[o.w, o.h], ...sizesOf(o.id, cls).filter(s => s[0] * s[1] < area).sort((a, b) => b[0] * b[1] - a[0] * a[1])];
    let best = null;
    for (const [w, h] of tries) {
      for (let y = 1; y <= ROWS - h + 1; y++) for (let x = 1; x <= COLS - w + 1; x++) {
        const r = { id: o.id, x, y, w, h }, far = Math.abs(x - o.x) + Math.abs(y - o.y);
        if (!done.some(d => hits(d, r)) && !list.some(k => k.id !== o.id && k.id !== me.id && !done.some(d => d.id === k.id) && hits(k, r) && !hits(k, me)) && (!best || far < best.far)) best = { r, far };
      }
      if (best) break;
    }
    if (!best) return null;
    done.push(best.r);
  }
  return done;
}
function add(list, id, cls) {
  const s = [...sizesOf(id, cls)].sort((a, b) => a[0] * a[1] - b[0] * b[1]);
  for (const easy of [true, false]) for (const [w, h] of s) for (let x = COLS - w + 1; x >= 1; x--) for (let y = 1; y <= ROWS - h + 1; y++) {
    const me = { id, x, y, w, h };
    if (easy ? inside(me) && !list.some(o => hits(o, me)) : true) { const r = place(list, me, cls); if (r) return r; }
  }
  return null;
}

const MATS = ['PLA', 'PETG', 'ABS', 'ASA'];
const meshes = () => [
  { name: 'ABS 100°', mats: ['ABS', 'ASA'], temp: 100, date: '24 Dec', k: 1, git: true },
  { name: 'PLA smooth sheet', mats: ['PLA'], temp: 60, date: '18 Dec', k: .74, git: true },
  { name: 'PETG textured', mats: ['PETG'], temp: 80, date: '18 Dec', k: .86, git: true },
  { name: 'Cold bed', mats: [], temp: 0, date: '2 Dec', k: .6, git: true }];
const MF = (m, x, y) => m.k * (.055 * Math.sin(x * 4.2 + .4 / m.k) * Math.cos(y * 3.1) + .05 * (x - .5) - .028 * (y - .4) + .02 * Math.sin(y * 7 * m.k));
const mixc = v => { const a = [0x4a, 0x4d, 0x44], b = v > 0 ? [0xe7, 0x66, 0x24] : [0x33, 0x8c, 0xed], t = Math.min(1, Math.abs(v) / .085); return '#' + a.map((p, i) => Math.round(p + (b[i] - p) * t).toString(16).padStart(2, '0')).join(''); };
const spread = m => { let lo = 9, hi = -9; for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) { const v = MF(m, x / 6, 1 - y / 6); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi, (hi - lo).toFixed(3).slice(1)]; };
function flat(m) {
  let o = '';
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) { const v = MF(m, x / 6, 1 - y / 6); o += `<rect x="${x * 100 + 1.5}" y="${y * 100 + 1.5}" width="97" height="97" fill="${mixc(v)}"/><text x="${x * 100 + 50}" y="${y * 100 + 58}" text-anchor="middle" font-size="25" fill="${v <= .065 ? '#fff' : '#131411'}">${v < -.0049 ? '−' : ''}${Math.abs(v).toFixed(2).slice(1)}</text>`; }
  return `<svg viewBox="0 0 700 700" role="img" aria-label="${esc(m.name)}: the bed from above, 7 by 7 points">${o}</svg>`;
}
function relief(m) {
  const n = 18, P = (i, k) => `${(350 + (i - k) * 17.5).toFixed(1)},${(250 + (i + k) * 10 - MF(m, i / n, 1 - k / n) * 900).toFixed(1)}`; let o = '';
  for (let s = 0; s < 2 * n - 1; s++) for (let i = 0; i < n; i++) { const k = s - i; if (k >= 0 && k < n) o += `<polygon points="${P(i, k)} ${P(i + 1, k)} ${P(i + 1, k + 1)} ${P(i, k + 1)}" fill="${mixc(MF(m, (i + .5) / n, 1 - (k + .5) / n))}" stroke="#0b0c09"/>`; }
  return `<svg viewBox="0 100 700 600" role="img" aria-label="The same bed seen from the side">${o}</svg>`;
}
// ---- Tuning: curves as Shake&Tune computes them, drawn here from the numbers
const bump = (f, c, w, a) => a * Math.exp(-((f - c) ** 2) / (2 * w * w));
const psd = (pk, seed) => Array.from({ length: 201 }, (_, i) => { const f = i; return [f, Math.max(0, pk.reduce((t, [c, w, a]) => t + bump(f, c, w, a), .02 + .006 * Math.sin(f * 1.7 + seed) * Math.sin(f * .23 + seed) + (f < 12 ? -.02 : .015)))]; });
const SHAPE = { X: { pk: [[57, 5, 1], [71, 7, .3], [118, 9, .1]], old: [[52, 7, .82], [68, 9, .42], [118, 9, .14]], f: 57.4, z: .048, t: [['ZV', 56.2, 5.1, .041, 14800], ['MZV', 58.2, .6, .062, 9700], ['EI', 69.4, .2, .078, 7600], ['2HUMP', 85.8, 0, .098, 6000], ['3HUMP', 103, 0, .119, 4900]] }, Y: { pk: [[44, 5, 1], [92, 8, .16]], old: [[41, 6, .9], [60, 9, .3]], f: 44.1, z: .055, t: [['ZV', 43.6, 6.8, .066, 9200], ['MZV', 45, 1.1, .104, 5700], ['EI', 53.6, .4, .131, 4500], ['2HUMP', 66.4, 0, .164, 3600], ['3HUMP', 79.8, 0, .199, 2900]] } };
const TUNES = ['Bed', 'Shapers', 'Belts', 'Speeds', 'Heaters', 'Tools'];
const cut = (k, f0) => psd(k.pk, 1).map(([f, v]) => { const r = Math.min(1, Math.abs(f - f0) / 34); return [f, v * (r * r * .9 + .012)]; });
// One chart: lines, shaded ranges, marks, and a readout that follows the pointer
function chart(el, o) {
  const w = el.clientWidth, h = el.clientHeight; if (w < 40 || h < 40) return; const L = o.y ? 46 : 14, B = 24, T = 14, Rr = 12, [x0, x1] = o.x, [y0, y1] = o.r, X = v => L + (v - x0) / (x1 - x0) * (w - L - Rr), Y = v => h - B - (v - y0) / (y1 - y0) * (h - T - B); let g = '';
  for (const [a, b, c] of o.bands || []) g += `<rect x="${X(a)}" y="${T}" width="${X(b) - X(a)}" height="${h - T - B}" fill="${c}" opacity=".16"/>`;
  const step = [...o.xt].slice(), few = (w - L) / step.length < 44; step.forEach((v, i) => { g += `<path d="M${X(v)} ${T}V${h - B}" stroke="#2a2c26"/>`; if (!few || i % 2 === 0) g += `<text x="${X(v)}" y="${h - 7}" text-anchor="middle">${v}</text>`; });
  for (const v of o.yt || []) g += `<path d="M${L} ${Y(v)}H${w - Rr}" stroke="#2a2c26"/>` + (o.y ? `<text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>` : '');
  for (const s of o.lines) { const d = s.p.map(([a, b]) => `${X(a).toFixed(1)} ${Y(Math.max(y0, Math.min(y1, b))).toFixed(1)}`).join('L'); if (s.fill) g += `<path d="M${X(s.p[0][0])} ${Y(y0)}L${d}L${X(s.p[s.p.length - 1][0])} ${Y(y0)}Z" fill="${s.c}" opacity=".16"/>`; g += `<path d="M${d}" fill="none" stroke="${s.c}" stroke-width="2" ${s.dash ? 'stroke-dasharray="4 4"' : ''}/>`; }
  for (const [v, t, c, low] of o.marks || []) { const right = X(v) > w - 120; g += `<path d="M${X(v)} ${T}V${h - B}" stroke="${c || '#ecede7'}" stroke-dasharray="2 3"/><text class="hi" x="${X(v) + (right ? -6 : 6)}" y="${T + 12 + (low || 0) * 17}" ${right ? 'text-anchor="end"' : ''}>${t}</text>`; }
  el.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="${o.name}">${g}<g class="cross"></g></svg><div class="tip" hidden></div>`;
  const tip = el.querySelector('.tip'), cr = el.querySelector('.cross');
  el.onpointermove = e => { const r = el.getBoundingClientRect(), v = x0 + ((e.clientX - r.left) * w / r.width - L) / (w - L - Rr) * (x1 - x0); if (v < x0 || v > x1) return el.onpointerleave(); cr.innerHTML = `<path d="M${X(v)} ${T}V${h - B}" stroke="#ecede7" opacity=".5"/>`; tip.hidden = false; tip.innerHTML = `<b>${v.toFixed(o.dec ?? 0)} ${o.xu}</b>` + o.lines.map(s => { const n = s.p.reduce((a, b) => Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a); return `<span><i style="background:${s.c}"></i>${s.n}<em>${o.fmt ? o.fmt(n[1]) : n[1].toFixed(2)}</em></span>`; }).join(''); const tw = tip.offsetWidth; tip.style.left = Math.max(4, Math.min(w - tw - 4, X(v) > w / 2 ? X(v) - tw - 12 : X(v) + 12)) + 'px'; };
  el.onpointerleave = () => { tip.hidden = true; cr.innerHTML = ''; };
}
// Loudness over frequency while the test sweeps upward: one hue, brighter is stronger
function sweep(el, k) { const c = document.createElement('canvas'), W = 200, H = 60; c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const at = 5 + (H - 1 - y) / H * 128, near = Math.exp(-((x - at) ** 2) / 26) + .3 * Math.exp(-((x - at * 2) ** 2) / 40), v = Math.min(1, near * (.16 + k.pk.reduce((t, [c0, w, a]) => t + bump(x, c0, w * 1.3, a), 0)) + Math.random() * .05), i = 4 * (y * W + x); im.data[i] = 11 + 170 * v * v; im.data[i + 1] = 12 + 200 * v; im.data[i + 2] = 9 + 246 * Math.sqrt(v) * v + 60 * v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Vibration by frequency during the sweep'); el.replaceChildren(c); }

const CMDS = [['BED_MESH_CALIBRATE', 'Measure the bed'], ['BED_MESH_CLEAR', 'Forget the mesh'], ['BED_MESH_MAP', 'The points as JSON'], ['BED_MESH_OUTPUT', 'Print the points here'], ['BED_MESH_PROFILE', 'Load, save or remove one'], ['FIRMWARE_RESTART', 'Restart the boards'], ['G28', 'Home all axes'], ['GET_POSITION', 'Where the head is'], ['LOAD_FILAMENT', 'Heat the nozzle and feed'], ['M104', 'Nozzle temperature'], ['M106', 'Part fan'], ['M140', 'Bed temperature'], ['M84', 'Motors off'], ['PAUSE', 'Pause the print'], ['PID_CALIBRATE', 'Tune a heater'], ['QUAD_GANTRY_LEVEL', 'Level the gantry'], ['QUERY_ENDSTOPS', 'Read the switches'], ['RESUME', 'Go on printing'], ['SELECT_TOOL', 'Change the tool'], ['SET_PRESSURE_ADVANCE', 'Pressure advance'], ['SHAPER_CALIBRATE', 'Measure both axes'], ['UNLOAD_FILAMENT', 'Pull the filament out']];
const SCALE = { T0: [18, 260], T2: [120, 260], T3: [120, 260], Bed: [60, 115], Air: [38, 52] };

// ---- Filament units. Happy Hare and AFC both come down to this: units with lanes, a tool number for each lane, and how far the filament is
const LANES = [['PLA', 'red', 800], ['PLA', 'coral', 0], ['PETG', 'yellow', 280], ['PLA', 'blue', 120], ['ABS', 'blue', 620], ['ABS', 'white', 910], ['ASA', 'white', 340], ['', '', 0]];
function makeUnit(p, k) {
  const two = k === 'two', l = LANES.slice(0, two ? 8 : 4).map(([m, c, g], i) => ({ m, c, g: k && i === 1 ? 450 : g, back: i === 1 ? 0 : -1 }));
  return { lanes: l, per: 4, map: l.map((_, i) => i), at: p === 1 ? 0 : two ? 4 : k === 'swap' ? 2 : 1, pos: k === 'swap' ? 1.6 : k === 'jam' ? 2.4 : 4, busy: k === 'swap' ? 'Loading lane 3' : '', err: k === 'jam' ? 'jam' : k ? '' : 'out', swaps: [43, 118], wet: [22, 31], warm: [38, 29], dry: [two, false], off: false, tool: p === 1 ? 5 : 0 };
}
const ring = (n, c, left, on) => `<svg class="lring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="16" fill="none" stroke="#2e3029" stroke-width="8"/>${c && left ? `<circle cx="22" cy="22" r="16" fill="none" stroke="${FIL[c]}" stroke-width="8" stroke-dasharray="${left} 200" transform="rotate(-90 22 22)"/>` : ''}<text x="22" y="27" text-anchor="middle" font-size="14" font-weight="700" fill="${c ? '#ecede7' : '#8b8e82'}">${n}</text></svg>`;

function mount(root) {
  if (root.dataset.on) return; root.dataset.on = '1';
  const S = Object.assign({ p: 1, pg: 0, tab: 0, dlg: null, edit: false }, JSON.parse(root.dataset.s || '{}'));
  const state = {}; // what each printer is doing
  for (const p of [1, 2, 3]) state[p] = { lay: start(p, p === 3 || S.unit === 'tools'), unit: p === 3 || (p === 1 && S.unit === 'tools') ? makeUnit(p, S.unit) : null, meshes: meshes(), on: 0, sel: 0, z: -.02, speed: 100, fans: [60, 80, 40], log: [], group: 'Pinned', view: 'Bed', step: 10, pos: [60, 60, 20], paused: p === 3, halt: '', spools: {}, unsaved: 0, targets: {} };
  if (S.halt) state[1].halt = S.halt;
  if (S.view) state[1].view = S.view;
  if (S.mine) { state[1].group = 'Calibrate'; for (const [k, l] of [['wide', [['stage', 1, 1, 6, 8], ['macros', 7, 1, 3, 8], ['mesh', 10, 1, 3, 5], ['z', 10, 6, 3, 3], ['heat', 1, 9, 6, 4], ['console', 7, 9, 6, 4]]]]) state[1].lay[k] = obj(l); state[1].lay.narrow = obj([['stage', 1, 1, 8, 6], ['macros', 9, 1, 4, 6], ['heat', 1, 7, 8, 4], ['mesh', 9, 7, 4, 4], ['z', 9, 11, 4, 2], ['fans', 1, 11, 8, 2]]); }
  state[2].fans = [0, 0, 40];
  let G = D.macros.map(g => ({ name: g[0], items: g[1].map(m => ({ name: m[0], sub: m[1], args: m[2] ? m[2].split(', ') : [] })) }));
  const pins = new Set(['Load filament', 'Unload filament', 'Clean nozzle', 'Tool offsets']);
  let files = D.files.map(f => ({ ...f })), fsel = S.fsel ?? 1, queue = [1, 1], macro = 'Load filament', mfilter = 'All', mfind = '', ffind = '', layer = 74, toastT, drag = null, awake = false;
  const cur = () => state[S.p] || state[1], q = s => root.querySelector(s), all = s => [...root.querySelectorAll(s)];
  const box = () => { const r = root.getBoundingClientRect(); return [root.clientWidth || r.width, root.clientHeight || r.height]; };
  const cls = () => { const [w, h] = box(); return (w <= 1100 && h > w) || (w <= 760 && h > 520) || h <= 520 || (w <= 960 && h <= 690) ? 'phone' : w <= 1300 ? 'narrow' : 'wide'; };
  const upright = () => { const [w, h] = box(); return w >= 700 && w <= 1100 && h >= 1000 && h > w; };
  const has = i => (i !== 'mesh' || S.p !== 2) && (i !== 'unit' || !!cur().unit); // panels this printer has something for
  const macros = () => G.flatMap(g => g.items);
  const short = n => ({ 'Load filament': 'Load', 'Unload filament': 'Unload', 'Clean nozzle': 'Clean' }[n] || n);
  const cmd = m => m.name.toUpperCase().replace(/ /g, '_');
  const log = (t, k = '') => { cur().log.push([clock(), t, k]); const s = q('.con .screen, .term .screen'); if (s) { s.insertAdjacentHTML('beforeend', `<div class="${k}"><span>${clock()}</span> ${t}</div>`); s.scrollTop = 1e6; } };
  const send = t => { log(`<b>&gt; ${esc(t)}</b>`); };
  const toast = t => { q('.toast')?.remove(); root.insertAdjacentHTML('beforeend', `<div class="toast" role="status">${esc(t)}</div>`); clearTimeout(toastT); toastT = setTimeout(() => q('.toast')?.remove(), 2600); };

  // ---- Panels of the printer page
  const src = p => parse(D.printer[p]);
  const tabsRow = (l, c, name) => `<div class="tabs" role="group" aria-label="${name}">${l.map(n => `<button data-group="${n}" aria-pressed="${n === c}">${n}</button>`).join('')}</div>`;
  const build = {
    stage: p => { const e = src(p).querySelector('.work>.col>.equip'); if (cur().view === 'G-code') { e.querySelector('.view2>:last-child').innerHTML = D.gview; } const m = e.querySelector('.camtabs'); m.innerHTML = ['Bed', 'Nozzle', 'G-code'].map(v => v === cur().view ? `<b>${v}</b>` : `<span data-view="${v}" role="button" tabindex="0">${v}</span>`).join('') + (cur().view === 'G-code' ? '<span class="key" style="margin-left:auto"><i style="background:#d28e05"></i>wall</span><span class="key"><i style="background:#e76624"></i>infill</span>' : '<span style="margin-left:auto">15 fps</span>'); if (cur().unit) laneStage(e); return e.outerHTML; },
    heat: p => { const e = src(p).querySelector('.ptabs').parentNode; e.querySelector('.ptabs').remove(); e.lastElementChild.remove(); e.classList.add('heatp'); return e.outerHTML; },
    macros: () => { const g = cur().group, l = g === 'Pinned' ? macros().filter(m => pins.has(m.name)) : G.find(x => x.name === g).items; return `<div class="card macp">${tabsRow(['Pinned', ...G.map(x => x.name)], g, 'Macro groups')}<div class="mgrid">${l.map(m => btn(short(m.name) + (m.args.length ? '…' : ''), '', `data-macro="${m.name}"`)).join('')}</div></div>`; },
    z: () => `<div class="card pn mid1"><div class="ph"><h2>Nozzle height</h2><span class="zk">${btn(ic('save') + '<span class="sv">Save</span>', 'keepz', `aria-label="Save the nozzle height" title="Save the nozzle height" data-keep="z" ${cur().pend.z ? '' : 'hidden'}`)}<b data-z>${zt()}</b></span></div><div class="in grid4">${[-.01, -.005, .005, .01].map(v => btn((v < 0 ? '−' : '+') + String(Math.abs(v)).slice(1), '', `data-dz="${v}"`)).join('')}</div></div>`,
    fans: () => `<div class="card in mid1"><div>${[['fan', 'Part fan'], ['air', 'Nevermore'], ['light', 'Case light']].map(([i, n], k) => `<div class="slide"><span class="iq" role="img" aria-label="${n}" title="${n}">${ic(i)}</span><div class="rail2" data-fan="${k}" role="slider" tabindex="0" aria-label="${n}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${cur().fans[k]}"><i style="width:${cur().fans[k]}%"></i><u style="left:${cur().fans[k]}%"></u></div><b>${cur().fans[k]}%</b></div>`).join('')}</div></div>`,
    console: p => { const e = src(p).querySelector('.con'); e.querySelector('.screen').insertAdjacentHTML('beforeend', cur().log.map(l => `<div class="${l[2]}"><span>${l[0]}</span> ${l[1]}</div>`).join('')); return e.outerHTML; },
    move: () => { const a = (t, l, k = '', d = '') => btn(t, k, `aria-label="${l}" ${d}`), g = '<span class="btn gap"></span>', j = (n, l, i, s) => a(n, l, '', `data-jog="${i},${s}"`); return `<div class="card pn mid1"><div class="ph"><h2>Move</h2><b class="muted" data-pos>${cur().pos.join(' ')}</b></div><div class="in"><div class="padd">${g}${j('Y+', 'Back', 1, 1)}${g}${j('Z+', 'Up', 2, 1)}${j('X−', 'Left', 0, -1)}${a(ic('home'), 'Home all', 'primary', 'data-home="XYZ"')}${j('X+', 'Right', 0, 1)}${a('Z' + ic('home'), 'Home Z', '', 'data-home="Z"')}${g}${j('Y−', 'Front', 1, -1)}${g}${j('Z−', 'Down', 2, -1)}</div><div class="tog four">${[.1, 1, 10, 50].map(v => btn(String(v).replace('0.', '.'), '', `data-step="${v}" aria-pressed="${v === cur().step}"`)).join('')}</div></div></div>`; },
    mesh: () => { const m = cur().meshes[cur().on]; return `<div class="card meshp"><div class="ph"><h2>${m ? esc(m.name) : 'No mesh'}</h2><b>${m ? spread(m)[2] : ''}</b></div><button class="mm" data-goto="4" aria-label="Open the bed mesh page">${m ? flat(m) : ''}</button></div>`; },
    queue: () => `<div class="card qup"><div class="ph"><h2>Queue</h2>${ib('add', 'Add', '', 'data-goto="1"')}</div><div class="list">${qrows()}</div></div>`,
    feed: () => `<div class="card pn mid1"><div class="ph"><h2>Filament</h2><span class="muted">10 mm</span></div><div class="in grid2">${ib('load', 'Feed', '', 'data-feed="10"')}${ib('past', 'Pull', '', 'data-feed="-10"')}</div></div>`,
  };
  const zAt = z => (z < -.0001 ? '−' : z > .0001 ? '+' : '') + Math.abs(z).toFixed(3) + ' mm';
  const zt = () => (cur().z < -.0001 ? '−' : cur().z > .0001 ? '+' : '') + Math.abs(cur().z).toFixed(3) + ' mm';
  const qrows = () => queue.length ? queue.map((f, i) => [f, i]).filter(([f, i]) => queue[i - 1] !== f).map(([f, i]) => { let n = 1; while (queue[i + n] === f) n++; return [f, i, n]; }).map(([f, i, n]) => `<div class="rw" style="--c:44px minmax(0,1fr) 54px 30px">${files[f].thumb}<b>${n > 1 ? n + ' × ' : ''}${files[f].name}</b><span class="r muted">${files[f].time}</span><button class="btn sq" style="min-height:30px;width:30px" aria-label="Take ${files[f].name} off the queue" data-unq="${i}">${ic('x')}</button></div>`).join('') : '<div class="rw muted" style="--c:1fr">Empty</div>';

  function printerPage() {
    const c = cur(), m = parse(D.printer[S.p]).firstElementChild, k = cls();
    if (c.halt) { const x = parse(D.halt[c.halt]).firstElementChild, o = m.querySelector('.hd'); if (S.p !== 1 || c.pressed) { x.querySelector('.hd').innerHTML = o.querySelector('h1').outerHTML; x.querySelector('.halt p').textContent = 'You pressed Stop. All heaters are off and the motors are loose.'; x.querySelector('.log').innerHTML = `<div class="e">${clock()} !! Shutdown due to M112 command</div>`; } return x.outerHTML; }
    const head = m.querySelector('.hd'), work = m.querySelector('.work'), stop = m.querySelector('.stopbar');
    if (c.paused !== (S.p === 3)) for (const b of m.querySelectorAll('.acts .primary')) b.innerHTML = c.paused ? ic('play') + 'Resume' : ic('pause') + 'Pause';
    if (k === 'phone') {
      const l = c.lay.phone; S.tab = Math.min(S.tab, l.length - 1); const id = l[S.tab];
      const bar = `<div class="ptabs" role="group" aria-label="Controls">${l.map((t, i) => `<button data-tab="${i}" aria-pressed="${i === S.tab}" aria-label="${PANELS[t].name}">${ic(PANELS[t].icon)}</button>`).join('')}<button data-act="tabs" aria-label="Choose the tabs">${ic('edit')}</button></div>`;
      const more = upright() ? l.filter(t => t !== id && t !== 'mesh').slice(0, 4) : [];
      work.innerHTML = `<div class="col one" style="grid-template-rows:minmax(0,1fr) auto">${build.stage(S.p)}<div class="card pn tabcard t-${id}">${bar}<div class="tabin">${panel(id)}</div></div></div>${more.length ? `<div class="col two4">${more.map(t => `<div class="pan">${panel(t)}</div>`).join('')}</div>` : ''}`;
    } else {
      head.querySelector('.acts').insertAdjacentHTML('afterbegin', S.edit ? '' : sq('edit', 'Change the layout', '', 'data-act="edit"'));
      if (S.edit) { const out = Object.keys(PANELS).filter(i => has(i) && !c.lay[k].some(o => o.id === i)); head.innerHTML = `<h1>Layout</h1><div class="adds">${out.map(i => ib(PANELS[i].icon, PANELS[i].name, '', `data-add="${i}"`)).join('') || '<span class="muted">All panels are on the page</span>'}</div><div class="acts">${sq('chip', 'Modules', '', 'data-open="modules"')}${btn('Reset', '', 'data-act="reset"')}${ib('git', 'To git…', '', 'data-act="laygit"')}${ib('ok', 'Done', 'primary', 'data-act="done"')}</div>`; head.classList.add('edhd'); }
      work.className = 'board' + (S.edit ? ' editing' : ''); work.innerHTML = c.lay[k].map(o => `<div class="pan" data-id="${o.id}" style="grid-area:${o.y}/${o.x}/span ${o.h}/span ${o.w}">${panel(o.id)}${S.edit ? handle(o, k) : ''}</div>`).join('');
      stop.remove();
    }
    return m.outerHTML;
  }
  const handle = (o, k) => { const n = PANELS[o.id].name, l = sizesOf(o.id, k); return `<div class="grab" tabindex="0" role="group" aria-label="${n}. Arrow keys move it, plus and minus change its size, Delete takes it off."><span class="lbl">${ic(PANELS[o.id].icon)}${n}</span><span class="opts">${l.map(([w, h]) => `<button data-size="${w},${h}" aria-pressed="${w === o.w && h === o.h}" aria-label="${n}, ${w} by ${h}" title="${w} × ${h}"><i style="width:${w * 1.7}px;height:${h * 1.9}px"></i></button>`).join('')}</span><button class="btn sq off" data-off="${o.id}" aria-label="Take ${n} off the page">${ic('x')}</button><span class="corner" aria-hidden="true"></span></div>`; };

  // ---- The other pages
  function pageHTML(n) {
    const m = parse(D.pages[n]).firstElementChild, c = cur();
    if (n === 1) {
      const l = files.map((f, i) => [f, i]).filter(([f]) => f.name.includes(ffind.toLowerCase()));
      m.querySelector('.list').innerHTML = (ffind ? '' : D.folders) + l.map(([f, i]) => `<button class="rw files" data-file="${i}" aria-pressed="${i === fsel}">${f.row}</button>`).join('') + (l.length ? '' : '<div class="rw muted" style="--c:1fr">Nothing by that name</div>');
      const f = files[fsel], pick = m.querySelector('.pick'); pick.querySelector('.th').outerHTML = f.thumb; pick.querySelector('h2').textContent = f.name; const b = pick.querySelectorAll('.facts b'); b[0].textContent = f.time; b[1].textContent = f.grams;
      const qc = m.querySelector('.col>.pn'); if (qc) { [...qc.querySelectorAll('.rw')].forEach(r => r.remove()); qc.insertAdjacentHTML('beforeend', qrows()); }
      m.querySelector('.bar .field').value = ffind; m.querySelector('.bar .field').setAttribute('value', ffind);
    }
    if (n === 2) {
      const mg = m.querySelector('.mg'), sheet = mg.querySelector('.sheet'), find = m.querySelector('.find');
      find.querySelector('.field').setAttribute('value', mfind); find.querySelector('.tabs').outerHTML = tabsRow(['All', 'Pinned', ...G.map(g => g.name)], mfilter, 'Show').replace(/data-group/g, 'data-mfilter');
      mg.querySelectorAll('.card:not(.sheet)').forEach(e => e.remove());
      const ok = x => x.name.toLowerCase().includes(mfind.toLowerCase()) && (mfilter !== 'Pinned' || pins.has(x.name));
      sheet.insertAdjacentHTML('beforebegin', G.filter(g => mfilter === 'All' || mfilter === 'Pinned' || g.name === mfilter).map(g => [g, g.items.filter(ok)]).map(([g, l]) => `<div class="card"><div class="ph"><h2>${g.name}</h2></div>${l.map(x => `<button class="mb" data-pick="${x.name}" aria-pressed="${x.name === macro}" title="${x.sub}">${x.name}${x.args.length ? '…' : ''}<span class="muted">${x.args.join(', ')}</span></button>`).join('')}</div>`).join(''));
      const x = macros().find(y => y.name === macro), keep = sheet.querySelector('.xtra').outerHTML, tree = sheet.querySelector('.tree').parentNode.outerHTML;
      sheet.innerHTML = `<h2>${x.name}</h2>${x.args.length ? `<div class="grid2">${argFields(x)}</div>` : ''}<code class="equip"><span><span class="muted">&gt;</span> <span data-cmd>${cmd(x)}</span></span></code><div class="acts">${ib('play', 'Run', 'primary', 'data-run')}${btn(pins.has(x.name) ? 'Unpin' : 'Pin', '', 'data-pin')}</div>${x.name === 'Load filament' ? tree + keep : `<p class="muted">${x.sub}</p>`}`;
    }
    if (n === 4 && S.tune && S.tune !== 'Bed') return tunePage(m);
    if (n === 4 && S.p === 2) { const [, mp] = dialogs.screws({ i: 0 }).match(/(<svg class="bigmap[\s\S]*?<\/svg>)/); return `<main class="pane p2 tune3">${tuneTabs()}<div class="bar">${ib('mesh', 'Level by hand', 'primary', 'data-open="screws"')}</div><div class="two"><div class="equip chw byhand">${mp}</div><div class="col"><div class="card pick meshpick tunep"><h2>Three screws</h2><p class="muted">This printer has no probe, so it has no bed mesh.</p></div></div></div></main>`; }
    if (n === 4) {
      m.querySelector('.bar').insertAdjacentHTML('beforebegin', tuneTabs());
      const g = c.meshes[c.sel] || c.meshes[0], [lo, hi, r] = spread(g), a = m.querySelectorAll('.meshes>div'); a[0].innerHTML = flat(g); a[1].innerHTML = relief(g);
      const col = m.querySelector('.two>.col'), on = c.sel === c.on, old = col.querySelectorAll('.xtra2');
      col.innerHTML = `<div class="card pick meshpick"><div class="mname"><h2>${esc(g.name)}</h2>${on ? `<span class="ok iq">${ic('ok')}</span><span class="ok">in use</span>` : ''}</div><div class="big"><b>${r}</b><span><small>highest to lowest, mm</small></span></div><div class="scale"></div><div class="ends"><span class="muted">${lo.toFixed(2).replace('-0', '−').replace('0.', '.')}</span><span class="muted">0</span><span class="muted">+${hi.toFixed(2).slice(1)}</span></div><div class="mats" role="group" aria-label="Loads for">${MATS.map(t => btn(t, '', `data-mat="${t}" aria-pressed="${g.mats.includes(t)}"`)).join('')}</div><div class="acts">${on ? btn('In use', '', 'disabled') : ib('ok', 'Load', 'primary', 'data-mesh="load"')}${btn('Rename…', '', 'data-mesh="name"')}${sq('x', 'Remove this mesh', '', 'data-mesh="off"')}</div><div class="only mchips">${c.meshes.map((k, i) => btn(esc(k.name), '', `data-prof="${i}" aria-pressed="${i === c.sel}"`)).join('')}</div></div>
<div class="card pn xtra2"><div class="ph" style="padding-bottom:6px"><h2>Saved</h2></div>${c.meshes.map((k, i) => `<button class="rw" data-prof="${i}" aria-pressed="${i === c.sel}" style="--c:14px minmax(0,1fr) 40px"><span class="ok iq" title="${i === c.on ? 'In use' : ''}">${i === c.on ? '●' : ''}</span><span class="nm"><b>${esc(k.name)}</b><small class="muted">${k.mats.join(', ') || 'by hand'}</small></span><span class="r muted">${spread(k)[2]}</span></button>`).join('')}</div>`;
      if (old[1]) col.append(old[1]);
    }
    if (n === 6) { const s = m.querySelector('.screen'); s.insertAdjacentHTML('beforeend', c.log.map(l => `<div class="${l[2]}"><span>${l[0]}</span> ${l[1]}</div>`).join('')); }
    return m.outerHTML;
  }
  const tuneTabs = () => `<div class="tabs ttabs" role="group" aria-label="What to tune">${TUNES.filter(t => t !== 'Tools' || S.p === 1).map(t => `<button data-tune="${t}" aria-pressed="${t === (S.tune || 'Bed')}">${t}</button>`).join('')}</div>`;
  const V = { axis: 'X', pick: 1, old: false, belts: 0, tool: 1 };
  const runs = l => `<div class="card pn xtra2 tall"><div class="ph" style="padding-bottom:6px"><h2>Earlier</h2></div>${l.map(([a, b], i) => `<button class="rw" data-old="${i}" aria-pressed="${i > 0 && V.old === i}" style="--c:minmax(0,1fr) auto"><span>${a}</span><span class="r muted">${b}</span></button>`).join('')}</div>`;
  const keyrow = l => `<div class="keys">${l.map(([c, n, d]) => `<span><i style="background:${c}" class="${d ? 'dash' : ''}"></i>${n}</span>`).join('')}</div>`;
  function tunePage(m) {
    const t = S.tune, bar = { Shapers: `${ib('wave', 'Measure ' + V.axis, 'primary', 'data-test="Shapers"')}<div class="tog" style="flex-wrap:nowrap">${['X', 'Y'].map(a => btn(a, '', `data-axis="${a}" aria-pressed="${a === V.axis}"`)).join('')}</div>`, Belts: ib('wave', 'Compare belts', 'primary', 'data-test="Belts"'), Speeds: ib('wave', 'Measure speeds', 'primary', 'data-test="Speeds"'), Heaters: ib('heat', 'Tune nozzle', 'primary', 'data-test="Heaters"'), Tools: ib('nozzle', 'Measure tools', 'primary', 'data-test="Tools"') }[t];
    let main = '', side = '';
    if (t === 'Shapers') { const k = SHAPE[V.axis], s = k.t[V.pick]; main = `${keyrow([['#338ced', 'measured'], ['#e76624', 'with ' + s[0]], ...(V.old ? [['#a3a599', V.old === 1 ? '18 Dec' : '2 Nov', 1]] : [])])}<div class="ch" data-ch="shaper"></div><div class="swp tall" data-ch="sweep"></div>`;
      side = `<div class="card pick meshpick tunep"><div class="big"><b>${s[0]}</b><span>${s[1]} <small class="u">Hz</small></span></div><div class="facts"><span>${ic('speed')}<b>${s[4]}</b> mm/s²</span><span>${ic('wave')}<b>${s[2]}%</b> left</span></div></div><div class="card pn xtra2">${k.t.map((r, i) => `<button class="rw" data-shaper="${i}" aria-pressed="${i === V.pick}" style="--c:58px minmax(0,1fr) 44px 48px"><b>${r[0]}</b><span class="muted">${r[1]} Hz</span><span class="r">${r[2]}%</span><span class="r muted">${(r[4] / 1000).toFixed(1)}k</span></button>`).join('')}</div>${runs([['Today 14:02', k.f + ' Hz'], ['18 Dec', V.axis === 'X' ? '52.3 Hz' : '41.0 Hz'], ['2 Nov', V.axis === 'X' ? '53.1 Hz' : '40.6 Hz']])}`; }
    if (t === 'Belts') { main = `${keyrow([['#338ced', 'belt A'], ['#e76624', 'belt B']])}<div class="ch" data-ch="belts"></div>`; side = `<div class="card pick meshpick tunep"><div class="big"><b>${V.belts ? 97 : 88}<small>%</small></b><span><small>the same</small></span></div><p class="${V.belts ? 'ok' : 'warn'}">${V.belts ? '✔ Even' : 'B is looser: tighten it a little.'}</p></div><div class="card pn xtra2"><div class="ph" style="padding-bottom:6px"><h2>Peaks</h2><span class="muted">A, B</span></div>${(V.belts ? [['1', '108 Hz', '109 Hz'], ['2', '141 Hz', '141 Hz']] : [['1', '108 Hz', '101 Hz'], ['2', '141 Hz', '136 Hz']]).map(r => `<div class="rw" style="--c:20px 1fr 1fr"><span class="muted">${r[0]}</span><b>${r[1]}</b><b>${r[2]}</b></div>`).join('')}</div>${runs([['Today 14:20', V.belts ? '97%' : '88%'], ['2 Nov', '95%']])}`; }
    if (t === 'Speeds') { main = `${keyrow([['#338ced', 'vibration'], ['#00a888', 'quiet speeds']])}<div class="ch" data-ch="speeds"></div>`; side = `<div class="card pick meshpick tunep"><div class="big"><b>94<small>%</small></b><span><small>even left and right</small></span></div><p class="muted">Motors ring at 46 Hz.</p></div><div class="card pn xtra2"><div class="ph" style="padding-bottom:6px"><h2>Quiet speeds</h2><span class="muted">mm/s</span></div>${[['32 to 58', 'walls'], ['92 to 134', 'infill'], ['168 to 200', 'travel']].map(r => `<div class="rw" style="--c:minmax(0,1fr) auto"><b>${r[0]}</b><span class="muted">${r[1]}</span></div>`).join('')}</div>`; }
    if (t === 'Heaters') { main = `${keyrow([['#e76624', 'new'], ['#a3a599', 'before', 1]])}<div class="ch" data-ch="heat"></div>`; side = `<div class="card pick meshpick tunep"><div class="big"><b>±0.2<small>°</small></b><span><small>was ±0.9°</small></span></div></div><div class="card pn xtra2"><div class="ph" style="padding-bottom:6px"><h2>T2</h2>${cur().pend.pid ? `<span class="git" title="Not saved yet">${ic('save')}1</span>` : `<span class="ok iq" title="Saved">${ic('ok')}</span>`}</div>${[['Kp', '24.112', '25.870'], ['Ki', '1.402', '1.516'], ['Kd', '103.7', '110.4']].map(r => `<div class="rw" style="--c:30px 1fr 1fr"><span class="muted">${r[0]}</span><span class="r muted">${r[1]}</span><b class="r">${r[2]}</b></div>`).join('')}</div>`; }
    if (t === 'Tools') { main = `${keyrow([['#338ced', 'where the nozzle is'], ['#a3a599', 'tool 0', 1]])}<div class="ch" data-ch="tools"></div>`; side = `<div class="card pick meshpick tunep"><div class="big"><b>.031</b><span><small>mm of drift</small></span></div></div><div class="card pn xtra2"><div class="ph" style="padding-bottom:6px"><h2>Offsets</h2><span class="muted">x, y, z</span></div>${OFF.map((r, i) => `<button class="rw" data-toolrow="${i + 1}" aria-pressed="${V.tool === i + 1}" style="--c:20px 1fr 1fr 1fr"><b>${i + 1}</b>${r.map(v => `<span class="r">${(v < 0 ? '−' : '') + Math.abs(v).toFixed(2).replace('0.', '.')}</span>`).join('')}</button>`).join('')}</div>`; }
    return `<main class="pane p2 tune3">${tuneTabs()}<div class="bar">${bar}<span class="push"></span>${{ Shapers: ib('save', 'Save', '', 'title="Use it and save it" data-keep="shaper"'), Heaters: cur().pend.pid ? ib('save', 'Save', '', 'data-keep="pid"') : '', Tools: ib('save', 'Save', '', 'data-keep="tools"') }[t] || ''}</div><div class="two"><div class="equip chw">${main}</div><div class="col">${side}</div></div></main>`;
  }
  const OFF = [[.12, -.08, .04], [-.21, .06, -.02], [.05, .17, .11], [-.09, -.19, .06], [.24, .1, -.05]];
  const tempAt = (t, k) => 200 + (t < 30 ? t * 1.5 : 45 + (k ? 6 : 1.6) * Math.exp(-(t - 30) / (k ? 45 : 16)) * Math.sin((t - 30) / (k ? 9 : 6)) + (k ? .8 * Math.sin(t / 7) : .12 * Math.sin(t / 3)));
  function drawCharts() {
    for (const e of all('[data-ch]')) { const k = SHAPE[V.axis], hz = [25, 50, 75, 100, 125, 150, 175, 200], c = e.dataset.ch;
      if (c === 'sensor') drawSensors(e);
      if (c === 'shaper') chart(e, { name: `Response of the ${V.axis} axis`, x: [0, 200], r: [0, 1.1], xt: hz, yt: [.25, .5, .75, 1], xu: 'Hz', lines: [{ n: 'measured', c: '#338ced', p: psd(k.pk, 1), fill: 1 }, { n: 'with ' + k.t[V.pick][0], c: '#e76624', p: cut(k, k.t[V.pick][1]) }, ...(V.old ? [{ n: 'earlier', c: '#a3a599', dash: 1, p: psd(k.old, V.old) }] : [])], marks: [[k.f, k.f + ' Hz']] });
      if (c === 'sweep') sweep(e, k);
      if (c === 'belts') chart(e, { name: 'Both belts', x: [0, 200], r: [0, 1.15], xt: hz, yt: [.25, .5, .75, 1], xu: 'Hz', lines: [{ n: 'belt A', c: '#338ced', p: psd([[108, 8, 1], [141, 7, .45]], 2) }, { n: 'belt B', c: '#e76624', p: psd(V.belts ? [[109, 8, .98], [141, 7, .44]] : [[101, 9, .86], [136, 8, .52]], 4) }] });
      if (c === 'speeds') chart(e, { name: 'Vibration by speed', x: [0, 200], r: [0, 1], xt: hz, yt: [.25, .5, .75], xu: 'mm/s', bands: [[32, 58, '#00a888'], [92, 134, '#00a888'], [168, 200, '#00a888']], lines: [{ n: 'vibration', c: '#338ced', fill: 1, p: Array.from({ length: 201 }, (_, x) => [x, .1 + bump(x, 18, 7, .4) + bump(x, 75, 9, .74) + bump(x, 151, 9, .5) + .02 * Math.sin(x)]) }], marks: [[75, 'loudest: 75']] });
      if (c === 'heat') chart(e, { name: 'Nozzle temperature after the change', x: [0, 180], r: [195, 255], xt: [30, 60, 90, 120, 150, 180], yt: [205, 225, 245], y: 1, xu: 's', fmt: v => v.toFixed(1) + '°', lines: [{ n: 'before', c: '#a3a599', dash: 1, p: Array.from({ length: 181 }, (_, t) => [t, tempAt(t, 1)]) }, { n: 'new', c: '#e76624', p: Array.from({ length: 181 }, (_, t) => [t, tempAt(t, 0)]) }] });
      if (c === 'tools') { const w = e.clientWidth, h = e.clientHeight, s = Math.min(w, h) / 2 / .34, P = v => [w / 2 + v[0] * s, h / 2 - v[1] * s]; e.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="Offset of each tool from tool 0">${[.1, .2, .3].map(r => `<circle cx="${w / 2}" cy="${h / 2}" r="${r * s}" fill="none" stroke="#2e3029"/><text x="${w / 2 + 5}" y="${h / 2 - r * s - 4}">${String(r).slice(1)} mm</text>`).join('')}<path d="M${w / 2} 8V${h - 8}M${w / 2 - h / 2 + 8} ${h / 2}h${h - 16}" stroke="#2e3029"/><circle cx="${w / 2}" cy="${h / 2}" r="7" fill="none" stroke="#a3a599" stroke-width="2"/>${OFF.map((v, i) => { const [x, y] = P(v), [a, b] = P([v[0] - .02 * Math.cos(i * 2), v[1] + .022 * Math.sin(i * 2 + 1)]); return `<path d="M${a} ${b}L${x} ${y}" stroke="#a3a599" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${V.tool === i + 1 ? 15 : 12}" fill="#338ced" stroke="#0b0c09" stroke-width="2"/><text class="hi" x="${x}" y="${y + 5}" text-anchor="middle" style="fill:#fff">${i + 1}</text>`; }).join('')}</svg>`; }
    }
  }
  const argFields = x => x.args.map(a => `<label>${a[0].toUpperCase() + a.slice(1)}<input class="field" data-arg="${a}" value="${{ temp: x.name === 'Bed PID' ? 100 : 240, hours: 6 }[a] ?? ''}" placeholder="${{ length: 50, axis: 'both' }[a] ?? ''}"></label>`).join('');

  function render() {
    const over = S.p === 0; root.innerHTML = '<div class="scr">' + D.shell[over ? 0 : 1].replace('<!--M-->', () => over ? D.overview : S.pg === 0 ? printerPage() : pageHTML(S.pg)) + '</div>';
    all('.side1 nav:first-of-type a').forEach((a, i) => { a.toggleAttribute('data-p', true); a.dataset.p = i; i === S.p ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
    for (const nav of [q('.side1 nav:nth-of-type(2)'), q('.strip')]) nav?.querySelectorAll('a').forEach((a, i) => { a.dataset.goto = i; i === S.pg ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    if (over) all('.tiles .tl').forEach((t, i) => { t.dataset.p = i + 1; t.style.cursor = 'pointer'; const b = t.querySelectorAll('.acts .btn.primary, .acts .btn:first-child'); if (i !== 1) t.querySelectorAll('.acts').forEach(a => { const f = a.querySelector(i === 2 ? '.primary' : '.btn'); f.innerHTML = state[i + 1].paused ? ic('play') + 'Resume' : ic('pause') + 'Pause'; }); });
    all('.con .screen, .term .screen').forEach(s => { s.scrollTop = 1e6; });
    if (S.p && !S.pg) { const t = cur().targets; for (const r of all('.ht')) { const n = r.querySelector('.name').textContent, i = r.querySelector('input'); if (i && t[n] !== undefined) i.value = t[n]; } }
    extras();
    if (S.dlg) q('.scr').insertAdjacentHTML('beforeend', dialogs[S.dlg.k](S.dlg));
    if (S.pg === 3 && S.p) paintLayer();
    drawCharts();
  }
  const go = o => { Object.assign(S, { dlg: null, edit: false }, o); render(); };
  const open = (k, o = {}) => { S.dlg = { k, ...o }; q('.veil')?.remove(); q('.scr').insertAdjacentHTML('beforeend', dialogs[k](S.dlg)); drawCharts(); q('.dlg .bd input, .dlg footer .btn')?.focus({ preventScroll: true }); };
  const close = () => { keepNote(); S.dlg = null; q('.veil')?.remove(); };
  const dlg = (t, b, f, w = 480) => `<div class="veil"><section class="dlg" role="dialog" aria-modal="true" aria-label="${esc(t)}" style="--w:${w}px"><header><h2>${esc(t)}</h2>${sq('x', 'Close', '', 'data-close')}</header><div class="bd">${b}</div><footer>${f}</footer></section></div>`;

  const rolls = () => cur().unit && S.p === 3 ? cur().unit.lanes.map(l => [l.m, l.c, l.g]) : D.tools;
  const dialogs = {
    start(o) {
      const f = files[o.f ?? fsel], c = cur(), T = rolls(), use = o.tools || (o.tools = cur().unit && S.p === 3 ? f.mats.map((m, i) => { const same = T.findIndex(t => t[0] === m && t[1] === f.cols[i] && t[2]), like = T.findIndex(t => t[0] === m && t[2]); return same >= 0 ? same : Math.max(0, like); }) : f.mats.map((m, i) => D.tools.findIndex(t => t[0] === m) >= 0 && !(i === 2) ? D.tools.findIndex(t => t[0] === m) : 5));
      const mesh = o.mesh ?? (o.mesh = Math.max(0, c.meshes.findIndex(k => k.mats.includes(f.mats[0]))));
      const bad = use.some((t, i) => !T[t][2] || T[t][0] !== f.mats[i] || T[t][2] < f.gs[i]);
      return dlg(f.name, `<div class="go"><div>${f.thumb}<div class="facts" style="margin-top:12px"><span>${ic('clock')}<b>${f.time}</b></span><span>${ic('spool')}<b>${f.grams}</b></span></div></div><div class="maps">${f.mats.map((m, i) => { const t = T[use[i]], no = t[0] !== m || t[2] < f.gs[i]; return `<div class="map1"><span>${dots([f.cols[i]])}${m}<span class="muted">${f.gs[i]} g</span></span>${ic('play')}<button class="sel ${no ? 'w' : ''}" data-tool="${i}" title="Choose another ${S.p === 3 ? 'lane' : 'tool'}">${no ? ic('warn') : dots([t[1]])}${S.p === 3 ? 'Lane ' + (use[i] + 1) : 'Tool ' + use[i]}<span class="muted">${t[2] ? t[0] + ' ' + t[2] + ' g' : 'empty'}</span></button></div>`; }).join('')}${S.p === 2 ? '' : `<div class="map1"><span>${ic('mesh')}Bed mesh</span>${ic('play')}<button class="sel" data-nextmesh title="Choose another mesh">${mesh === c.meshes.length ? 'Measure new' : esc(c.meshes[mesh].name)}<span class="muted">${mesh < c.meshes.length && c.meshes[mesh].mats.includes(f.mats[0]) ? 'for ' + f.mats[0] : ''}</span></button></div>`}</div></div><div class="tog">${ib('box', 'Heat soak', '', `data-tog aria-pressed="true"`)}${ib('light', 'Light off after', '', 'data-tog aria-pressed="false"')}</div>`, ib('play', bad ? 'Print anyway' : 'Print', 'primary', 'data-print') + ib('add', 'Queue', '', 'data-queue'), 700);
    },
    macro(o) { const x = macros().find(m => m.name === o.m); return dlg(x.name, `<div class="sheet" style="padding:0"><div class="grid2">${argFields(x)}</div><code class="equip"><span><span class="muted">&gt;</span> <span data-cmd>${cmd(x)}</span></span></code></div>`, ib('play', 'Run', 'primary', 'data-run') + btn('Cancel', '', 'data-close'), 440); },
    spool(o) { const c = cur(), now = c.spools[o.t] ?? D.spools.findIndex(s => s[0] === D.tools[o.t][0] && s[1] === D.tools[o.t][1]); const s = o.s ?? now; return dlg(`Spool on tool ${o.t}`, `<div class="rolls">${D.spools.map((k, i) => `<button class="roll" data-roll="${i}" aria-pressed="${i === s}">${k[4]}<b>${k[0]}</b><small>${k[3]} g</small></button>`).join('')}</div>`, ib('ok', 'Use it', 'primary', 'data-usespool') + btn('Empty', '', 'data-emptyspool'), 620); },
    save() { const l = Object.values(cur().pend), later = l.some(p => p[3]); return dlg(l.length ? `${l.length} not saved` : 'All saved', `<div class="tabl">${l.map(([n, a, b, w]) => `<div class="rw kept"><b>${n}</b><span class="r muted">${a}</span>${ic('play')}<b class="r">${b}</b>${w ? `<small class="warn">after a restart</small>` : '<small class="ok">in use</small>'}</div>`).join('') || '<p class="midt ok">✔ Nothing to do</p>'}</div>${later ? '<div class="tog">' + ib('past', 'Restart when the print is done', '', 'data-tog aria-pressed="true"') + '</div>' : ''}`, l.length ? ib('save', 'Save', 'primary', 'data-keepall') + btn('Later', '', 'data-close') : btn('Close', 'primary', 'data-close'), 620); },
    git() { const g = cur().git; return dlg('Saved values in git', `${g.err ? `<div class="alarm lone">${ic('warn')}GitHub does not answer. Next try 17:45.</div>` : ''}<div class="tabl">${g.log.slice(0, 6).map(([n, w, id]) => row('18px minmax(0,1fr) auto', `<span class="iq ${id ? 'ok' : 'warn'}" title="${id ? 'In git' : 'Waiting'}">${ic(id ? 'ok' : 'clock')}</span><span class="nm"><b>${esc(n)}</b><small class="muted">${w}</small></span><span class="muted">${id || 'waiting'}</span>`)).join('')}</div>`, (g.err ? ib('past', 'Try now', 'primary', 'data-push') + btn('Close', '', 'data-close') : btn('Close', 'primary', 'data-close')), 520); },
    togit(o) { return dlg(o.t || '2 values are not in git', `<div class="equip diff">${o.d || D.diff}</div><p class="muted">${o.n || 'Klipper forgets these at the next restart.'}</p>`, ib('git', 'Copy for git', 'primary', 'data-copy') + btn('Close', '', 'data-close'), 620); },
    probe() { return dlg('Nozzle height: paper test', `<div class="hugeN"><span data-paper>${(S.dlg.v ??= .14).toFixed(3)}</span> <small>mm</small></div><div class="nudge">${[-1, -.1, -.01, .01, .1, 1].map(v => btn((v < 0 ? '−' : '+') + String(Math.abs(v)).replace('0.', '.'), '', `data-paperstep="${v}"`)).join('')}</div><p class="muted">Lower it until the paper just drags.</p>`, ib('ok', 'Accept', 'primary', 'data-accept') + btn('Abort', '', 'data-close')); },
    measure() { return dlg('Measure the bed', `<label class="fld">Name<input class="field" data-mname value="ASA 105°"></label><label class="fld">Bed<input class="field" data-mtemp value="105"></label><div class="fld">Load it for<div class="mats">${MATS.map(t => btn(t, '', `data-tog data-mfor="${t}" aria-pressed="${t === 'ASA'}"`)).join('')}</div></div>`, ib('mesh', 'Measure', 'primary', 'data-measure') + btn('Cancel', '', 'data-close'), 440); },
    rename() { const m = cur().meshes[cur().sel]; return dlg('Rename the mesh', `<label class="fld">Name<input class="field" data-mname value="${esc(m.name)}"></label>`, ib('ok', 'Rename', 'primary', 'data-rename') + btn('Cancel', '', 'data-close'), 420); },
    sure(o) { return dlg(o.t, `<p>${o.b}</p>`, btn(o.y, 'bad', 'data-yes style="flex:1"') + btn('No', '', 'data-close'), 420); },
    again(o) { const f = files[o.f]; return dlg(f.name, `<div class="go"><div>${f.thumb}</div><div class="facts" style="align-content:start"><span>${ic('clock')}<b>${f.time}</b></span><span>${ic('spool')}<b>${f.grams}</b></span><span>${ic('layers')}<b>120</b></span><span>${ic('heat')}<b>245°</b> 100°</span></div></div>`, ib('play', 'Print again…', 'primary', 'data-again') + btn('Close', '', 'data-close'), 560); },
    tabs() { const on = cur().lay.phone; return dlg('Tabs on this phone', `<div class="tabl">${[...on, ...Object.keys(PANELS).filter(i => i !== 'stage' && has(i) && !on.includes(i))].map(i => { const k = on.indexOf(i); return `<div class="rw" style="--c:18px minmax(0,1fr) auto">${ic(PANELS[i].icon)}<b class="${k < 0 ? 'muted' : ''}">${PANELS[i].name}</b><span class="mv">${k > 0 ? sq('up', 'Earlier', '', `data-tabup="${i}"`) : ''}${k < 0 ? sq('add', 'Show ' + PANELS[i].name, '', `data-tabon="${i}"`) : on.length > 1 ? sq('x', 'Hide ' + PANELS[i].name, '', `data-taboff="${i}"`) : ''}</span></div>`; }).join('')}</div>`, ib('ok', 'Done', 'primary', 'data-act="tabsdone"') + btn('Reset', '', 'data-act="reset"')); },
  };

  // ---- G-code page: the layers, one by one
  function paintLayer() {
    const rects = all('.gv .core rect'), lab = q('.gv .lay'); if (!lab) return; const f = layer / 120;
    rects.forEach((r, i) => r.setAttribute('opacity', i < rects.length * f ? 1 : .24)); const line = q('.gv .core path'), y = 300 * (1 - f); line.setAttribute('d', `M0 ${y}H80`);
    lab.textContent = layer; lab.style.top = Math.max(3, Math.min(97, 100 * (1 - f))) + '%';
    const svg = q('.gv .pic svg'); if (!svg) return; const L = [...svg.querySelectorAll('path[fill="#4b8df0"]')], n = Math.round(24 * layer / 74);
    if (!svg.dataset.more) { svg.dataset.more = 1; for (let i = 24; i < 40; i++) { const c = L[0].cloneNode(); c.setAttribute('transform', `translate(0 ${-3.4 * i})`); L[23].parentNode.insertBefore(c, L[L.length - 1].nextSibling); L.push(c); } }
    L.forEach((p, i) => { p.style.display = i < n ? '' : 'none'; });
    for (const p of svg.querySelectorAll('path[stroke="#e76624"],path[stroke="#d28e05"],path[fill="#ecede7"],path[fill="#cbd5e1"]')) p.setAttribute('transform', `translate(0 ${3.4 * (24 - n)})`);
    const h2 = q('.two .col h2'); all('.two .col h2').forEach(h => { if (/^Layer/.test(h.textContent)) { h.textContent = 'Layer ' + layer; const b = h.closest('.card').querySelector('.rw b'); if (b) b.firstChild.textContent = (layer * .2).toFixed(1) + ' '; } });
  }
  const setLay = l => { if (!l) { toast('No room for that. Make something smaller or take a panel off.'); return false; } cur().lay[cls()] = l; render(); return true; };
  const lay = () => cur().lay[cls()];
  const fill = (el, e) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  const setRail = (el, v) => { if (el.dataset.stoprail !== undefined) { const l = 75 + Math.round(v * .45); if (S.dlg.l !== l) { S.dlg.l = l; el.previousElementSibling.querySelector('b').firstChild.textContent = l; } } if (el.dataset.ratio) { cur().ratio[el.dataset.ratio] = v + 50; el.setAttribute('aria-valuenow', v + 50); el.nextElementSibling.textContent = v + 50 + '%'; } el.querySelector('i').style.width = el.querySelector('u').style.left = v + '%'; if (el.dataset.fan !== undefined) { cur().fans[el.dataset.fan] = v; el.setAttribute('aria-valuenow', v); el.nextElementSibling.textContent = v + '%'; } };
  let run = x => { const s = (q('.dlg') || root), a = [...s.querySelectorAll('[data-arg]')].filter(i => i.value).map(i => `${i.dataset.arg.toUpperCase()}=${i.value}`).join(' '); close(); send(cmd(x) + (a ? ' ' + a : '')); if (x.name === 'Tool offsets') open('probe'); else toast(`${x.name} is running`); };
  const answer = t => { const u = t.toUpperCase(); if (/^G28/.test(u)) return 'Homed X Y Z'; if (/^QUERY_ENDSTOPS/.test(u)) return 'x:open y:open z:TRIGGERED'; if (/^GET_POSITION/.test(u)) return `gcode: X:${cur().pos[0]} Y:${cur().pos[1]} Z:${cur().pos[2]}`; if (CMDS.some(c => u.startsWith(c[0])) || /^[GM]\d+/.test(u)) return 'ok'; return `// Unknown command:"${esc(u.split(' ')[0])}"`; };

  // ---- Clicks. Buttons made here carry data-*, the drawn ones are known by their words.
  const KEPT = { z: ['Z_OFFSET_APPLY_PROBE', 'Nozzle height saved'], pid: ['SET_HEATER_PID HEATER=extruder2', 'Heater values in use and saved'], shaper: ['SET_INPUT_SHAPER', 'Shaper in use and saved'], tools: ['SAVE_TOOL_PARAMETER', 'Tool offsets saved'], height: ['PROBE_CALIBRATE', 'Height saved'] };
  const commit = (...n) => { const g = cur().git; g.log.unshift(...n.map(t => [t, 'today ' + clock().slice(0, 5), ''])); if (!g.err) setTimeout(() => pushed(g), 2500); };
  const pushed = g => { g.err = false; const id = Math.random().toString(16).slice(2, 9).padEnd(7, '0'); g.log.forEach(l => { l[2] ||= id; }); if (root.isConnected && S.p && S.pg === 7 && !S.dlg && !drag) render(); };
  const keep = k => { const c = cur(); commit({ z: 'Nozzle height ' + zAt(c.z), pid: 'Heat T2', shaper: 'Shaper ' + V.axis, tools: 'Tool offsets', height: 'Probe height' }[k]); if (k === 'z') c.zSaved = c.z; delete c.pend[k]; send(KEPT[k][0]); send('SAVE_CALIBRATION'); render(); toast(KEPT[k][1] + '. Nothing restarts.'); };
  const byData = {
    keep: v => keep(v), keepall: () => { const c = cur(), later = Object.values(c.pend).some(p => p[3]); commit(...Object.values(c.pend).map(p => p[0])); c.zSaved = c.z; c.pend = {}; close(); send('SAVE_CALIBRATION'); render(); toast(later ? 'Saved. Restarts when the print is done.' : 'Saved. Nothing restarts.'); },
    p: (v, el, e) => { if (!e.target.closest('.tl .acts')) go({ p: +v, pg: 0, tab: 0 }); }, goto: v => go({ pg: +v }), tab: v => { S.tab = +v; render(); }, view: v => { cur().view = v; render(); }, group: v => { cur().group = v; render(); },
    macro: v => { const x = macros().find(m => m.name === v); x.args.length ? open('macro', { m: v }) : run(x); }, pick: v => { macro = v; render(); }, mfilter: v => { mfilter = v; render(); },
    run: () => run(macros().find(m => m.name === (S.dlg?.m || macro))), pin: () => { pins.has(macro) ? pins.delete(macro) : pins.add(macro); render(); },
    dz: v => { cur().z = Math.round((cur().z + +v) * 1000) / 1000; all('[data-z]').forEach(e => { e.textContent = zt(); }); if (cur().z === cur().zSaved) delete cur().pend.z; else cur().pend.z = ['Nozzle height', zAt(cur().zSaved), zt()]; all('.keepz').forEach(b => { b.hidden = !cur().pend.z; }); send(`SET_GCODE_OFFSET Z_ADJUST=${v} MOVE=1`); },
    jog: v => { const [i, s] = v.split(',').map(Number), c = cur(); c.pos[i] = Math.max(0, Math.min(120, Math.round((c.pos[i] + s * c.step) * 10) / 10)); q('[data-pos]').textContent = c.pos.join(' '); }, home: v => { cur().pos = v === 'Z' ? [...cur().pos.slice(0, 2), 0] : [0, 0, 0]; q('[data-pos]').textContent = cur().pos.join(' '); send(v === 'Z' ? 'G28 Z' : 'G28'); }, step: v => { cur().step = +v; all('[data-step]').forEach(b => b.setAttribute('aria-pressed', b.dataset.step === v)); },
    feed: v => send(`G1 E${v} F300`), unq: v => { queue.splice(+v, 1); render(); }, file: v => { fsel = +v; render(); }, close, tog: (v, el) => el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true'),
    tool: v => { S.dlg.tools[v] = (S.dlg.tools[v] + 1) % rolls().length; open('start', S.dlg); }, nextmesh: () => { S.dlg.mesh = (S.dlg.mesh + 1) % (cur().meshes.length + 1); open('start', S.dlg); },
    print: () => { const f = files[S.dlg.f ?? fsel], c = cur(), m = c.meshes[S.dlg.mesh]; if (c.unit && S.p === 3) S.dlg.tools?.forEach((l, t) => { c.unit.map[t] = l; }); if (m) c.on = c.sel = S.dlg.mesh; close(); send(`BED_MESH_PROFILE LOAD="${m ? m.name : 'new'}"`); toast(S.p === 2 ? `${f.name} starts now` : `${f.name} is next: this printer is busy`); if (S.p !== 2) queue.unshift(files.indexOf(f)); render(); }, queue: () => { const f = S.dlg.f ?? fsel; close(); queue.push(f); toast(`${files[f].name} is in the queue`); render(); }, again: () => open('start', { f: S.dlg.f }),
    roll: v => { S.dlg.s = +v; open('spool', S.dlg); }, usespool: () => { const d = S.dlg; if (d.s !== undefined) { cur().spools[d.t] = d.s; const s = D.spools[d.s]; D.tools[d.t] = [s[0], s[1], s[3]]; } close(); toast(`Tool ${d.t} has ${D.tools[d.t][0]}`); }, emptyspool: () => { D.tools[S.dlg.t] = ['', '', 0]; toast(`Tool ${S.dlg.t} is empty`); close(); },
    copy: () => { close(); toast('Copied. Paste it in the config repo.'); }, savehere: () => { close(); toast('Saved on the printer'); }, paperstep: v => { S.dlg.v = Math.round((S.dlg.v + +v) * 1000) / 1000; q('[data-paper]').textContent = S.dlg.v.toFixed(3); }, accept: () => { close(); keep('height'); },
    tune: v => { S.tune = v; V.old = false; render(); }, axis: v => { V.axis = v; render(); }, shaper: v => { V.pick = +v; render(); }, old: v => { V.old = V.old === +v || v === '0' ? false : +v; render(); }, toolrow: v => { V.tool = +v; render(); },
    test: v => { const c = { Shapers: `AXES_SHAPER_CALIBRATION AXIS=${V.axis}`, Belts: 'COMPARE_BELTS_RESPONSES', Speeds: 'CREATE_VIBRATIONS_PROFILE', Heaters: 'PID_CALIBRATE HEATER=extruder2 TARGET=245', Tools: 'CALIBRATE_ALL_OFFSETS' }[v]; if (S.p !== 2 && !cur().halt && S.p === 1) return open('sure', { t: 'The printer is printing', b: 'This test needs the head. Queue it for after the print?', y: 'Queue it', done: 'It runs after the print' }); send(c); toast('Measuring. The curve grows as it runs.'); if (v === 'Belts') { V.belts = 1; render(); } },
    prof: v => { cur().sel = +v; render(); }, mat: v => { const c = cur(), m = c.meshes[c.sel], had = m.mats.includes(v); c.meshes.forEach(k => { k.mats = k.mats.filter(t => t !== v); }); if (!had) m.mats.push(v);  render(); }, mesh: v => { const c = cur(); if (v === 'load') { c.on = c.sel; send(`BED_MESH_PROFILE LOAD="${esc(c.meshes[c.on].name)}"`); render(); } else if (v === 'name') open('rename'); else if (c.meshes.length > 1) open('sure', { t: 'Remove this mesh?', b: esc(c.meshes[c.sel].name), y: 'Remove', a: 'mesh' }); },
    measure: () => { const c = cur(), n = q('[data-mname]').value.trim() || 'New mesh', f = all('[data-mfor][aria-pressed=true]').map(b => b.dataset.mfor), old = c.meshes.findIndex(k => k.name === n); c.meshes.forEach(k => { k.mats = k.mats.filter(t => !f.includes(t)); }); const m = { name: n, mats: f, temp: +q('[data-mtemp]').value, date: 'today', k: .7 + (n.length % 5) * .09, git: true }; if (old >= 0) c.meshes[old] = m; else c.meshes.push(m); c.sel = c.on = old >= 0 ? old : c.meshes.length - 1; close(); send(`BED_MESH_CALIBRATE PROFILE="${esc(n)}"`); commit('Bed mesh ' + n); render(); toast(`${n} is measured, saved and in use`); }, rename: () => { const m = cur().meshes[cur().sel]; m.name = q('[data-mname]').value.trim() || m.name;  close(); render(); },
    yes: () => { const d = S.dlg, c = cur(); close(); if (d.a === 'mesh') { c.meshes.splice(c.sel, 1); if (c.on === c.sel) c.on = -1; else if (c.on > c.sel) c.on--; c.sel = Math.max(0, c.on); render(); } else if (d.a === 'cancel') toast('The print is cancelled'); else toast(d.done || 'Done'); },
    act: v => { const c = cur(); if (v === 'edit') { S.edit = true; render(); } if (v === 'done') { S.edit = false; render(); toast('Saved on the printer'); } if (v === 'tabs') open('tabs'); if (v === 'tabsdone') { close(); render(); } if (v === 'reset') { c.lay[cls()] = start(S.p, c.unit)[cls()]; if (S.dlg) { render(); } else render(); } if (v === 'laygit') open('togit', { t: 'Layout for git', d: '<span class="o">ui/layout.json, ' + cls() + '</span>\n' + lay().map(o => `<span class="a">+ ${o.id.padEnd(8)} at ${o.x},${o.y}  size ${o.w}×${o.h}</span>`).join('\n'), n: 'In git it is the start layout for every device.' }); },
    add: v => setLay(add(lay(), v, cls())), off: v => setLay(lay().filter(o => o.id !== v)), size: (v, el) => { const [w, h] = v.split(',').map(Number), id = el.closest('.pan').dataset.id; resize(id, w, h); },
    tabup: v => { const l = cur().lay.phone, i = l.indexOf(v); [l[i - 1], l[i]] = [l[i], l[i - 1]]; render(); }, tabon: v => { const l = cur().lay.phone; if (l.length > 5) l.pop(); l.push(v); render(); }, taboff: v => { cur().lay.phone = cur().lay.phone.filter(i => i !== v); render(); },
  };
  function resize(id, w, h) { const me = lay().find(o => o.id === id); let r = null; for (const [x, y] of [[me.x, me.y], [COLS - w + 1, me.y], [me.x, ROWS - h + 1], [COLS - w + 1, ROWS - h + 1], [Math.max(1, me.x + me.w - w), me.y], [me.x, Math.max(1, me.y + me.h - h)]]) { r = place(lay(), { id, x: Math.min(x, COLS - w + 1), y: Math.min(y, ROWS - h + 1), w, h }, cls()); if (r) break; } return setLay(r); }
  const temps = v => { const t = cur().targets, n = { PLA: [215, 60], PETG: [240, 80], ABS: [245, 100], Cool: [0, 0] }[v], rows = all('.ht input'); rows.forEach(i => { const k = i.getAttribute('aria-label').split(' ')[0], val = k === 'Bed' ? n[1] : k === 'T3' && v !== 'Cool' ? 150 : n[0]; i.value = val; t[k] = val; }); };
  const byWords = {
    'Pause': (el, i) => { state[i].paused = true; render(); toast('Paused'); }, 'Resume': (el, i) => { state[i].paused = false; render(); toast('Printing again'); }, 'Cancel print': () => open('sure', { t: 'Cancel this print?', b: 'It is at 62%. This cannot be undone.', y: 'Cancel the print', a: 'cancel' }), 'Stop': () => { cur().halt = 'stopped'; cur().pressed = true; render(); },
    'Restart boards': () => { cur().halt = ''; render(); toast('The boards are back'); }, 'Restart Klipper': () => { cur().halt = ''; render(); toast('Klipper is back'); }, 'Try again': () => { cur().halt = ''; render(); }, 'Open the camera': () => toast('Opens the camera on its own'), 'Restartboards': () => toast('The boards are back'), 'RestartKlipper': () => toast('Klipper is back'),
    'Print…': () => S.pg === 1 ? open('start') : go({ pg: 1 }), 'Print': (el, i) => go({ p: i, pg: 1 }), 'Preheat': () => { temps('PLA'); toast('Heating for PLA'); }, 'Load': () => open('macro', { m: 'Load filament' }), 'PLA': () => temps('PLA'), 'PETG': () => temps('PETG'), 'ABS': () => temps('ABS'), 'Cool': () => temps('Cool'),
    'Queue': () => { queue.push(fsel); render(); toast(`${files[fsel].name} is in the queue`); }, 'See the G-code': () => go({ pg: 3 }), 'Newest': el => { files.reverse(); fsel = files.length - 1 - fsel; queue = queue.map(i => files.length - 1 - i); render(); }, 'Folder': () => toast('Asks for a name'), 'Upload': () => toast('Opens your files. Dropping them on the page works too.'), 'Hold': el => { const h = el.dataset.held = el.dataset.held ? '' : '1'; el.innerHTML = h ? ic('play') + 'Go on' : ic('pause') + 'Hold'; }, 'Go on': el => byWords.Hold(el),
    'Follow': el => { const on = el.getAttribute('aria-pressed') !== 'true'; el.setAttribute('aria-pressed', on); if (on) { layer = 74; paintLayer(); } }, 'Open another file': () => go({ pg: 1 }), 'Play the layer': () => { let v = 0; const r = q('.step .rail2'), t = setInterval(() => { if (!r.isConnected || (v += 2) > 100) return clearInterval(t); setRail(r, v); }, 40); }, 'Add': () => toast('Asks for the layer, and pause or tool'),
    'Measure bed': () => open('measure'), 'Gantry': () => { send('QUAD_GANTRY_LEVEL'); toast('Levelling the gantry'); }, 'Clear': () => { if (S.pg === 6) { cur().log = []; q('.term .screen').innerHTML = ''; } else { cur().on = -1; render(); toast('No mesh in use'); } }, 'Measure': () => toast('Measuring the screws'),
    'To git…': () => open('save'),
    'Month before': el => { const d = q('.days'), b = q('.bar b.hidep'); [...d.children].filter(e => e.tagName === 'DIV').reverse().forEach(e => d.append(e)); b.textContent = b.textContent === 'December' ? 'November' : 'December'; }, 'Save as a table': () => toast('Saves history.csv'), 'Logs': () => toast('Saves klippy.log and moonraker.log'), 'Reboot': () => open('sure', { t: 'Reboot this printer?', b: 'A print is running. It would fail.', y: 'Reboot', done: 'Rebooting' }), 'Shut down': () => open('sure', { t: 'Shut down this printer?', b: 'A print is running. It would fail.', y: 'Shut down', done: 'Shutting down' }),
  };
  // ---- What Mainsail and Fluidd also do, and carrying on after a crash
  const LIM = [['speed', 'Top speed', 300, 'mm/s'], ['accel', 'Acceleration', 10000, 'mm/s²'], ['corner', 'Corner speed', 5, 'mm/s'], ['pa', 'Pressure advance', .038, ''], ['smooth', 'Smooth time', .04, 's'], ['pull', 'Pull back', .5, 'mm'], ['pullv', 'Pull speed', 35, 'mm/s']];
  const PART = [[40, 52], [84, 52], [128, 52], [40, 104], [84, 104], [128, 104]], ELL = 'h32v14h-18v22h-14z';
  const SENS = { Heat: [['T2', '#338ced', 245, 1.2], ['T3', '#e76624', 150, 1], ['Bed', '#00a888', 100, .5], ['Air', '#d28e05', 48, 2], ['Octopus', '#d55181', 41, 1.6], ['EBB36 T2', '#9085e9', 52, 2.4], ['ROCK 5C', '#a3a599', 52, 3]], Fans: [['Part fan', '#338ced', 5400, 180], ['Hotend fan', '#e76624', 7900, 90], ['Nevermore', '#00a888', 3100, 60]], Load: [['Octopus', '#338ced', 34, 6], ['EBB36 T2', '#e76624', 18, 4], ['ROCK 5C', '#00a888', 23, 9]] };
  const UNIT = { Heat: '°', Fans: ' rpm', Load: '%' }, view = { kind: 'Heat', on: new Set(['T2', 'Bed', 'Air']) };
  const DEV = [['chip', 'Octopus', 'usb-Klipper_stm32f446xx_2A0041-if00', 1], ['chip', 'EBB36 T0', '0e2f7c19a4b1', 1], ['chip', 'EBB36 T1', '51c88d03e7aa', 1], ['chip', 'EBB36 T2', '9b47a1f60c2d', 1], ['chip', 'New CAN board', 'd3016eb825f4', 0], ['cam', 'Camera', 'usb-046d_HD_Pro_Webcam_C920', 1]];
  const LIGHT = ['#ffffff', '#ffd9a0', '#e5484d', '#3fb865', '#4b8df0', '#b06cf0'];
  let care = [['move', 'Grease rails', 96, 12, 300], ['speed', 'Belts', 58, 126, 300], ['air', 'Carbon', 71, 44, 150], ['nozzle', 'Nozzle T2', 33, 201, 300]], many = null, copies = 1;
  const notes = { filter_housing: 'Came loose in one corner. Use a brim.' };
  let warns = [['warn', 'Grease the rails in 12 h', ''], ['power', 'The voltage dipped', 'yesterday 21:12'], ['chip', 'EBB36 T2 lost 14 messages', 'today 09:40'], ['term', 'Old option: max_accel_to_decel', 'printer.cfg']];
  for (const p of [1, 2, 3]) Object.assign(state[p], { skip: new Set(p === 1 ? [5] : []), stops: p === 1 ? [[96, 'tool 3']] : [], lim: Object.fromEntries(LIM.map(l => [l[0], l[2]])), ratio: { speed: 100, flow: 100 }, watch: [1, 1, 1, 1, 1, 0], light: 0, git: { err: !!S.offline, log: [...(S.offline ? [['Nozzle height −0.020 mm', 'today 17:28', ''], ['Heat T2', 'today 17:12', '']] : []), ['Bed mesh ABS 100°', '24 Dec 19:40', '3f2a1c9'], ['Shaper X', '18 Dec 20:11', 'c07be52'], ['Tool offsets', '18 Dec 19:55', '91d6fa8']] }, zSaved: p === 1 ? 0 : -.02, pend: p === 1 ? { z: ['Nozzle height', '0.000 mm', '−0.020 mm'], pid: ['Heat T2, Kp', '24.112', '25.870'] } : {} });
  const row = (c, h, a = '') => `<div class="rw" style="--c:${c}" ${a}>${h}</div>`, field = (l, v, a) => `<label class="fld">${l}<input class="field" ${a} value="${esc(v)}"></label>`;
  const paintParts = svg => { [...svg.querySelectorAll('path')].filter(p => (p.getAttribute('d') || '').endsWith(ELL)).forEach((p, i) => { const out = cur().skip.has(i); p.setAttribute('fill', out ? 'none' : '#4b8df0'); out ? (p.setAttribute('stroke', '#8b8e82'), p.setAttribute('stroke-dasharray', '3 3')) : p.removeAttribute('stroke'); }); };
  const ratio = (k, n, i) => `<div class="slide"><span class="iq" role="img" aria-label="${n}" title="${n}">${ic(i)}</span><div class="rail2" data-ratio="${k}" role="slider" tabindex="0" aria-label="${n}" aria-valuemin="50" aria-valuemax="150" aria-valuenow="${cur().ratio[k]}"><i style="width:${cur().ratio[k] - 50}%"></i><u style="left:${cur().ratio[k] - 50}%"></u></div><b>${cur().ratio[k]}%</b></div>`;
  const limits = () => `<div class="rat">${ratio('speed', 'Speed', 'speed')}${ratio('flow', 'Flow', 'flow')}</div><div class="lims">${LIM.map(([k, n, , u]) => `<label><span>${n}</span><input class="field" data-lim="${k}" inputmode="decimal" aria-label="${n}${u ? ', ' + u : ''}" value="${cur().lim[k]}"><small>${u}</small></label>`).join('')}</div>`;
  const toolsHere = () => S.p === 1 ? [0, 1, 2, 3, 4, 5] : [0];
  const watch = () => `<div class="watch">${toolsHere().map(i => btn(`${ic(cur().watch[i] ? 'ok' : 'x')}T${i}`, '', `data-watch="${i}" aria-pressed="${!!cur().watch[i]}" title="${cur().watch[i] ? 'Pauses when tool ' + i + ' runs out' : 'Tool ' + i + ' is not watched'}"`)).join('')}</div>`;
  const chips = () => `<div class="chips">${SENS[view.kind].map(([n, c]) => `<button class="chip" data-sens="${n}" aria-pressed="${view.on.has(n)}"><i style="background:${c}"></i>${n}</button>`).join('')}</div>`;
  Object.assign(PANELS, {
    limits:  { name: 'Speed and limits', icon: 'speed', sizes: [[3, 5], [3, 6], [3, 8], [6, 3], [6, 4]] },
    sensors: { name: 'Any sensor', icon: 'wave', sizes: [[3, 4], [6, 3], [6, 4], [6, 6], [9, 4]] },
    runout:  { name: 'Runout sensors', icon: 'spool', sizes: [[3, 2], [3, 3], [6, 2]] },
  });
  Object.assign(build, {
    limits: () => `<div class="card pn limp"><div class="ph"><h2>Speed and limits</h2></div>${limits()}</div>`,
    sensors: () => `<div class="equip senp">${chips()}<div class="ch" data-ch="sensor"></div></div>`,
    runout: () => `<div class="card pn mid1"><div class="ph"><h2>Pause on runout</h2></div><div class="in">${watch()}</div></div>`,
  });
  // ---- Lanes of a filament unit: the panel, one lane, the unit, and getting out of a jam
  const laneName = i => 'Lane ' + (i + 1), toolsOf = (u, i) => u.map.map((l, t) => l === i ? t : -1).filter(t => t >= 0);
  const laneBtn = (u, i, dock) => { const l = u.lanes[i], t = toolsOf(u, i), on = u.at === i && u.pos > 0, out = u.err === 'out' && on; return `<button class="${dock ? 'otool' : 'ulane'} ${out ? 'gone' : ''}" data-lane="${i}" aria-pressed="${on}" aria-label="${laneName(i)}, ${l.g ? l.m + ' ' + l.g + ' g' : 'empty'}${t.length ? ', tool ' + t.map(k => k + u.tool).join(' and ') : ''}">${ring(t.length ? t[0] + u.tool + (t.length > 1 ? '+' : '') : '–', l.c, l.g / 10, on)}<span class="ut"><b>${l.g ? l.m : 'empty'}</b><small>${l.g ? l.g + ' g' : laneName(i)}</small></span></button>`; };
  const WAY = [0, 78, 85, 91.5, 96.5];
  function unitWay(u) { // where the filament is, as a share of the width
    const n = u.per, x0 = 74 * (u.at % n + .5) / n, w = [x0, ...WAY.slice(1)], a = Math.min(3, Math.floor(u.pos)); return w[a] + (w[a + 1] - w[a]) * (u.pos - a); }
  function unitPic(u) {
    const n = u.per, R = u.lanes.length / n, atRow = Math.floor(u.at / n), col = FIL[u.lanes[u.at]?.c] || '#a3a599', end = unitWay(u), X = i => 74 * (i + .5) / n;
    const seg = (a, b, c, w) => `<line x1="${a}%" x2="${b}%" y1="13" y2="13" stroke="${c}" stroke-width="${w}"/>`, dot = (x, on, t) => `<circle cx="${x}%" cy="13" r="5" fill="${on ? '#3fb865' : '#131411'}" stroke="${on ? '#131411' : '#8b8e82'}" stroke-width="2"><title>${t}${on ? ': filament' : ': nothing'}</title></circle>`;
    return `<div class="unitg" style="--r:${R}">${Array.from({ length: R }, (_, k) => {
      const here = k === atRow && u.pos > 0, last = k === R - 1;
      return `<div class="urow"><div class="ulanes" style="--n:${n}">${Array.from({ length: n }, (_, i) => laneBtn(u, k * n + i)).join('')}</div><svg class="uline" height="26" aria-hidden="true">${seg(X(0), last ? 97 : 78, '#44473d', 2)}${Array.from({ length: n }, (_, i) => { const l = u.lanes[k * n + i], on = here && u.at % n === i; return `<line x1="${X(i)}%" x2="${X(i)}%" y1="0" y2="13" stroke="#44473d" stroke-width="2"/>${l.g || on ? `<line x1="${X(i)}%" x2="${X(i)}%" y1="0" y2="${on ? 15 : 6}" stroke="${FIL[l.c]}" stroke-width="4"/>` : ''}`; }).join('')}${here ? seg(X(u.at % n), last ? end : Math.min(78, end), col, 4) : last && u.pos > 1 ? seg(78, end, col, 4) : ''}${last || here ? dot(78, u.pos > 1 && (here || last), 'Hub sensor') : ''}${last ? `<rect class="ubuf" x="83%" y="7" width="4%" height="12" rx="2" fill="#1f211c" stroke="#8b8e82"><title>Buffer</title></rect><rect class="ubuf" x="84.500%" y="9" width="1%" height="8" fill="#ecede7"/>${dot(91.5, u.pos >= 3, 'Toolhead sensor')}` : ''}${u.err === 'jam' && here ? `<circle cx="${end}%" cy="13" r="8" fill="#f5a35c"/>` : ''}</svg></div>`; }).join('')}${R > 1 ? `<i class="ujoin" style="background:${u.pos > 1 && atRow < R - 1 ? col : '#44473d'}"></i>` : ''}<span class="unoz" title="${u.tool ? 'Tool ' + u.tool : 'Nozzle'}">${u.tool ? `<b>T${u.tool}</b>` : ''}${ic('nozzle')}</span></div>`; }
  const unitPanel = () => { const u = cur().unit; return `<div class="equip unitp"><div class="ph"><h2>${u.busy || (u.off ? 'Bypass' : u.pos ? laneName(u.at) : 'Nothing loaded')}</h2><span class="uf" title="Swaps in this print">${ic('past')}<b>${u.swaps[0]}</b><small>/ ${u.swaps[1]}</small></span><span class="uf uh" title="Humidity in the box">${ic('flow')}<b>${u.wet[0]}%</b></span><span class="uf uh" title="In the box">${ic(u.dry[0] ? 'heat' : 'box')}<b>${u.warm[0]}°</b></span>${sq('dots', 'More for the lanes', 'mini1', 'data-open="unit"')}</div>${unitPic(u)}</div>`; };
  build.unit = unitPanel;
  // On the print panel: a problem first, else the lanes when their own panel is not on the page
  function laneStage(e) {
    const u = cur().unit, k = cls(), seen = k === 'phone' ? cur().lay.phone[S.tab] === 'unit' : cur().lay[k].some(o => o.id === 'unit'), old = e.querySelector('.outof,.odock');
    if (S.p === 1) { const t = e.querySelectorAll('.otool')[5]; if (t) { const l = u.lanes[u.at]; t.outerHTML = `<button class="otool" data-lane="${u.at}" aria-pressed="false" aria-label="Tool 5, from the lanes">${ring(5, l.c, l.g / 10)}<span><b>35°</b><small>${l.m}<span class="g"> ${l.g} g</span></small></span></button>`; } return; }
    const w = e.querySelector('.big .warn[title=Paused]'); if (w && !cur().paused) w.outerHTML = '<b class="eta">21:08</b>';
    const swap = u.lanes.findIndex((l, i) => i !== u.at && l.g && l.m === u.lanes[u.at].m);
    if (u.err) old.outerHTML = `<div class="outof"><div class="alarm">${ic('warn')}${u.err === 'jam' ? laneName(u.at) + ' is stuck' : laneName(u.at) + ' ran out'}<span>32 min</span></div>${u.err === 'jam' ? btn('Fix…', '', 'data-open="jam"') : swap >= 0 ? btn(`Use lane ${swap + 1}`, '', `data-uuse="${swap}"`) : ib('load', 'Load', '', `data-lane="${u.at}"`)}</div>`;
    else if (seen) old.remove(); else old.outerHTML = `<div class="odock n${u.lanes.length}">${u.lanes.map((_, i) => laneBtn(u, i, 1)).join('')}</div>`;
  }
  // A module that fails takes down its own panel only
  function panel(id) { let e = ''; if (cur().broken !== id) try { return build[id](S.p); } catch (x) { e = x.message; } return `<div class="card brk">${ic(PANELS[id].icon)}<b>${PANELS[id].name} stopped</b>${e ? `<small>${esc(e)}</small>` : ''}${ib('past', 'Start again', '', 'data-restartmod')}</div>`; }
  const MODS = [['nozzle', 'Print', 'stage', ''], ['heat', 'Heat', 'heat', ''], ['macro', 'Macros', 'macros', ''], ['move', 'Move', 'move', ''], ['fan', 'Fans and light', 'fans', ''], ['term', 'Console', 'console', ''], ['mesh', 'Bed mesh', 'mesh', 'needs a probe'], ['lanes', 'Lanes', 'unit', 'needs Happy Hare or AFC'], ['wave', 'Shake&Tune', '', ''], ['spool', 'Spoolman', '', ''], ['cam', 'Camera', '', ''], ['past', 'History', '', '']];
  dialogs.modules = () => dlg('Modules', `<div class="modl">${MODS.map(([i, n, id, why]) => { const here = !id || has(id), bad = id && cur().broken === id; return row('18px minmax(0,1fr) auto', `${ic(i)}<span class="nm"><b>${esc(n)}</b>${here ? '' : `<small class="muted">${why}</small>`}</span>${bad ? `<span class="warn iq" title="Stopped">${ic('warn')}</span>` : here ? `<span class="ok iq" title="In use">${ic('ok')}</span>` : '<span class="muted">off</span>'}`); }).join('')}</div><p class="muted">Added and removed in git.</p>`, btn('Close', 'primary', 'data-close'), 640);
  if (S.broken) cur().broken = S.broken;
  const paintUnit = () => all('.unitp').forEach(e => { e.outerHTML = unitPanel(); });
  let feedT; const feedTo = (i, done) => { const u = cur().unit, c = S.p; clearInterval(feedT); u.err = ''; u.busy = i < 0 ? `Unloading lane ${u.at + 1}` : 'Loading lane ' + (i + 1); if (i >= 0) { u.at = i; u.pos = .05; } render(); feedT = setInterval(() => { u.pos = Math.max(0, Math.min(4, u.pos + (i < 0 ? -.2 : .2))); if (u.pos === 0 || u.pos === 4) { clearInterval(feedT); u.busy = ''; if (root.isConnected && S.p === c) { if (S.dlg || drag || S.pg) paintUnit(); else render(); done?.(); } } else if (root.isConnected && S.p === c) paintUnit(); }, 90); };
  Object.assign(dialogs, {
    lane(o) { const u = cur().unit, l = u.lanes[o.i], on = u.at === o.i && u.pos > 0, same = u.lanes.map((k, i) => i).filter(i => i !== o.i && u.lanes[i].g && u.lanes[i].m === l.m);
      return dlg(laneName(o.i), `<div class="ltop">${ring('', l.c, l.g / 10)}<div class="big"><b>${l.g ? l.m : 'Empty'}</b><span>${l.g ? l.g + ' <small class="u">g</small>' : ''}</span></div>${btn('Spool…', '', `data-lanespool="${o.i}"`)}</div><div class="fld">Prints as tool<div class="ltools">${u.map.map((k, t) => btn(String(t + u.tool), '', `data-lanetool="${t}" aria-pressed="${k === o.i}" aria-label="Tool ${t + u.tool}"`)).join('')}</div></div><div class="fld">When it runs out<div class="ltools w">${btn('Pause', '', `data-laneback="-1" aria-pressed="${!same.includes(l.back)}"`)}${same.map(i => btn(laneName(i), '', `data-laneback="${i}" aria-pressed="${l.back === i}"`)).join('')}</div></div>`,
        (on ? ib('past', 'Unload', 'primary', 'data-laneout') : ib('load', 'Load', 'primary', 'data-lanein' + (l.g ? '' : ' disabled'))) + btn('Eject', '', 'data-laneeject' + (l.g ? '' : ' disabled')) + btn('Check', '', 'data-lanecheck'), 460); },
    laneroll(o) { const l = cur().unit.lanes[o.i], s = o.s ?? D.spools.findIndex(k => k[0] === l.m && k[1] === l.c); return dlg('Spool in lane ' + (o.i + 1), `<div class="rolls">${D.spools.map((k, i) => `<button class="roll" data-laneroll="${i}" aria-pressed="${i === s}">${k[4]}<b>${k[0]}</b><small>${k[3]} g</small></button>`).join('')}</div>`, ib('ok', 'Use it', 'primary', 'data-laneset' + (s < 0 ? ' disabled' : '')) + btn('Empty', '', 'data-laneset="0"'), 620); },
    unit() { const u = cur().unit, n = u.lanes.length / u.per; return dlg('Lanes', `<div class="tabl">${Array.from({ length: n }, (_, k) => row('minmax(0,1fr) 62px 62px 112px', `<b>${n > 1 ? 'Box ' + (k + 1) : 'Box'}</b><span class="uf" title="Humidity">${ic('flow')}${u.wet[k]}%</span><span class="uf" title="Temperature">${ic('heat')}${u.warm[k]}°</span>${btn(u.dry[k] ? 'Drying 3 h' : 'Dry…', '', `data-udry="${k}" aria-pressed="${u.dry[k]}"`)}`)).join('')}</div><div class="tog">${ib('spool', 'Bypass', '', `data-ubypass aria-pressed="${u.off}" title="Print from a spool outside the box"`)}</div>`, ib('ok', 'Check all lanes', 'primary', 'data-ucheck') + (u.pos ? btn('Unload', '', 'data-laneout') : ''), 520); },
    jam(o) { const u = cur().unit, i = u.at; return dlg(`${laneName(i)} is stuck`, o.fixed ? `<p>Where is the filament now?</p><div class="way">${[['spool', 'In the box', 0], ['wave', 'In the tube', 2], ['nozzle', 'At the nozzle', 4]].map(([c, t, v]) => ib(c, t, '', `data-uat="${v}"`)).join('')}</div>` : `<div class="equip jamp">${unitPic(u)}</div><p>It passed the hub but not the toolhead sensor.</p>`, o.fixed ? btn('Back', '', 'data-ufix="back"') : ib('past', 'Try again', 'primary', 'data-ufix="again"') + btn('Unload', '', 'data-laneout') + btn('Fixed by hand…', '', 'data-ufix="hand"'), 520); },
  });
  const units = {
    restartmod: () => { cur().broken = ''; render(); toast('It runs again'); },
    lane: v => open('lane', { i: +v }), lanespool: v => open('laneroll', { i: +v }), laneroll: v => { S.dlg.s = +v; again(); },
    laneset: v => { const { i, s } = S.dlg, l = cur().unit.lanes[i], k = v === '0' ? null : D.spools[s ?? D.spools.findIndex(k => k[0] === l.m && k[1] === l.c)]; if (v === '0') Object.assign(l, { m: '', c: '', g: 0 }); else if (k) Object.assign(l, { m: k[0], c: k[1], g: k[3] }); close(); send(k ? `MMU_GATE_MAP GATE=${i} MATERIAL=${k[0]}` : `MMU_GATE_MAP GATE=${i} AVAILABLE=0`); render(); toast(k ? `${laneName(i)} has ${k[0]}` : `${laneName(i)} is empty`); },
    lanetool: v => { cur().unit.map[v] = S.dlg.i; send(`MMU_TTG_MAP TOOL=${+v + cur().unit.tool} GATE=${S.dlg.i}`); render(); }, laneback: v => { cur().unit.lanes[S.dlg.i].back = +v; again(); },
    lanein: () => { const i = S.dlg.i; if (!cur().paused && S.p !== 2) return toast('Pause the print first'); close(); send(`MMU_SELECT GATE=${i}`); send('MMU_LOAD'); feedTo(i, () => toast(`${laneName(i)} is at the nozzle`)); },
    laneout: () => { if (!cur().paused) return toast('Pause the print first'); close(); send('MMU_UNLOAD'); feedTo(-1, () => toast('Back in the box')); },
    laneeject: () => { const i = S.dlg.i, u = cur().unit; if (u.at === i && u.pos > 0) return toast('Unload it first'); close(); send(`MMU_EJECT GATE=${i}`); toast('Take the spool out'); }, lanecheck: () => { send(`MMU_CHECK_GATE GATE=${S.dlg.i}`); toast(cur().unit.lanes[S.dlg.i].g ? 'Filament is there' : 'Nothing in this lane'); },
    udry: v => { const u = cur().unit; u.dry[v] = !u.dry[v]; send(u.dry[v] ? `MMU_HEATER UNIT=${v} DRY=1` : `MMU_HEATER UNIT=${v} OFF=1`); render(); }, ubypass: () => { const u = cur().unit; if (!cur().paused) return toast('Pause the print first'); u.off = !u.off; if (u.off) { u.pos = 0; u.err = ''; } send(u.off ? 'MMU_SELECT_BYPASS' : 'MMU_SELECT GATE=0'); render(); }, ucheck: () => { close(); send('MMU_CHECK_GATES'); toast('Checking each lane'); },
    uuse: v => { const u = cur().unit, was = u.at; u.map = u.map.map(l => l === was ? +v : l); send(`MMU_TTG_MAP TOOL=${was} GATE=${v}`); feedTo(+v, () => { cur().paused = false; send('RESUME'); render(); toast(`Goes on with lane ${+v + 1}`); }); },
    ufix: v => { const u = cur().unit; if (v !== 'again') { S.dlg.fixed = v === 'hand'; return again(); } const i = u.at; close(); send('MMU_LOAD'); feedTo(i, () => toast('It went through. Press Resume.')); }, uat: v => { const u = cur().unit; close(); u.pos = +v; u.err = ''; send(`MMU_RECOVER LOADED=${v === '4' ? 1 : 0}`); render(); toast(v === '4' ? 'Press Resume' : 'Load a lane, then Resume'); },
  };
  if (S.unit && S.p === 3) state[3].paused = S.unit === 'jam';
  if (S.later) state[1].pend.end = ['Z switch', '0.500', '0.462', 1];
  if (S.many) many = new Set(S.many);
  if (S.more) for (const k of ['wide', 'narrow']) state[1].lay[k] = obj(k === 'wide' ? [['stage', 1, 1, 6, 8], ['limits', 7, 1, 3, 8], ['macros', 10, 1, 3, 4], ['runout', 10, 5, 3, 2], ['fans', 10, 7, 3, 2], ['sensors', 1, 9, 9, 4], ['z', 10, 9, 3, 2], ['feed', 10, 11, 3, 2]] : [['stage', 1, 1, 8, 6], ['limits', 9, 1, 4, 6], ['sensors', 1, 7, 8, 4], ['runout', 9, 7, 4, 2], ['fans', 9, 9, 4, 2], ['z', 9, 11, 4, 2], ['feed', 1, 11, 4, 2]]);
  // The drawn pages get their new parts here, after each render
  const quiet = () => { if (!state[3].unit.err) all('.side1 nav:first-of-type a:last-child .n').forEach(e => e.remove()); };
  function extras() {
    if (S.p) quiet();
    const c = cur(), mark = (e, k, t) => { if (e) { e.dataset.open = k; e.setAttribute('role', 'button'); e.setAttribute('tabindex', 0); e.setAttribute('title', t); } };
    if (!S.p) { const g = q('.git'), n = Object.keys(state[1].pend).length; if (g) { if (n) { g.innerHTML = ic('save') + n; g.title = `${n} not saved`; } else g.remove(); } quiet(); const a = q('.tl[data-p="3"] .alarm'); if (a && state[3].unit) { const u = state[3].unit; if (u.err) a.childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = laneName(u.at) + (u.err === 'jam' ? ' is stuck' : ' ran out'); }); else a.style.visibility = 'hidden'; } return; }
    for (const n of [q('.side1 nav:nth-of-type(2) a:last-child'), q('.strip a:last-child')]) if (n && warns.length) n.insertAdjacentHTML('beforeend', `<b class="wn" title="${warns.length} warnings">${warns.length}</b>`);
    if (!S.pg) {
      const m = q('.st .map'); if (m && S.p === 1) { mark(m, 'parts', 'Skip a part'); paintParts(m); }
      const g = all('.st .gs .gauge'); mark(g[0], 'stops', 'Pause at a layer'); mark(g[1], 'limits', 'Speed and limits'); mark(g[2], 'limits', 'Speed and limits');
      if (c.stops.length) q('.view2 .core')?.insertAdjacentHTML('beforeend', c.stops.map(([l]) => `<path d="M0 ${300 * (1 - l / 120)}H80" stroke="#f5a35c" stroke-width="2" stroke-dasharray="4 3"/>`).join(''));
      all('.ht .name').forEach(e => mark(e, 'sensors', 'Chart of any sensor')); mark(all('.slide .iq')[2], 'light', 'Light colour');
      if (c.halt && S.p === 1) q('.halt .acts .btn')?.insertAdjacentHTML('afterend', ib('play', 'Continue print…', '', 'data-open="cont"'));
    }
    if (S.pg === 1) {
      q('.bar .field').insertAdjacentHTML('afterend', ib('ok', 'Select', 'txt', `data-many aria-pressed="${!!many}"`));
      const pick = q('.pick'), h = pick.querySelector('h2');
      h.outerHTML = `<div class="mname"><h2>${h.innerHTML}</h2>${sq('dots', 'More for this file', 'mini1', 'data-open="file"')}</div>`;
      if (many) { all('[data-file]').forEach(b => { const on = many.has(+b.dataset.file); b.setAttribute('aria-pressed', on); b.firstElementChild.insertAdjacentHTML('beforeend', `<span class="tick ${on ? 'on' : ''}">${on ? ic('ok') : ''}</span>`); });
        const l = [...many].map(i => files[i]), sum = l.reduce((t, f) => t + parseInt(f.grams), 0), off = l.length ? '' : 'disabled';
        pick.classList.add('manyp'); pick.innerHTML = `<div class="mname"><h2>${l.length} selected</h2></div><div class="facts"><span>${ic('spool')}<b>${sum} g</b></span></div><div class="acts">${ib('add', 'Queue', 'primary', 'data-bulk="queue" ' + off)}${sq('load', 'Download', '', 'data-bulk="load" ' + off)}${sq('folder', 'Move', '', 'data-bulk="move" ' + off)}${sq('bin', 'Delete', '', 'data-bulk="delete" ' + off)}</div>`; }
    }
    if (S.pg === 3) { const card = all('.two .col .card').pop(); if (card && /Pauses/.test(card.textContent)) { card.querySelectorAll('.rw').forEach(r => r.remove()); card.insertAdjacentHTML('beforeend', stopRows()); } }
    if (S.pg === 5) {
      all('.past').forEach(r => { const n = r.querySelector('b'); if (notes[n.textContent]) n.insertAdjacentHTML('beforeend', `<span class="nt" title="${esc(notes[n.textContent])}">${ic('note')}</span>`); });
      const k = q('.hist+.col .card'); if (k) k.innerHTML = `<div class="ph" style="padding-bottom:6px"><h2>Care</h2>${ib('add', 'Add', '', 'data-open="care"')}</div>` + care.map(([i, a, p, h], n) => `<button class="rw care" data-care="${n}">${ic(i)}<span>${esc(a)}</span><div class="mini ${p > 90 ? 'hot' : ''}"><i style="width:${p}%"></i></div><span class="r ${p > 90 ? 'warn' : 'muted'}">${h} h</span></button>`).join('');
    }
    if (S.pg === 7) {
      const b = q('.two>.col:last-child .card .in'); b.classList.add('cfgr'); { const n = Object.keys(c.pend).length, g = b.querySelector('.git'), t = b.querySelector('.btn'); const w = c.git.log.filter(l => !l[2]).length, a = b.parentNode.querySelector('.link'); a.dataset.open = 'git'; a.classList.add('glink', w ? 'warn' : 'x'); a.title = w ? 'Saved on the printer, not in git yet' : 'All saved values are in git'; a.innerHTML = ic('git') + (w ? (c.git.err ? `${w} not pushed` : `${w} waiting`) : c.git.log[0][2] + ' ' + ic('ok')); t.outerHTML = ib('save', 'Save…', '', 'data-open="save"' + (n ? '' : ' disabled')); if (n) { g.innerHTML = ic('save') + n; g.title = `${n} not saved`; } else g.remove(); } b.insertAdjacentHTML('beforeend', `${warns.length ? ib('warn', String(warns.length), 'wbtn', `data-open="warns" aria-label="${warns.length} warnings"`) : ''}${sq('search', 'Find boards and cameras', '', 'data-open="find"')}`);
      all('.boards').forEach(e => mark(e, 'sensors', 'Chart of any sensor'));
    }
  }
  const stopRows = () => cur().stops.length ? cur().stops.map(([l, w], i) => row('minmax(0,1fr) auto 36px', `<span>Layer ${l}</span><span class="muted">${w}</span><button class="btn sq mini1" aria-label="Take layer ${l} off" data-unstop="${i}">${ic('x')}</button>`)).join('') : '<div class="rw muted" style="--c:1fr">None</div>';
  const again = (k = S.dlg.k) => open(k, S.dlg);
  const step = (v, l, d, u = '') => `<div class="stepper">${btn('−', '', `${d}="-1" aria-label="${l}, less"`)}<b>${v}${u}</b>${btn('+', '', `${d}="1" aria-label="${l}, more"`)}</div>`;
  // The bed from above: the outline being printed, and where the nozzle goes on
  const bedMap = (o, pick) => `<svg class="bigmap" viewBox="0 0 200 200" role="img" aria-label="The bed from above"><rect x="4" y="4" width="192" height="192" fill="#131411" stroke="#44473d"/>${[1, 2, 3, 4, 5].map(i => `<path d="M${4 + i * 32} 4v192M4 ${4 + i * 32}h192" stroke="#2a2c26"/>`).join('')}${PART.map(([x, y], i) => { const out = cur().skip.has(i); return `<path ${pick ? `data-part="${i}" role="button" tabindex="0" aria-label="Part ${i + 1}${out ? ', skipped' : ''}"` : ''} d="M${x} ${y}${ELL}" fill="${out ? '#131411' : pick && o.part === i ? '#e76624' : '#4b8df0'}" ${out ? 'stroke="#8b8e82" stroke-dasharray="3 3"' : ''} ${pick ? 'style="cursor:pointer"' : ''}/>${pick ? `<text x="${x + 7}" y="${y + 13}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" pointer-events="none">${i + 1}</text>` : ''}`; }).join('')}${pick ? '' : `<path d="M${o.x} 0v200M0 ${o.y}h200" stroke="#ecede7" opacity=".35"/><circle cx="100" cy="66" r="9" fill="none" stroke="#f5a35c" stroke-width="2.500"/><circle cx="${o.x}" cy="${o.y}" r="5" fill="#ecede7" stroke="#0b0c09" stroke-width="2"/>`}</svg>`;
  const coreAt = l => { const e = parse(D.printer[1].match(/<svg[^>]*class="core[\s\S]*?<\/svg>/)[0]).firstElementChild, f = l / 120, a = [...e.querySelectorAll('rect')]; a.forEach((k, i) => k.setAttribute('opacity', i < a.length * f ? 1 : .24)); e.querySelector('path').setAttribute('d', `M0 ${300 * (1 - f)}H80`); return e.outerHTML; };
  const STEPS = ['Where', 'Heat', 'Place', 'Go'];
  Object.assign(dialogs, {
    parts(o) { const c = cur(), n = o.part; return dlg('Skip a part', `<div class="equip mapbox">${bedMap(o, 1)}</div>`, n === undefined || c.skip.has(n) ? btn(n === undefined ? 'Tap a part' : `Part ${n + 1} is skipped`, 'primary', 'disabled') + btn('Close', '', 'data-close') : btn(`Skip part ${n + 1}`, 'bad', 'data-skip style="flex:1"') + btn('Keep it', '', 'data-close'), 420); },
    stops(o) { o.l ??= 90; o.w ??= 'pause'; return dlg('Pause at a layer', `${step(o.l, 'Layer', 'data-stopl', '<small> / 120</small>')}<div class="rail2 lone" data-stoprail role="slider" tabindex="0" aria-label="Layer" aria-valuemin="75" aria-valuemax="120" aria-valuenow="${o.l}"><i style="width:${(o.l - 75) / .45}%"></i><u style="left:${(o.l - 75) / .45}%"></u></div><div class="mats three">${[['pause', 'Pause'], ['new spool', 'New spool'], ['tool 3', 'Tool 3']].map(([k, n]) => btn(n, '', `data-stopw="${k}" aria-pressed="${o.w === k}"`)).join('')}</div><div class="stoplist">${stopRows()}</div>`, ib('add', 'Add', 'primary', 'data-addstop') + btn('Done', '', 'data-close'), 440); },
    limits() { return dlg('Speed and limits', limits(), ib('git', 'To git…', 'primary', 'data-limgit') + btn('Reset', '', 'data-limreset'), 640); },
    sensors() { return dlg('Any sensor', `<div class="tabs" role="group" aria-label="What to show">${Object.keys(SENS).map(k => `<button data-kind="${k}" aria-pressed="${k === view.kind}">${k}</button>`).join('')}</div>${chips()}<div class="equip senp"><div class="ch" data-ch="sensor"></div></div>`, btn('Done', 'primary', 'data-close'), 860); },
    light() { return dlg('Light', `<div class="swatches">${LIGHT.map((c, i) => `<button data-light="${i}" aria-label="${['White', 'Warm', 'Red', 'Green', 'Blue', 'Purple'][i]}" aria-pressed="${cur().light === i}" style="background:${c}"></button>`).join('')}</div>`, btn('Done', 'primary', 'data-close'), 400); },
    prompt(o) { return dlg('Load filament', `<div class="ask1">${ic('spool')}<p>Is the new colour clean?</p></div>`, btn('Yes, done', 'primary', 'data-close') + btn('Feed 20 mm more', '', 'data-more'), 440); },
    screws(o) { const hand = S.p === 2, N = hand ? ['front left', 'front right', 'back middle'] : ['front left', 'front right', 'back right', 'back left'], P = hand ? [[40, 160], [160, 160], [100, 40]] : [[40, 160], [160, 160], [160, 40], [40, 40]], T = ['✔', '⟳ 1/4', '✔', '⟲ 1/8']; o.i ??= 0; const end = hand && o.i >= N.length;
      const map = `<div class="equip mapbox"><svg class="bigmap" viewBox="0 0 200 200" role="img" aria-label="The bed screws from above"><rect x="4" y="4" width="192" height="192" fill="#131411" stroke="#44473d"/>${P.map(([x, y], i) => { const ok = hand ? i < o.i : o.done || T[i] === '✔', now = hand && i === o.i; return `<circle cx="${x}" cy="${y}" r="${now ? 17 : 14}" fill="${ok ? '#1d5a35' : now ? '#4b8df0' : hand ? '#2a2c26' : '#7a4310'}" stroke="${now ? '#fff' : 'none'}" stroke-width="2"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${ok ? '✔' : i + 1}</text>${!hand && !ok ? `<text x="${x}" y="${y + 32}" text-anchor="middle" font-size="14" fill="#f5a35c">${T[i]}</text>` : ''}`; }).join('')}</svg></div>`;
      return hand ? dlg('Bed screws', map + `<p class="midt">${end ? 'All three feel the same.' : `Turn the ${N[o.i]} screw until the paper just drags.`}</p>`, end ? btn('Done', 'primary', 'data-close') : btn('Next', 'primary', 'data-screw="next"') + btn('Stop', '', 'data-close'), 420) : dlg('Bed screws', map + `<p class="midt">${o.done ? 'Level within 0.02 mm.' : 'Turn the two marked screws, then measure again.'}</p>`, o.done ? btn('Done', 'primary', 'data-close') : btn('Measure again', 'primary', 'data-screw="again"') + btn('Close', '', 'data-close'), 420); },
    file() { const f = files[fsel]; return dlg(f.name, field('Name', f.name, 'data-fname'), ib('ok', 'Rename', 'primary', 'data-frename') + sq('load', 'Download', '', 'data-one="load"') + sq('folder', 'Move', '', 'data-one="move"') + sq('bin', 'Delete', '', 'data-one="delete"'), 440); },
    folder(o) { return dlg('Move to', `<div class="tabl">${['voron_parts', 'toolheads', 'New folder…'].map(n => `<button class="rw" data-into="${n}" style="--c:18px minmax(0,1fr)">${ic(n.startsWith('New') ? 'add' : 'folder')}<b>${n}</b></button>`).join('')}</div>`, btn('Cancel', '', 'data-close'), 400); },
    care(o) { const e = care[o.n]; return e ? dlg(e[1], `<div class="big"><b>${e[3]}</b><span><small>hours left of ${e[4]}</small></span></div>`, ib('ok', 'Done now', 'primary', 'data-cared') + btn('Remove', '', 'data-uncare'), 420) : dlg('A new reminder', field('What', '', 'data-cname placeholder="Clean the camera"') + field('Every, hours printed', 200, 'data-chours inputmode="numeric"'), ib('add', 'Add', 'primary', 'data-addcare') + btn('Cancel', '', 'data-close'), 420); },
    warns() { return dlg(warns.length ? `${warns.length} warnings` : 'No warnings', `<div class="tabl">${warns.map(([i, t, w], n) => row('18px minmax(0,1fr) 36px', `${ic(i)}<span class="nm"><b>${t}</b><small class="muted">${w}</small></span><button class="btn sq mini1" aria-label="Hide: ${t}" data-hide="${n}">${ic('x')}</button>`)).join('') || '<p class="midt ok">✔ All good</p>'}</div>`, btn('Close', 'primary', 'data-close'), 500); },
    find() { return dlg('Boards and cameras', `<div class="tabl">${DEV.map(([i, n, d, ok], k) => row('18px minmax(0,1fr) auto 36px', `${ic(i)}<span class="nm"><b>${n}</b><small class="muted">${d}</small></span>${ok ? `<span class="ok iq" title="In the config">${ic('ok')}</span>` : '<span class="git">new</span>'}${sq('copy', `Copy the id of ${n}`, 'mini1', `data-copyid="${k}"`)}`)).join('')}</div>`, ib('past', 'Look again', 'primary', 'data-look') + btn('Close', '', 'data-close'), 560); },
    cont(o) {
      o.s ??= 0; o.l ??= 74; o.x ??= 60; o.y ??= 120; o.z ??= 20; o.by ??= 1; o.prime ??= 1; o.slow ??= 1;
      const bar = `<ol class="steps">${STEPS.map((t, i) => `<li ${i === o.s ? 'aria-current="step"' : ''} class="${i < o.s ? 'did' : ''}">${t}</li>`).join('')}</ol>`, zz = (o.l * .2).toFixed(1); let b = '', f = '';
      if (o.s === 0) { b = `<div class="cont2"><div class="equip mapbox tallm">${coreAt(o.l)}<div class="equip mini2">${bedMap({ x: 100, y: 66 })}</div></div><div class="say2"><p>It stopped around layer 74. Compare it with the print, then pick the last good layer.</p>${step(o.l, 'Layer', 'data-cl', '<small> / 120</small>')}<div class="facts"><span>${ic('layers')}<b>${zz}</b> mm high</span><span>${ic('nozzle')}<b>Tool 2</b></span></div></div></div>`; f = btn('Next', 'primary', 'data-cs="1"') + ib('nozzle', 'See the G-code', 'txt', 'data-goto="3"'); }
      if (o.s === 1) { b = `<div class="heat2"><div><span class="muted">Bed</span><b>${o.hot ? 100 : 71}°</b><small class="muted">to 100°</small></div><div><span class="muted">T2</span><b>${o.hot ? 150 : 38}°</b><small class="muted">150°, no drip</small></div></div><div class="alarm lone">${ic('warn')}The bed cooled to 71°. Check that the parts still hold.</div>`; f = o.hot ? btn('They hold', 'primary', 'data-cs="2"') : ib('heat', 'Heat', 'primary', 'data-cheat'); f += btn('Back', '', 'data-cs="0"'); }
      if (o.s === 2 && !o.xy) { b = `<div class="cont2"><div class="equip mapbox">${bedMap(o)}</div><div class="say2"><p>Homing X and Y lifts the nozzle 10 mm, then goes to the edge. The height stays yours to set.</p><div class="alarm lone">${ic('warn')}Is any part taller than that? Then go by hand.</div></div></div>`; f = ib('home', 'Home X and Y', 'primary', 'data-chome') + btn('By hand', '', 'data-cxy="hand"') + btn('Back', '', 'data-cs="1"'); }
      if (o.s === 2 && o.xy === 'home') { b = `<div class="cont2"><div class="equip mapbox">${bedMap(o)}</div><div class="say2"><p>The nozzle is over the ring. Lower it until paper just drags on the print.</p><div class="hugeN">${o.z.toFixed(2)} <small>mm</small></div><div class="nudge zn">${[-1, -.1, -.01, .01, .1, 1].map(v => btn((v < 0 ? '−' : '+') + String(Math.abs(v)).replace('0.', '.'), '', `data-cz="${v}"`)).join('')}</div><p class="muted">Right at this spot only: the gantry may have sagged.</p></div></div>`; f = ib('nozzle', 'It is there', 'primary', 'data-cs="3"') + btn('Back', '', 'data-cxy=""'); }
      if (o.s === 2 && o.xy === 'hand') { const j = (t, l, i, s) => btn(t, '', `aria-label="${l}" data-cj="${i},${s}"`), g = '<span class="btn gap"></span>'; b = `<div class="cont2"><div class="equip mapbox">${bedMap(o)}</div><div class="say2"><p>Move the nozzle over the ring, down to the print, until paper just drags.</p><div class="padd">${g}${j('Y+', 'Back', 1, 1)}${g}${j('Z+', 'Up', 2, 1)}${j('X−', 'Left', 0, -1)}${sq('home', 'Home X and Y', '', 'data-chome')}${j('X+', 'Right', 0, 1)}<b class="zz">${o.z.toFixed(2)}</b>${g}${j('Y−', 'Front', 1, -1)}${g}${j('Z−', 'Down', 2, -1)}</div><div class="tog four">${[10, 1, .1, .01].map(v => btn(String(v).replace('0.', '.'), '', `data-cby="${v}" aria-pressed="${o.by === v}"`)).join('')}</div></div></div>`; f = ib('nozzle', 'It is there', 'primary', 'data-cs="3"') + btn('Back', '', 'data-cs="1"'); }
      if (o.s === 3) { b = `<div class="maps">${[['nozzle', 'Tool 2', '245°'], ['bed', 'Bed', '100°'], ['fan', 'Part fan', '60%'], ['mesh', 'Bed mesh', esc(cur().meshes[0].name)], ['layers', 'From', `layer ${o.l}, ${zz} mm`]].map(([i, n, v]) => row('18px minmax(0,1fr) auto', `${ic(i)}<span class="muted">${n}</span><b>${v}</b>`)).join('')}</div><div class="tog">${ib('flow', 'Prime first', '', `data-tog aria-pressed="true"`)}${ib('speed', 'First layer slow', '', 'data-tog aria-pressed="true"')}</div>`; f = ib('play', 'Continue', 'primary', 'data-cgo') + btn('Back', '', 'data-cs="2"'); }
      return dlg('Continue the print', bar + b, f, 720);
    },
  });
  const spoolWas = dialogs.spool; dialogs.spool = o => spoolWas(o).replace('</div></div><footer>', () => `</div>${ib('spool', 'Pause when it runs out', '', `data-watch="${o.t}" aria-pressed="${!!cur().watch[o.t]}"`)}</div><footer>`);
  const againWas = dialogs.again; dialogs.again = o => { const n = files[o.f].name, bad = n === 'filter_housing'; return againWas(o).replace('</div><footer>', () => `${field('Note', notes[n] || '', `data-note="${n}" placeholder="What to remember"`)}</div><footer>`).replace('<footer>', '<footer>' + (bad ? ib('play', 'Continue it…', '', 'data-open="cont"') : '')); };
  const startWas = dialogs.start; dialogs.start = o => startWas(o).replace('</div></div><footer>', () => `${step(copies, 'Copies', 'data-copies', '<small> ×</small>')}</div></div><footer>`);
  const bulk = (l, v) => { const names = l.length === 1 ? files[l[0]].name : l.length + ' files'; if (!l.length) return; if (v === 'queue') { l.forEach(i => queue.push(i)); many = null; render(); toast(`${names} in the queue`); } else if (v === 'load') toast(`Downloads ${names}`); else if (v === 'move') open('folder', { l }); else open('sure', { t: `Delete ${names}?`, b: 'This cannot be undone.', y: 'Delete', a: 'files', l }); };
  const drop = l => { const gone = new Set(l), keep = files.map((_, i) => i).filter(i => !gone.has(i)); if (!keep.length) return toast('Keep at least one file in this demo'); queue = queue.filter(i => !gone.has(i)).map(i => keep.indexOf(i)); files = keep.map(i => files[i]); fsel = 0; many = null; render(); };
  Object.assign(byData, units);
  const yesWas = byData.yes;
  Object.assign(byData, {
    push: () => { pushed(cur().git); again(); toast('All in git'); },
    yes: () => { const d = S.dlg; if (d.a === 'files') { close(); drop(d.l); toast('Deleted'); } else yesWas(); },
    open: v => { if (S.dlg?.k === 'again') keepNote(); open(v); }, part: v => { S.dlg.part = +v; again(); }, skip: () => { const i = S.dlg.part; cur().skip.add(i); close(); send(`EXCLUDE_OBJECT NAME=bracket_${i + 1}`); render(); toast(`Part ${i + 1} is skipped`); },
    stopl: v => { S.dlg.l = Math.max(75, Math.min(120, S.dlg.l + +v)); again(); }, stopw: v => { S.dlg.w = v; again(); }, addstop: () => { const d = S.dlg, s = cur().stops; cur().stops = [...s.filter(k => k[0] !== d.l), [d.l, d.w]].sort((a, b) => a[0] - b[0]); send(`SET_PAUSE_AT_LAYER LAYER=${d.l}`); render(); }, unstop: v => { cur().stops.splice(+v, 1); render(); },
    limreset: () => { cur().lim = Object.fromEntries(LIM.map(l => [l[0], l[2]])); cur().ratio = { speed: 100, flow: 100 }; again(); }, limgit: () => { const c = cur().lim; open('togit', { t: 'Limits for git', d: `<span class="o">printers/v2-4/printer.cfg</span>\n<span class="a">+ max_velocity: ${c.speed}</span>\n<span class="a">+ max_accel: ${c.accel}</span>\n<span class="a">+ square_corner_velocity: ${c.corner}</span>\n<span class="a">+ pressure_advance: ${c.pa}</span>\n<span class="a">+ retract_length: ${c.pull}</span>` }); },
    kind: v => { view.kind = v; view.on = new Set(SENS[v].slice(0, 3).map(s => s[0])); again(); }, sens: v => { view.on.has(v) ? view.on.size > 1 && view.on.delete(v) : view.on.add(v); S.dlg ? again() : render(); },
    watch: v => { cur().watch[v] = !cur().watch[v]; send(`SET_FILAMENT_SENSOR SENSOR=tool${v} ENABLE=${+cur().watch[v]}`); S.dlg ? again() : render(); }, light: v => { cur().light = +v; send(`SET_LED LED=case ${LIGHT[v]}`); again(); }, more: () => { send('G1 E20 F300'); toast('Feeding 20 mm'); },
    screw: v => { v === 'next' ? S.dlg.i++ : S.dlg.done = true; again(); }, many: () => { many = many ? null : new Set(); render(); }, file: v => { if (many) many.has(+v) ? many.delete(+v) : many.add(+v); else fsel = +v; render(); }, bulk: v => bulk([...many], v), one: v => { const l = [fsel]; close(); bulk(l, v); },
    into: v => { const l = S.dlg.l || []; close(); if (v.startsWith('New')) return toast('Asks for a name'); drop(l); toast(`Moved to ${v}`); }, frename: () => { const n = q('[data-fname]').value.trim(), f = files[fsel]; if (n) { f.row = f.row.replace(`<b>${f.name}</b>`, `<b>${esc(n)}</b>`); f.name = n; } close(); render(); },
    copies: v => { copies = Math.max(1, Math.min(20, copies + +v)); again(); }, queue: () => { const f = S.dlg.f ?? fsel; close(); for (let i = 0; i < copies; i++) queue.push(f); toast(`${copies > 1 ? copies + ' × ' : ''}${files[f].name} in the queue`); copies = 1; render(); },
    care: v => open('care', { n: +v }), cared: () => { const e = care[S.dlg.n]; e[2] = 0; e[3] = e[4]; if (e[1] === 'Grease rails') warns = warns.filter(w => !/rails/.test(w[1])); close(); render(); toast('Counting from zero'); }, uncare: () => { care.splice(S.dlg.n, 1); close(); render(); }, addcare: () => { const n = q('[data-cname]').value.trim() || 'Clean the camera', h = Math.max(1, parseInt(q('[data-chours]').value) || 200); care = [...care, ['clock', n, 0, h, h]].slice(-6); close(); render(); },
    hide: v => { warns.splice(+v, 1); render(); }, copyid: v => toast(`Copied the id of ${DEV[v][1]}`), look: () => toast('One board is not in the config'),
    cl: v => { S.dlg.l = Math.max(1, Math.min(120, S.dlg.l + +v)); again(); }, cs: v => { S.dlg.s = +v; again(); }, cheat: () => { S.dlg.hot = 1; again(); send('M140 S100'); }, cby: v => { S.dlg.by = +v; again(); }, cj: v => { const [i, s] = v.split(',').map(Number), d = S.dlg, k = 'xyz'[i]; d[k] = Math.max(k === 'z' ? 0 : 6, Math.min(194, Math.round((d[k] + s * d.by * (k === 'y' ? -1 : 1)) * 100) / 100)); again(); }, chome: () => { Object.assign(S.dlg, { x: 100, y: 66, xy: 'home' }); send('G28 X Y'); again(); toast('X and Y are home'); }, cxy: v => { S.dlg.xy = v; again(); }, cz: v => { S.dlg.z = Math.max(0, Math.round((S.dlg.z + +v) * 100) / 100); again(); },
    cgo: () => { const l = S.dlg.l, c = cur(); close(); c.halt = ''; c.paused = false; send(`SET_KINEMATIC_POSITION Z=${(l * .2).toFixed(1)} SET_HOMED=Z`); go({ pg: 0 }); toast(`Printing again from layer ${l}`); },
  });
  Object.assign(byWords, { 'Measure': () => open('screws'), 'Add': () => open('stops') });
  const runWas = run; run = x => { runWas(x); if (x.name === 'Load filament') open('prompt'); };
  const keepNote = () => { const n = q('[data-note]'); if (n) notes[n.dataset.note] = n.value.trim(); };
  function drawSensors(e) { const l = SENS[view.kind].filter(s => view.on.has(s[0])), P = (s, i) => Array.from({ length: 61 }, (_, t) => [t - 60, Math.max(0, s[2] + s[3] * (Math.sin(t / 7 + i * 2) + .4 * Math.sin(t / 2.3 + i)) - (s[0] === 'T2' && t < 14 ? (14 - t) * 6 : 0))]), top = Math.max(...l.map(s => s[2])) * 1.15, st = [20, 50, 100, 2000, 4000].find(v => top / v < 6) || 5000; chart(e, { name: 'The last hour', x: [-60, 0], r: [0, top], xt: [-50, -40, -30, -20, -10], yt: Array.from({ length: Math.floor(top / st) }, (_, i) => (i + 1) * st), y: 1, xu: 'min', fmt: v => v.toFixed(view.kind === 'Heat' ? 1 : 0) + UNIT[view.kind], lines: l.map((s, i) => ({ n: s[0], c: s[1], p: P(s, i) })) }); }

  function click(e) {
    let t = e.target; if (t.closest('a')) e.preventDefault();
    const el = t.closest('button,a,[data-open],[data-part],[data-view],[data-p],.rw'); if (!el || !root.contains(el)) { if (t.classList.contains('veil')) close(); return; }
    if (t.closest('.tl') && !t.closest('.acts')) { return byData.p(t.closest('.tl').dataset.p, el, e); }
    for (const k of Object.keys(el.dataset)) if (byData[k]) return byData[k](el.dataset[k], el, e);
    const words = (el.getAttribute('aria-label') || el.textContent).trim(), tile = el.closest('.tl')?.dataset.p;
    if (byWords[words]) return byWords[words](el, +(tile || S.p));
    if (el.matches('.otool')) return open('spool', { t: [...el.parentNode.children].indexOf(el) });
    if (el.closest('.again')) return open('start', { f: Math.max(0, files.findIndex(f => f.name.startsWith(el.querySelector('b').textContent))) });
    if (el.matches('.past')) return open('again', { f: Math.max(0, files.findIndex(f => f.name === el.querySelector('b').textContent)) });
    if (el.matches('.cmds')) { const i = q('.term input'); i.value = el.querySelector('b').textContent + ' '; i.focus(); return; }
    if (el.closest('.tog') && S.pg === 6) { const on = el.getAttribute('aria-pressed') !== 'true'; el.setAttribute('aria-pressed', on); all('.term .screen>div').forEach(d => { const mine = !!d.querySelector('b'); if ((words === 'Mine') === mine && words !== 'Temps') d.hidden = !on; }); return; }
    if (el.closest('.tabs')) { [...el.parentNode.children].forEach(b => b.setAttribute('aria-pressed', b === el)); if (S.pg === 3) lineKinds(words); return; }
    if (el.matches('.kinds')) { const on = el.getAttribute('aria-pressed') === 'true'; el.setAttribute('aria-pressed', !on); el.style.opacity = on ? 1 : .45; const c = { Walls: '#d28e05', Infill: '#e76624' }[el.querySelector('span').textContent]; if (c) q(`.gv .pic path[stroke="${c}"]`).style.opacity = on ? 1 : 0; return; }
    if (/^Restart /.test(words)) return toast(words.replace('Restart ', '') + ' is back');
    if (el.matches('.files')) return toast('Opens the folder');
  }
  function lineKinds(w) { const v = { Line: D.kinds, Tool: [['Tool 2', FIL.blue, 78], ['Tool 4', FIL.white, 4], ['Tool 3', FIL.yellow, 18]], Speed: [['300 mm/s', '#e76624', 38], ['150 mm/s', '#d28e05', 44], ['50 mm/s', '#338ced', 18]], Flow: [['24 mm³/s', '#e76624', 22], ['14 mm³/s', '#d28e05', 58], ['5 mm³/s', '#338ced', 20]] }[w], h = q('.kinds')?.parentNode; if (h) h.innerHTML = v.map(([n, c, p]) => `<button class="rw kinds" aria-pressed="false" style="--k:${c}"><i class="sw"></i><span>${n}</span><div class="mini"><i style="width:${p}%;--k:${c}"></i></div><span class="r muted">${p}%</span></button>`).join(''); }

  // ---- Dragging: sliders, layers, and panels in the edit mode
  function down(e) {
    wake(); const t = e.target, rail = t.closest('.rail2'), core = t.closest('.gv .co'), grab = t.closest('.grab');
    if (rail) { drag = { m: ev => setRail(rail, Math.round(fill(rail, ev) * 100)) }; drag.m(e); }
    else if (core) { drag = { m: ev => { const r = core.getBoundingClientRect(); layer = Math.max(1, Math.min(120, Math.round(120 * (1 - (ev.clientY - r.top) / r.height)))); const f = q('.bar [aria-pressed]'); f?.setAttribute('aria-pressed', 'false'); paintLayer(); } }; drag.m(e); }
    else if (grab && !t.closest('button')) {
      const pan = grab.closest('.pan'), id = pan.dataset.id, k = cls(), from = lay(), me = from.find(o => o.id === id), b = q('.board').getBoundingClientRect(), cw = b.width / COLS, ch = b.height / ROWS, sx = e.clientX, sy = e.clientY, size = !!t.closest('.corner'); let last = '', good = null;
      pan.classList.add('held');
      drag = { m: ev => {
        const dx = (ev.clientX - sx) / cw, dy = (ev.clientY - sy) / ch; let to;
        if (size) { const w = me.w + dx, h = me.h + dy, s = sizesOf(id, k).slice().sort((a, c) => Math.hypot(a[0] - w, a[1] - h) - Math.hypot(c[0] - w, c[1] - h))[0]; to = { ...me, w: s[0], h: s[1] }; to.x = Math.min(to.x, COLS - to.w + 1); to.y = Math.min(to.y, ROWS - to.h + 1); }
        else to = { ...me, x: Math.max(1, Math.min(COLS - me.w + 1, Math.round(me.x + dx))), y: Math.max(1, Math.min(ROWS - me.h + 1, Math.round(me.y + dy))) };
        const key = [to.x, to.y, to.w, to.h] + ''; if (key === last) return; last = key; const r = place(from, to, k); pan.classList.toggle('no', !r); good = r || good;
        if (r) for (const o of r) { const el = q(`.pan[data-id="${o.id}"]`); el.style.gridArea = `${o.y}/${o.x}/span ${o.h}/span ${o.w}`; }
      }, up: () => { if (good) cur().lay[k] = good; render(); } };
    } else return;
    e.preventDefault(); root.setPointerCapture?.(e.pointerId);
  }
  function key(e) {
    wake(); if (e.key === 'Escape') { if (S.dlg) close(); else if (S.edit) byData.act('done'); return; }
    const t = e.target, g = t.closest?.('.grab');
    if (e.key === 'Enter' && t.matches('input')) { const v = t.value.trim(); if (t.closest('.ask') && v) { send(v); log(answer(v), 'o'); t.value = ''; hints(''); e.preventDefault(); } else if (t.closest('.dlg')) q('.dlg footer .btn')?.click(); return; }
    if (e.key === 'Tab' && t.closest('.term') && t.value) { const c = CMDS.find(x => x[0].startsWith(t.value.toUpperCase())); if (c) { t.value = c[0] + ' '; e.preventDefault(); } return; }
    if ((e.key === 'Enter' || e.key === ' ') && t.matches('[data-open],[data-part]')) { click(e); return; }
    if ((e.key === 'Enter' || e.key === ' ') && t.matches('[data-view]')) { byData.view(t.dataset.view); return; }
    if (t.matches('.rail2[data-fan]') && /^Arrow/.test(e.key)) { setRail(t, Math.max(0, Math.min(100, cur().fans[t.dataset.fan] + (/Right|Up/.test(e.key) ? 5 : -5)))); e.preventDefault(); return; }
    if (g && t === g) { const id = g.closest('.pan').dataset.id, me = lay().find(o => o.id === id), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; let done = false;
      if (d) { for (let n = 1; n < 12 && !done; n++) { const r = place(lay(), { ...me, x: me.x + d[0] * n, y: me.y + d[1] * n }, cls()); if (r) { done = setLay(r); } } }
      else if ('+-='.includes(e.key)) { const l = sizesOf(id, cls()).slice().sort((a, b) => a[0] * a[1] - b[0] * b[1]), i = l.findIndex(s => s[0] === me.w && s[1] === me.h) + (e.key === '-' ? -1 : 1); if (l[i]) resize(id, ...l[i]); done = true; }
      else if (e.key === 'Delete' || e.key === 'Backspace') { byData.off(id); done = true; }
      if (done || d) { e.preventDefault(); q(`.pan[data-id="${id}"] .grab`)?.focus(); } }
  }
  const hints = v => { const h = q('.cmds')?.closest('.card'); if (!h) return; const l = CMDS.filter(c => c[0].includes(v.toUpperCase().trim())).slice(0, 7); h.querySelectorAll('.cmds').forEach(b => b.remove()); h.querySelector('h2').textContent = v ? v.toUpperCase() + '…' : 'Commands'; h.insertAdjacentHTML('beforeend', l.map(c => `<button class="rw cmds"><span><b>${c[0]}</b><small>${c[1]}</small></span></button>`).join('')); };
  function input(e) {
    const t = e.target, again = (s) => { const p = t.selectionStart; render(); const n = q(s); n.focus(); n.setSelectionRange(p, p); };
    if (t.closest('.term')) hints(t.value); else if (t.getAttribute('aria-label') === 'Find a file') { ffind = t.value; again('.bar .field'); } else if (t.getAttribute('aria-label') === 'Find a macro') { mfind = t.value; again('.find .field'); }
    else if (t.dataset.arg) { const s = t.closest('.sheet'), x = macros().find(m => m.name === (S.dlg?.m || macro)); s.querySelector('[data-cmd]').textContent = cmd(x) + [...s.querySelectorAll('[data-arg]')].filter(i => i.value).map(i => ` ${i.dataset.arg.toUpperCase()}=${i.value}`).join(''); }
    else if (t.dataset.lim) { cur().lim[t.dataset.lim] = +t.value || 0; } else if (t.closest('.ht')) cur().targets[t.getAttribute('aria-label').split(' ')[0]] = +t.value || 0;
  }
  // The temperatures move once someone uses the page
  function wake() { if (awake) return; awake = true; const t = setInterval(() => { if (!root.isConnected) return clearInterval(t); if (S.p && !S.pg) all('.ht').forEach(tick); }, 1000); }
  function tick(r) {
    const n = r.querySelector('.name').textContent, b = r.querySelector(':scope>b'), i = r.querySelector('input'), key = S.p + n, now = heat[key] ?? parseFloat(b.textContent), goal = i ? (+i.value || (S.p === 2 ? 23 : 30)) : now, d = goal - now, v = heat[key] = now + (Math.abs(d) < 1.5 ? d * .4 : Math.sign(d) * Math.min(3, Math.abs(d) * .12 + .6)) + (Math.random() - .5) * .16;
    b.textContent = v.toFixed(1) + '°'; const f = r.querySelector('.f'), u = r.querySelector('.u'); if (!u) return; const [lo, hi] = S.p === 2 ? [15, 260] : SCALE[n] || [15, 260];
    const ys = line[key] || (line[key] = Array.from({ length: 121 }, (_, k) => { const m = u.getAttribute('d').match(/[\d.]+ ([\d.]+)/g); return m.length > 60 ? +m[k].split(' ')[1] : 36; })); ys.shift(); ys.push(Math.max(2, Math.min(44, 42 - 40 * (v - lo) / (hi - lo)))); const dd = 'M' + ys.map((y, k) => `${k * 5} ${y.toFixed(1)}`).join('L'); u.setAttribute('d', dd); f.setAttribute('d', dd + 'V44H0Z');
  }
  const heat = {}, line = {};
  root.addEventListener('click', click); root.addEventListener('pointerdown', down); root.addEventListener('pointermove', e => drag?.m(e)); const up = () => { const d = drag; drag = null; d?.up?.(); }; root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('keydown', key); root.addEventListener('input', input);
  let was = cls() + upright(); new ResizeObserver(() => { const n = cls() + upright(); if (n === was) drawCharts(); if (n !== was && !drag) { was = n; if (S.edit && cls() === 'phone') S.edit = false; render(); } }).observe(root);
  render(); root.proto = { S, state, place, add, go, open, render, lay, sizesOf, PANELS };
}
window.Proto = { mount };
})();
