// Simulări pentru logica de Șeptică în 2, 3, 4 și 6 jucători.
const fs = require('fs');
const Engine = new Function(fs.readFileSync(__dirname + '/engine.js', 'utf8') + '; return Engine;')();

function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const all = st => [...st.deck, ...st.hands.flat(), ...st.won.flat(), ...st.trick.map(t => t.card)];

function randomMove(st, rand) {
  const opts = Engine.legal(st);
  if (st.phase === 'continue' && rand() < 0.5) return { type: 'pass' };
  return { type: 'play', id: opts[Math.floor(rand() * opts.length)].id };
}

function playGame(n, seed, policy, chaos = false) {
  const rand = rng(seed);
  const size = (n === 3 || n === 6) ? 30 : 32;
  const st = Engine.newDeal(n, seed % n, rand, chaos);
  const per = chaos ? size / n : 4;
  assert(st.hands.every(h => h.length === per) && st.deck.length === size - per * n, 'împărțire greșită');
  assert(all(st).filter(c => c.r === 8).length === (size === 30 ? 2 : 4), 'număr greșit de optari');
  let steps = 0, tricks = 0;
  while (st.phase !== 'over') {
    assert(++steps < 2000, 'partida nu se termină');
    const ids = all(st).map(c => c.id);
    assert(ids.length === size && new Set(ids).size === size, 'cărți pierdute sau duplicate');
    if (st.phase === 'lead') {
      const len = st.hands[0].length;
      assert(st.hands.every(h => h.length === len), 'mâini inegale la deschidere');
      assert(len === 4 || st.deck.length === 0, 'mână incompletă cu pachet neterminat');
      assert(st.turn === st.leader && st.trick.length === 0, 'deschidere greșită');
    }
    if (st.phase === 'draw') {
      const who = st.turn, k = st.hands[who].length;
      assert(k < 4 && st.deck.length > 0, 'tragere nepermisă');
      Engine.drawOne(st);
      assert(st.hands[who].length === k + 1, 'nu s-a tras o carte');
      continue;
    }
    if (st.phase === 'resolve') {
      const lead = st.trick[0].card.r;
      const wild = c => c.r === 7 || ((n === 3 || n === 6) && c.r === 8);
      let w = st.trick[0].by;
      st.trick.forEach((t, i) => { if (i > 0 && (t.card.r === lead || wild(t.card))) w = t.by; });
      assert(w === st.winner, 'câștigător greșit al levatei');
      assert(st.trick.length % n === 0, 'levată incompletă');
      st.trick.forEach((t, i) => assert(t.by === (st.leader + i) % n, 'ordine greșită la masă'));
      tricks++;
      Engine.resolve(st);
      continue;
    }
    if (st.phase === 'continue') assert(st.turn === st.leader && Engine.legal(st).every(c => Engine.cuts(st, c)), 'continuare nepermisă');
    const m = policy(st, rand);
    if (m.type === 'pass') Engine.pass(st); else Engine.play(st, m.id);
  }
  const sc = Engine.score(st);
  assert(sc.reduce((a, b) => a + b, 0) === 8, 'punctaj total diferit de 8');
  assert(sc.length === (n === 3 ? 3 : 2), 'număr greșit de echipe');
  assert(st.log.length === 8 && st.log.every(l => l.w >= 0 && l.by >= 0 && (l.c.r === 10 || l.c.r === 14)), 'istoric de puncte greșit');
  st.won.forEach((_, team) => assert(st.log.filter(l => Engine.teamOf(st, l.w) === team).length === sc[team], 'istoricul nu se potrivește cu scorul'));
  return { sc, tricks };
}

// Reguli punctuale.
{
  let threw = false; try { Engine.newDeal(5); } catch (e) { threw = true; }
  assert(threw, 'în 5 nu se joacă');
  const s3 = Engine.newDeal(3, 0, rng(1));
  assert(Engine.isWild(s3, { r: 8 }) && Engine.isWild(s3, { r: 7 }), 'în 3 taie și optarii');
  const s4 = Engine.newDeal(4, 0, rng(1));
  assert(!Engine.isWild(s4, { r: 8 }) && Engine.teamOf(s4, 0) === Engine.teamOf(s4, 2) && Engine.teamOf(s4, 1) !== Engine.teamOf(s4, 0), 'echipe 2 contra 2');
  const s6 = Engine.newDeal(6, 0, rng(1));
  assert(Engine.isWild(s6, { r: 8 }) && [0, 2, 4].every(x => Engine.teamOf(s6, x) === 0) && [1, 3, 5].every(x => Engine.teamOf(s6, x) === 1), 'echipe 3 contra 3');
  // În 4: coechipierul taie, adversarul taie înapoi, levata merge la ultimul care a tăiat.
  const c = (r, s) => ({ r, s, id: r + s });
  s4.deck = [];
  s4.hands = [[c(9, 's'), c(12, 's')], [c(10, 'h'), c(11, 's')], [c(9, 'h'), c(13, 's')], [c(7, 'd'), c(14, 's')]];
  Engine.play(s4, '9s'); Engine.play(s4, '10h'); Engine.play(s4, '9h'); Engine.play(s4, '7d');
  assert(s4.phase === 'resolve' && s4.winner === 3, 'ultimul care taie ia levata');
  Engine.resolve(s4);
  assert(Engine.score(s4)[1] === 1 && s4.leader === 3 && s4.phase === 'lead', 'punctul merge la echipa câștigătorului');
}

for (const n of Engine.ALLOWED) {
  const N = 10000; let tricks = 0;
  for (let i = 0; i < N; i++) tricks += playGame(n, 7000 + i, randomMove).tricks;
  console.log(`${n} jucători: ${N} partide fără erori, ${(tricks / N).toFixed(1)} levate în medie`);
}
for (const n of Engine.ALLOWED) {
  // Boții stau pe locurile impare (în 3: locul 1), restul joacă la întâmplare.
  const bot = seat => (n === 3 ? seat === 1 : seat % 2 === 1);
  let w = 0, l = 0; const N = 10000;
  for (let i = 0; i < N; i++) {
    const g = playGame(n, 90000 + i, (st, r) => (bot(st.turn) ? Engine.aiMove(st, r) : randomMove(st, r)));
    const mine = g.sc[1], best = Math.max(...g.sc.filter((x, k) => k !== 1));
    if (mine > best) w++; else if (mine < best) l++;
  }
  console.log(`${n} jucători, boți contra mutări la întâmplare: câștigă ${(100 * w / N).toFixed(1)}%, pierd ${(100 * l / N).toFixed(1)}%`);
}
for (const n of Engine.ALLOWED) for (let i = 0; i < 3000; i++) playGame(n, 500000 + i, Engine.aiMove);
{ let w = 0, l = 0;
  for (let i = 0; i < 10000; i++) { const g = playGame(2, 700000 + i, (st, r) => Engine.aiMove(st, r, st.turn === 0)); if (g.sc[1] > g.sc[0]) w++; else if (g.sc[1] < g.sc[0]) l++; }
  console.log(`Bot normal contra bot ușor: câștigă ${(w / 100).toFixed(1)}%, pierde ${(l / 100).toFixed(1)}%`); }
for (const n of Engine.ALLOWED) { let tr = 0; for (let i = 0; i < 4000; i++) { tr += playGame(n, 800000 + i, i % 2 ? Engine.aiMove : randomMove, true).tricks; } console.log(`Chaos în ${n}: 4000 de partide fără erori, ${(tr / 4000).toFixed(1)} levate în medie`); }
console.log('Boți contra boți: fără erori');
