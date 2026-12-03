/*TOCI-START*/
const Toci = (() => {
  // Valori: As 1, 2–10, valet 11, damă 12, rege 13. 52 de cărți, fără jokeri.
  const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  const SUITS = ['s', 'h', 'd', 'c'];
  const ALLOWED = [2, 3, 4, 5, 6];
  const teamOf = (st, seat) => seat;               // fiecare pentru el
  const teamsFor = n => n;

  function newDeck(rand = Math.random) {
    const d = [];
    for (const s of SUITS) for (const r of RANKS) d.push({ r, s, id: r + s });
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }

  function newDeal(n, dealer = 0, rand = Math.random) {
    if (!ALLOWED.includes(n)) throw new Error('Toci se joacă în 2–6 jucători.');
    return {
      g: 'toci', n, deck: newDeck(rand), piles: Array.from({ length: n }, () => []), own: Array.from({ length: n }, () => []),
      main: [], done: 0, held: null, dealer, turn: (dealer + 1) % n,
      phase: 'play', passes: 0, sinceMain: 0, last: null, winner: null, mv: 0
    };
  }

  const top = (st, seat) => { const p = st.piles[seat]; return p.length ? p[p.length - 1] : null; };
  // Zona principală: un singur șir A, 2, 3 … K. După rege se strânge și începe din nou cu As.
  const need = st => (st.main.length ? st.main[st.main.length - 1].r + 1 : 1);
  const fitsMain = (st, c) => !!c && c.r === need(st);
  // Pe pachetul altui jucător merge doar cartea cu unu mai mare decât cea de sus.
  const fitsOn = (st, c, seat) => { const t = top(st, seat); return !!c && !!t && seat !== st.turn && c.r === t.r + 1; };
  // Cartea cu care joci acum: cea trasă sau, dacă nu ai tras, cea de sus de pe pachetul tău.
  const active = st => (st.held ? { card: st.held, from: 'held' } : (top(st, st.turn) ? { card: top(st, st.turn), from: 'pile' } : null));

  // Ce poate face jucătorul la rând. Zona principală are întâietate: dacă cartea merge acolo, doar acolo merge.
  // Mesele pornite înainte de pachetul propriu nu au câmpul own.
  const fix = st => { if (!st.own) st.own = st.piles.map(() => []); if (st.sinceMain === undefined) st.sinceMain = 0; return st; };

  function options(st) {
    fix(st);
    if (st.phase !== 'play') return [];
    const a = active(st), out = [];
    if (a && fitsMain(st, a.card)) return [{ type: 'main' }];
    // Pe alții se pune doar cartea abia trasă; cea de pe pachetul tău pleacă numai în zona principală.
    if (st.held) for (let s = 0; s < st.n; s++) if (fitsOn(st, st.held, s)) out.push({ type: 'give', to: s });
    if (st.held) out.push({ type: 'keep' });
    else if (st.deck.length || st.own[st.turn].length || st.piles[st.turn].length) out.push({ type: 'draw' });
    else out.push({ type: 'pass' });
    return out;
  }
  const allowed = (st, m) => options(st).some(o => o.type === m.type && (o.to === undefined || o.to === m.to));

  function take(st) {
    if (st.held) { const c = st.held; st.held = null; return c; }
    return st.piles[st.turn].pop();
  }

  function next(st) {
    st.turn = (st.turn + 1) % st.n;
  }

  function finish(st) {
    // Cine a scăpat primul de cărți, după ce s-a golit pachetul, câștigă.
    if (st.deck.length || st.held) return;
    const empty = [];
    for (let k = 0; k < st.n; k++) { const s = (st.turn + k) % st.n; if (!st.piles[s].length && !st.own[s].length) empty.push(s); }
    if (empty.length) { st.winner = [empty[0]]; st.phase = 'over'; return; }
    // Nimic nu mai ajunge în zona principală, deși fiecare și-a trecut de două ori prin toate cărțile: câștigă cine are cele mai puține.
    const held = counts(st).reduce((a, x) => a + x, 0);
    if (st.passes >= st.n || st.sinceMain > 2 * held + 2 * st.n) {
      const cs = counts(st), min = Math.min(...cs);
      st.winner = cs.map((c, i) => (c === min ? i : -1)).filter(i => i >= 0);
      st.phase = 'over';
    }
  }

  function apply(st, m) {
    fix(st);
    if (!allowed(st, m)) throw new Error('Mutare nepermisă: ' + JSON.stringify(m));
    const who = st.turn;
    if (m.type === 'draw') {
      let flip = false, from = 'deck';
      if (st.deck.length) st.held = st.deck.pop();
      else {
        // Pachetul din mijloc s-a terminat: joci din pachetul tău, întors cu fața în jos.
        if (!st.own[who].length) { st.own[who] = st.piles[who].reverse(); st.piles[who] = []; flip = true; }
        st.held = st.own[who].pop(); from = 'own';
        st.sinceMain++;
      }
      st.last = { by: who, type: 'draw', from, flip };
      st.passes = 0;
    } else if (m.type === 'main') {
      const c = take(st);
      st.main.push(c);
      let full = false;
      if (c.r === 13) { st.main = []; st.done++; full = true; }
      st.last = { by: who, type: 'main', card: c, full };
      st.sinceMain = 0;
      st.passes = 0;
    } else if (m.type === 'give') {
      const c = take(st);
      st.piles[m.to].push(c);
      st.last = { by: who, type: 'give', card: c, to: m.to };
      st.passes = 0;
    } else if (m.type === 'keep') {
      const c = take(st);
      st.piles[who].push(c);
      st.last = { by: who, type: 'keep', card: c };
      st.passes = 0;
      next(st);
    } else if (m.type === 'pass') {
      st.last = { by: who, type: 'pass' };
      st.passes++;
      next(st);
    }
    st.mv++;
    finish(st);
    return st;
  }

  function counts(st) { fix(st); return st.piles.map((p, i) => p.length + st.own[i].length); }

  // Bot: ce e obligatoriu face; altfel scapă de cărți pe pachetul celui care stă cel mai bine.
  function aiMove(st, rand = Math.random, easy = false) {
    const opts = options(st);
    if (opts.length === 1) return opts[0];
    const gives = opts.filter(o => o.type === 'give');
    const fallback = opts.find(o => o.type !== 'give');
    if (!gives.length) return fallback;
    if (easy && rand() < 0.4) return fallback;
    const c = counts(st);
    gives.sort((a, b) => c[a.to] - c[b.to] || rand() - 0.5);
    return gives[0];
  }

  return { ALLOWED, newDeal, options, allowed, apply, aiMove, need, fitsMain, fitsOn, active, top, counts, teamOf, teamsFor };
})();
/*TOCI-END*/
