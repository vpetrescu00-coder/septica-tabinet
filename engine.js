/*ENGINE-START*/
const Engine = (() => {
  const RANKS = [7, 8, 9, 10, 11, 12, 13, 14];          // 11 = valet, 12 = damă, 13 = rege, 14 = as
  const SUITS = ['s', 'h', 'd', 'c'];
  const ALLOWED = [2, 3, 4, 6];                          // în 5 nu se joacă
  const pts = c => (c.r === 10 || c.r === 14) ? 1 : 0;   // doar zecii și așii aduc puncte
  const sum = cards => cards.reduce((a, c) => a + pts(c), 0);

  // În 3 și în 6 se scot doi optari (romb și treflă); cei doi rămași taie ca șeptarii.
  const wild8For = n => n === 3 || n === 6;
  const teamsFor = n => (n === 3 ? 3 : 2);
  const teamOf = (st, seat) => (st.n === 3 ? seat : seat % 2);

  function newDeck(n, rand = Math.random) {
    const d = [];
    for (const s of SUITS) for (const r of RANKS) {
      if (wild8For(n) && r === 8 && (s === 'd' || s === 'c')) continue;
      d.push({ r, s, id: r + s });
    }
    for (let i = d.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
  }

  // chaos: toate cărțile se împart de la început și nu mai rămâne pachet.
  function newDeal(n, firstLeader = 0, rand = Math.random, chaos = false) {
    if (!ALLOWED.includes(n)) throw new Error('Se joacă în 2, 3, 4 sau 6.');
    const st = {
      n, wild8: wild8For(n), chaos: !!chaos, deck: newDeck(n, rand),
      hands: Array.from({ length: n }, () => []),
      won: Array.from({ length: teamsFor(n) }, () => []),
      trick: [], leader: firstLeader, turn: firstLeader, phase: 'lead',
      leadRank: null, winner: null, last: null, mv: 0, tn: 0, log: []
    };
    const per = chaos ? st.deck.length / n : 4;
    for (let k = 0; k < per; k++) for (let i = 0; i < n; i++) st.hands[(firstLeader + i) % n].push(st.deck.pop());
    return st;
  }

  const isWild = (st, c) => c.r === 7 || (st.wild8 && c.r === 8);
  // O carte taie dacă are valoarea primei cărți din levată sau e carte care taie orice.
  const cuts = (st, c) => c.r === st.leadRank || isWild(st, c);
  const continueOptions = st => st.hands[st.leader].filter(c => cuts(st, c));
  const pilePoints = st => sum(st.trick.map(t => t.card));
  const score = st => st.won.map(sum);

  function legal(st) {
    if (st.phase === 'lead' || st.phase === 'respond') return st.hands[st.turn].slice();
    if (st.phase === 'continue') return continueOptions(st);
    return [];
  }

  function play(st, id) {
    if (!['lead', 'respond', 'continue'].includes(st.phase)) throw new Error('Nu se poate juca acum.');
    const who = st.turn, hand = st.hands[who];
    const i = hand.findIndex(c => c.id === id);
    if (i < 0) throw new Error('Cartea nu e în mână: ' + id);
    const card = hand[i];
    if (st.phase === 'continue' && !cuts(st, card)) throw new Error('Levata se continuă doar cu o carte care taie.');
    hand.splice(i, 1);
    st.trick.push({ card, by: who });
    st.mv++;
    if (st.phase === 'lead') {
      st.leadRank = card.r; st.winner = who; st.phase = 'respond'; st.turn = (who + 1) % st.n;
    } else if (st.phase === 'continue') {
      st.winner = who; st.phase = 'respond'; st.turn = (who + 1) % st.n;
    } else {
      if (cuts(st, card)) st.winner = who;
      const next = (who + 1) % st.n;
      if (next === st.leader) {              // toți au pus câte o carte
        st.turn = st.leader;
        st.phase = continueOptions(st).length ? 'continue' : 'resolve';
      } else st.turn = next;
    }
    return st;
  }

  function pass(st) {
    if (st.phase !== 'continue') throw new Error('Levata nu poate fi încheiată acum.');
    st.phase = 'resolve'; st.mv++;
    return st;
  }

  function resolve(st) {
    if (st.phase !== 'resolve') throw new Error('Levata nu e gata.');
    const w = st.winner, cards = st.trick.map(t => t.card);
    st.won[teamOf(st, w)].push(...cards);
    st.tn = (st.tn || 0) + 1;
    // Istoricul punctelor: cine a dat fiecare 10 și As și cine l-a luat.
    for (const t of st.trick) if (pts(t.card)) (st.log = st.log || []).push({ c: t.card, by: t.by, w, t: st.tn });
    st.last = { winner: w, points: sum(cards), count: cards.length };
    st.trick = []; st.leadRank = null; st.winner = null;
    st.leader = w; st.turn = w; st.mv++;
    if (st.deck.length && st.hands.some(h => h.length < 4)) st.phase = 'draw';   // se trage pe rând, câte o carte
    else st.phase = st.hands.some(h => h.length) ? 'lead' : 'over';
    return st;
  }

  // Trage o singură carte pentru jucătorul la rând; câștigătorul levatei trage primul.
  function drawOne(st) {
    if (st.phase !== 'draw') throw new Error('Nu se trage acum.');
    const who = st.turn;
    const card = st.deck.pop();
    st.hands[who].push(card);
    st.mv++;
    for (let k = 1; k <= st.n; k++) {
      const seat = (who + k) % st.n;
      if (st.hands[seat].length < 4 && st.deck.length) { st.turn = seat; return card; }
    }
    st.turn = st.leader; st.phase = 'lead';
    return card;
  }

  // Bot pentru orice număr de jucători. Vede doar mâna lui și cărțile deja jucate.
  function aiMove(st, rand = Math.random, easy = false) {
    if (easy && rand() < 0.45) {                       // botul ușor joacă des la întâmplare
      if (st.phase === 'continue' && rand() < 0.5) return { type: 'pass' };
      const opts = legal(st);
      return { type: 'play', id: opts[Math.floor(rand() * opts.length)].id };
    }
    const me = st.turn, hand = st.hands[me], myTeam = teamOf(st, me);
    const unseen = st.deck.concat(...st.hands.filter((h, i) => i !== me));
    const wild = c => isWild(st, c);
    const count = (arr, r) => arr.filter(c => c.r === r).length;
    const othersMayCut = r => unseen.some(c => c.r === r || wild(c));
    const pick = arr => arr[Math.floor(rand() * arr.length)];
    const pile = pilePoints(st);
    const playCard = c => ({ type: 'play', id: c.id });

    if (st.phase === 'lead') {
      const wilds = hand.filter(wild).length;
      let best = [], top = -Infinity;
      for (const c of hand) {
        const same = count(hand, c.r) - 1;
        const spare = wilds - (wild(c) ? 1 : 0);
        const safe = !othersMayCut(c.r);
        let s;
        if (wild(c)) s = safe ? 9 : 1;
        else if (pts(c)) s = safe ? 20 : (same + spare >= 2 ? 5 : 2);
        else s = (safe ? 12 : 10) + (same ? 3 : 0) + (spare ? 1 : 0) - 0.4 * count(unseen, c.r);
        if (s > top + 1e-9) { top = s; best = [c]; } else if (Math.abs(s - top) <= 1e-9) best.push(c);
      }
      return playCard(pick(best));
    }

    const lead = st.leadRank;
    const junkOf = h => h.filter(c => !pts(c) && !wild(c) && c.r !== lead);

    if (st.phase === 'respond') {
      const same = hand.filter(c => c.r === lead && !wild(c));
      const wilds = hand.filter(wild);
      const junk = junkOf(hand);
      const lastInRound = (me + 1) % st.n === st.leader;
      if (teamOf(st, st.winner) === myTeam) {
        // Levata e la echipa mea: dacă nimeni nu mai poate tăia sigur, pun un punct peste.
        const leaderIsMate = teamOf(st, st.leader) === myTeam;
        const fat = hand.filter(c => pts(c) && !wild(c) && c.r !== lead);
        if (lastInRound && fat.length && (leaderIsMate || !othersMayCut(lead))) return playCard(fat[0]);
        if (junk.length) { const singles = junk.filter(c => count(hand, c.r) === 1); return playCard(pick(singles.length ? singles : junk)); }
        const rest = hand.filter(c => !wild(c));
        return playCard(pick(rest.length ? rest : hand));
      }
      if (same.length) return playCard(same[0]);
      if (wilds.length) {
        const recut = unseen.some(c => c.r === lead || wild(c));
        const hold = pile === 1 && wilds.length === 1 && recut && junk.length && rand() < 0.25;
        if (pile >= 1 && !hold) return playCard(wilds[0]);
      }
      if (junk.length) { const singles = junk.filter(c => count(hand, c.r) === 1); return playCard(pick(singles.length ? singles : junk)); }
      if (wilds.length) return playCard(wilds[0]);   // mai bine o carte care taie decât un punct cedat
      return playCard(pick(hand));
    }

    if (st.phase === 'continue') {
      if (teamOf(st, st.winner) === myTeam) return { type: 'pass' };
      const opts = continueOptions(st);
      const plain = opts.filter(c => !wild(c));
      if (plain.length) return playCard(plain[0]);
      const recut = unseen.some(c => c.r === lead || wild(c));
      if (pile >= 2 || (pile >= 1 && (!recut || opts.length >= 2 || rand() < 0.5))) return playCard(opts[0]);
      return { type: 'pass' };
    }
    throw new Error('Nicio mutare de făcut.');
  }

  return { ALLOWED, newDeal, legal, play, pass, resolve, drawOne, cuts, isWild, teamOf, teamsFor, wild8For,
    continueOptions, pilePoints, score, pts, aiMove };
})();
/*ENGINE-END*/
