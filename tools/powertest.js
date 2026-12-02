const { Sim, YEAR, DAY } = require('../sim.js');
let sim = new Sim({ seed: 21, villages: 2 });
for (let i = 0; i < 2 * YEAR; i++) sim.tick();
const [A, B] = sim.villages; const f0 = sim.summary().faith;
for (const k of ['rain','lightning','bless','harvest','spawn','plague','fire']) { sim.power(k, A.hx + 2, A.hy + 2); for (let i = 0; i < 300; i++) sim.tick(); console.log(k, 'pop', sim.people.length, 'faith', sim.summary().faith.toFixed(1), 'sick', sim.summary().sick, 'fires', sim.fires.size); }
for (let i = 0; i < 3 * YEAR; i++) sim.tick();
console.log(sim.log.filter(l => ['miracle','disaster','death'].includes(l.type)).slice(-14).map(l => l.text).join('\n'));
// loot test: B loses all fighters
sim = new Sim({ seed: 3, villages: 2 }); for (let i = 0; i < 3 * YEAR; i++) sim.tick();
const [a, b] = sim.villages; for (const p of sim.members(b)) { p.fightBase = 0; p.pers.brave = 0; p.pers.aggr = 0; }
sim.declareWar(a, b, sim.pair(a.id, b.id), 'land'); for (let i = 0; i < 2 * YEAR; i++) sim.tick();
console.log(sim.log.filter(l => l.t > 3 * YEAR && ['war','peace'].includes(l.type)).map(l => (l.t / YEAR).toFixed(2) + ' ' + l.text).join('\n'));
console.log('houses', sim.houses(a).length, sim.houses(b).length, 'pops', sim.members(a).length, sim.members(b).length);
