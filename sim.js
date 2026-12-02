/* God Sim - simulation core. Pure logic, no DOM. Runs in browser and Node. */
(function (root) {
'use strict';
const TPS = 10, DAY = 240, YEAR = 1800, W = 112, H = 64;
const AGE_ADULT = 14, AGE_ELDER = 52, MARRY_MIN = 16;
const JOBS = ['farmer', 'woodcutter', 'gatherer', 'builder'];
const NAMES_M = ['Aldric','Bram','Cedric','Doran','Edric','Finn','Garrick','Hale','Ivor','Jorund','Kael','Lorcan','Marek','Nolan','Osric','Perrin','Quill','Rowan','Soren','Tobias','Ulric','Varek','Wystan','Yorick','Alaric','Bertram','Corwin','Dunstan','Emric','Fenwick','Gareth','Hugo','Ilan','Joss','Kestrel','Leif','Merrick','Neven'];
const NAMES_F = ['Aelith','Brenna','Cora','Dessa','Elowen','Freya','Gwen','Hilde','Isolde','Jessa','Kira','Lyra','Mira','Nessa','Odette','Petra','Rhea','Sigrid','Tamsin','Una','Vera','Wren','Ysolde','Zora','Annis','Briar','Calla','Darcy','Edda','Fenna','Greta','Hana','Ines','Juno','Kenna','Liesl','Maren','Nell'];
const V_NAMES = ['Oakvale','Reedton','Ashford','Brightwater','Stonemere','Hollowby'];
const V_COLORS = ['#3b82c4','#d9a21b','#2f9e6b','#8e44ad','#d35400','#16a0a8'];
const SITES = { 1: [[30,32]], 2: [[28,32],[84,30]], 3: [[26,20],[84,22],[56,48]] };

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const idx = (x, y) => y * W + x;
const cheb = (a, b) => Math.max(Math.abs((a % W) - (b % W)), Math.abs((a / W | 0) - (b / W | 0)));
const DIRS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];

class Sim {
  constructor(opts) {
    opts = opts || {};
    this.seed = (opts.seed | 0) || 1234;
    this.rnd = mulberry32(this.seed);
    this.nVillages = clamp(opts.villages || 2, 1, 3);
    this.t = 0; this.nextId = 1;
    this.people = []; this.byId = new Map(); this.villages = []; this.vById = new Map();
    this.pairs = new Map(); this.wars = []; this.votes = []; this.log = []; this.fx = []; this.rain = [];
    this.fires = new Set(); this.sitesReserved = new Set();
    this.stats = { births: 0, deaths: 0, marriages: 0, votes: 0, wars: 0, peaces: 0, trades: 0, causes: {}, raids: 0 };
    this.seen = new Int32Array(W * H); this.par = new Int32Array(W * H); this.stamp = 0;
    this.genWorld();
  }
  // ---------- util ----------
  r() { return this.rnd(); }
  ri(a, b) { return a + Math.floor(this.rnd() * (b - a + 1)); }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  chance(p) { return this.rnd() < p; }
  dayFrac() { return (this.t % DAY) / DAY; }
  isNight() { return this.dayFrac() >= 0.8; }
  year() { return Math.floor(this.t / YEAR) + 1; }
  V(p) { return this.vById.get(p.vid); }
  say(text, type, vid) { this.log.push({ t: this.t, text, type: type || 'info', vid: vid == null ? -1 : vid }); if (this.log.length > 600) this.log.shift(); }
  isRaining(x, y) { for (const z of this.rain) if ((x - z.x) ** 2 + (y - z.y) ** 2 <= z.r * z.r) return true; return false; }
  // ---------- world ----------
  genWorld() {
    this.terr = new Uint8Array(W * H); this.obj = new Array(W * H).fill(null);
    const sites = SITES[this.nVillages];
    const gx = 15, gy = 9, g = []; for (let i = 0; i < (gx + 1) * (gy + 1); i++) g.push(this.r());
    const noise = (x, y) => { const fx = x / W * gx, fy = y / H * gy, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0; const s = t => t * t * (3 - 2 * t); const a = g[y0 * (gx + 1) + x0], b = g[y0 * (gx + 1) + x0 + 1], c = g[(y0 + 1) * (gx + 1) + x0], d = g[(y0 + 1) * (gx + 1) + x0 + 1]; return (a * (1 - s(tx)) + b * s(tx)) * (1 - s(ty)) + (c * (1 - s(tx)) + d * s(tx)) * s(ty); };
    for (let k = 0; k < 14; k++) {
      const rx = this.ri(3, 7), ry = this.ri(3, 6), cx = this.ri(6, W - 7), cy = this.ri(5, H - 6);
      if (sites.some(s => Math.hypot(s[0] - cx, s[1] - cy) < Math.max(rx, ry) + 10)) continue;
      for (let y = cy - ry - 1; y <= cy + ry + 1; y++) for (let x = cx - rx - 1; x <= cx + rx + 1; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d < 0.8 + this.r() * 0.35) this.terr[idx(x, y)] = 1;
      }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = idx(x, y); if (this.terr[i]) continue;
      const n = noise(x, y), p = n > 0.6 ? 0.6 : n > 0.48 ? 0.14 : 0.02;
      if (this.chance(p)) this.obj[i] = { t: 'tree' };
      else if (this.chance(0.011)) this.obj[i] = { t: 'bush', b: this.ri(2, 5), g: 0 };
    }
    sites.forEach((s, k) => {
      const v = this.newVillage(V_NAMES[k], s[0], s[1], V_COLORS[k]);
      this.clearArea(s[0], s[1], 5);
      for (let n = 0; n < 9; n++) { const a = this.r() * 6.28, d = 6 + this.r() * 6; const x = Math.round(s[0] + Math.cos(a) * d), y = Math.round(s[1] + Math.sin(a) * d); if (this.free(x, y)) this.obj[idx(x, y)] = { t: 'bush', b: 5, g: 0 }; }
    });
    this.treeCap = 0; for (const o of this.obj) if (o && o.t === 'tree') this.treeCap++;
    this.treeCap = Math.round(this.treeCap * 1.05);
    const counts = this.nVillages === 1 ? [12] : this.nVillages === 2 ? [12, 9] : [11, 9, 8];
    this.villages.forEach((v, k) => this.seedVillage(v, counts[k]));
    for (let a = 0; a < this.villages.length; a++) for (let b = a + 1; b < this.villages.length; b++) this.pair(this.villages[a].id, this.villages[b].id).rel = this.ri(-5, 12);
  }
  clearArea(cx, cy, r) { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = idx(x, y); this.terr[i] = 0; const o = this.obj[i]; if (o && o.t !== 'hall') this.obj[i] = null; } }
  free(x, y) { return x >= 0 && y >= 0 && x < W && y < H && !this.terr[idx(x, y)] && !this.obj[idx(x, y)] && !this.sitesReserved.has(idx(x, y)); }
  newVillage(name, hx, hy, color) {
    const v = { id: this.nextId++, name, color, hx, hy, food: 40, wood: 30, chief: null, chiefSince: 0, approval: 50, foodZero: 0, site: null, raid: null, raidCd: 0,
      cd: { chief: 0, move: 0, split: 0, war: 0, peace: 0 }, founded: this.t, lowApproval: 0, jobs: {}, treesNear: 0 };
    this.villages.push(v); this.vById.set(v.id, v);
    this.obj[idx(hx, hy)] = { t: 'hall', vid: v.id };
    return v;
  }
  members(v) { return this.people.filter(p => p.vid === v.id); }
  houses(v) { const out = []; for (let i = 0; i < W * H; i++) { const o = this.obj[i]; if (o && o.t === 'house' && o.vid === v.id) out.push(i); } return out; }
  fields(v) { const out = []; for (let y = Math.max(0, v.hy - 18); y < Math.min(H, v.hy + 19); y++) for (let x = Math.max(0, v.hx - 18); x < Math.min(W, v.hx + 19); x++) { const o = this.obj[idx(x, y)]; if (o && o.t === 'field') out.push(idx(x, y)); } return out; }
  seedVillage(v, n) {
    const kids = n >= 11 ? 3 : 2, elders = n >= 10 ? 1 : 0, couples = n >= 11 ? 3 : 2;
    const singles = n - couples * 2 - kids - elders;
    for (let c = 0; c < couples; c++) {
      const f = this.makePerson(v, 'M', this.ri(20, 40)), m = this.makePerson(v, 'F', this.ri(18, 36));
      this.marry(f, m, true);
    }
    for (let k = 0; k < kids; k++) this.makePerson(v, this.chance(0.5) ? 'M' : 'F', this.ri(1, 10));
    for (let k = 0; k < singles; k++) this.makePerson(v, k % 2 ? 'F' : 'M', this.ri(17, 32));
    if (elders) this.makePerson(v, this.chance(0.5) ? 'M' : 'F', this.ri(53, 58));
    const adults = this.members(v).filter(p => p.age >= AGE_ADULT);
    const kidsL = this.members(v).filter(p => p.age < AGE_ADULT), couplesL = adults.filter(p => p.spouse && p.sex === 'F');
    kidsL.forEach((k, i) => { const m = couplesL[i % couplesL.length]; if (!m) return; const f = this.byId.get(m.spouse); k.parents = [m.id, f.id]; m.kids.push(k.id); f.kids.push(k.id); });
    const nh = Math.ceil(n / 5) + 1;
    for (let i = 0; i < nh; i++) { const s = this.findSite(v); if (s != null) this.obj[s] = { t: 'house', vid: v.id, cap: 6 }; }
    for (let i = 0; i < 2; i++) { const s = this.findSite(v); if (s != null) this.obj[s] = { t: 'field', g: this.ri(20, 90), tc: 0, vid: v.id }; }
    this.assignHomes(v); this.assignJobs(v);
    for (const p of this.members(v)) { p.sat = this.ri(60, 95); p.energy = this.ri(60, 95); p.social = this.ri(40, 90); }
    for (const a of this.members(v)) for (const b of this.members(v)) if (a !== b && !a.fr[b.id]) a.fr[b.id] = this.ri(-5, 25);
    this.holdElection(v, 'founding');
  }
  makePerson(v, sex, age, parents) {
    const id = this.nextId++;
    const pr = parents ? (k) => clamp((parents[0].pers[k] + parents[1].pers[k]) / 2 + (this.r() - 0.5) * 0.4, 0, 1) : () => this.r();
    const p = { id, name: this.newName(sex), sex, born: this.t - Math.round(age * YEAR), vid: v.id,
      x: v.hx + 0.5 + (this.r() - 0.5) * 4, y: v.hy + 1.5 + this.r() * 2, face: 1,
      sat: 80, energy: 90, social: 70, health: 100, con: 0.7 + this.r() * 0.6, mood: 70, faith: clamp(45 + (this.r() - 0.5) * 30, 0, 100),
      pers: { brave: pr('brave'), greed: pr('greed'), piety: pr('piety'), social: pr('social'), aggr: pr('aggr'), charisma: pr('charisma') },
      fightBase: this.r(), job: null, home: null, spouse: null, parents: parents ? [parents[0].id, parents[1].id] : [null, null], kids: [], fr: {},
      t: null, cd: 0, carry: null, sick: 0, immune: false, preg: null, lastBirth: -99999, thought: 'Just arrived.', buff: 0, grief: 0, inside: false,
      raid: null, defend: false, dead: false, path: [], pi: 0, rp: 0 };
    p.health = 100 * p.con;
    p.age = age;
    if (p.x < 1 || p.x > W - 1 || this.terr[idx(p.x | 0, p.y | 0)]) { p.x = v.hx + 0.5; p.y = v.hy + 1.5; }
    this.people.push(p); this.byId.set(id, p);
    return p;
  }
  newName(sex) { const used = new Set(this.people.map(p => p.name)); const list = sex === 'M' ? NAMES_M : NAMES_F; for (let k = 0; k < 20; k++) { const n = this.pick(list); if (!used.has(n)) return n; } const base = this.pick(list); return base + ' ' + (['II','III','IV'][this.ri(0, 2)]); }
  fight(p) { const a = p.age; if (a < 16) return 0; const age = a > 50 ? 0.6 : a < 20 ? 0.8 : 1; return clamp(p.fightBase * 0.7 + p.pers.brave * 0.15 + p.pers.aggr * 0.15, 0, 1) * age * (p.health / (100 * p.con) > 0.5 ? 1 : 0.6); }
  kin(a, b) { if (a.parents.includes(b.id) || b.parents.includes(a.id)) return true; for (const x of a.parents) if (x != null && b.parents.includes(x)) return true; return false; }
  aff(a, b) { return a.fr[b.id] || 0; }
  addAff(a, b, d) { a.fr[b.id] = clamp((a.fr[b.id] || 0) + d, -100, 100); b.fr[a.id] = clamp((b.fr[a.id] || 0) + d, -100, 100); }
  // ---------- pathing ----------
  passable(i, goal) { if (this.terr[i]) return false; const o = this.obj[i]; if (o && (o.t === 'house' || o.t === 'hall' || o.t === 'tree') && i !== goal) return false; return true; }
  findPath(p, target, maxN) {
    const sx = p.x | 0, sy = p.y | 0, s = idx(sx, sy); const st = ++this.stamp; const seen = this.seen, par = this.par;
    const q = [s]; seen[s] = st; par[s] = -1; let head = 0, found = -1; maxN = maxN || 9000;
    while (head < q.length && head < maxN) {
      const c = q[head++];
      if (cheb(c, target) <= 1 && (c === s || this.passable(c, target))) { found = c; break; }
      const cx = c % W, cy = (c / W) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = cx + DIRS[d][0], ny = cy + DIRS[d][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = idx(nx, ny); if (seen[ni] === st) continue;
        if (!this.passable(ni, -1)) continue;
        if (d >= 4 && (!this.passable(idx(cx + DIRS[d][0], cy), -1) || !this.passable(idx(cx, cy + DIRS[d][1]), -1))) continue;
        seen[ni] = st; par[ni] = c; q.push(ni);
      }
    }
    if (found < 0) return null;
    const path = []; let c = found; while (c !== s) { path.push(c); c = par[c]; } path.reverse(); return path;
  }
  stepMove(p, speed) {
    if (p.pi >= p.path.length) return true;
    const tI = p.path[p.pi]; if (this.terr[tI]) { p.path = []; return true; }
    const tx = (tI % W) + 0.5, ty = ((tI / W) | 0) + 0.5, dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (dx > 0.01) p.face = 1; else if (dx < -0.01) p.face = -1;
    if (d <= speed) { p.x = tx; p.y = ty; p.pi++; } else { p.x += dx / d * speed; p.y += dy / d * speed; }
    return p.pi >= p.path.length;
  }
  speed(p) { let s = p.age < AGE_ADULT ? 0.1 : p.age >= AGE_ELDER ? 0.1 : 0.115; if (p.sick) s *= 0.7; if (p.raid || p.defend) s = 0.12; return s; }
  // ---------- tasks ----------
  setT(p, k, target, dur, extra) {
    const path = target == null ? [] : this.findPath(p, target);
    if (!path) return false;
    p.t = Object.assign({ k, tgt: target, dur: dur || 1, stage: 'move', timer: 0, age: 0 }, extra || {});
    p.path = path; p.pi = 0; return true;
  }
  endT(p) {
    const T = p.t;
    if (T && T.res != null) { const o = this.obj[T.res]; if (o && o.res === p.id) o.res = null; }
    if (T && T.k === 'plant' && T.tgt != null) this.sitesReserved.delete(T.tgt);
    p.t = null; p.inside = false;
  }
  findNearest(p, pred, radius, cx, cy) {
    cx = cx == null ? p.x | 0 : cx; cy = cy == null ? p.y | 0 : cy; let best = -1, bd = 1e9;
    for (let y = Math.max(0, cy - radius); y <= Math.min(H - 1, cy + radius); y++) for (let x = Math.max(0, cx - radius); x <= Math.min(W - 1, cx + radius); x++) {
      const i = idx(x, y), o = this.obj[i]; if (!o || !pred(o, i)) continue;
      const d = (x - p.x) ** 2 + (y - p.y) ** 2; if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  homeIdx(p) { if (p.home != null) { const o = this.obj[p.home]; if (o && o.t === 'house' && o.vid === p.vid) return p.home; } p.home = null; return null; }
  startTask(p, k) {
    const v = this.V(p);
    switch (k) {
      case 'eat': {
        if (v.food >= 1) { const hall = idx(v.hx, v.hy); if (this.setT(p, 'eat', hall, 14)) { p.thought = 'Hungry. Heading to the hall for a meal.'; return true; } }
        const b = this.findNearest(p, (o) => o.t === 'bush' && o.b >= 1 && !o.res, 14);
        if (b >= 0 && this.setT(p, 'forage', b, 18, { res: b })) { this.obj[b].res = p.id; p.thought = 'Food stores are empty. Foraging for berries.'; return true; }
        return false;
      }
      case 'sleep': {
        const h = this.homeIdx(p); const tgt = h != null ? h : idx(v.hx, v.hy);
        if (this.setT(p, 'sleep', tgt, 1, { home: h != null })) { p.thought = h != null ? 'Tired. Going home to sleep.' : 'Tired, and no home. Sleeping rough.'; return true; } return false;
      }
      case 'chat': return this.startChat(p);
      case 'wander': {
        const ax = p.age < AGE_ADULT ? p.x : v.hx, ay = p.age < AGE_ADULT ? p.y : v.hy;
        for (let n = 0; n < 5; n++) { const x = Math.round(ax + (this.r() - 0.5) * 14), y = Math.round(ay + (this.r() - 0.5) * 14); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const i = idx(x, y); if (!this.passable(i, -1)) continue; if (this.setT(p, 'wander', i, this.ri(15, 60))) { p.thought = p.age < AGE_ADULT ? 'Playing.' : this.pick(['Taking a stroll.', 'Looking at the clouds.', 'Resting a moment.', 'Thinking about tomorrow.']); return true; } }
        return false;
      }
      case 'deliver': { const hall = idx(v.hx, v.hy); if (this.setT(p, 'deliver', hall, 4)) { p.thought = 'Bringing ' + p.carry.k + ' to the stores.'; return true; } return false; }
      case 'work': return this.startWork(p, v);
    }
    return false;
  }
  startWork(p, v) {
    const job = p.job;
    const tryChop = () => { const t = this.findNearest(p, (o) => o.t === 'tree' && !o.res && !o.fire, 22, v.hx, v.hy); if (t >= 0 && this.setT(p, 'chop', t, 45, { res: t })) { this.obj[t].res = p.id; p.thought = 'Chopping wood.'; return true; } return false; };
    const tryGather = () => { const b = this.findNearest(p, (o) => o.t === 'bush' && o.b >= 2 && !o.res, 24, v.hx, v.hy); if (b >= 0 && this.setT(p, 'gather', b, 30, { res: b })) { this.obj[b].res = p.id; p.thought = 'Gathering berries.'; return true; } return false; };
    const tryFarm = () => {
      const ripe = this.findNearest(p, (o) => o.t === 'field' && o.vid === v.id && o.g >= 100 && !o.res && !o.fire, 20, v.hx, v.hy);
      if (ripe >= 0 && this.setT(p, 'harvest', ripe, 35, { res: ripe })) { this.obj[ripe].res = p.id; p.thought = 'Harvesting the crop.'; return true; }
      const nf = this.fields(v).length, farmers = (v.jobs.farmer || 1);
      if (nf < Math.max(2, Math.ceil(farmers * 1.2))) {
        for (let n = 0; n < 25; n++) { const a = this.r() * 6.28, d = 3 + this.r() * 8; const x = Math.round(v.hx + Math.cos(a) * d), y = Math.round(v.hy + Math.sin(a) * d); if (!this.free(x, y)) continue; const i = idx(x, y); this.sitesReserved.add(i); if (this.setT(p, 'plant', i, 40)) { p.thought = 'Clearing a new field.'; return true; } this.sitesReserved.delete(i); }
      }
      const tend = this.findNearest(p, (o) => o.t === 'field' && o.vid === v.id && o.tc <= 0 && !o.res && !o.fire, 20, v.hx, v.hy);
      if (tend >= 0 && this.setT(p, 'tend', tend, 30, { res: tend })) { this.obj[tend].res = p.id; p.thought = 'Tending the fields.'; return true; }
      return false;
    };
    const tryBuild = () => {
      if (v.site != null && v.wood >= 10 && !this.sitesBuilding(v)) { const s = v.site; if (this.setT(p, 'build', s, 150)) { v.wood -= 10; v.building = p.id; p.thought = 'Building a new house.'; return true; } }
      return false;
    };
    if (job === 'farmer') return tryFarm() || tryGather() || tryChop();
    if (job === 'woodcutter') return tryChop() || tryGather();
    if (job === 'gatherer') return tryGather() || tryFarm() || tryChop();
    if (job === 'builder') { if (v.site == null && this.needHouse(v)) this.planHouse(v); return tryBuild() || (v.wood < 60 ? tryChop() : false); }
    return false;
  }
  sitesBuilding(v) { if (v.building == null) return false; const b = this.byId.get(v.building); if (!b || b.dead || !b.t || b.t.k !== 'build') { v.building = null; return false; } return true; }
  needHouse(v) { const n = this.members(v).length; const h = this.houses(v).length; return n > h * 4 && n > 0; }
  planHouse(v) { if (v.site != null) return; const s = this.findSite(v); if (s != null) { v.site = s; this.sitesReserved.add(s); } }
  findSite(v) {
    for (let n = 0; n < 120; n++) {
      const rad = n < 70 ? 11 : 17; const a = this.r() * 6.28, d = 3 + this.r() * (rad - 3);
      const x = Math.round(v.hx + Math.cos(a) * d), y = Math.round(v.hy + Math.sin(a) * d);
      if (!this.free(x, y)) continue;
      let ok = true; for (const dd of DIRS) { const nx = x + dd[0], ny = y + dd[1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) { ok = false; break; } const o = this.obj[idx(nx, ny)]; if (o && (o.t === 'house' || o.t === 'hall' || o.t === 'field')) { ok = false; break; } if (this.sitesReserved.has(idx(nx, ny))) { ok = false; break; } }
      if (ok) return idx(x, y);
    }
    return null;
  }
  startChat(p) {
    let best = null, bs = -1e9;
    for (const q of this.people) {
      if (q === p || q.inside || q.vid !== p.vid || q.raid || q.defend) continue;
      if (q.t && !(q.t.k === 'wander' || q.t.k === 'chat')) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y); if (d > 26) continue;
      const rom = p.sex !== q.sex && !p.spouse && !q.spouse && p.age >= MARRY_MIN && q.age >= MARRY_MIN && p.age < 55 && q.age < 55 && Math.abs(p.age - q.age) <= 12 && !this.kin(p, q);
      const s = this.aff(p, q) * 0.3 - d * 0.8 + this.r() * 12 + (q.spouse === p.id ? 10 : 0) + (rom ? 14 : 0);
      if (s > bs) { bs = s; best = q; }
    }
    if (!best) return false;
    if (!this.setT(p, 'chatgo', idx(best.x | 0, best.y | 0), 1, { who: best.id })) return false;
    p.thought = 'Looking for ' + best.name + ' to talk to.'; return true;
  }
  runTask(p) {
    const T = p.t; T.age++;
    if (T.age > 900) { this.endT(p); return; }
    if (T.stage === 'move') {
      if (T.k === 'chatgo') { const q = this.byId.get(T.who); if (!q || q.dead || q.inside) { this.endT(p); return; } if (T.age % 10 === 0) { const np = this.findPath(p, idx(q.x | 0, q.y | 0)); if (np) { p.path = np; p.pi = 0; } } }
      if (this.stepMove(p, this.speed(p))) {
        T.stage = 'do'; T.timer = T.dur;
        if (T.k === 'chatgo') {
          const q = this.byId.get(T.who);
          if (!q || q.dead || Math.hypot(q.x - p.x, q.y - p.y) > 3 || (q.t && !(q.t.k === 'wander' || q.t.k === 'chat'))) { this.endT(p); p.cd = 10; return; }
          if (q.t) this.endT(q);
          p.t = { k: 'chat', stage: 'do', timer: 40, age: 0, who: q.id, dur: 40 }; q.t = { k: 'chat', stage: 'do', timer: 40, age: 0, who: p.id, dur: 40, passive: true };
          p.thought = 'Chatting with ' + q.name + '.'; q.thought = 'Chatting with ' + p.name + '.';
        } else if (T.k === 'sleep') { if (T.home) p.inside = true; }
      }
      return;
    }
    if (T.k === 'sleep') { if (p.energy >= 95 || (this.dayFrac() < 0.35 && p.energy >= 70) || p.sat < 8) { this.endT(p); p.cd = 3; } return; }
    T.timer -= (p.faith > 70 ? 1.1 : 1); if (T.timer > 0) return;
    this.finishTask(p, T);
  }
  finishTask(p, T) {
    const v = this.V(p);
    switch (T.k) {
      case 'eat': if (v.food >= 1) { v.food -= 1; p.sat = Math.min(100, p.sat + 55); p.thought = 'Ate a good meal.'; } this.endT(p); break;
      case 'forage': { const o = this.obj[T.tgt]; if (o && o.t === 'bush' && o.b >= 1) { const n = Math.min(2, o.b); o.b -= n; p.sat = Math.min(100, p.sat + 18 * n); } this.endT(p); break; }
      case 'chop': { const o = this.obj[T.tgt]; if (o && o.t === 'tree') this.obj[T.tgt] = null; this.endT(p); p.carry = { k: 'wood', n: 3 }; break; }
      case 'gather': { const o = this.obj[T.tgt]; let n = 0; if (o && o.t === 'bush') { n = Math.min(o.b, 3); o.b -= n; } this.endT(p); if (n > 0) p.carry = { k: 'food', n: n * 1.5 }; break; }
      case 'harvest': { const o = this.obj[T.tgt]; let n = 0; if (o && o.t === 'field' && o.g >= 100) { n = 12; o.g = 0; o.tc = 120; } this.endT(p); if (n) p.carry = { k: 'food', n }; break; }
      case 'tend': { const o = this.obj[T.tgt]; if (o && o.t === 'field') { o.g = Math.min(99, o.g + 10); o.tc = 150; } this.endT(p); break; }
      case 'plant': { const i = T.tgt; this.sitesReserved.delete(i); if (!this.obj[i] && !this.terr[i]) this.obj[i] = { t: 'field', g: 0, tc: 0, vid: v.id }; this.endT(p); break; }
      case 'deliver': { if (p.carry) { if (p.carry.k === 'wood') v.wood += p.carry.n; else v.food += p.carry.n; p.carry = null; } this.endT(p); break; }
      case 'build': { const i = T.tgt; this.sitesReserved.delete(i); if (v.site === i) v.site = null; v.building = null; if (!this.obj[i] && !this.terr[i]) { this.obj[i] = { t: 'house', vid: v.id, cap: 6 }; this.say('A new house was built in ' + v.name + '.', 'build', v.id); this.assignHomes(v); } this.endT(p); break; }
      case 'chat': this.finishChat(p); break;
      default: this.endT(p);
    }
  }
  finishChat(p) {
    const q = this.byId.get(p.t.who); const passive = p.t.passive; this.endT(p);
    if (!q || q.dead) return;
    if (!passive) {
      const compat = 1 - Math.abs(p.pers.piety - q.pers.piety) * 0.5 - Math.abs(p.pers.aggr - q.pers.aggr) * 0.5;
      let d = 2 + compat * 3 + (p.pers.social + q.pers.social) * 1.5;
      const romance = p.sex !== q.sex && !p.spouse && !q.spouse && p.age >= MARRY_MIN && q.age >= MARRY_MIN && Math.abs(p.age - q.age) <= 12 && !this.kin(p, q) && p.age < 55 && q.age < 55;
      if (romance) d += 9; if (p.spouse === q.id) d += 1.5;
      if (this.chance(0.06 + (p.pers.aggr + q.pers.aggr) * 0.04)) { d = -6; p.thought = 'Had a quarrel with ' + q.name + '.'; q.thought = 'Had a quarrel with ' + p.name + '.'; }
      this.addAff(p, q, d);
      p.social = Math.min(100, p.social + 35); q.social = Math.min(100, q.social + 35);
      if (p.sick && !q.sick && !q.immune && this.chance(0.35)) this.infect(q); else if (q.sick && !p.sick && !p.immune && this.chance(0.35)) this.infect(p);
    }
  }
  infect(p) { if (p.sick || p.immune) return; p.sick = 900; p.thought = 'Feeling feverish...'; }
  // ---------- decisions ----------
  fireNear(p, r) { if (!this.fires.size) return false; for (const i of this.fires) { const dx = (i % W) + 0.5 - p.x, dy = ((i / W) | 0) + 0.5 - p.y; if (dx * dx + dy * dy < r * r) return true; } return false; }
  decide(p) {
    const v = this.V(p); const night = this.isNight(); const ch = p.age < AGE_ADULT;
    if (this.fireNear(p, 2.5)) { for (let n = 0; n < 6; n++) { const x = Math.round(p.x + (this.r() - 0.5) * 20), y = Math.round(p.y + (this.r() - 0.5) * 20); if (x > 0 && y > 0 && x < W && y < H && this.passable(idx(x, y), -1) && !this.fireNear({ x: x, y: y }, 5)) { if (this.setT(p, 'flee', idx(x, y), 1)) { p.thought = 'Fire! Running!'; return; } } } }
    if (p.carry && this.startTask(p, 'deliver')) return;
    const opts = [];
    if (p.sat < 70) opts.push(['eat', (70 - p.sat) * 2.2 + (p.sat < 40 ? 80 : 0)]);
    if (p.energy < 38) opts.push(['sleep', (38 - p.energy) * 3 + 45]); else if (night && p.energy < 92) opts.push(['sleep', 48 + (92 - p.energy) * 0.4]);
    if (p.social < 55) opts.push(['chat', (55 - p.social) * 1.3 + p.pers.social * 12]);
    if (!ch && p.job) { let u = p.age >= AGE_ELDER ? 38 : 52; if (night) u *= 0.4; if ((p.job === 'farmer' || p.job === 'gatherer') && v.food < 15) u *= 1.4; if (p.job === 'woodcutter' && v.wood < 15) u *= 1.3; opts.push(['work', u]); }
    opts.push(['wander', ch ? 34 : 18]);
    for (const o of opts) o[1] += this.r() * 8;
    opts.sort((a, b) => b[1] - a[1]);
    for (const o of opts) if (this.startTask(p, o[0])) return;
    p.cd = 8;
  }
  updatePerson(p) {
    const t = this.t, ch = p.age < AGE_ADULT;
    const sleeping = p.t && p.t.k === 'sleep' && p.t.stage === 'do';
    p.sat -= 0.12 * (ch ? 0.7 : 1);
    if (sleeping) p.energy += p.t.home ? 1.2 : 0.6; else p.energy -= 0.4 * (ch ? 0.8 : 1);
    p.social -= sleeping ? 0.03 : 0.09;
    p.sat = clamp(p.sat, 0, 100); p.energy = clamp(p.energy, 0, 100); p.social = clamp(p.social, 0, 100);
    const maxH = 100 * p.con;
    if (p.sat <= 0) { p.health -= 0.08; if (p.health <= 0) { this.die(p, 'starvation'); return; } }
    else if (p.sat > 40 && !p.sick && p.health < maxH) p.health += 0.02;
    if (p.sick) { p.sick--; p.health -= 0.1 * (p.faith > 70 ? 0.75 : 1); if (p.health <= 0) { this.die(p, 'plague'); return; } if (p.sick === 0) { p.immune = true; p.thought = 'Recovered from the fever.'; } }
    if (p.grief > 0) p.grief--; if (p.buff > 0) p.buff--;
    if (t % 5 === 0 && this.fires.size) { for (const i of this.fires) { const dx = (i % W) + 0.5 - p.x, dy = ((i / W) | 0) + 0.5 - p.y; if (dx * dx + dy * dy < 1.2) { p.health -= 6; if (p.health <= 0) { this.die(p, 'fire'); return; } break; } } }
    if (t % 10 === 0) { p.mood = clamp((p.sat + p.energy + p.social) / 3 + (p.buff > 0 ? 15 : 0) + (p.faith - 50) * 0.15 - (p.sick ? 20 : 0) - (p.grief > 0 ? 20 : 0), 0, 100); }
    if (t % 10 === 0 && p.sick && !p.inside) { for (const q of this.people) { if (q !== p && !q.sick && !q.immune && Math.abs(q.x - p.x) < 2 && Math.abs(q.y - p.y) < 2 && this.chance(0.05)) this.infect(q); } }
    if (p.preg && t >= p.preg.due) this.giveBirth(p);
    if (p.raid || p.defend) { this.runCombatant(p); return; }
    if (p.t) this.runTask(p); else if (p.cd > 0) p.cd--; else this.decide(p);
  }
  // ---------- life events ----------
  die(p, cause) {
    if (p.dead) return; p.dead = true; p.diedAt = this.t; p.cause = cause;
    if (p.t) this.endT(p);
    const i = this.people.indexOf(p); if (i >= 0) this.people.splice(i, 1);
    const v = this.vById.get(p.vid); this.stats.deaths++; this.stats.causes[cause] = (this.stats.causes[cause] || 0) + 1;
    if (p.spouse) { const s = this.byId.get(p.spouse); if (s && !s.dead) { s.spouse = null; s.grief = 400; s.thought = 'Mourning ' + p.name + '.'; } }
    for (const kid of p.kids) { const k = this.byId.get(kid); if (k && !k.dead) k.grief = 300; }
    p.preg = null;
    if (v && v.chief === p.id) { v.chief = null; v.cd.chief = 0; }
    const age = Math.floor(p.age), txt = { 'old age': 'died of old age', starvation: 'starved to death', plague: 'died of the plague', lightning: 'was struck down by lightning', fire: 'burned to death', battle: 'fell in battle' }[cause] || 'died';
    this.say(p.name + ' (' + age + ') ' + txt + '.', 'death', p.vid);
    if (cause === 'battle') { for (const w of this.wars) if (!w.over && w.cas[p.vid] != null) w.cas[p.vid]++; }
  }
  marry(a, b, silent) {
    a.spouse = b.id; b.spouse = a.id; this.addAff(a, b, 70);
    const hb = this.homeIdx(b); if (hb != null && this.homeIdx(a) == null) a.home = hb; else if (this.homeIdx(a) != null) b.home = a.home;
    if (!silent) { this.stats.marriages++; this.say(a.name + ' and ' + b.name + ' were married.', 'marriage', a.vid); }
  }
  giveBirth(m) {
    const f = this.byId.get(m.preg.father); m.preg = null; m.lastBirth = this.t;
    if (!f) return;
    const sex = this.chance(0.5) ? 'M' : 'F'; const v = this.V(m);
    const kid = this.makePerson(v, sex, 0, [m, f]); kid.x = m.x; kid.y = m.y; kid.home = m.home; kid.sat = 80; kid.energy = 80;
    m.kids.push(kid.id); f.kids.push(kid.id); this.stats.births++;
    this.say(m.name + ' and ' + f.name + ' had ' + (sex === 'M' ? 'a son, ' : 'a daughter, ') + kid.name + '.', 'birth', m.vid);
    kid.faith = clamp((m.faith + f.faith) / 2 + 5, 0, 100);
    this.assignHomes(v);
  }
  assignHomes(v) {
    const hs = this.houses(v); const occ = new Map(hs.map(i => [i, 0])); const mem = this.members(v);
    for (const p of mem) { const h = this.homeIdx(p); if (h != null && occ.has(h)) occ.set(h, occ.get(h) + 1); else p.home = null; }
    const order = mem.slice().sort((a, b) => (b.age >= AGE_ADULT) - (a.age >= AGE_ADULT));
    for (const p of order) {
      if (p.home != null) continue;
      const sp = p.spouse ? this.byId.get(p.spouse) : null; const par = p.parents.map(i => this.byId.get(i)).find(x => x && !x.dead && x.vid === v.id && x.home != null);
      let pick = null;
      if (sp && sp.home != null && occ.has(sp.home) && occ.get(sp.home) < 7) pick = sp.home;
      else if (par && p.age < AGE_ADULT + 2 && occ.has(par.home) && occ.get(par.home) < 7) pick = par.home;
      else { let bd = 1e9; for (const i of hs) { if (occ.get(i) >= 6) continue; const d = cheb(i, idx(v.hx, v.hy)) + occ.get(i) * 0.5; if (d < bd) { bd = d; pick = i; } } }
      if (pick != null) { p.home = pick; occ.set(pick, occ.get(pick) + 1); }
    }
  }
  assignJobs(v) {
    const adults = this.members(v).filter(p => p.age >= AGE_ADULT); const n = adults.length; if (!n) return;
    const want = { farmer: Math.round(n * 0.34), gatherer: Math.round(n * 0.2), woodcutter: Math.round(n * 0.24), builder: this.needHouse(v) ? Math.min(3, 1 + Math.floor(this.members(v).filter(p => p.home == null).length / 3)) : (n >= 8 ? 1 : 0) };
    if (v.food < n * 1.5) { want.farmer++; want.gatherer++; }
    if (v.wood < 15) want.woodcutter++;
    if (v.food > n * 8) { want.farmer = Math.max(1, want.farmer - 2); want.gatherer = Math.max(0, want.gatherer - 1); }
    if (v.wood > 120) want.woodcutter = Math.max(0, want.woodcutter - 2);
    let total = 0; for (const j of JOBS) total += want[j];
    while (total > n) { for (const j of ['gatherer', 'woodcutter', 'builder', 'farmer']) if (total > n && want[j] > (j === 'farmer' ? 1 : 0)) { want[j]--; total--; } }
    while (total < n) { if (v.food > n * 8 || v.wood < 30) want.woodcutter++; else want.farmer++; total++; }
    const pool = adults.filter(p => !p.job || !JOBS.includes(p.job));
    for (const j of JOBS) { const cur = adults.filter(p => p.job === j); while (cur.length > want[j]) { const x = cur.pop(); x.job = null; pool.push(x); } }
    for (const j of JOBS) { const cur = adults.filter(p => p.job === j).length; for (let k = cur; k < want[j] && pool.length; k++) { pool.sort((a, b) => this.jobFit(b, j) - this.jobFit(a, j)); pool.shift().job = j; } }
    v.jobs = {}; for (const p of adults) if (p.job) v.jobs[p.job] = (v.jobs[p.job] || 0) + 1;
  }
  jobFit(p, j) { return (j === 'farmer' ? p.pers.piety : j === 'woodcutter' ? p.fightBase : j === 'builder' ? p.pers.greed : p.pers.social) + this.r() * 0.5; }
  // ---------- votes ----------
  recordVote(v, kind, text, yes, no, passed) { this.stats.votes++; this.votes.push({ t: this.t, vid: v ? v.id : -1, kind, text, yes, no, passed }); if (this.votes.length > 80) this.votes.shift(); this.say('Vote: ' + text + ' (' + yes + '-' + no + ')', 'vote', v ? v.id : -1); }
  tally(v, voters, lean) {
    let yes = 0, no = 0; const chief = v.chief;
    for (const p of voters) { const l = lean(p) + (this.r() - 0.5) * 0.3; const w = p.id === chief ? 2 : 1; if (l > 0) yes += w; else no += w; }
    return [yes, no];
  }
  chiefApproval(v) { const c = v.chief && this.byId.get(v.chief); if (!c) return 50; const vs = this.members(v).filter(p => p.age >= AGE_ADULT && p.id !== c.id); if (!vs.length) return 50; let s = 0; for (const p of vs) s += this.approve(p, c); return s / vs.length; }
  approve(p, c) { const v = this.V(p); return clamp(50 + this.aff(p, c) * 0.35 + (p.mood - 55) * 0.5 + (v.food < 8 ? -12 : 0) + (p.faith - 50) * 0.05, 0, 100); }
  holdElection(v, reason, exclude) {
    const voters = this.members(v).filter(p => p.age >= AGE_ADULT);
    let cands = voters.filter(p => p.age >= 18 && p.id !== exclude);
    if (!cands.length) cands = voters.filter(p => p.id !== exclude);
    if (!cands.length) return;
    const prestige = (c) => c.pers.charisma * 40 + Math.min(25, c.age / 2) + this.fight(c) * 10 + voters.reduce((s, x) => s + this.aff(x, c), 0) / voters.length;
    cands.sort((a, b) => prestige(b) - prestige(a)); cands = cands.slice(0, 4);
    const tally = new Map(cands.map(c => [c, 0]));
    for (const p of voters) {
      let best = null, bs = -1e9;
      for (const c of cands) { const s = this.aff(p, c) * 0.5 + c.pers.charisma * 30 + (p.pers.aggr > 0.6 ? this.fight(c) * 20 : c.pers.piety * 10) + (p === c ? 40 : 0) + this.r() * 15 + (v.food < 8 && (c.job === 'farmer' || c.job === 'gatherer') ? 8 : 0); if (s > bs) { bs = s; best = c; } }
      tally.set(best, tally.get(best) + 1);
    }
    let win = cands[0], wv = -1; for (const [c, n] of tally) if (n > wv || (n === wv && prestige(c) > prestige(win))) { win = c; wv = n; }
    v.chief = win.id; v.chiefSince = this.t; v.cd.chief = YEAR; v.lowApproval = 0;
    this.recordVote(v, 'chief', win.name + ' chosen chief of ' + v.name + (reason === 'founding' ? '' : ' (' + reason + ')'), wv, voters.length - wv, true);
    win.thought = 'Chosen as chief of ' + v.name + '.';
  }
  siteScore(x, y) { let trees = 0, bushes = 0, water = 0; for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const i = idx(xx, yy); if (this.terr[i]) { if (Math.abs(dx) + Math.abs(dy) < 8) water++; } else { const o = this.obj[i]; if (o) { if (o.t === 'tree') trees++; else if (o.t === 'bush') bushes++; } } } return Math.min(trees, 30) + bushes * 2 + Math.min(water, 6) * 1.5; }
  bestSite(minHall, from, minFrom) {
    let best = null, bs = -1e9;
    for (let n = 0; n < 160; n++) {
      const x = this.ri(8, W - 9), y = this.ri(8, H - 9);
      if (this.terr[idx(x, y)]) continue;
      if (this.villages.some(h => Math.hypot(h.hx - x, h.hy - y) < minHall)) continue;
      if (from && Math.hypot(from.hx - x, from.hy - y) < minFrom) continue;
      let bad = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && this.terr[idx(xx, yy)]) bad++; }
      if (bad > 3) continue;
      const s = this.siteScore(x, y) - (from ? Math.hypot(from.hx - x, from.hy - y) * 0.15 : 0);
      if (s > bs) { bs = s; best = { x, y, s }; }
    }
    return best;
  }
  countNear(v, type, r) { let n = 0; for (let y = Math.max(0, v.hy - r); y <= Math.min(H - 1, v.hy + r); y++) for (let x = Math.max(0, v.hx - r); x <= Math.min(W - 1, v.hx + r); x++) { const o = this.obj[idx(x, y)]; if (o && o.t === type) n++; } return n; }
  villageVotes(v) {
    const mem = this.members(v), adults = mem.filter(p => p.age >= AGE_ADULT); if (adults.length < 3) return;
    for (const k in v.cd) if (v.cd[k] > 0) v.cd[k] -= DAY;
    const chief = v.chief && this.byId.get(v.chief);
    if (!chief || chief.dead) { this.holdElection(v, 'chief died'); return; }
    v.approval = this.chiefApproval(v);
    if (v.approval < 40) v.lowApproval++; else v.lowApproval = 0;
    if (v.cd.chief <= 0 && v.lowApproval >= 3) {
      const [y, n] = this.tally(v, adults, p => (p.id === chief.id ? -1 : 45 - this.approve(p, chief)) / 40);
      if (y > n) { this.recordVote(v, 'chief', 'No confidence in ' + chief.name + ' of ' + v.name + ' passed', y, n, true); this.holdElection(v, 'replaced', chief.id); }
      else { this.recordVote(v, 'chief', chief.name + ' survives a no-confidence vote in ' + v.name, y, n, false); v.cd.chief = YEAR; v.lowApproval = 0; }
    }
    v.treesNear = this.countNear(v, 'tree', 22);
    const stress = v.foodZero >= 3 || v.treesNear < 12;
    if (stress && v.cd.move <= 0 && adults.length >= 4) {
      const here = this.siteScore(v.hx, v.hy), site = this.bestSite(14, v, 16);
      v.cd.move = 3 * YEAR;
      if (site && site.s > here + 8) {
        const [y, n] = this.tally(v, adults, p => (50 - p.mood) * 0.02 + (p.pers.brave - 0.5) - (p.age > 45 ? 0.3 : 0) - (p.kids.length ? 0.15 : 0) + (v.foodZero >= 3 ? 0.25 : 0));
        const ok = y > n; this.recordVote(v, 'move', ok ? v.name + ' votes to relocate to better land' : v.name + ' rejects relocating', y, n, ok);
        if (ok) this.relocate(v, site);
      }
    }
    const pop = mem.length;
    if (v.cd.split <= 0 && pop >= 24 && adults.length >= 10 && this.villages.length < 6) {
      v.cd.split = 4 * YEAR; const site = this.bestSite(18, v, 22);
      if (site) {
        const yesVoters = []; const [y, n] = this.tally(v, adults, p => { const l = (p.pers.brave - 0.5) + (1 - (p.fr[chief.id] + 100) / 200) * 0.6 - 0.3 + (p.home == null ? 0.3 : 0) + (pop > 30 ? 0.2 : 0) - (p.spouse ? 0.08 : 0); if (l > 0) yesVoters.push(p); return l; });
        const ok = y > n && yesVoters.length >= 3; this.recordVote(v, 'split', ok ? v.name + ' splits: a faction founds a new village' : v.name + ' rejects splitting', y, n, ok);
        if (ok) this.split(v, yesVoters, site, y - n);
      }
    }
  }
  relocate(v, site) {
    this.obj[idx(v.hx, v.hy)] = null;
    this.clearArea(site.x, site.y, 3); v.hx = site.x; v.hy = site.y; this.obj[idx(site.x, site.y)] = { t: 'hall', vid: v.id };
    if (v.site != null) { this.sitesReserved.delete(v.site); v.site = null; }
    let refund = 0; for (const i of this.houses(v)) if (cheb(i, idx(v.hx, v.hy)) > 9) { this.obj[i] = null; refund += 5; } v.wood += refund;
    this.people.forEach(p => { if (p.vid === v.id) { if (p.t) this.endT(p); p.home = null; } });
    this.say(v.name + ' has moved to new land and dismantled its old houses for timber.', 'move', v.id);
    this.assignHomes(v);
  }
  split(v, yes, site, margin) {
    const ids = new Set(); for (const p of yes) { ids.add(p.id); if (p.spouse) ids.add(p.spouse); for (const k of p.kids) { const kid = this.byId.get(k); if (kid && !kid.dead && kid.age < AGE_ADULT) ids.add(k); } }
    const all = this.members(v); let mem = all.filter(p => ids.has(p.id)); if (mem.length > all.length * 0.5) mem = mem.slice(0, Math.floor(all.length * 0.5));
    const k = this.villages.length; const nv = this.newVillage(V_NAMES[k % V_NAMES.length] + (k >= V_NAMES.length ? ' II' : ''), site.x, site.y, V_COLORS[k % V_COLORS.length]);
    this.clearArea(site.x, site.y, 3);
    nv.food = Math.floor(v.food * mem.length / all.length); nv.wood = Math.floor(v.wood * mem.length / all.length); v.food -= nv.food; v.wood -= nv.wood;
    for (const p of mem) { if (p.t) this.endT(p); p.vid = nv.id; p.home = null; p.job = null; p.x = nv.hx + 0.5 + (this.r() - 0.5) * 3; p.y = nv.hy + 1.5; }
    this.assignJobs(v); this.assignJobs(nv); this.assignHomes(v);
    for (const o of this.villages) if (o.id !== nv.id) { const pr = this.pair(nv.id, o.id); pr.rel = o.id === v.id ? (margin <= 2 ? -5 : 18) : this.ri(-3, 8); }
    for (let i = 0; i < 2; i++) { const s = this.findSite(nv); if (s != null) this.obj[s] = { t: 'house', vid: nv.id, cap: 6 }; }
    this.assignHomes(nv);
    this.say(nv.name + ' was founded by ' + mem.length + ' settlers from ' + v.name + '.', 'move', nv.id);
    this.holdElection(nv, 'founding');
  }
  // ---------- diplomacy ----------
  pair(a, b) { if (a > b) { const t = a; a = b; b = t; } const k = a + '-' + b; let p = this.pairs.get(k); if (!p) { p = { a, b, rel: 0, g: { [a]: 0, [b]: 0 }, ally: false, war: null, tradeAt: -99999, allyAt: -99999, peaceAt: -99999 }; this.pairs.set(k, p); } return p; }
  dist(a, b) { return Math.hypot(a.hx - b.hx, a.hy - b.hy); }
  diplomacy() {
    const vs = this.villages;
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
      const A = vs[i], B = vs[j]; const pr = this.pair(A.id, B.id); const d = this.dist(A, B);
      const target = pr.ally ? 45 : 0; pr.rel += (target - pr.rel) * 0.02 + (this.r() - 0.5) * 3;
      pr.g[A.id] *= 0.995; pr.g[B.id] *= 0.995;
      const crowdA = this.members(A).length / Math.max(1, this.houses(A).length * 5), crowdB = this.members(B).length / Math.max(1, this.houses(B).length * 5);
      if (d < 50 && (crowdA > 0.95 || crowdB > 0.95) && !pr.ally) pr.rel -= 0.8;
      if (d < 60 && !pr.war && this.chance(0.022)) { const ov = this.chance(0.5) ? B : A; pr.rel -= 9; pr.g[ov.id] += 6; this.say('A border dispute flares between ' + A.name + ' and ' + B.name + '.', 'diplo', -1); }
      pr.rel = clamp(pr.rel, -100, 100);
      if (pr.war) { this.warDaily(pr.war, A, B, pr); continue; }
      if (pr.rel > -15 && d < 90 && this.t - pr.tradeAt > 2 * DAY) this.tryTrade(A, B, pr);
      if (!pr.ally && pr.rel >= 45 && this.t - pr.allyAt > YEAR) {
        pr.allyAt = this.t;
        const ma = this.members(A).filter(p => p.age >= AGE_ADULT), mb = this.members(B).filter(p => p.age >= AGE_ADULT);
        if (ma.length >= 3 && mb.length >= 3) {
          const lean = p => (pr.rel - 35) / 50 + (p.pers.piety - 0.5) * 0.2 - p.pers.aggr * 0.15;
          const [ya, na] = this.tally(A, ma, lean), [yb, nb] = this.tally(B, mb, lean);
          const ok = ya > na && yb > nb; this.recordVote(A, 'alliance', ok ? A.name + ' and ' + B.name + ' form an alliance' : A.name + ' and ' + B.name + ' decline an alliance', ya + yb, na + nb, ok);
          if (ok) { pr.ally = true; pr.rel = Math.max(pr.rel, 50); }
        }
      }
      if (pr.ally && pr.rel < 10) { pr.ally = false; this.say('The alliance between ' + A.name + ' and ' + B.name + ' has frayed apart.', 'diplo', -1); }
      if (!pr.ally) { this.considerWar(A, B, pr, d); this.considerWar(B, A, pr, d); }
    }
  }
  tryTrade(A, B, pr) {
    const need = (v) => ({ food: v.food - this.members(v).length * 3, wood: v.wood - 15 });
    const a = need(A), b = need(B); let give = null;
    if (a.food > 12 && b.wood > 12 && b.food < a.food) give = { from: A, to: B, f: Math.min(12, Math.floor(a.food / 2)), w: Math.min(10, Math.floor(b.wood / 2)) };
    else if (b.food > 12 && a.wood > 12 && a.food < b.food) give = { from: B, to: A, f: Math.min(12, Math.floor(b.food / 2)), w: Math.min(10, Math.floor(a.wood / 2)) };
    else if (b.food > 12 && a.food < 6 && pr.rel > 0) give = { from: B, to: A, f: Math.min(12, Math.floor(b.food / 2)), w: 0 };
    else if (a.food > 12 && b.food < 6 && pr.rel > 0) give = { from: A, to: B, f: Math.min(12, Math.floor(a.food / 2)), w: 0 };
    if (!give || give.f < 4) return;
    give.from.food -= give.f; give.to.food += give.f; give.to.wood -= give.w; give.from.wood += give.w;
    pr.tradeAt = this.t; pr.rel += 0.8; this.stats.trades++;
    if (!pr.lastTradeLog || this.t - pr.lastTradeLog > YEAR) { pr.lastTradeLog = this.t; this.say('Traders carried ' + give.f + ' food' + (give.w ? ' and ' + give.w + ' wood' : '') + ' between ' + give.from.name + ' and ' + give.to.name + '.', 'trade', give.from.id); }
  }
  fighters(v) { return this.members(v).filter(p => p.age >= 16 && p.age < 52 && !p.sick && !p.raid && !p.defend && !p.preg && p.health > 50 && !p.inside && this.fight(p) > 0.25); }
  considerWar(A, B, pr, d) {
    if (A.cd.war > 0 || d > 75) return; const adults = this.members(A).filter(p => p.age >= AGE_ADULT); if (adults.length < 5 || this.fighters(A).length < 3) return;
    let reason = null; const g = pr.g[A.id] || 0;
    if (g > 28) reason = 'revenge'; else if (A.foodZero >= 2 && B.food > this.members(B).length * 2) reason = 'food';
    else if (pr.rel < -25 && d < 55 && this.members(A).length > this.houses(A).length * 4.5) reason = 'land'; else if (pr.rel < -35) reason = 'honor';
    if (!reason) return;
    A.cd.war = YEAR * 3;
    const [y, n] = this.tally(A, adults, p => p.pers.aggr + p.pers.brave * 0.5 - p.pers.piety * 0.4 + (reason === 'food' ? (100 - p.sat) / 150 : 0) + (reason === 'revenge' ? g / 150 : 0.1) - 0.6 - (p.kids.length > 2 ? 0.1 : 0));
    const ok = y > n;
    this.recordVote(A, 'war', ok ? A.name + ' declares war on ' + B.name + ' (' + { revenge: 'revenge', food: 'hunger for food', land: 'land', honor: 'wounded honor' }[reason] + ')' : A.name + ' votes against war with ' + B.name, y, n, ok);
    if (ok) this.declareWar(A, B, pr, reason);
  }
  declareWar(A, B, pr, reason) {
    const w = { id: this.nextId++, a: A.id, b: B.id, start: this.t, reason, cas: { [A.id]: 0, [B.id]: 0 }, wins: { [A.id]: 0, [B.id]: 0 }, over: false };
    pr.war = w; this.wars.push(w); this.stats.wars++; pr.rel = Math.min(pr.rel, -40); pr.g[B.id] += 10;
    for (const C of this.villages) { if (C.id === A.id || C.id === B.id) continue; const pc = this.pair(B.id, C.id); if (pc.ally) { const pa = this.pair(A.id, C.id); pa.rel -= 15; pa.g[C.id] += 20; this.say(C.name + ' condemns the attack on its ally ' + B.name + '.', 'diplo', C.id); } }
    this.say('WAR: ' + A.name + ' marches against ' + B.name + '.', 'war', A.id);
  }
  warDaily(w, A, B, pr) {
    const dur = (this.t - w.start) / YEAR;
    for (const [V, E] of [[A, B], [B, A]]) {
      if (V.raidCd > 0) V.raidCd -= DAY;
      if (V.raid) { this.raidDaily(V); continue; }
      if (V.raidCd > 0) continue;
      const f = this.fighters(V).sort((x, y) => this.fight(y) - this.fight(x)); if (f.length < 3) continue;
      const size = Math.min(8, Math.max(3, Math.ceil(this.members(V).filter(p => p.age >= AGE_ADULT).length * 0.35))); const party = f.slice(0, size);
      V.raid = { war: w, target: E.id, ids: party.map(p => p.id), timer: 4 * DAY, done: false, looted: false }; this.stats.raids++;
      for (const p of party) { if (p.t) this.endT(p); p.raid = { v: V.id, target: E.id, stage: 'march' }; p.inside = false; p.path = []; p.pi = 0; p.thought = 'Marching to raid ' + E.name + '.'; }
      this.say(V.name + ' sends ' + party.length + ' raiders against ' + E.name + '.', 'war', V.id);
    }
    const tired = (V) => (w.cas[V.id] >= 2 || V.foodZero >= 2) && dur > 0.4;
    if ((tired(A) || tired(B) || dur > 1.2) && this.t - (w.lastPeace || 0) > DAY * 3) {
      w.lastPeace = this.t; const res = [];
      for (const V of [A, B]) { const adults = this.members(V).filter(p => p.age >= AGE_ADULT); if (adults.length < 2) { res.push([1, 0]); continue; } res.push(this.tally(V, adults, p => p.pers.piety * 0.6 + (1 - p.pers.aggr) * 0.5 + w.cas[V.id] * 0.08 + dur * 0.15 - 0.45 + (V.foodZero >= 2 ? 0.2 : 0) + (p.kids.length ? 0.05 : 0))); }
      const ok = res[0][0] > res[0][1] && res[1][0] > res[1][1];
      this.recordVote(A, 'peace', ok ? A.name + ' and ' + B.name + ' agree to peace' : 'Peace talks between ' + A.name + ' and ' + B.name + ' fail', res[0][0] + res[1][0], res[0][1] + res[1][1], ok);
      if (ok || dur > 3) this.endWar(w, A, B, pr, ok ? 'peace' : 'war weariness');
    }
  }
  endWar(w, A, B, pr, how) {
    w.over = true; w.end = this.t; pr.war = null; pr.rel = -5; pr.peaceAt = this.t; this.stats.peaces++;
    A.cd.war = YEAR * 7; B.cd.war = YEAR * 7; pr.g[A.id] *= 0.3; pr.g[B.id] *= 0.3;
    for (const V of [A, B]) { V.raidCd = 3 * DAY; this.recallRaid(V); }
    for (const p of this.people) if (p.defend && (p.vid === A.id || p.vid === B.id)) p.defend = false;
    this.say('The war between ' + A.name + ' and ' + B.name + ' ends (' + how + '). Losses: ' + A.name + ' ' + w.cas[A.id] + ', ' + B.name + ' ' + w.cas[B.id] + '.', 'peace', A.id);
  }
  recallRaid(V) { if (!V.raid) return; for (const id of V.raid.ids) { const p = this.byId.get(id); if (p && !p.dead && p.raid) p.raid.stage = 'return'; } V.raid.done = true; }
  raidDaily(V) {
    const R = V.raid; const alive = R.ids.map(i => this.byId.get(i)).filter(p => p && !p.dead && p.raid);
    if (!alive.length) { V.raid = null; V.raidCd = 2 * DAY; return; }
    R.timer -= DAY; if (R.timer <= 0) this.recallRaid(V);
  }
  enemyOf(p) { const out = []; for (const q of this.people) { if (q === p || q.vid === p.vid || !(q.raid || q.defend) || q.inside) continue; const pr = this.pair(p.vid, q.vid); if (pr.war) out.push(q); } return out; }
  runCombatant(p) {
    const enemies = this.enemyOf(p); let e = null, ed = 1e9;
    for (const q of enemies) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < ed) { ed = d; e = q; } }
    const V = this.V(p);
    if (e && ed <= 1.5) {
      if (this.t % 4 === 0) this.strike(p, e);
      if (e.dead === false || true) { if (p.raid && p.health < 28 && p.raid.stage !== 'return') { p.raid.stage = 'return'; p.thought = 'Wounded. Retreating!'; } }
      if (!(p.raid && p.raid.stage === 'return')) { p.thought = 'Fighting ' + e.name + '!'; return; }
    }
    const goto = (tx, ty, every) => { if (p.rp-- <= 0 || p.pi >= p.path.length) { const np = this.findPath(p, idx(tx | 0, ty | 0), 12000); p.path = np || []; p.pi = 0; p.rp = every || 12; } this.stepMove(p, this.speed(p)); };
    if (p.defend) {
      if (e && ed < 30) { p.thought = 'Defending against ' + e.name + '!'; goto(e.x, e.y, 6); } else { p.defend = false; p.cd = 5; p.path = []; }
      return;
    }
    const R = p.raid; const E = this.vById.get(R.target);
    if (R.stage === 'march') {
      if (e && ed < 7 && e.defend) { p.thought = 'Charging ' + e.name + '!'; goto(e.x, e.y, 6); return; }
      const hd = Math.hypot(E.hx + 0.5 - p.x, E.hy + 0.5 - p.y);
      if (hd < 12 && !E.alerted) this.alertVillage(E);
      if (hd <= 2.6) {
        const defendersNear = enemies.some(q => q.defend && Math.hypot(q.x - E.hx, q.y - E.hy) < 10);
        if (!defendersNear) { if (V.raid && !V.raid.looted) this.resolveRaid(V, E); else p.raid.stage = 'return'; return; }
        if (e) { goto(e.x, e.y, 6); return; }
      }
      p.thought = 'Marching on ' + E.name + '.'; goto(E.hx, E.hy, 30); return;
    }
    if (R.stage === 'return') {
      const hd = Math.hypot(V.hx + 0.5 - p.x, V.hy + 0.5 - p.y);
      if (hd <= 2.6) { p.raid = null; p.path = []; p.cd = 5; p.thought = 'Home from the raid.'; if (V.raid && V.raid.ids.every(i => { const q = this.byId.get(i); return !q || q.dead || !q.raid; })) { V.raid = null; V.raidCd = 2 * DAY; } return; }
      p.thought = 'Returning home.'; goto(V.hx, V.hy, 30);
    }
  }
  alertVillage(E) {
    E.alerted = true; const f = this.fighters(E).sort((a, b) => this.fight(b) - this.fight(a)).slice(0, 8);
    for (const p of f) { if (p.t) this.endT(p); p.defend = true; p.path = []; p.inside = false; p.thought = 'To arms!'; }
    if (f.length) this.say(E.name + ' calls ' + f.length + ' defenders to arms.', 'war', E.id);
  }
  strike(a, b) { const dmg = (4 + this.fight(a) * 14) * (0.7 + this.r() * 0.6); b.health -= dmg; a.fightBase = Math.min(1, a.fightBase + 0.0005); if (b.health <= 0) { const pr = this.pair(a.vid, b.vid); pr.g[b.vid] += 15; pr.rel -= 5; this.die(b, 'battle'); } }
  resolveRaid(V, E) {
    V.raid.looted = true; const w = V.raid.war; w.wins[V.id]++;
    const food = Math.min(40, Math.floor(E.food * 0.5)), wood = Math.min(25, Math.floor(E.wood * 0.4));
    E.food -= food; E.wood -= wood; V.food += food; V.wood += wood;
    const pr = this.pair(V.id, E.id); pr.g[E.id] += 25; pr.rel -= 12;
    let msg = V.name + ' raiders looted ' + E.name + ': ' + food + ' food, ' + wood + ' wood.';
    if ((w.reason === 'land' || (w.wins[V.id] >= 2 && this.chance(0.4))) && this.houses(E).length > 1) { const n = this.seizeLand(V, E); if (n) msg += ' ' + n + ' people and their homes came under ' + V.name + ' rule.'; }
    this.say(msg, 'war', V.id); this.recallRaid(V);
  }
  seizeLand(V, E) {
    const eh = this.houses(E); const hs = eh.sort((a, b) => cheb(a, idx(V.hx, V.hy)) - cheb(b, idx(V.hx, V.hy))).slice(0, Math.min(2, eh.length - 1)); let moved = 0;
    const set = new Set(hs); const movers = new Set();
    for (const p of this.members(E)) if (p.home != null && set.has(p.home) && !p.raid && !p.defend) { movers.add(p); if (p.spouse) { const s = this.byId.get(p.spouse); if (s && !s.dead && s.vid === E.id) movers.add(s); } for (const k of p.kids) { const kid = this.byId.get(k); if (kid && !kid.dead && kid.vid === E.id && kid.age < AGE_ADULT) movers.add(kid); } }
    for (const i of hs) this.obj[i].vid = V.id;
    for (const p of movers) { if (p.t) this.endT(p); p.vid = V.id; p.job = null; moved++; }
    for (const p of movers) if (p.home != null && !set.has(p.home)) p.home = null;
    if (E.chief && movers.has(this.byId.get(E.chief))) E.chief = null;
    this.assignHomes(V); this.assignHomes(E); this.pair(V.id, E.id).g[E.id] += 30; return moved;
  }
  // ---------- daily / tick ----------
  daily() {
    const day = Math.floor(this.t / DAY);
    for (const p of this.people.slice()) {
      p.age = (this.t - p.born) / YEAR;
      if (p.age > 55) { const h = 0.0006 * Math.pow(p.age - 55, 1.6) / p.con; if (this.chance(h) || p.age > 92) { this.die(p, 'old age'); continue; } }
      p.faith += ((45 + p.pers.piety * 15) - p.faith) * 0.03; p.faith = clamp(p.faith, 0, 100);
    }
    for (const v of this.villages) {
      const n = this.members(v).length;
      if (v.food < 1) v.foodZero++; else v.foodZero = 0;
      if (v.food > n * 6) v.food -= (v.food - n * 6) * 0.15;
      if (v.wood > 150) v.wood -= (v.wood - 150) * 0.1;
      if (!n) continue;
      if (day % 2 === 0) { this.assignHomes(v); this.assignJobs(v); }
      if (v.site == null && this.needHouse(v)) this.planHouse(v);
      this.marriages(v); this.crossMarriage(v); this.immigration(v); this.pregnancies(v);
      this.villageVotes(v);
      if (v.alerted && !this.people.some(p => p.raid && p.raid.target === v.id)) v.alerted = false;
    }
    this.diplomacy();
    let trees = 0; for (const o of this.obj) if (o && o.t === 'tree') trees++;
    if (trees < this.treeCap) { for (let k = 0; k < 6; k++) { const i = this.ri(0, W * H - 1); const o = this.obj[i]; if (o && o.t === 'tree') { const d = DIRS[this.ri(0, 7)]; const x = (i % W) + d[0], y = ((i / W) | 0) + d[1]; if (this.free(x, y) && !this.villages.some(v => Math.hypot(v.hx - x, v.hy - y) < 4)) this.obj[idx(x, y)] = { t: 'tree' }; } } }
    if (this.chance(0.5)) { const x = this.ri(2, W - 3), y = this.ri(2, H - 3); if (this.free(x, y)) { let nb = false; for (const d of DIRS) { const o = this.obj[idx(x + d[0], y + d[1])]; if (o && o.t === 'bush') nb = true; } if (nb) this.obj[idx(x, y)] = { t: 'bush', b: 1, g: 0 }; } }
  }
  marriages(v) {
    const singles = this.members(v).filter(p => !p.spouse && p.age >= MARRY_MIN && p.age < 55);
    const done = new Set();
    for (const p of singles) {
      if (done.has(p.id)) continue; let best = null, bs = 0;
      for (const q of singles) { if (q === p || done.has(q.id) || q.sex === p.sex || Math.abs(q.age - p.age) > 12 || this.kin(p, q)) continue; const s = Math.min(this.aff(p, q), this.aff(q, p)); if (s > bs) { bs = s; best = q; } }
      if (best && bs >= 50 && this.chance(0.4)) { done.add(p.id); done.add(best.id); this.marry(p, best); this.assignHomes(v); }
    }
  }
  crossMarriage(v) {
    const mine = this.members(v).filter(p => !p.spouse && p.age >= MARRY_MIN && p.age < 40 && !p.raid && !p.defend);
    for (const p of mine) {
      if (!this.chance(0.012)) continue;
      const others = this.villages.filter(o => o !== v && this.dist(o, v) < 70 && !this.pair(o.id, v.id).war && this.pair(o.id, v.id).rel > -25);
      if (!others.length) continue; const o = this.pick(others);
      const c = this.members(o).filter(q => !q.spouse && q.sex !== p.sex && q.age >= MARRY_MIN && q.age < 40 && Math.abs(q.age - p.age) <= 10 && !q.raid && !q.defend);
      if (!c.length) continue; const q = this.pick(c);
      const groom = p.sex === 'M' ? p : q, bride = p.sex === 'M' ? q : p; const gv = this.V(groom), bv = this.V(bride);
      if (bride.t) this.endT(bride); bride.vid = gv.id; bride.home = null; bride.job = null; bride.x = gv.hx + 0.5; bride.y = gv.hy + 1.5; bride.fr = {};
      this.marry(groom, bride, true); this.stats.marriages++;
      this.say(bride.name + ' married ' + groom.name + ' and moved to ' + gv.name + '.', 'marriage', gv.id);
      this.pair(o.id, v.id).rel += 3; this.assignHomes(gv); this.assignHomes(bv);
      return;
    }
  }
  immigration(v) {
    const mem = this.members(v), pop = mem.length, hs = this.houses(v).length;
    if (pop >= 2 + hs * 5 - 3 || v.food < pop * 3 || !this.chance(0.007)) return;
    const el = mem.filter(p => !p.spouse && p.age >= MARRY_MIN && p.age < 45); const m = el.filter(p => p.sex === 'M').length, f = el.length - m;
    const sex = m > f ? 'F' : m < f ? 'M' : (this.chance(0.5) ? 'M' : 'F');
    const p = this.makePerson(v, sex, this.ri(18, 30)); p.x = clamp(v.hx + 12 * (this.chance(0.5) ? 1 : -1), 1, W - 2); p.y = clamp(v.hy + this.ri(-5, 5), 1, H - 2); if (this.terr[idx(p.x | 0, p.y | 0)]) { p.x = v.hx + 0.5; p.y = v.hy + 1.5; }
    p.thought = 'Arrived as a traveller, hoping to settle.'; this.say('A traveller, ' + p.name + ', has settled in ' + v.name + '.', 'birth', v.id); this.assignHomes(v);
  }
  pregnancies(v) {
    const hs = this.houses(v).length, pop = this.members(v).length; const cap = 2 + hs * 5; const room = clamp((cap - pop) / cap * 1.6, 0, 1);
    const foodF = v.food > pop * 2 ? 1 : v.food > pop ? 0.5 : 0.1;
    for (const m of this.members(v)) {
      if (m.sex !== 'F' || !m.spouse || m.preg || m.age < 15 || m.age > 40 || this.t - m.lastBirth < YEAR * 0.8) continue;
      const f = this.byId.get(m.spouse); if (!f || f.dead) continue;
      if (this.chance(this.birthRate * room * foodF * (m.sick ? 0.2 : 1) * (1 + (m.faith - 50) / 300))) { m.preg = { due: this.t + Math.round(YEAR * 0.5), father: f.id }; m.thought = 'Expecting a child.'; }
    }
  }
  tick() {
    this.t++;
    if (this.t % DAY === 0) this.daily();
    for (const p of this.people.slice()) if (!p.dead) this.updatePerson(p);
    if (this.t % 10 === 0) this.world10();
    if (this.t % 5 === 0) this.fireStep();
    if (this.rain.length) this.rain = this.rain.filter(z => z.until > this.t);
    if (this.fx.length) this.fx = this.fx.filter(f => f.t0 + f.dur > this.t);
  }
  world10() {
    for (let i = 0; i < W * H; i++) {
      const o = this.obj[i]; if (!o) continue;
      if (o.t === 'bush') { if (o.b < 5) { o.g += 10; if (o.g >= 60) { o.g = 0; o.b++; } } }
      else if (o.t === 'field') { if (o.g < 100 && !o.fire) o.g = Math.min(100, o.g + (100 / 1100) * 10 * (this.rain.length && this.isRaining(i % W, (i / W) | 0) ? 3 : 1)); if (o.tc > 0) o.tc -= 10; }
    }
  }
  ignite(i) { const o = this.obj[i]; if (!o || o.fire || o.t === 'hall') return false; o.fire = 160; this.fires.add(i); return true; }
  fireStep() {
    for (const i of Array.from(this.fires)) {
      const o = this.obj[i]; if (!o) { this.fires.delete(i); continue; }
      const x = i % W, y = (i / W) | 0, rain = this.rain.length && this.isRaining(x, y);
      o.fire -= rain ? 40 : 5;
      if (!rain) for (let d = 0; d < 4; d++) { const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = this.obj[idx(nx, ny)]; if (n && !n.fire && n.t !== 'hall' && this.chance(0.07)) this.ignite(idx(nx, ny)); }
      if (o.fire <= 0) {
        this.fires.delete(i);
        if (rain) { delete o.fire; this.fx.push({ k: 'steam', x: x + 0.5, y: y + 0.5, t0: this.t, dur: 20 }); }
        else { if (o.t === 'house') { const v = this.vById.get(o.vid); this.say('A house burned down' + (v ? ' in ' + v.name : '') + '.', 'disaster', o.vid); this.obj[i] = null; if (v) this.assignHomes(v); } else this.obj[i] = null; }
      }
    }
  }
  // ---------- god powers ----------
  near(x, y, r, fn) { for (const p of this.people) { const d = Math.hypot(p.x - x, p.y - y); if (d <= r) fn(p, d); } }
  vAt(x, y) { let best = null, bd = 1e9; for (const v of this.villages) { const d = Math.hypot(v.hx - x, v.hy - y); if (d < bd) { bd = d; best = v; } } return best; }
  power(kind, x, y) {
    x = clamp(x, 0, W - 0.01); y = clamp(y, 0, H - 0.01); const v = this.vAt(x, y); const vn = v ? v.name : 'the wilds'; const vid = v ? v.id : -1;
    if (kind === 'rain') { this.rain.push({ x, y, r: 9, until: this.t + DAY * 1.5 }); this.near(x, y, 9, p => { p.faith = Math.min(100, p.faith + 2); }); this.say('The god sent rain near ' + vn + '.', 'miracle', vid); }
    else if (kind === 'lightning') {
      this.fx.push({ k: 'bolt', x, y, t0: this.t, dur: 8 });
      let hit = false; const tx = x | 0, ty = y | 0; let best = -1, bd = 3;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = idx(clamp(tx + dx, 0, W - 1), clamp(ty + dy, 0, H - 1)); const o = this.obj[i]; if (o && o.t !== 'hall') { const d = Math.abs(dx) + Math.abs(dy); if (d < bd) { bd = d; best = i; } } }
      if (best >= 0) { this.ignite(best); hit = true; }
      let killed = null; for (const p of this.people.slice()) if (Math.hypot(p.x - x, p.y - y) < 1.3) { killed = p.name; this.die(p, 'lightning'); }
      this.near(x, y, 9, p => { p.faith = Math.max(0, p.faith - (killed ? 14 : 5) * (1 - p.pers.piety * 0.4)); });
      this.say('Lightning struck near ' + vn + (killed ? ', killing ' + killed : hit ? ' and set something alight' : '') + '.', 'disaster', vid);
    }
    else if (kind === 'bless') {
      let n = 0; this.near(x, y, 6, p => { n++; p.health = Math.min(100 * p.con, p.health + 40); p.sick = 0; p.buff = 600; p.faith = Math.min(100, p.faith + 15); p.sat = Math.min(100, p.sat + 20); p.thought = 'Felt a warm light. Blessed!'; });
      this.fx.push({ k: 'bless', x, y, t0: this.t, dur: 25 }); this.say('The god blessed ' + n + ' people near ' + vn + '.', 'miracle', vid);
    }
    else if (kind === 'harvest') {
      let c = 0; for (let k = 0; k < 40 && c < 8; k++) { const a = this.r() * 6.28, d = this.r() * 5; const bx = Math.round(x + Math.cos(a) * d), by = Math.round(y + Math.sin(a) * d); if (this.free(bx, by)) { this.obj[idx(bx, by)] = { t: 'bush', b: 5, g: 0 }; c++; } }
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { const xx = (x | 0) + dx, yy = (y | 0) + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const o = this.obj[idx(xx, yy)]; if (o && o.t === 'field') o.g = 100; if (o && o.t === 'bush') o.b = 5; }
      this.near(x, y, 8, p => { p.faith = Math.min(100, p.faith + 8); }); this.fx.push({ k: 'bless', x, y, t0: this.t, dur: 25 }); this.say('A bountiful harvest sprang up near ' + vn + '.', 'miracle', vid);
    }
    else if (kind === 'spawn') {
      if (!v) return; const sex = this.chance(0.5) ? 'M' : 'F'; const p = this.makePerson(v, sex, this.ri(18, 30)); p.x = x; p.y = y; if (this.terr[idx(x | 0, y | 0)]) { p.x = v.hx + 0.5; p.y = v.hy + 1.5; }
      p.sat = 80; p.energy = 90; p.social = 50; p.faith = 70; p.thought = 'Appeared out of thin air. Praise the god?';
      this.near(x, y, 6, q => { if (q !== p) q.faith = Math.min(100, q.faith + 4); }); this.fx.push({ k: 'bless', x, y, t0: this.t, dur: 20 });
      this.say('The god brought forth ' + p.name + ' to ' + v.name + '.', 'miracle', v.id);
      this.assignHomes(v);
    }
    else if (kind === 'plague') {
      let n = 0; this.near(x, y, 7, p => { if (!p.immune && this.chance(0.7)) { this.infect(p); n++; } p.faith = Math.max(0, p.faith - 12); }); this.fx.push({ k: 'plague', x, y, t0: this.t, dur: 30 });
      this.say('A plague spread through ' + vn + ': ' + n + ' fell ill.', 'disaster', vid);
    }
    else if (kind === 'fire') {
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = (x | 0) + dx, yy = (y | 0) + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; if (dx * dx + dy * dy <= 9 && this.chance(0.6)) this.ignite(idx(xx, yy)); }
      this.near(x, y, 9, p => { p.faith = Math.max(0, p.faith - 9); }); this.fx.push({ k: 'plague', x, y, t0: this.t, dur: 10 });
      this.say('Fire swept over ' + vn + '.', 'disaster', vid);
    }
  }
  summary() {
    const s = { pop: this.people.length, kids: 0, adults: 0, elders: 0, food: 0, wood: 0, faith: 0, sick: 0 };
    for (const p of this.people) { if (p.age < AGE_ADULT) s.kids++; else if (p.age >= AGE_ELDER) s.elders++; else s.adults++; s.faith += p.faith; if (p.sick) s.sick++; }
    s.faith = s.pop ? s.faith / s.pop : 0; for (const v of this.villages) { s.food += v.food; s.wood += v.wood; } return s;
  }
}
Sim.prototype.birthRate = 0.03;
const api = { Sim, TPS, DAY, YEAR, W, H, AGE_ADULT, AGE_ELDER, JOBS, idx };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GodSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
