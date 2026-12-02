(function () {
'use strict';
const { Sim, TPS, DAY, YEAR, W, H, AGE_ADULT, AGE_ELDER } = window.GodSim;
const T = 32;
const qs = new URLSearchParams(location.search);
const seed = parseInt(qs.get('seed')) || 1234, nVil = Math.min(3, Math.max(1, parseInt(qs.get('villages')) || 2));
window.__errors = [];
window.addEventListener('error', e => window.__errors.push(String(e.message)));
const $ = (s) => document.querySelector(s), el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const esc = (s) => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

let sim = new Sim({ seed, villages: nVil });
const canvas = $('#game'), R = new window.Renderer(canvas);
let speed = parseInt(qs.get('speed') || '1'); if (![0, 1, 3, 10, 30].includes(speed)) speed = 1;
let tool = 'inspect', sel = null, filter = 'all', follow = false, history = [], lastHist = -1;
const TOOLS = [
  { id: 'inspect', ic: '🖐', name: 'Inspect', key: '1', r: 0 },
  { sep: 1 },
  { id: 'rain', ic: '🌧', name: 'Rain', key: '2', r: 9, color: 'rgba(110,160,230,1)' },
  { id: 'lightning', ic: '⚡', name: 'Lightning', key: '3', r: 1.3, color: 'rgba(255,240,120,1)' },
  { id: 'bless', ic: '✨', name: 'Bless', key: '4', r: 6, color: 'rgba(255,215,90,1)' },
  { id: 'harvest', ic: '🍇', name: 'Bountiful harvest', key: '5', r: 5, color: 'rgba(110,200,110,1)' },
  { id: 'spawn', ic: '🧍', name: 'Spawn person', key: '6', r: 0.8, color: 'rgba(255,255,255,1)' },
  { sep: 1 },
  { id: 'plague', ic: '☠️', name: 'Plague', key: '7', r: 7, color: 'rgba(110,170,60,1)' },
  { id: 'fire', ic: '🔥', name: 'Fire', key: '8', r: 3, color: 'rgba(240,110,40,1)' },
];
// ---------- UI build ----------
function buildTools() {
  const box = $('#tools'); box.innerHTML = '';
  for (const t of TOOLS) { if (t.sep) { box.appendChild(el('div', 'sep')); continue; } const b = el('button', t.id === tool ? 'on' : '', '<span class="ic">' + t.ic + '</span><span>' + t.name + '</span><span class="k">' + t.key + '</span>'); b.dataset.tool = t.id; b.title = t.name; b.onclick = () => setTool(t.id); box.appendChild(b); }
}
function setTool(id) { tool = id; document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.tool === id)); const t = TOOLS.find(x => x.id === id); R.brush = t && t.r ? { r: t.r, color: t.color } : null; canvas.style.cursor = id === 'inspect' ? 'default' : 'crosshair'; }
function setSpeed(s) { speed = s; document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.speed === s)); }
document.querySelectorAll('#speed button').forEach(b => b.onclick = () => setSpeed(+b.dataset.speed));
document.querySelectorAll('#filters button').forEach(b => b.onclick = () => { filter = b.dataset.f; document.querySelectorAll('#filters button').forEach(x => x.classList.toggle('on', x === b)); lastLogKey = ''; });
$('#btn-gear').onclick = () => { $('#in-seed').value = seed; $('#in-vil').value = nVil; $('#gear').classList.remove('hidden'); };
$('#btn-gear-close').onclick = () => $('#gear').classList.add('hidden');
$('#btn-new').onclick = () => { const s = parseInt($('#in-seed').value) || 1234, v = $('#in-vil').value; const u = new URLSearchParams(location.search); u.set('seed', s); u.set('villages', v); location.search = u.toString(); };
$('#btn-help').onclick = () => $('#help').classList.remove('hidden');
$('#btn-help-close').onclick = () => { $('#help').classList.add('hidden'); try { localStorage.setItem('godsim_help', '1'); } catch (e) { } };
if (qs.get('ui') === '0') $('#ui').classList.add('off');
let seen = false; try { seen = !!localStorage.getItem('godsim_help'); } catch (e) { }
if (seen || qs.get('ui') === '0' || qs.get('help') === '0') $('#help').classList.add('hidden'); else $('#help').classList.remove('hidden');
function applyScale() { const s = Math.max(0.8, Math.min(1.6, window.innerHeight / 1080)); document.documentElement.style.fontSize = (16 * s) + 'px'; }
function onResize() { applyScale(); R.resize(); R.clampCam(); }
window.addEventListener('resize', onResize);

// ---------- input ----------
let drag = null;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, cx: R.cam.x, cy: R.cam.y, moved: false, btn: e.button }; });
canvas.addEventListener('pointermove', e => {
  R.mouse = { x: e.clientX, y: e.clientY };
  if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true; if (drag.moved) { R.cam.x = drag.cx - dx / R.cam.z; R.cam.y = drag.cy - dy / R.cam.z; R.clampCam(); follow = false; } }
  const w = R.screenToWorld(e.clientX, e.clientY); const p = R.personAt(w.x, w.y, 0.8); R.hoverP = p; const tip = $('#tip');
  if (p && !drag?.moved) { tip.classList.remove('hidden'); tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; tip.innerHTML = '<b>' + esc(p.name) + '</b> · ' + Math.floor(p.age) + ' · ' + (p.job || (p.age < AGE_ADULT ? 'child' : 'idle')) + '<br><i>' + esc(p.thought) + '</i>'; } else tip.classList.add('hidden');
});
canvas.addEventListener('pointerleave', () => { R.mouse = null; $('#tip').classList.add('hidden'); R.hoverP = null; });
canvas.addEventListener('pointerup', e => {
  const d = drag; drag = null; if (!d || d.moved) return;
  const w = R.screenToWorld(e.clientX, e.clientY);
  if (d.btn === 2 || tool === 'inspect') { select(R.personAt(w.x, w.y, 1.0)); return; }
  if (d.btn !== 0) return;
  sim.power(tool, w.x, w.y); refresh(true);
});
canvas.addEventListener('wheel', e => { e.preventDefault(); R.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
const keys = {};
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ') { e.preventDefault(); setSpeed(speed === 0 ? 1 : 0); }
  else if (e.key === ',') setSpeed(speed === 30 ? 10 : speed === 10 ? 3 : speed === 3 ? 1 : 0);
  else if (e.key === '.') setSpeed(speed === 0 ? 1 : speed === 1 ? 3 : speed === 3 ? 10 : 30);
  else if (e.key.toLowerCase() === 'h') $('#ui').classList.toggle('off');
  else if (e.key === 'Escape') { select(null); setTool('inspect'); }
  else if (e.key >= '1' && e.key <= '8') { const t = TOOLS.filter(x => !x.sep)[+e.key - 1]; if (t) setTool(t.id); }
  else if (e.key === '+' || e.key === '=') R.zoomAt(R.vw / 2, R.vh / 2, 1.2);
  else if (e.key === '-') R.zoomAt(R.vw / 2, R.vh / 2, 1 / 1.2);
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

// ---------- selection & panels ----------
function select(p) { sel = p; R.sel = p; follow = false; renderPerson(); }
function bar(v, col) { return '<div class="meter"><i style="width:' + Math.max(0, Math.min(100, v)) + '%;background:' + col + '"></i></div>'; }
function nm(id) { const q = sim.byId.get(id); if (!q) return '?'; return q.dead ? '<span class="muted">' + esc(q.name) + ' ✝</span>' : '<a data-id="' + id + '">' + esc(q.name) + '</a>'; }
function stage(p) { return p.age < AGE_ADULT ? 'Child' : p.age >= AGE_ELDER ? 'Elder' : 'Adult'; }
function traitTags(p) { const t = p.pers, out = []; if (t.brave > 0.7) out.push('brave'); if (t.brave < 0.3) out.push('timid'); if (t.greed > 0.7) out.push('greedy'); if (t.piety > 0.7) out.push('devout'); if (t.piety < 0.3) out.push('doubting'); if (t.social > 0.7) out.push('sociable'); if (t.social < 0.3) out.push('loner'); if (t.aggr > 0.7) out.push('hot-tempered'); if (t.aggr < 0.3) out.push('gentle'); if (t.charisma > 0.7) out.push('charming'); if (sim.fight(p) > 0.6) out.push('fighter'); if (p.immune) out.push('plague-survivor'); return out; }
function renderPerson() {
  const box = $('#person'); if (!sel || sel.dead) { if (sel && sel.dead) { box.classList.remove('hidden'); box.innerHTML = '<h2>' + esc(sel.name) + ' ✝</h2><div class="sub">Died aged ' + Math.floor(sel.age) + ' of ' + esc(sel.cause) + '</div>'; return; } box.classList.add('hidden'); return; }
  const p = sel, v = sim.V(p); box.classList.remove('hidden');
  const friends = Object.entries(p.fr).filter(([id, a]) => a >= 35 && sim.byId.get(+id) && !sim.byId.get(+id).dead).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, a]) => nm(+id) + ' <span class="muted">' + Math.round(a) + '</span>');
  const foes = Object.entries(p.fr).filter(([id, a]) => a <= -25 && sim.byId.get(+id) && !sim.byId.get(+id).dead).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([id]) => nm(+id));
  const par = p.parents.filter(x => x != null).map(nm);
  const status = []; if (p.sick) status.push('sick'); if (p.preg) status.push('expecting'); if (p.raid) status.push('raiding'); if (p.defend) status.push('defending'); if (v && v.chief === p.id) status.push('chief'); if (p.grief > 0) status.push('grieving'); if (p.buff > 0) status.push('blessed');
  box.innerHTML = '<h2>' + esc(p.name) + (p.sex === 'F' ? ' ♀' : ' ♂') + '</h2><div class="sub"><span class="dot" style="background:' + (v ? v.color : '#999') + '"></span> ' + (v ? esc(v.name) : '') + ' · ' + stage(p) + ' · age ' + Math.floor(p.age) + ' · ' + (p.job || (p.age < AGE_ADULT ? 'child' : 'no job')) + (status.length ? ' · <b>' + status.join(', ') + '</b>' : '') + '</div>' +
    '<div class="need"><span>Health</span>' + bar(100 * p.health / (100 * p.con), '#c0392b') + '<b>' + Math.round(100 * p.health / (100 * p.con)) + '</b></div>' +
    '<div class="need"><span>Hunger</span>' + bar(p.sat, '#d98a2b') + '<b>' + Math.round(p.sat) + '</b></div>' +
    '<div class="need"><span>Energy</span>' + bar(p.energy, '#3b82c4') + '<b>' + Math.round(p.energy) + '</b></div>' +
    '<div class="need"><span>Social</span>' + bar(p.social, '#b0486a') + '<b>' + Math.round(p.social) + '</b></div>' +
    '<div class="need"><span>Mood</span>' + bar(p.mood, '#2f8a55') + '<b>' + Math.round(p.mood) + '</b></div>' +
    '<div class="need"><span>Faith</span>' + bar(p.faith, '#c9a24b') + '<b>' + Math.round(p.faith) + '</b></div>' +
    '<div class="thought">“' + esc(p.thought) + '”</div>' +
    '<div class="fam"><b>Spouse:</b> ' + (p.spouse ? nm(p.spouse) : '<span class="muted">none</span>') + '</div>' +
    '<div class="fam"><b>Parents:</b> ' + (par.length ? par.join(', ') : '<span class="muted">unknown</span>') + '</div>' +
    '<div class="fam"><b>Children:</b> ' + (p.kids.length ? p.kids.map(nm).join(', ') : '<span class="muted">none</span>') + '</div>' +
    '<div class="fam"><b>Friends:</b> ' + (friends.length ? friends.join(', ') : '<span class="muted">none yet</span>') + '</div>' +
    (foes.length ? '<div class="fam"><b>Rivals:</b> ' + foes.join(', ') + '</div>' : '') +
    '<div class="traits">' + traitTags(p).map(t => '<span>' + t + '</span>').join('') + '</div>' +
    '<div class="small" style="margin-top:.35rem"><label><input type="checkbox" id="chk-follow" ' + (follow ? 'checked' : '') + '> follow with camera</label></div>';
  box.querySelectorAll('a[data-id]').forEach(a => a.onclick = () => { const q = sim.byId.get(+a.dataset.id); if (q && !q.dead) { select(q); R.focus(q.x, q.y); } });
  const ck = $('#chk-follow'); if (ck) ck.onchange = () => { follow = ck.checked; };
}
function relWord(r) { return r > 40 ? 'close friends' : r > 15 ? 'friendly' : r > -15 ? 'neutral' : r > -40 ? 'tense' : 'hostile'; }
function renderVillages() {
  const box = $('#villages'); box.innerHTML = '';
  for (const v of sim.villages) {
    const mem = sim.members(v); const c = v.chief && sim.byId.get(v.chief); let f = 0; for (const p of mem) f += p.faith; f = mem.length ? f / mem.length : 0;
    const card = el('div', 'card vcard'); const badges = []; const rels = [];
    for (const o of sim.villages) { if (o === v) continue; const pr = sim.pair(v.id, o.id); if (pr.war) badges.push('<span class="badge war">War with ' + esc(o.name) + '</span>'); else if (pr.ally) badges.push('<span class="badge ally">Allied: ' + esc(o.name) + '</span>'); rels.push('<div class="rel"><span><span class="dot" style="background:' + o.color + '"></span> ' + esc(o.name) + '</span><span>' + (pr.rel >= 0 ? '+' : '') + Math.round(pr.rel) + ' ' + relWord(pr.rel) + (pr.g[v.id] > 15 ? ' · grudge ' + Math.round(pr.g[v.id]) : '') + '</span></div>'); }
    if (v.raid) badges.push('<span class="badge war">Raid underway</span>');
    card.innerHTML = '<div class="vh"><span class="dot" style="background:' + v.color + '"></span>' + esc(v.name) + '</div>' + (badges.length ? '<div>' + badges.join('') + '</div>' : '') +
      '<div class="vstats"><div>Pop<b>' + mem.length + '</b></div><div>Food<b>' + Math.round(v.food) + '</b></div><div>Wood<b>' + Math.round(v.wood) + '</b></div><div>Faith<b>' + Math.round(f) + '</b></div></div>' +
      '<div class="small">Chief: <b>' + (c ? esc(c.name) : 'none') + '</b>' + (c ? ' · approval ' + Math.round(v.approval) + '%' : '') + '</div>' +
      '<div class="small muted">' + Object.entries(v.jobs).map(([j, n]) => n + ' ' + j).join(' · ') + '</div>' + (rels.length ? '<div style="margin-top:.25rem">' + rels.join('') + '</div>' : '');
    card.onclick = () => R.focus(v.hx + 0.5, v.hy + 0.5); box.appendChild(card);
  }
}
let lastLogKey = '';
const GROUPS = { life: ['birth', 'marriage', 'death'], politics: ['vote', 'war', 'peace', 'diplo', 'trade', 'move'], god: ['miracle', 'disaster'] };
function renderLog() {
  const L = sim.log; const key = filter + ':' + L.length + ':' + (L.length ? L[L.length - 1].t : 0); if (key === lastLogKey) return; lastLogKey = key;
  const box = $('#log'); const rows = []; const allow = filter === 'all' ? null : GROUPS[filter];
  for (let i = L.length - 1; i >= 0 && rows.length < 80; i--) { const e = L[i]; if (allow && !allow.includes(e.type)) continue; const y = Math.floor(e.t / YEAR) + 1, d = Math.floor((e.t % YEAR) / DAY) + 1; rows.push('<div class="' + e.type + '"><span class="t">Y' + y + ' D' + d + '</span>' + esc(e.text) + '</div>'); }
  box.innerHTML = rows.join('') || '<div class="muted">Nothing yet.</div>';
}
function drawGraph() {
  const c = $('#graph'), x = c.getContext('2d'); const w = c.width, h = c.height; x.clearRect(0, 0, w, h); if (history.length < 2) return;
  const maxP = Math.max(10, ...history.map(a => a.pop)) * 1.15; const n = history.length;
  const line = (key, col, max) => { x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); history.forEach((a, i) => { const px = i / (n - 1) * (w - 4) + 2, py = h - 4 - (a[key] / max) * (h - 8); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
  line('pop', '#7a1f2b', maxP); line('faith', '#c9a24b', 100); x.fillStyle = '#7a1f2b'; x.font = '10px sans-serif'; x.fillText(String(Math.round(maxP)), 3, 10);
}
function refresh(force) {
  const s = sim.summary(); $('#st-pop').textContent = s.pop; $('#st-food').textContent = Math.round(s.food); $('#st-wood').textContent = Math.round(s.wood); $('#st-faith').textContent = Math.round(s.faith); $('#st-faith-bar').style.width = s.faith + '%';
  $('#clk-year').textContent = 'Year ' + sim.year(); $('#clk-day').textContent = 'Day ' + (Math.floor((sim.t % YEAR) / DAY) + 1);
  const f = sim.dayFrac(); $('#clk-tod').textContent = f < 0.08 ? 'Dawn' : f < 0.7 ? 'Day' : f < 0.8 ? 'Dusk' : 'Night';
  renderVillages(); renderLog(); renderPerson(); drawGraph();
  if (s.pop === 0 && !window.__extinct) { window.__extinct = true; sim.say('The last villager has died. The world falls silent.', 'death'); }
}
function sampleHistory() { const d = Math.floor(sim.t / (DAY * 2)); if (d === lastHist) return; lastHist = d; const s = sim.summary(); history.push({ pop: s.pop, faith: s.faith }); if (history.length > 150) history.shift(); }

// ---------- main loop ----------
let acc = 0, last = performance.now(), lastUI = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (speed > 0) { acc += dt * TPS * speed; let n = Math.min(40, Math.floor(acc)); acc -= n; if (acc > 40) acc = 0; while (n-- > 0) { sim.tick(); } sampleHistory(); }
  const mv = 700 / R.cam.z * dt; let dx = 0, dy = 0; if (keys['a'] || keys['arrowleft']) dx -= 1; if (keys['d'] || keys['arrowright']) dx += 1; if (keys['w'] || keys['arrowup']) dy -= 1; if (keys['s'] || keys['arrowdown']) dy += 1;
  if (dx || dy) { R.cam.x += dx * mv; R.cam.y += dy * mv; R.clampCam(); follow = false; const ck = $('#chk-follow'); if (ck) ck.checked = false; }
  if (follow && sel && !sel.dead) { const c = R.cam; const tx = sel.x * T - R.vw / 2 / c.z, ty = sel.y * T - R.vh / 2 / c.z; c.x += (tx - c.x) * 0.15; c.y += (ty - c.y) * 0.15; R.clampCam(); }
  R.draw(now);
  if (now - lastUI > 250) { lastUI = now; refresh(); }
  requestAnimationFrame(frame);
}
function start() {
  applyScale(); R.resize(); R.setSim(sim); buildTools(); setTool('inspect'); setSpeed(speed);
  const c = R.cam; c.z = Math.max(R.vw / (60 * T), 0.5); const v = sim.villages[0]; R.focus(v.hx + 0.5, v.hy + 0.5);
  for (let i = 0; i < 3; i++) sampleHistory(); refresh(true);
  window.__god = { sim, R, setSpeed, setTool, select, get speed() { return speed; } };
  requestAnimationFrame(frame);
}
window.Assets.load().then(info => { window.__assets = info; start(); });
})();
