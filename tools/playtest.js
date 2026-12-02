// Headless balance playtest: node tools/playtest.js [seed] [years] [villages] [verbose]
const { Sim, YEAR, DAY } = require('../sim.js');
const seed = +process.argv[2] || 1234, years = +process.argv[3] || 80, nv = +process.argv[4] || 2, verbose = process.argv[5] === 'v';
const sim = new Sim({ seed, villages: nv });
const t0 = Date.now(); const rows = []; let err = null;
try {
  for (let y = 1; y <= years; y++) {
    for (let i = 0; i < YEAR; i++) sim.tick();
    const s = sim.summary();
    rows.push(y + ': pop=' + s.pop + ' (k' + s.kids + '/a' + s.adults + '/e' + s.elders + ') ' + sim.villages.map(v => v.name.slice(0, 4) + ':' + sim.members(v).length + ' f' + Math.round(v.food) + ' w' + Math.round(v.wood) + ' h' + sim.houses(v).length).join(' | ') + ' faith=' + s.faith.toFixed(0));
  }
} catch (e) { err = e; }
if (verbose) console.log(rows.filter((r, i) => i % 5 === 4 || i < 3).join('\n'));
else console.log(rows[rows.length - 1] || '');
const st = sim.stats;
console.log('seed', seed, 'years', sim.year() - 1, 'pop', sim.people.length, 'births', st.births, 'marriages', st.marriages, 'deaths', st.deaths, JSON.stringify(st.causes), 'votes', st.votes, 'wars', st.wars, 'peaces', st.peaces, 'raids', st.raids, 'trades', st.trades, 'villages', sim.villages.length, 'ms', Date.now() - t0);
if (err) console.log('ERROR', err.stack);
if (verbose) { console.log(sim.log.filter(l => ['vote', 'war', 'peace', 'move', 'diplo'].includes(l.type)).slice(-25).map(l => 'y' + (Math.floor(l.t / YEAR) + 1) + ' ' + l.text).join('\n')); }
