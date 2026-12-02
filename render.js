/* Renderer: draws the sim to a canvas. Reads sprites from Assets (custom PNG or code-drawn fallback). */
(function (root) {
'use strict';
const { W, H, AGE_ADULT, AGE_ELDER, DAY, YEAR, idx } = root.GodSim;
const T = 32;
function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0); }

class Renderer {
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.cam = { x: 0, y: 0, z: 1 }; this.dpr = 1; this.sel = null; this.hoverP = null; this.brush = null; this.mouse = null; this.terrain = null; this.resize(); }
  resize() { this.dpr = Math.min(2, window.devicePixelRatio || 1); const w = window.innerWidth, h = window.innerHeight; this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr); this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px'; this.vw = w; this.vh = h; }
  setSim(sim) { this.sim = sim; this.bake(); }
  sprite(name, frame) { const a = root.Assets.get(name); return a; }
  drawSprite(ctx, name, x, y, frame, anchor) { // x,y = tile top-left px; draws tall sprites bottom-aligned
    const a = root.Assets.get(name); if (!a) return; const w = a.w, h = a.h; const f = frame ? frame % a.frames : 0;
    const fw = a.frames > 1 ? a.src.width / a.frames : a.src.width;
    ctx.drawImage(a.src, f * fw, 0, fw, a.src.height, Math.round(x + T / 2 - fw / 2), Math.round(y + T - a.src.height), fw, a.src.height);
  }
  bake() {
    const sim = this.sim, c = document.createElement('canvas'); c.width = W * T; c.height = H * T; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const h = hash(i, j);
      if (sim.terr[idx(i, j)]) { this.drawSprite(x, 'water_' + (h & 1), i * T, j * T, 0); }
      else this.drawSprite(x, 'grass_' + (h % 4), i * T, j * T, 0);
    }
    // soft shoreline: darker rim where grass meets water
    x.fillStyle = 'rgba(40,90,60,0.25)';
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!sim.terr[idx(i, j)]) { if (i > 0 && sim.terr[idx(i - 1, j)]) x.fillRect(i * T, j * T, 3, T); if (i < W - 1 && sim.terr[idx(i + 1, j)]) x.fillRect(i * T + T - 3, j * T, 3, T); if (j > 0 && sim.terr[idx(i, j - 1)]) x.fillRect(i * T, j * T, T, 3); if (j < H - 1 && sim.terr[idx(i, j + 1)]) x.fillRect(i * T, j * T + T - 3, T, 3); }
    this.terrain = c;
  }
  screenToWorld(sx, sy) { return { x: (sx / this.cam.z + this.cam.x) / T, y: (sy / this.cam.z + this.cam.y) / T }; }
  clampCam() { const c = this.cam; const maxX = W * T - this.vw / c.z, maxY = H * T - this.vh / c.z; c.x = maxX < 0 ? maxX / 2 : Math.max(0, Math.min(maxX, c.x)); c.y = maxY < 0 ? maxY / 2 : Math.max(0, Math.min(maxY, c.y)); }
  zoomAt(sx, sy, f) { const c = this.cam; const w = this.screenToWorld(sx, sy); const minZ = Math.max(this.vw / (W * T), this.vh / (H * T)) * 0.98; c.z = Math.max(minZ, Math.min(4, c.z * f)); c.x = w.x * T - sx / c.z; c.y = w.y * T - sy / c.z; this.clampCam(); }
  focus(wx, wy) { const c = this.cam; c.x = wx * T - this.vw / 2 / c.z; c.y = wy * T - this.vh / 2 / c.z; this.clampCam(); }
  personAt(wx, wy, maxD) { let best = null, bd = maxD || 0.9; for (const p of this.sim.people) { if (p.inside) continue; const d = Math.hypot(p.x - wx, p.y - 0.35 - wy); if (d < bd) { bd = d; best = p; } } return best; }
  nightAlpha() { const f = this.sim.dayFrac(); if (f < 0.04) return 0.35 * (1 - f / 0.04) + 0.05; if (f < 0.7) return 0; if (f < 0.8) return (f - 0.7) / 0.1 * 0.3; if (f < 0.96) return 0.3 + (f - 0.8) / 0.16 * 0.12; return 0.42 - (f - 0.96) / 0.04 * 0.07; }
  draw(now) {
    const sim = this.sim, ctx = this.ctx, c = this.cam, d = this.dpr; if (!sim || !this.terrain) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#2a1a1c'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(c.z * d, 0, 0, c.z * d, -c.x * c.z * d, -c.y * c.z * d); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.terrain, 0, 0);
    const x0 = Math.max(0, Math.floor(c.x / T) - 1), x1 = Math.min(W - 1, Math.ceil((c.x + this.vw / c.z) / T) + 1), y0 = Math.max(0, Math.floor(c.y / T) - 1), y1 = Math.min(H - 1, Math.ceil((c.y + this.vh / c.z) / T) + 2);
    const people = sim.people.filter(p => !p.inside).sort((a, b) => a.y - b.y); let pi = 0;
    const fireFrame = Math.floor(now / 140) % 2; const vcol = (id) => { const v = sim.vById.get(id); return v ? v.color : '#999'; };
    while (pi < people.length && people[pi].y < y0) pi++;
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const o = sim.obj[idx(i, j)]; if (!o) continue; const px = i * T, py = j * T;
        switch (o.t) {
          case 'tree': this.drawSprite(ctx, 'tree_' + (hash(i, j) % 2), px, py, 0); break;
          case 'bush': this.drawSprite(ctx, o.b >= 1 ? 'bush_full' : 'bush_empty', px, py, 0); if (o.b >= 1 && o.b < 3) { ctx.globalAlpha = 0.0; ctx.globalAlpha = 1; } break;
          case 'field': { const st = o.g >= 100 ? 'field_ripe' : 'field_' + Math.min(3, Math.floor(o.g / 25)); this.drawSprite(ctx, st, px, py, 0); break; }
          case 'house': this.drawSprite(ctx, 'house', px, py, 0); this.pennant(ctx, px + 24, py - 6, o.vid >= 0 ? vcol(o.vid) : '#888'); break;
          case 'hall': this.drawSprite(ctx, 'hall', px, py, 0); this.pennant(ctx, px + 16, py - 16, vcol(o.vid), 1.3); break;
        }
        if (o.fire) { this.drawSprite(ctx, 'fire_' + ((fireFrame + i + j) % 2), px, py, 0); }
      }
      while (pi < people.length && people[pi].y < j + 1) { this.drawPerson(ctx, people[pi], now); pi++; }
    }
    // reserved house sites
    for (const v of sim.villages) if (v.site != null) { const sx = (v.site % W) * T, sy = ((v.site / W) | 0) * T; ctx.strokeStyle = 'rgba(122,31,43,0.7)'; ctx.setLineDash([4, 4]); ctx.strokeRect(sx + 3, sy + 3, T - 6, T - 6); ctx.setLineDash([]); }
    // village names
    ctx.textAlign = 'center'; ctx.font = 'bold 15px Georgia, serif';
    for (const v of sim.villages) { const tx = (v.hx + 0.5) * T, ty = v.hy * T - 30; const txt = v.name; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,248,230,0.9)'; ctx.strokeText(txt, tx, ty); ctx.fillStyle = '#5a1822'; ctx.fillText(txt, tx, ty); }
    this.drawEffects(ctx, now);
    // night
    const na = this.nightAlpha(); if (na > 0.01) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(14,20,60,' + na.toFixed(3) + ')'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); ctx.setTransform(c.z * d, 0, 0, c.z * d, -c.x * c.z * d, -c.y * c.z * d);
      // fires glow
      if (sim.fires.size) { ctx.globalCompositeOperation = 'lighter'; for (const f of sim.fires) { const gx = ((f % W) + 0.5) * T, gy = (((f / W) | 0) + 0.5) * T; const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, 60); g.addColorStop(0, 'rgba(255,150,40,' + (na * 0.9) + ')'); g.addColorStop(1, 'rgba(255,150,40,0)'); ctx.fillStyle = g; ctx.fillRect(gx - 60, gy - 60, 120, 120); } ctx.globalCompositeOperation = 'source-over'; } }
    // brush preview
    if (this.brush && this.mouse) { const w = this.screenToWorld(this.mouse.x, this.mouse.y); ctx.strokeStyle = this.brush.color; ctx.lineWidth = 2 / c.z; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.arc(w.x * T, w.y * T, this.brush.r * T, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = this.brush.color.replace('1)', '0.12)'); ctx.fill(); }
  }
  pennant(ctx, x, y, col, s) { s = s || 1; ctx.fillStyle = '#4a3020'; ctx.fillRect(x, y, 1.5, 12 * s); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + 1.5, y); ctx.lineTo(x + 9 * s, y + 3 * s); ctx.lineTo(x + 1.5, y + 6 * s); ctx.closePath(); ctx.fill(); }
  drawPerson(ctx, p, now) {
    const sim = this.sim, v = sim.vById.get(p.vid); const px = p.x * T, py = p.y * T;
    const kind = p.age < AGE_ADULT ? 'child' : p.age >= AGE_ELDER ? 'elder' : (p.sex === 'M' ? 'adult_m' : 'adult_f');
    const moving = p.t && p.t.stage === 'move' || p.raid || p.defend; const fr = moving ? Math.floor(now / 160 + p.id) % 2 : 0;
    // ring
    ctx.fillStyle = v ? v.color : '#999'; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.ellipse(px, py + 6, 9, 4, 0, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
    if (p === this.sel) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(px, py + 6, 12, 6, 0, 0, 6.283); ctx.stroke(); ctx.strokeStyle = '#7a1f2b'; ctx.lineWidth = 1; ctx.stroke(); }
    const a = root.Assets.get(kind); const fw = a.frames > 1 ? a.src.width / a.frames : a.src.width; const f = fr % a.frames;
    const sleeping = p.t && p.t.k === 'sleep' && p.t.stage === 'do';
    ctx.save(); ctx.translate(px, py); if (p.face < 0) ctx.scale(-1, 1);
    const bob = moving && fr ? -1 : 0;
    if (sleeping) { ctx.rotate(-1.4); ctx.translate(-4, 6); }
    ctx.drawImage(a.src, f * fw, 0, fw, a.src.height, -fw / 2, -a.src.height + 10 + bob, fw, a.src.height);
    ctx.restore();
    let iy = py - 30;
    if (v && v.chief === p.id) { const c = root.Assets.get('icon_crown'); ctx.drawImage(c.src, px - 7, iy - 4, 14, 14); }
    if (p.sick) { const c = root.Assets.get('icon_sick'); ctx.drawImage(c.src, px + 5, iy + 6, 10, 10); }
    if (p.raid || p.defend) { const c = root.Assets.get('icon_sword'); ctx.drawImage(c.src, px - 15, iy + 6, 10, 10); }
    if (p.carry) { ctx.fillStyle = p.carry.k === 'wood' ? '#8a5a2b' : '#d9404f'; ctx.fillRect(px - 4, py - 20, 8, 5); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(px - 4, py - 20, 8, 5); }
    if (sleeping) { ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('z', px + 8, py - 12 - (Math.floor(now / 400) % 2) * 2); }
    if (p.t && p.t.k === 'chat' && p.t.stage === 'do') { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#7a1f2b'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(px + 9, py - 28, 7, 5, 0, 0, 6.283); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#7a1f2b'; ctx.fillRect(px + 6, py - 29, 2, 2); ctx.fillRect(px + 9, py - 29, 2, 2); ctx.fillRect(px + 12, py - 29, 2, 2); }
    if (p.preg) { ctx.fillStyle = '#f08aa8'; ctx.fillRect(px + 7, py - 8, 4, 4); }
    if (p === this.sel || p === this.hoverP) { ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,248,230,0.95)'; ctx.strokeText(p.name, px, py - 36); ctx.fillStyle = '#5a1822'; ctx.fillText(p.name, px, py - 36); }
  }
  drawEffects(ctx, now) {
    const sim = this.sim;
    for (const z of sim.rain) { const cx = z.x * T, cy = z.y * T, r = z.r * T; ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.clip(); ctx.fillStyle = 'rgba(70,100,150,0.18)'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); ctx.strokeStyle = 'rgba(190,220,255,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); const off = (now / 4) % 24; for (let gx = cx - r; gx < cx + r; gx += 14) for (let gy = cy - r - 24; gy < cy + r; gy += 24) { const jx = gx + (hash(gx | 0, gy | 0) % 7); const yy = gy + off + (hash((gx | 0) + 3, 9) % 13); ctx.moveTo(jx, yy); ctx.lineTo(jx - 3, yy + 9); } ctx.stroke(); ctx.restore(); ctx.strokeStyle = 'rgba(120,160,220,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.stroke(); }
    for (const f of sim.fx) { const p = Math.min(1, ((sim.t - f.t0) + 0.5) / f.dur), x = f.x * T, y = f.y * T;
      if (f.k === 'bolt') { ctx.strokeStyle = 'rgba(255,255,230,' + (1 - p) + ')'; ctx.lineWidth = 4; ctx.beginPath(); let bx = x, by = y - 400; ctx.moveTo(bx, by); for (let k = 0; k < 8; k++) { bx = x + ((hash(f.t0, k) % 40) - 20) * (1 - k / 8); by += 50; ctx.lineTo(bx, k === 7 ? y : by); } ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * (1 - p)) + ')'; ctx.beginPath(); ctx.arc(x, y, 30 * p + 10, 0, 6.283); ctx.fill(); }
      else if (f.k === 'bless') { ctx.strokeStyle = 'rgba(255,220,100,' + (1 - p) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 20 + p * 170, 0, 6.283); ctx.stroke(); ctx.fillStyle = 'rgba(255,235,150,' + (0.3 * (1 - p)) + ')'; ctx.beginPath(); ctx.arc(x, y, 20 + p * 170, 0, 6.283); ctx.fill(); for (let k = 0; k < 10; k++) { const a = k * 0.628 + p * 2, rr = p * 150; ctx.fillStyle = 'rgba(255,245,170,' + (1 - p) + ')'; ctx.fillRect(x + Math.cos(a) * rr, y + Math.sin(a) * rr - p * 30, 4, 4); } }
      else if (f.k === 'plague') { ctx.fillStyle = 'rgba(90,160,70,' + (0.35 * (1 - p)) + ')'; ctx.beginPath(); ctx.arc(x, y, 30 + p * 200, 0, 6.283); ctx.fill(); }
      else if (f.k === 'steam') { ctx.fillStyle = 'rgba(240,240,240,' + (0.7 * (1 - p)) + ')'; ctx.beginPath(); ctx.arc(x, y - p * 24, 8 + p * 8, 0, 6.283); ctx.fill(); } }
  }
}
root.Renderer = Renderer;
})(window);
