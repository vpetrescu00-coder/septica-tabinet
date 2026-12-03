/*TAB-START*/
const Tab = (() => {
  // Valori: 2–10 cât scrie pe ele, valet 12, damă 13, rege 14, as 1 sau 11.
  const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14];
  const SUITS = ['s', 'h', 'd', 'c'];
  const ALLOWED = [2, 3, 4];
  const teamOf = (st, seat) => (st.n === 3 ? seat : seat % 2);
  const teamsFor = n => (n === 3 ? 3 : 2);
  // Puncte: as, rege, damă, valet și 10 câte 1; 10 de romb 2; 2 de treflă 1.
  const pts = c => (c.r === 10 ? (c.s === 'd' ? 2 : 1) : (c.r === 1 || c.r >= 12) ? 1 : (c.r === 2 && c.s === 'c') ? 1 : 0);
  const sum = cards => cards.reduce((a, c) => a + pts(c), 0);
  const targets = card => (card.r === 1 ? [1, 11] : [card.r]);

  function newDeck(rand = Math.random) {
    const d = [];
    for (const s of SUITS) for (const r of RANKS) d.push({ r, s, id: r + s });
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }

  // Câte 6 cărți fiecăruia (în 3, la ultima împărțire rămân câte 4).
  function dealHands(st) {
    const per = Math.min(6, Math.floor(st.deck.length / st.n));
    for (let k = 0; k < per; k++) for (let i = 0; i < st.n; i++) st.hands[(st.dealer + 1 + i) % st.n].push(st.deck.pop());
    st.turn = (st.dealer + 1) % st.n;
  }

  function newDeal(n, dealer = 0, rand = Math.random) {
    if (!ALLOWED.includes(n)) throw new Error('Tabinet se joacă în 2, 3 sau 4.');
    const st = {
      g: 'tab', n, deck: newDeck(rand), hands: Array.from({ length: n }, () => []), table: [],
      won: Array.from({ length: teamsFor(n) }, () => []), tabl: Array(teamsFor(n)).fill(0),
      dealer, turn: (dealer + 1) % n, phase: 'play', lastCap: null, last: null, sweep: null, mv: 0
    };
    for (let i = 0; i < 4; i++) st.table.push(st.deck.pop());
    dealHands(st);
    return st;
  }

  // Tabelă pentru o listă de cărți: part[m] spune dacă submulțimea m se poate împărți în grupe de sumă v.
  function partitions(cards, v) {
    const n = cards.length, full = 1 << n;
    const min = new Int16Array(full), aces = new Int8Array(full), single = new Uint8Array(full), part = new Uint8Array(full);
    for (let m = 1; m < full; m++) {
      const low = m & -m, i = 31 - Math.clz32(low), rest = m ^ low;
      min[m] = min[rest] + cards[i].r; aces[m] = aces[rest] + (cards[i].r === 1 ? 1 : 0);
      for (let k = 0; k <= aces[m]; k++) if (min[m] + 10 * k === v) { single[m] = 1; break; }   // asul de pe masă e 1 sau 11
    }
    part[0] = 1;
    for (let m = 1; m < full; m++) {
      const low = m & -m;
      for (let sub = m; sub; sub = (sub - 1) & m) {
        if ((sub & low) && single[sub] && part[m ^ sub]) { part[m] = 1; break; }
      }
    }
    return part;
  }

  // Cărțile alese de pe masă se pot lua cu această carte?
  function validTake(card, take) {
    if (!take.length || take.length > 14) return false;
    return targets(card).some(v => partitions(take, v)[(1 << take.length) - 1]);
  }

  // Cea mai bună luare posibilă cu o carte: întâi punctele, apoi numărul de cărți, cu bonus pentru tablă.
  function bestCapture(st, card) {
    const T = st.table.slice(0, 12), full = (1 << T.length) - 1;
    let best = 0, top = 0;
    for (const v of targets(card)) {
      const part = partitions(T, v);
      for (let m = 1; m <= full; m++) {
        if (!part[m]) continue;
        let w = 0;
        for (let i = 0; i < T.length; i++) if (m >> i & 1) w += pts(T[i]) * 10 + 1;
        if (m === full && T.length === st.table.length) w += 9;
        if (w > top) { top = w; best = m; }
      }
    }
    return T.filter((c, i) => best >> i & 1).map(c => c.id);
  }

  function play(st, id, takeIds = []) {
    if (st.phase !== 'play') throw new Error('Nu se poate juca acum.');
    const who = st.turn, hand = st.hands[who], i = hand.findIndex(c => c.id === id);
    if (i < 0) throw new Error('Cartea nu e în mână: ' + id);
    const card = hand[i];
    const take = [...new Set(takeIds)].map(t => st.table.find(c => c.id === t));
    if (take.some(c => !c)) throw new Error('Carte care nu e pe masă.');
    if (take.length && !validTake(card, take)) throw new Error('Cărțile alese nu se pot lua cu această carte.');
    hand.splice(i, 1);
    const team = teamOf(st, who);
    const lastCard = !st.deck.length && st.hands.every(h => !h.length);
    let tabla = false;
    if (take.length) {
      st.table = st.table.filter(c => !take.includes(c));
      st.won[team].push(card, ...take);
      st.lastCap = who;
      if (!st.table.length && !lastCard) { st.tabl[team]++; tabla = true; }   // ultima carte a turei nu face tablă
    } else st.table.push(card);
    st.last = { by: who, card, took: take, tabla };
    st.mv++;
    st.turn = (who + 1) % st.n;
    if (st.hands.every(h => !h.length)) {
      if (st.deck.length) dealHands(st);
      else {
        // Ce rămâne pe masă merge la ultimul care a luat cărți.
        const to = st.lastCap === null ? st.dealer : st.lastCap;
        st.sweep = { to, count: st.table.length };
        st.won[teamOf(st, to)].push(...st.table);
        st.table = [];
        st.phase = 'over';
      }
    }
    return st;
  }

  const live = st => st.won.map((w, t) => sum(w) + st.tabl[t]);       // punctele sigure de până acum

  function score(st) {
    const counts = st.won.map(w => w.length), top = Math.max(...counts);
    const solo = counts.filter(x => x === top).length === 1;
    return st.won.map((w, t) => {
      const cards = sum(w), most = solo && counts[t] === top ? 3 : 0;
      return { count: w.length, cards, tabl: st.tabl[t], most, total: cards + st.tabl[t] + most };
    });
  }

  function aiMove(st, rand = Math.random, easy = false) {
    const hand = st.hands[st.turn];
    if (easy && rand() < 0.45) {
      const c = hand[Math.floor(rand() * hand.length)];
      return { id: c.id, take: rand() < 0.6 ? bestCapture(st, c) : [] };
    }
    const lastCard = !st.deck.length && st.hands.every((h, i) => (i === st.turn ? h.length === 1 : !h.length));
    let best = null, top = -Infinity;
    for (const c of hand) {
      const take = bestCapture(st, c);
      let s;
      if (take.length) {
        const cards = take.map(id => st.table.find(x => x.id === id));
        s = 10 + 3 * (sum(cards) + pts(c)) + 0.5 * (cards.length + 1);
        if (take.length === st.table.length && !lastCard) s += 3;                  // tablă
      } else {
        // Pun pe masă: mai bine o carte fără puncte și care nu lasă o tablă ușoară.
        s = -3 * pts(c) - 0.05 * c.r;
        const total = st.table.reduce((a, x) => a + x.r, 0) + c.r;
        if (total <= 14) s -= 2.5;
      }
      s += rand() * 0.2;
      if (s > top) { top = s; best = { id: c.id, take }; }
    }
    return best;
  }

  return { ALLOWED, newDeal, play, validTake, bestCapture, score, live, pts, teamOf, teamsFor, aiMove };
})();
/*TAB-END*/
