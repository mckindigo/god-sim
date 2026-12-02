/* Sprite loading with code-drawn fallbacks.
   Every sprite name below is looked up as assets/<name>.png. If the file is missing, a code-drawn placeholder is used.
   See ASSETS.md for the exact list and sizes. */
(function (root) {
'use strict';
const FRAMES = 2; // walk frames for people (horizontal strip)
// name -> [width, height, frames]
const LIST = {};
for (let i = 0; i < 4; i++) LIST['grass_' + i] = [32, 32, 1];
for (let i = 0; i < 2; i++) LIST['water_' + i] = [32, 32, 1];
for (let i = 0; i < 2; i++) LIST['tree_' + i] = [32, 40, 1];
LIST.bush_full = [32, 32, 1]; LIST.bush_empty = [32, 32, 1];
for (let i = 0; i < 4; i++) LIST['field_' + i] = [32, 32, 1];
LIST.field_ripe = [32, 32, 1]; LIST.house = [32, 40, 1]; LIST.hall = [32, 44, 1];
LIST.fire_0 = [32, 32, 1]; LIST.fire_1 = [32, 32, 1];
for (const n of ['adult_m', 'adult_f', 'child', 'elder']) LIST[n] = [32, 32, FRAMES];
for (const n of ['icon_crown', 'icon_sick', 'icon_sword']) LIST[n] = [16, 16, 1];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; }
const R = (x, c, a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
function ell(x, cx, cy, rx, ry, col) { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 6.2832); x.fill(); }

const GEN = {
  grass(c, x, n) { const v = +n.split('_')[1]; const base = ['#8dc466', '#8bc264', '#8fc668', '#8cc365'][v]; x.fillStyle = base; x.fillRect(0, 0, 32, 32); const r = rng(77 + v * 31);
    for (let i = 0; i < 9; i++) { x.fillStyle = r() < 0.5 ? '#7db556' : '#a0d577'; x.fillRect((r() * 15 | 0) * 2, (r() * 15 | 0) * 2, 2, 2); }
    if (v === 3) { x.fillStyle = '#fff6c8'; x.fillRect(20, 10, 2, 2); x.fillStyle = '#e8b0c8'; x.fillRect(8, 22, 2, 2); } },
  water(c, x, n) { const v = +n.split('_')[1]; x.fillStyle = '#4b8fc9'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#6aaee0';
    for (let i = 0; i < 3; i++) { const yy = 5 + i * 10, o = v ? 4 : 0; x.fillRect((4 + o + i * 6) % 28, yy, 8, 2); x.fillRect((18 + o + i * 3) % 26, yy + 4, 5, 2); }
    x.fillStyle = '#3d7fb8'; x.fillRect(0, 31, 32, 1); },
  tree(c, x, n) { const v = +n.split('_')[1]; ell(x, 16, 37, 9, 3, 'rgba(0,0,0,0.18)'); R(x, c, 13, 24, 6, 14, '#6b4423'); R(x, c, 13, 24, 2, 14, '#7d5230');
    const g1 = v ? '#2f8a45' : '#2b7d3f', g2 = v ? '#3fa557' : '#38994c', g3 = v ? '#58c06f' : '#4fb264';
    ell(x, 16, 18, 13, 11, g1); ell(x, 11, 15, 8, 8, g2); ell(x, 21, 14, 8, 7, g2); ell(x, 15, 10, 7, 6, g3); x.fillStyle = g3; x.fillRect(9, 12, 2, 2); x.fillRect(20, 9, 2, 2); },
  bush(c, x, n) { ell(x, 16, 26, 11, 3, 'rgba(0,0,0,0.15)'); ell(x, 16, 20, 12, 9, '#2f8a45'); ell(x, 11, 18, 7, 6, '#3fa557'); ell(x, 21, 18, 7, 6, '#3fa557');
    if (n === 'bush_full') { x.fillStyle = '#d93a4a'; for (const [a, b] of [[9, 16], [15, 12], [21, 17], [13, 22], [20, 22], [7, 21]]) x.fillRect(a, b, 3, 3); x.fillStyle = '#ff8a8a'; x.fillRect(10, 16, 1, 1); x.fillRect(16, 12, 1, 1); } },
  field(c, x, n) { x.fillStyle = '#9a6b3d'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#7e5430'; for (let i = 0; i < 4; i++) x.fillRect(0, 3 + i * 8, 32, 3);
    const st = n === 'field_ripe' ? 4 : +n.split('_')[1]; const r = rng(5);
    for (let row = 0; row < 4; row++) for (let k = 0; k < 5; k++) { const px = 3 + k * 6 + (row % 2) * 2, py = 3 + row * 8; if (st === 0) { x.fillStyle = '#6ea84a'; x.fillRect(px, py + 1, 2, 2); } else if (st < 4) { x.fillStyle = '#58b04a'; x.fillRect(px, py + 2 - st, 2, 1 + st * 2); } else { x.fillStyle = '#e6c04a'; x.fillRect(px, py - 3, 2, 8); x.fillStyle = '#f5da6a'; x.fillRect(px - 1, py - 4, 4, 3); } } },
  house(c, x) { ell(x, 16, 37, 13, 3, 'rgba(0,0,0,0.18)'); R(x, c, 4, 18, 24, 18, '#e8d4a8'); R(x, c, 4, 18, 24, 2, '#f2e2bd'); R(x, c, 4, 34, 24, 2, '#c9b184');
    x.fillStyle = '#8d2a38'; x.beginPath(); x.moveTo(1, 20); x.lineTo(16, 4); x.lineTo(31, 20); x.closePath(); x.fill(); x.fillStyle = '#a63647'; x.beginPath(); x.moveTo(5, 19); x.lineTo(16, 7); x.lineTo(16, 19); x.closePath(); x.fill();
    R(x, c, 13, 26, 7, 10, '#6b4423'); R(x, c, 7, 24, 5, 5, '#7fb5d8'); R(x, c, 21, 24, 5, 5, '#7fb5d8'); R(x, c, 9, 24, 1, 5, '#e8d4a8'); R(x, c, 23, 24, 1, 5, '#e8d4a8'); },
  hall(c, x) { ell(x, 16, 41, 15, 3, 'rgba(0,0,0,0.2)'); R(x, c, 2, 22, 28, 20, '#cdb88c'); R(x, c, 2, 40, 28, 2, '#a99568');
    x.fillStyle = '#5a3320'; x.beginPath(); x.moveTo(-1, 24); x.lineTo(16, 4); x.lineTo(33, 24); x.closePath(); x.fill(); x.fillStyle = '#7a4a2d'; x.beginPath(); x.moveTo(4, 23); x.lineTo(16, 8); x.lineTo(16, 23); x.closePath(); x.fill();
    R(x, c, 12, 28, 9, 14, '#4a2a18'); R(x, c, 5, 28, 4, 6, '#7fb5d8'); R(x, c, 24, 28, 4, 6, '#7fb5d8'); R(x, c, 15, 1, 2, 8, '#6b4423'); },
  fire(c, x, n) { const v = +n.split('_')[1]; x.clearRect(0, 0, 32, 32); const o = v ? 2 : 0; x.fillStyle = '#e8501a'; x.beginPath(); x.moveTo(6, 30); x.lineTo(10 + o, 12); x.lineTo(14, 22); x.lineTo(18 - o, 4); x.lineTo(23, 22); x.lineTo(26, 14 + o); x.lineTo(28, 30); x.closePath(); x.fill();
    x.fillStyle = '#ffb830'; x.beginPath(); x.moveTo(11, 30); x.lineTo(15, 16 + o); x.lineTo(17, 24); x.lineTo(20, 12); x.lineTo(23, 30); x.closePath(); x.fill(); x.fillStyle = '#fff1a0'; x.fillRect(15, 24, 4, 6); },
  person(c, x, n) {
    const kind = n.slice(7 - 0); const type = n; const child = type === 'child', elder = type === 'elder', fem = type === 'adult_f';
    for (let f = 0; f < 2; f++) { const ox = f * 32, bob = f ? -1 : 0, sc = child ? 0.75 : 1; const top = child ? 8 : 4;
      x.save(); x.translate(ox, 0);
      ell(x, 16, 28, child ? 6 : 8, 2.5, 'rgba(0,0,0,0.2)');
      const skin = '#f0c9a0', cloth = fem ? '#b04a5c' : child ? '#e0b040' : elder ? '#8a8f9a' : '#4a76b0', dark = fem ? '#8a3646' : child ? '#bf9230' : elder ? '#6e737d' : '#365a8a';
      const legY = 22 + (child ? 0 : 0);
      x.fillStyle = '#5a3a20'; x.fillRect(12 + (f ? 1 : 0), legY + bob * 0, 3, 6 - (child ? 2 : 0)); x.fillRect(17 - (f ? 1 : 0), legY, 3, 6 - (child ? 2 : 0));
      const bh = child ? 9 : 12, by = (child ? 18 : 12) + bob; x.fillStyle = cloth; x.fillRect(11, by, 10, bh); x.fillStyle = dark; x.fillRect(11, by + bh - 3, 10, 3); if (fem) { x.fillRect(10, by + bh - 4, 12, 4); }
      x.fillStyle = skin; x.fillRect(9, by + 1, 2, 7); x.fillRect(21, by + 1, 2, 7);
      const hy = (child ? 8 : 3) + (child ? 4 : 4) + bob; x.fillStyle = skin; x.fillRect(12, hy + (child ? 2 : 0), 8, 8); x.fillStyle = '#222'; x.fillRect(14, hy + 3 + (child ? 2 : 0), 1, 2); x.fillRect(17, hy + 3 + (child ? 2 : 0), 1, 2);
      x.fillStyle = elder ? '#e8e8ee' : fem ? '#7a3b1e' : child ? '#c48a3a' : '#4a2e18'; x.fillRect(11, hy - 1 + (child ? 2 : 0), 10, 3); if (fem || elder) x.fillRect(11, hy + 1 + (child ? 2 : 0), 2, 6); if (fem) x.fillRect(19, hy + 1, 2, 6);
      x.restore(); }
  },
  icon(c, x, n) { x.clearRect(0, 0, 16, 16); if (n === 'icon_crown') { x.fillStyle = '#f2c230'; x.fillRect(2, 8, 12, 5); x.fillRect(2, 4, 3, 5); x.fillRect(6.5, 2, 3, 7); x.fillRect(11, 4, 3, 5); x.fillStyle = '#c9971a'; x.fillRect(2, 12, 12, 1); } else if (n === 'icon_sick') { x.fillStyle = '#5bc04a'; x.fillRect(6, 2, 4, 12); x.fillRect(2, 6, 12, 4); x.fillStyle = '#2f7d2a'; x.fillRect(7, 3, 2, 10); } else { x.fillStyle = '#d0d4dc'; x.fillRect(7, 1, 2, 10); x.fillStyle = '#7a4a2d'; x.fillRect(4, 11, 8, 2); x.fillRect(7, 13, 2, 3); } }
};
function fallback(name) {
  const [w, h, fr] = LIST[name]; const [c, x] = mk(w * fr, h); const k = name.split('_')[0];
  if (name.startsWith('icon_')) GEN.icon(c, x, name); else if (GEN[k]) GEN[k](c, x, name); else if (['adult', 'child', 'elder'].includes(k)) GEN.person(c, x, name);
  return c;
}
const store = {}; // name -> {src, frames, w, h, custom}
function ready(name) { return store[name]; }
function load() {
  const names = Object.keys(LIST);
  for (const n of names) { const [w, h, fr] = LIST[n]; store[n] = { src: fallback(n), frames: fr, w, h, custom: false }; }
  // assets/manifest.json lists the PNGs that exist, e.g. {"files": ["tree_0", "house"]} or {"all": true}. Avoids 404 noise for missing art.
  return fetch('assets/manifest.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : { files: [] }).catch(() => ({ files: [] })).then(m => {
    const want = m.all ? names : (m.files || []).map(f => f.replace(/\.png$/, '')).filter(f => LIST[f]);
    return loadList(want, names.length);
  });
}
function loadList(names, total) {
  const jobs = names.map(n => new Promise(res => {
    const [w, h, fr] = LIST[n];
    const img = new Image();
    img.onload = () => { const fw = fr > 1 ? Math.round(img.width / fr) : img.width; store[n] = { src: img, frames: fr > 1 ? Math.max(1, Math.round(img.width / 32)) : 1, w: fr > 1 ? 32 : img.width, h: img.height, custom: true }; res(true); };
    img.onerror = () => res(false);
    img.src = 'assets/' + n + '.png';
  }));
  return Promise.all(jobs).then(r => ({ total, custom: r.filter(Boolean).length }));
}
root.Assets = { LIST, load, get: (n) => store[n], fallback };
})(window);
