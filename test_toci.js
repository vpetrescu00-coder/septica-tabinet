// Simulări de reguli pentru Toci: node test_toci.js
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/toci.js', 'utf8');
const Toci = new Function(src + '\nreturn Toci;')();
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.error('EȘUAT:', msg); } };

// Pachet: 52 de cărți diferite.
{
  const st = Toci.newDeal(4);
  ok(st.deck.length === 52 && new Set(st.deck.map(c => c.id)).size === 52, '52 de cărți distincte');
  ok(Toci.options(st).length === 1 && Toci.options(st)[0].type === 'draw', 'la început singura mutare e trasul');
}

// Zona principală are întâietate și începe cu As.
{
  const st = Toci.newDeal(2, 1);
  st.held = { r: 1, s: 's', id: '1s' };
  st.piles[1].push({ r: 13, s: 'h', id: '13h' });
  const o = Toci.options(st);
  ok(o.length === 1 && o[0].type === 'main', 'asul tras merge obligatoriu în zona principală');
  Toci.apply(st, { type: 'main' });
  ok(st.main.length === 1 && st.turn === 0 && Toci.need(st) === 2, 'după zona principală rămâi la rând, urmează 2');
}

// Pe altul doar cu unu mai mare; altfel pe pachetul tău și trece rândul.
{
  const st = Toci.newDeal(3, 2);
  st.main = [{ r: 1, s: 'c', id: '1c' }];
  st.piles[1].push({ r: 2, s: 'h', id: '2h' });
  st.piles[2].push({ r: 4, s: 'h', id: '4h' });
  st.held = { r: 3, s: 's', id: '3s' };
  const o = Toci.options(st);
  ok(o.some(m => m.type === 'give' && m.to === 1), '3 merge peste 2');
  ok(!o.some(m => m.type === 'give' && m.to === 2), '3 nu merge peste 4');
  ok(!o.some(m => m.type === 'main'), '3 nu merge în zona principală când urmează 2');
  Toci.apply(st, { type: 'keep' });
  ok(st.piles[0].length === 1 && st.turn === 1, 'ținută la mine, trece rândul');
}

// Regele închide șirul.
{
  const st = Toci.newDeal(2);
  for (let r = 1; r <= 12; r++) st.main.push({ r, s: 'd', id: r + 'd' });
  st.held = { r: 13, s: 'd', id: '13d' };
  Toci.apply(st, { type: 'main' });
  ok(st.main.length === 0 && st.done === 1 && Toci.need(st) === 1, 'după rege șirul se reia de la As');
}

// Pachetul s-a terminat: îți întorci pachetul și tragi de jos în sus.
{
  const st = Toci.newDeal(2, 1);
  st.deck = [];
  st.main = [{ r: 1, s: 'c', id: '1c' }];
  st.piles[0] = [{ r: 5, s: 'h', id: '5h' }, { r: 7, s: 'h', id: '7h' }, { r: 9, s: 'h', id: '9h' }];
  st.piles[1] = [{ r: 12, s: 's', id: '12s' }];
  ok(Toci.options(st).some(m => m.type === 'draw'), 'cu pachetul gol tragi din pachetul tău');
  Toci.apply(st, { type: 'draw' });
  ok(st.held.id === '5h' && st.own[0].length === 2 && st.piles[0].length === 0 && st.last.flip, 'pachetul se întoarce, prima carte e cea de jos');
  Toci.apply(st, { type: 'keep' });
  ok(st.piles[0].length === 1 && st.turn === 1, 'cartea ținută merge pe noul teanc la vedere');
}

// Partide întregi cu boți: se termină, cărțile nu se pierd și nu se dublează.
const stats = {};
for (let g = 0; g < 3000; g++) {
  const n = 2 + (g % 5), st = Toci.newDeal(n, g % n);
  let steps = 0;
  while (st.phase !== 'over' && steps < 5000) {
    const m = Toci.aiMove(st, Math.random, g % 2 === 0);
    Toci.apply(st, m);
    steps++;
    const total = st.deck.length + (st.held ? 1 : 0) + st.main.length + st.done * 13 + st.piles.reduce((a, p) => a + p.length, 0) + st.own.reduce((a, p) => a + p.length, 0);
    if (total !== 52) { ok(false, `cărți pierdute: ${total} (n=${n})`); break; }
  }
  ok(st.phase === 'over', `partida s-a terminat (n=${n}, pași ${steps})`);
  ok(st.winner && st.winner.length >= 1, 'are câștigător');
  stats[n] = stats[n] || { games: 0, steps: 0, empty: 0 };
  stats[n].games++; stats[n].steps += steps;
  if (st.winner && st.piles[st.winner[0]].length + st.own[st.winner[0]].length === 0) stats[n].empty++;
}
for (const n in stats) console.log(`${n} jucători: ${stats[n].games} partide, ~${Math.round(stats[n].steps / stats[n].games)} mutări, ${Math.round(100 * stats[n].empty / stats[n].games)}% câștigate prin golirea pachetului`);
console.log(fails ? `${fails} verificări eșuate` : 'Toate verificările au trecut.');
process.exit(fails ? 1 : 0);
