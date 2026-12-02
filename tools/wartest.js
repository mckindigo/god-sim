const { Sim, YEAR, DAY } = require('../sim.js');
const sim = new Sim({ seed: +process.argv[2] || 3, villages: 2 });
for (let i = 0; i < 4 * YEAR; i++) sim.tick();
const [A, B] = sim.villages; sim.declareWar(A, B, sim.pair(A.id, B.id), 'revenge');
const before = sim.people.length;
for (let i = 0; i < 4 * YEAR; i++) sim.tick();
console.log(sim.log.filter(l => ['war', 'peace', 'vote', 'death'].includes(l.type) && l.t > 4 * YEAR).map(l => (l.t / YEAR).toFixed(2) + ' ' + l.text).join('\n'));
console.log('pop', before, '->', sim.people.length, 'wars', sim.wars.map(w => JSON.stringify({ cas: w.cas, wins: w.wins, over: w.over })));
