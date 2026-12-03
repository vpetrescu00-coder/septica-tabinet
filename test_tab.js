const fs = require('fs');
const Tab = new Function(fs.readFileSync(__dirname + '/tabinet.js', 'utf8') + '; return Tab;')();
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const c = (r, s = 's') => ({ r, s, id: r + s });

// Reguli punctuale
assert(Tab.validTake(c(9), [c(1, 'h'), c(8), c(3), c(6)]), '9 ia (A+8) și (3+6)');
assert(!Tab.validTake(c(9), [c(2), c(3), c(4), c(7)]), '9 nu ia 2+3+4 și 2+7 deodată');
assert(Tab.validTake(c(9), [c(2), c(3), c(4)]) && Tab.validTake(c(9), [c(2), c(7)]), '9 ia 2+3+4 sau 2+7');
assert(Tab.validTake(c(1), [c(5), c(6)]) && Tab.validTake(c(1), [c(1, 'h')]), 'asul ia 11 sau alt as');
assert(Tab.validTake(c(12), [c(1, 'h'), c(1, 'd')]), 'valetul (12) ia doi ași: 11+1');
assert(Tab.validTake(c(14), [c(14, 'h'), c(10), c(4)]), 'regele ia rege și 10+4');
assert(!Tab.validTake(c(7), [c(3), c(5)]), '7 nu ia 3+5');
assert(Tab.pts(c(10, 'd')) === 2 && Tab.pts(c(10, 'h')) === 1 && Tab.pts(c(2, 'c')) === 1 && Tab.pts(c(2, 'h')) === 0 && Tab.pts(c(13)) === 1 && Tab.pts(c(9)) === 0, 'puncte pe cărți');
{ let threw = false; try { Tab.newDeal(5); } catch (e) { threw = true; } assert(threw, 'tabinet nu se joacă în 5'); }

// Verificare încrucișată a validTake cu o căutare simplă, independentă
function slow(card, take) {
  const vs = card.r === 1 ? [1, 11] : [card.r];
  const rec = (rem, v) => {
    if (!rem.length) return true;
    const [f, ...rest] = rem;
    for (let m = 0; m < (1 << rest.length); m++) {
      const grp = [f, ...rest.filter((_, i) => m >> i & 1)], others = rest.filter((_, i) => !(m >> i & 1));
      const base = grp.reduce((a, x) => a + x.r, 0), aces = grp.filter(x => x.r === 1).length;
      let ok = false; for (let k = 0; k <= aces; k++) if (base + 10 * k === v) ok = true;
      if (ok && rec(others, v)) return true;
    }
    return false;
  };
  return take.length > 0 && vs.some(v => rec(take, v));
}
{ const r = rng(5), R = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14]; let yes = 0;
  for (let i = 0; i < 30000; i++) {
    const card = c(R[Math.floor(r() * 13)]), k = 1 + Math.floor(r() * 6);
    const take = Array.from({ length: k }, (_, j) => ({ r: R[Math.floor(r() * (r() < .7 ? 7 : 13))], s: 'h', id: 'x' + j }));
    const a = Tab.validTake(card, take), b = slow(card, take);
    assert(a === b, 'validTake diferă de verificarea simplă'); if (a) yes++;
  }
  console.log('validTake: 30000 de cazuri la fel cu verificarea independentă,', yes, 'valide'); }

function playGame(n, seed, policy) {
  const rand = rng(seed), st = Tab.newDeal(n, seed % n, rand);
  assert(st.table.length === 4 && st.hands.every(h => h.length === 6), 'împărțire greșită');
  let steps = 0, tabl = 0;
  while (st.phase !== 'over') {
    assert(++steps <= 48, 'prea multe mutări');
    const all = [...st.deck, ...st.table, ...st.hands.flat(), ...st.won.flat()].map(x => x.id);
    assert(all.length === 52 && new Set(all).size === 52, 'cărți pierdute sau duplicate');
    const len = st.hands[st.turn].length; assert(len > 0, 'la rând fără cărți');
    const m = policy(st, rand), before = st.table.length;
    if (m.take.length) { const best = Tab.bestCapture(st, st.hands[st.turn].find(x => x.id === m.id)); assert(best.length >= 1, 'luare fără posibilitate'); }
    Tab.play(st, m.id, m.take);
    if (st.last.tabla) tabl++;
  }
  assert(steps === 48 && st.won.flat().length === 52 && !st.table.length, 'final greșit');
  const sc = Tab.score(st);
  assert(sc.reduce((a, x) => a + x.cards, 0) === 22, 'punctele din cărți trebuie să fie 22');
  assert(sc.reduce((a, x) => a + x.tabl, 0) === tabl, 'table numărate greșit');
  assert([0, 3].includes(sc.reduce((a, x) => a + x.most, 0)), 'bonusul de cărți e 3 sau 0');
  return sc;
}
const randomPolicy = (st, r) => { const h = st.hands[st.turn], card = h[Math.floor(r() * h.length)]; return { id: card.id, take: r() < .7 ? Tab.bestCapture(st, card) : [] }; };
for (const n of Tab.ALLOWED) {
  for (let i = 0; i < 4000; i++) playGame(n, 100 + i, randomPolicy);
  for (let i = 0; i < 1500; i++) playGame(n, 9000 + i, Tab.aiMove);
  let w = 0, l = 0;
  for (let i = 0; i < 3000; i++) {
    const bot = seat => (n === 3 ? seat === 1 : seat % 2 === 1);
    const sc = playGame(n, 50000 + i, (st, r) => (bot(st.turn) ? Tab.aiMove(st, r) : randomPolicy(st, r)));
    const mine = sc[1].total, best = Math.max(...sc.filter((_, k) => k !== 1).map(x => x.total));
    if (mine > best) w++; else if (mine < best) l++;
  }
  console.log(`Tabinet în ${n}: 5500 de partide fără erori; bot contra mutări la întâmplare: câștigă ${(w / 30).toFixed(1)}%, pierde ${(l / 30).toFixed(1)}%`);
}
