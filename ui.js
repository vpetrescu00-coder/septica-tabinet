(() => {
  const $ = id => document.getElementById(id);
  const LABEL = { 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const RANK_NAME = { 7: 'Șapte', 8: 'Opt', 9: 'Nouă', 10: 'Zece', 11: 'Valet', 12: 'Damă', 13: 'Rege', 14: 'As' };
  const SUIT_NAME = { s: 'de pică', h: 'de inimă roșie', d: 'de romb', c: 'de treflă' };
  const ART = { 7: 'un 7', 8: 'un 8', 9: 'un 9', 10: 'un 10', 11: 'un valet', 12: 'o damă', 13: 'un rege', 14: 'un as' };
  const TLABEL = { 1: 'A', 12: 'J', 13: 'Q', 14: 'K' };
  const TNAME = { 1: 'As', 2: 'Doi', 3: 'Trei', 4: 'Patru', 5: 'Cinci', 6: 'Șase', 7: 'Șapte', 8: 'Opt', 9: 'Nouă', 10: 'Zece', 12: 'Valet', 13: 'Damă', 14: 'Rege' };
  const TARGETS = {
    septica: [[0, 'Partide libere'], [2, 'Până la 2 partide câștigate'], [3, 'Până la 3 partide câștigate'], [5, 'Până la 5 partide câștigate']],
    tabinet: [[0, 'O singură tură'], [51, 'Până la 51 de puncte'], [101, 'Până la 101 puncte']],
    toci: [[0, 'Partide libere'], [3, 'Până la 3 partide câștigate'], [5, 'Până la 5 partide câștigate']]
  };
  const KINDS = ['septica', 'tabinet', 'toci'];
  const KIND_NAME = { septica: 'Șeptică', tabinet: 'Tabinet', toci: 'Toci' };
  const OLABEL = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
  const ONAME = { 1: 'As', 2: 'Doi', 3: 'Trei', 4: 'Patru', 5: 'Cinci', 6: 'Șase', 7: 'Șapte', 8: 'Opt', 9: 'Nouă', 10: 'Zece', 11: 'Valet', 12: 'Damă', 13: 'Rege' };
  const CODE_CHARS = 'ABCDEFGHJKLMNPRSTUVXZ';
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params = new URLSearchParams(location.search);
  const DEMO = params.get('demo') === '1';          // mod de probă, fără server, între file ale aceluiași browser

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* fără stocare */ } }
  };
  let pid = (DEMO && params.get('pid')) || store.get('septica-pid');
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); store.set('septica-pid', pid); }

  // ---------- Rețea: aceeași interfață pentru jocul cu boți, proba locală și Firebase ----------
  function memoryNet() {
    const rooms = {}, subs = {};
    const emit = code => setTimeout(() => (subs[code] || []).forEach(f => f(JSON.parse(rooms[code]), null)), 0);
    return {
      tx(code, fn) {
        const cur = rooms[code] ? JSON.parse(rooms[code]) : null;
        const out = fn(cur, null);
        if (out === undefined) return Promise.resolve({ committed: false, room: cur });
        rooms[code] = JSON.stringify(out); emit(code);
        return Promise.resolve({ committed: true, room: JSON.parse(rooms[code]) });
      },
      sub(code, cb) {
        (subs[code] = subs[code] || []).push(cb);
        if (rooms[code]) emit(code);
        return () => { subs[code] = subs[code].filter(f => f !== cb); };
      }
    };
  }

  function demoNet() {
    const key = code => 'septica-demo-' + code, pkey = code => 'septica-demo-p-' + code + '-', subs = {};
    const read = code => { const v = store.get(key(code)); return v ? JSON.parse(v) : null; };
    const presentOf = code => {
      const out = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k.startsWith(pkey(code)) && Date.now() - Number(localStorage.getItem(k)) < 2500) out.push(k.slice(pkey(code).length));
        }
      } catch (e) { /* fără stocare */ }
      return out;
    };
    const emit = code => setTimeout(() => { const r = read(code); if (r) (subs[code] || []).forEach(f => f(r, presentOf(code))); }, 0);
    window.addEventListener('storage', e => { for (const code in subs) if (e.key === key(code)) emit(code); });
    setInterval(() => { for (const code in subs) if (subs[code].length) emit(code); }, 1000);
    return {
      tx(code, fn) {
        const cur = read(code), out = fn(cur, presentOf(code));
        if (out === undefined) return Promise.resolve({ committed: false, room: cur });
        store.set(key(code), JSON.stringify(out)); emit(code);
        return Promise.resolve({ committed: true, room: read(code) });
      },
      sub(code, cb) { (subs[code] = subs[code] || []).push(cb); emit(code); return () => { subs[code] = subs[code].filter(f => f !== cb); }; },
      presence(code, id) {
        const beat = () => store.set(pkey(code) + id, String(Date.now()));
        beat();
        const t = setInterval(beat, 800);
        return () => { clearInterval(t); try { localStorage.removeItem(pkey(code) + id); } catch (e) { /* nimic */ } };
      }
    };
  }

  function loadScript(src) {
    return new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Nu am putut încărca ' + src));
      document.head.append(s);
    });
  }

  let fbPromise = null;
  function firebaseNet() {
    if (!fbPromise) {
      const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
      fbPromise = loadScript(base + 'firebase-app-compat.js')
        .then(() => loadScript(base + 'firebase-database-compat.js'))
        .then(() => {
          firebase.initializeApp(FIREBASE_CONFIG);
          const db = firebase.database();
          const ref = code => db.ref('rooms/' + code);
          const parse = v => (v && v.json ? JSON.parse(v.json) : null);
          const here = v => (v && v.p ? Object.keys(v.p) : []);
          return {
            tx(code, fn) {
              return ref(code).transaction(cur => {
                const out = fn(parse(cur), cur ? here(cur) : null);
                // Fără date locale încă: întoarcem null ca serverul să ne dea valoarea reală.
                if (out === undefined) return cur === null ? null : undefined;
                const next = { v: ((cur && cur.v) || 0) + 1, json: JSON.stringify(out) };
                if (cur && cur.p) next.p = cur.p;          // lista celor conectați rămâne neatinsă
                return next;
              }, undefined, false).then(r => ({ committed: r.committed, room: parse(r.snapshot.val()) }));
            },
            sub(code, cb) {
              const h = ref(code).on('value', s => { const v = s.val(), r = parse(v); if (r) cb(r, here(v)); });
              return () => ref(code).off('value', h);
            },
            // Serverul șterge singur semnul de prezență când se pierde legătura.
            presence(code, id) {
              const conn = db.ref('.info/connected'), me = ref(code).child('p/' + id);
              const h = conn.on('value', s => { if (s.val() === true) me.onDisconnect().remove().then(() => me.set(true)); });
              return () => { conn.off('value', h); me.onDisconnect().cancel(); me.remove(); };
            }
          };
        });
      fbPromise.catch(() => { fbPromise = null; });
    }
    return fbPromise;
  }

  const onlineReady = DEMO || !!FIREBASE_CONFIG;
  const onlineNet = () => (DEMO ? Promise.resolve(demoNet()) : firebaseNet());

  // ---------- Starea aplicației ----------
  let net = null, code = null, room = null, prev = null, unsub = null;
  let timer = null, lastFocus = null;
  let kind = KINDS.includes(store.get('septica-joc')) ? store.get('septica-joc') : 'septica';     // jocul ales pe prima pagină
  let sel = null, take = new Set(), selMv = -1, tabShown = new Set();
  const isTab = r => !!r && r.kind === 'tabinet';
  const isToci = r => !!r && r.kind === 'toci';
  const rulesOf = r => (isTab(r) ? Tab : isToci(r) ? Toci : Engine);
  const maxSeats = r => (isTab(r) ? 4 : 6);
  let lastJson = '';
  let present = null, stopPresence = null, awayTimer = null, away = {}, kicked = {};
  const TURN = (DEMO && Number(params.get('turn'))) || 30000;       // timpul pentru o mutare, la mesele online
  const SAY = ['Bravo!', 'Bine jucat!', 'Hai mai repede!', 'Noroc chior!', 'Of…', 'Mulțumesc!', '👍', '😂', '😡', '👏', 'Ai făcut-o de sânge!', 'Hooo maa',
    'Ia de-aici!', 'Ți-am zis eu!', 'Școala vieții', 'Mersi de cadou 🎁', 'Asta-i pentru mama!',
    'Nu se poate…', 'Mi-ați furat norocul', 'Cine a amestecat?!', 'Cărțile mă urăsc', 'Data viitoare…',
    'Dormi?', 'Hai că se răcește ciorba', 'Te gândești la viitor?', 'Mai repede, că îmbătrânim',
    'Ce-ai făcut, frate?', 'Trișorule!', 'Nu te supăra, e doar un joc 😇', 'Hai că nu-i greu',
    '🔥', '🤡', '😭', '🙏', '🍀'];
  const SUIT_CH = { s: '♠', h: '♥', d: '♦', c: '♣' };
  let settings = Object.assign({ auto: false, sound: true, vibe: true }, (() => { try { return JSON.parse(store.get('septica-set') || '{}'); } catch (e) { return {}; } })());
  let turnKey = '', turnEnd = 0, clockTimer = null, notified = '', seenSay = null, leaveArm = null, audio = null;
  const GRACE = (DEMO && Number(params.get('grace'))) || 15000;   // timpul de revenire după deconectare
  let handShown = new Set(), trickShown = new Set(), shownDeal = null;

  const seatOf = r => r.players.findIndex(p => p.id === pid);
  const isHost = r => r.host === pid;
  const points = n => `${n} ${n === 1 ? 'punct' : 'puncte'}`;
  const myName = () => ($('name').value.trim().slice(0, 14) || 'Jucător');
  const fail = msg => { $('home-err').textContent = msg; };

  function showKind(k) {
    $('mark').textContent = KIND_NAME[k];
    document.title = KIND_NAME[k];
    for (const x of KINDS) { $('pick-' + x).setAttribute('aria-checked', String(x === k)); $('rules-' + x).hidden = x !== k; }
  }

  function show(id) {
    for (const s of ['home', 'lobby', 'game']) $(s).hidden = s !== id;
    $('btn-leave').hidden = id === 'home';
    if (id !== 'game') { $('result').hidden = true; $('closed').hidden = true; $('away').hidden = true; }
  }

  function setUrl(c) {
    try { history.replaceState(null, '', c ? '?masa=' + c + (DEMO ? '&demo=1&pid=' + pid : '') : location.pathname + (DEMO ? '?demo=1&pid=' + pid : '')); } catch (e) { /* în unele cadre nu se poate */ }
  }

  function enter(n, c) {
    if (unsub) unsub();
    clearTimeout(timer);
    net = n; code = c; room = null; prev = null; present = null; away = {}; kicked = {};
    turnKey = ''; notified = ''; seenSay = null;
    if (stopPresence) stopPresence();
    stopPresence = net.presence ? net.presence(code, pid) : null;
    store.set('septica-masa', net.presence ? code : '');
    unsub = net.sub(code, onRoom);
  }

  function leave(msg) {
    const r = room, n = net, c = code;
    if (unsub) unsub();
    if (stopPresence) stopPresence();
    clearTimeout(timer); clearInterval(awayTimer); clearInterval(clockTimer); clockTimer = null;
    $('clock').hidden = true; closeSay();
    stopPresence = null; awayTimer = null; away = {}; present = null;
    store.set('septica-masa', '');
    $('away').hidden = true; $('closed').hidden = true;
    unsub = null; net = null; code = null; room = null; prev = null;
    if (n && r && r.status === 'lobby' && r.online && !isHost(r)) {
      n.tx(c, x => { if (!x || x.status !== 'lobby') return; x.players = x.players.filter(p => p.id !== pid); return x; }).catch(() => {});
    }
    setUrl(null);
    show('home'); showKind(kind);
    fail(msg || '');
  }

  function onRoom(r, here) {
    if (seatOf(r) < 0) return leave('Nu mai ești la masa aceasta.');
    const json = JSON.stringify(r);
    if (room && json === lastJson) {                // s-a schimbat doar cine e conectat: nu redesenez masa
      present = here || null; watchAway();
      if (r.status === 'lobby') renderLobby();
      return;
    }
    lastJson = json;
    showKind(r.kind || 'septica');
    prev = room; room = r; present = here || null;
    const mine = r.players[seatOf(r)];
    if (mine.away && r.status !== 'closed') {       // m-am întors: îmi iau locul înapoi de la bot
      act(x => { const p = x.players.find(q => q.id === pid); if (!p || !p.away) return false; delete p.bot; delete p.away; });
    }
    watchAway();
    if (r.status === 'lobby') { show('lobby'); renderLobby(); clearTimeout(timer); clearInterval(clockTimer); clockTimer = null; seenSay = r.sayN || 0; return; }
    show('game');
    renderAny();
    showSays(r);
    $('say-wrap').hidden = !r.online;
    if (r.status !== 'playing') { clearInterval(clockTimer); clockTimer = null; $('clock').hidden = true; }
    if (r.status === 'closed') {
      clearTimeout(timer);
      $('result').hidden = true;
      $('closed-note').textContent = `${r.closedBy || 'Celălalt jucător'} s-a deconectat și nu a revenit în 15 secunde.`;
      if ($('closed').hidden) { $('closed').hidden = false; $('btn-closed').focus(); }
      return;
    }
    if (r.status === 'over') { clearTimeout(timer); showResult(); } else { $('result').hidden = true; schedule(); }
  }

  // Cine lipsește de la masă: are 15 secunde să revină. Apoi, în 2 jocul se închide,
  // iar la mesele mai mari îi ia locul un bot. Oricine e prezent poate aplica regula, o singură dată.
  function watchAway() {
    const r = room, on = r && r.online && present && r.status === 'playing';
    const now = Date.now();
    if (!on) away = {};
    else {
      for (const p of r.players) {
        if (p.bot || p.id === pid || present.includes(p.id)) delete away[p.id];
        else if (!away[p.id]) away[p.id] = now;
      }
      for (const id in away) if (!r.players.some(p => p.id === id && !p.bot)) delete away[id];
    }
    const ids = Object.keys(away);
    if (!ids.length) { clearInterval(awayTimer); awayTimer = null; $('away').hidden = true; return; }
    const first = ids.sort((a, b) => away[a] - away[b])[0];
    const left = Math.max(0, Math.ceil((away[first] + GRACE - now) / 1000));
    const name = r.players.find(p => p.id === first).name;
    $('away').hidden = false;
    $('away').textContent = `${name} s-a deconectat. Mai are ${left} ${left === 1 ? 'secundă' : 'secunde'} să revină, apoi ${r.players.length === 2 ? 'jocul se închide' : 'îi ia locul un bot'}.`;
    for (const id of ids) if (now - away[id] >= GRACE && !kicked[id + ':' + away[id]]) { kicked[id + ':' + away[id]] = true; dropPlayer(id); }
    if (!awayTimer) awayTimer = setInterval(watchAway, 500);
  }

  function dropPlayer(id) {
    net.tx(code, (r, here) => {
      if (!r || r.status !== 'playing') return;
      const p = r.players.find(q => q.id === id);
      if (!p || p.bot || (here && here.includes(id))) return;
      if (r.players.length === 2) { r.status = 'closed'; r.closedBy = p.name; return r; }
      p.bot = true; p.away = true;
      if (r.host === id) { const h = r.players.find(q => !q.bot); if (h) r.host = h.id; }
      return r;
    }).catch(e => console.error(e));
  }

  const act = fn => net.tx(code, r => { if (!r) return; if (fn(r) === false) return; return r; }).catch(e => console.error(e));
  const move = (mv, fn) => act(r => {
    const st = r.game;
    if (!st || r.status !== 'playing' || st.mv !== mv) return false;
    return fn(st, r);
  });

  function matchDone(r) {
    if (!r.target || !r.tally) return false;
    if (!isTab(r)) return Math.max(...r.tally.w) >= r.target;
    const top = Math.max(...r.tally.pts);                 // la Tabinet: puncte adunate, cu un singur lider
    return top >= r.target && r.tally.pts.filter(x => x === top).length === 1;
  }

  function startDeal(r) {
    const n = r.players.length, R = rulesOf(r);
    if (!R.ALLOWED.includes(n)) return false;
    if (!r.tally || r.tally.n !== n || matchDone(r)) r.tally = { n, w: Array(R.teamsFor(n)).fill(0), pts: Array(R.teamsFor(n)).fill(0), d: 0 };
    r.deal = (r.deal || 0) + 1;
    r.game = isTab(r) ? Tab.newDeal(n, r.deal % n) : isToci(r) ? Toci.newDeal(n, r.deal % n) : Engine.newDeal(n, r.deal % n, Math.random, r.mode === 'chaos');
    r.status = 'playing';
  }

  // Tabinet: când s-a jucat ultima carte, închei tura și adun punctele.
  function tabOver(s, r) {
    if (s.phase !== 'over') return;
    r.status = 'over';
    const tot = Tab.score(s).map(x => x.total), top = Math.max(...tot), win = tot.map((x, i) => (x === top ? i : -1)).filter(i => i >= 0);
    tot.forEach((x, i) => { r.tally.pts[i] += x; });
    if (win.length === 1) r.tally.w[win[0]]++; else r.tally.d++;
  }

  function newRoom(c, online) {
    return { code: c, kind, online, host: pid, players: [{ id: pid, name: myName() }], status: 'lobby', game: null, deal: 0, tally: null, bots: 0, target: 0, botLevel: 'normal', say: [], sayN: 0 };
  }
  function addBot(r) {
    if (r.players.length >= maxSeats(r)) return false;
    r.bots = (r.bots || 0) + 1;
    r.players.push({ id: 'bot' + r.bots, name: 'Bot ' + r.bots, bot: true });
  }

  // ---------- Ecranul de start ----------
  function playSolo() {
    store.set('septica-nume', myName());
    const n = memoryNet();
    n.tx('SOLO', () => { const r = newRoom('SOLO', false); addBot(r); return r; });
    enter(n, 'SOLO');
  }

  async function createTable() {
    store.set('septica-nume', myName());
    fail('');
    try {
      const n = await onlineNet();
      for (let i = 0; i < 6; i++) {
        let c = '';
        for (let k = 0; k < 4; k++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
        const res = await n.tx(c, r => (r ? undefined : newRoom(c, true)));
        if (res.committed) { setUrl(c); enter(n, c); return; }
      }
      fail('Nu am putut crea masa. Încearcă din nou.');
    } catch (e) { console.error(e); fail('Nu mă pot conecta la server. Verifică internetul și încearcă din nou.'); }
  }

  async function joinTable(c, quiet) {
    c = (c || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (c.length !== 4) return fail('Codul mesei are 4 litere.');
    store.set('septica-nume', myName());
    fail('');
    try {
      const n = await onlineNet();
      const res = await n.tx(c, r => {
        if (!r || r.players.some(p => p.id === pid)) return;
        if (quiet || r.status !== 'lobby' || r.players.length >= maxSeats(r)) return;   // revenirea automată nu adaugă pe nimeni
        r.players.push({ id: pid, name: myName() });
        return r;
      });
      const r = res.room;
      if (quiet && (!r || seatOf(r) < 0)) { store.set('septica-masa', ''); return; }
      if (!r) return fail('Nu există nicio masă cu codul ' + c + '.');
      if (seatOf(r) < 0) return fail(r.status !== 'lobby' ? 'Jocul a început deja la masa aceasta.' : `Masa e plină, sunt deja ${maxSeats(r)} jucători.`);
      setUrl(c); enter(n, c);
    } catch (e) { console.error(e); fail('Nu mă pot conecta la server. Verifică internetul și încearcă din nou.'); }
  }

  // ---------- Masa de așteptare ----------
  const LOBBY_INFO = {
    septica: {
      1: 'E nevoie de cel puțin doi la masă. Cheamă un prieten sau adaugă un bot.',
      2: 'În 2: unu la unu. Taie șeptarii.',
      3: 'În 3: fiecare pentru el. Se scot doi optari, iar ceilalți doi taie ca șeptarii.',
      4: 'În 4: 2 contra 2. Coechipierii stau din doi în doi.',
      5: 'În 5 nu se joacă. Mai adaugă un jucător sau scoate unul.',
      6: 'În 6: 3 contra 3. Se scot doi optari, iar ceilalți doi taie ca șeptarii.'
    },
    tabinet: {
      1: 'E nevoie de cel puțin doi la masă. Cheamă un prieten sau adaugă un bot.',
      2: 'În 2: unu la unu, patru împărțiri de câte 6 cărți.',
      3: 'În 3: fiecare pentru el. La ultima împărțire primiți câte 4 cărți.',
      4: 'În 4: 2 contra 2. Coechipierii stau față în față.'
    },
    toci: {
      1: 'E nevoie de cel puțin doi la masă. Cheamă un prieten sau adaugă un bot.',
      2: 'Toci: fiecare pentru el, până la 6 jucători.',
      3: 'Toci: fiecare pentru el, până la 6 jucători.',
      4: 'Toci: fiecare pentru el, până la 6 jucători.',
      5: 'Toci: fiecare pentru el, până la 6 jucători.',
      6: 'Toci: fiecare pentru el. Masa e plină.'
    }
  };

  function renderLobby() {
    const r = room, n = r.players.length, host = isHost(r), teams = !isToci(r) && (n === 4 || n === 6), R = rulesOf(r), k = r.kind || 'septica';
    $('lobby-online').hidden = !r.online;
    if (r.online) {
      $('lobby-code').textContent = r.code;
      $('lobby-link').value = location.origin + location.pathname + '?masa=' + r.code;
    }
    $('lobby-count').textContent = `${KIND_NAME[k]} · jucători (${n} din ${maxSeats(r)})`;
    const list = $('lobby-players');
    list.textContent = '';
    r.players.forEach((p, i) => {
      const li = document.createElement('li');
      if (teams) li.className = i % 2 ? 'tb' : 'ta';
      const nm = document.createElement('span'); nm.className = 'pn';
      nm.textContent = p.name + (p.id === pid ? ' (tu)' : '');
      const tag = document.createElement('span'); tag.className = 'tag';
      tag.textContent = [teams ? (i % 2 ? 'Echipa B' : 'Echipa A') : '', p.id === r.host ? 'gazdă' : '', p.bot ? 'bot' : '', r.online && present && !p.bot && !present.includes(p.id) ? 'deconectat' : ''].filter(Boolean).join(' · ');
      const grow = document.createElement('span'); grow.className = 'grow';
      li.append(nm, tag, grow);
      if (host && p.id !== pid) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ghost'; b.textContent = 'Scoate';
        b.setAttribute('aria-label', 'Scoate de la masă: ' + p.name);
        b.addEventListener('click', () => act(x => { if (x.status !== 'lobby') return false; x.players = x.players.filter(q => q.id !== p.id); }));
        li.append(b);
      }
      list.append(li);
    });
    $('lobby-info').textContent = (LOBBY_INFO[k][n] || '') + (k === 'septica' && r.mode === 'chaos' && R.ALLOWED.includes(n) ? ` Chaos: fiecare primește ${(Engine.wild8For(n) ? 30 : 32) / n} cărți de la început.` : '');
    $('host-actions').hidden = !host;
    $('lobby-wait').hidden = host;
    $('btn-bot').disabled = n >= maxSeats(r);
    $('btn-shuffle').disabled = n < (isToci(r) ? 2 : 3);
    $('btn-start').disabled = !R.ALLOWED.includes(n);
    if ($('opt-target').dataset.kind !== k) {
      $('opt-target').textContent = ''; $('opt-target').dataset.kind = k;
      for (const [v, label] of TARGETS[k]) { const o = document.createElement('option'); o.value = String(v); o.textContent = label; $('opt-target').append(o); }
    }
    $('opt-target').value = String(r.target || 0); $('opt-target').disabled = !host;
    $('opt-bots').value = r.botLevel || 'normal'; $('opt-bots').disabled = !host;
    $('opt-mode-wrap').hidden = k !== 'septica'; $('opt-mode').value = r.mode === 'chaos' ? 'chaos' : 'clasic'; $('opt-mode').disabled = !host;
  }

  // ---------- Jocul ----------
  function suit(s) { return `<svg class="suit" viewBox="0 0 100 100" aria-hidden="true"><use href="#suit-${s}"/></svg>`; }

  function cardEl(card, tag, tab) {
    const el = document.createElement(tag);
    const p = tab ? Tab.pts(card) : Engine.pts(card), label = tab ? (TLABEL[card.r] || card.r) : LABEL[card.r];
    el.className = 'card ' + (card.s === 'h' || card.s === 'd' ? 'red' : 'black');
    el.innerHTML = `<span class="idx"><b>${label}</b>${suit(card.s)}</span><span class="pip">${suit(card.s)}</span>`
      + (p ? `<span class="plus">+${p}</span>` : '');
    el.setAttribute('aria-label', `${tab ? TNAME[card.r] : RANK_NAME[card.r]} ${SUIT_NAME[card.s]}` + (p ? `, ${points(p)}` : ''));
    if (tag === 'div') el.setAttribute('role', 'img');
    return el;
  }

  const nameOf = seat => room.players[seat].name + (room.players[seat].away ? ' (bot)' : '');

  function teamLabel(st, t, me) {
    const mine = Engine.teamOf(st, me);
    if (st.n === 3) return t === me ? 'Tu' : nameOf(t);
    if (st.n === 2) return t === mine ? 'Tu' : nameOf(1 - me);
    return t === mine ? 'Echipa ta' : 'Adversarii';
  }

  function sideEl(label, n, cls, members) {
    const d = document.createElement('div'); d.className = 'side ' + cls;
    const w = document.createElement('span'); w.className = 'who'; w.textContent = label;
    const v = document.createElement('span'); v.className = 'num'; v.textContent = n;
    d.append(w, v);
    if (members) { const m = document.createElement('span'); m.className = 'members'; m.textContent = members; d.append(m); }
    return d;
  }

  // Cine e în fiecare echipă, în ordinea de la masă, cu mine primul.
  function membersOf(st, team, me) {
    if (st.n < 4) return '';
    const out = [];
    for (let k = 0; k < st.n; k++) { const seat = (me + k) % st.n; if (Engine.teamOf(st, seat) === team) out.push(seat === me ? 'Tu' : nameOf(seat)); }
    return out.join(', ');
  }

  function renderScore(st, me) {
    const sc = Engine.score(st), box = $('score'), mine = Engine.teamOf(st, me);
    box.textContent = '';
    box.classList.toggle('three', st.n === 3);
    if (st.n === 3) box.classList.remove('teams');
    if (st.n === 3) {
      for (let k = 0; k < 3; k++) { const t = (me + k) % 3; box.append(sideEl(teamLabel(st, t, me), sc[t], 'you')); }
      return;
    }
    const other = 1 - mine;
    const tr = document.createElement('div'); tr.className = 'track'; tr.setAttribute('role', 'img');
    tr.setAttribute('aria-label', `${teamLabel(st, mine, me)}: ${points(sc[mine])}. ${teamLabel(st, other, me)}: ${points(sc[other])}. Din 8.`);
    for (let i = 0; i < 8; i++) {
      if (i === 4) { const m = document.createElement('span'); m.className = 'mid'; tr.append(m); }
      const d = document.createElement('span');
      d.className = 'dot' + (i < sc[mine] ? ' you' : i >= 8 - sc[other] ? ' cpu' : '');
      tr.append(d);
    }
    box.classList.toggle('teams', st.n >= 4);
    box.append(sideEl(teamLabel(st, mine, me), sc[mine], 'you', membersOf(st, mine, me)), tr, sideEl(teamLabel(st, other, me), sc[other], 'cpu', membersOf(st, other, me)));
  }

  function renderOpps(st, me) {
    const box = $('opps'), mine = Engine.teamOf(st, me);
    box.textContent = '';
    const playing = ['lead', 'respond', 'continue', 'draw', 'play'].includes(st.phase);
    for (let k = 1; k < st.n; k++) {
      const seat = (me + k) % st.n;
      const d = document.createElement('div');
      d.id = 'seat-' + seat;
      d.className = 'seat' + (st.n >= 4 ? (Engine.teamOf(st, seat) === mine ? ' mate' : ' foe') : '') + (playing && st.turn === seat ? ' turn' : '');
      const nm = document.createElement('span'); nm.className = 'sn'; nm.textContent = nameOf(seat);
      const minis = document.createElement('span'); minis.className = 'minis';
      const cnt = st.hands[seat].length;
      for (let i = 0; i < Math.min(cnt, cnt > 6 ? 1 : 6); i++) { const b = document.createElement('span'); b.className = 'back'; minis.append(b); }
      if (cnt > 6) { const m = document.createElement('span'); m.className = 'more'; m.textContent = '× ' + cnt; minis.append(m); }
      d.setAttribute('aria-label', `${nameOf(seat)}: ${st.hands[seat].length} cărți` + (st.n >= 4 ? (Engine.teamOf(st, seat) === mine ? ', coechipier' : ', adversar') : ''));
      d.append(nm);
      if (st.n >= 4) { const role = document.createElement('span'); role.className = 'role'; role.textContent = Engine.teamOf(st, seat) === mine ? 'coechipier' : 'adversar'; d.append(role); }
      d.append(minis);
      box.append(d);
    }
  }

  function renderStock(st, me) {
    const n = st.deck.length, can = st.phase === 'draw' && st.turn === me && room.status === 'playing' && !settings.auto;
    const el = $('stock');
    el.classList.toggle('empty', n === 0);
    el.classList.toggle('can-draw', can);
    el.disabled = !can;
    el.setAttribute('aria-label', can ? `Trage o carte din pachet, ${n} rămase` : `Pachet, ${n} cărți`);
    $('stock-n').textContent = n;
    $('stock-lbl').textContent = !n ? (st.chaos ? 'fără pachet' : 'pachet gol') : can ? 'trage o carte' : 'în pachet';
  }

  function renderTrick(st, me) {
    const box = $('trick');
    box.textContent = '';
    box.className = 'trick';
    if (!st.trick.length) {
      const e = document.createElement('p'); e.className = 'trick-empty'; e.textContent = 'Aici se joacă levata.';
      box.append(e);
      trickShown = new Set();
      $('pile-info').textContent = '';
      return;
    }
    if (st.trick.length > 8) box.classList.add('s'); else if (st.trick.length > 4) box.classList.add('m');
    let hold = 0;   // cartea care ține levata: ultima care a tăiat sau, dacă nu a tăiat nimeni, prima
    st.trick.forEach((t, i) => { if (i > 0 && Engine.cuts(st, t.card)) hold = i; });
    st.trick.forEach((t, i) => {
      const wrap = document.createElement('div'); wrap.className = 'tc';
      const el = cardEl(t.card, 'div');
      if (i === 0) el.classList.add('first');
      if (i === hold) el.classList.add('holds');
      if (!trickShown.has(t.card.id)) el.classList.add(t.by === me ? 'enter-p' : 'enter-c');
      const by = document.createElement('span');
      by.className = 'by' + (st.n >= 4 ? (Engine.teamOf(st, t.by) === Engine.teamOf(st, me) ? ' mate' : ' foe') : '');
      by.textContent = t.by === me ? 'tu' : nameOf(t.by);
      wrap.append(el, by);
      box.append(wrap);
    });
    trickShown = new Set(st.trick.map(t => t.card.id));
    const info = $('pile-info');
    info.textContent = 'Pe masă: ';
    const b = document.createElement('strong'); b.textContent = points(Engine.pilePoints(st));
    const mate = st.n >= 4 && st.winner !== me && Engine.teamOf(st, st.winner) === Engine.teamOf(st, me);
    const foe = st.n >= 4 && Engine.teamOf(st, st.winner) !== Engine.teamOf(st, me);
    info.append(b, ` · levata e la ${st.winner === me ? 'tine' : nameOf(st.winner)}${mate ? ' (echipa ta)' : foe ? ' (adversar)' : ''}`);
    box.classList.toggle('ours', st.n >= 4 && !foe); box.classList.toggle('theirs', foe);
  }

  function renderHand(st, me) {
    const box = $('hand');
    box.textContent = '';
    const mine = room.status === 'playing' && st.turn === me && ['lead', 'respond', 'continue'].includes(st.phase);
    const legal = new Set(mine ? Engine.legal(st).map(c => c.id) : []);
    const hand = st.hands[me].slice().sort((a, b) => a.r - b.r || a.s.localeCompare(b.s));
    for (const c of hand) {
      const el = cardEl(c, 'button');
      el.type = 'button';
      el.disabled = !legal.has(c.id);
      if (!mine) el.classList.add('wait');
      if (mine && st.phase !== 'lead' && Engine.cuts(st, c)) {
        el.classList.add('cuts');
        if (st.n >= 4 && st.phase === 'respond' && Engine.teamOf(st, st.winner) === Engine.teamOf(st, me)) el.classList.add('soft');
      }
      if (!handShown.has(c.id)) el.classList.add('drawn');
      el.addEventListener('click', () => move(st.mv, s => { if (s.turn !== me || !Engine.legal(s).some(x => x.id === c.id)) return false; Engine.play(s, c.id); }));
      box.append(el);
    }
    handShown = new Set(hand.map(c => c.id));
    $('btn-take').hidden = true; $('btn-drop').hidden = true; box.classList.remove('six'); box.classList.toggle('many', hand.length > 4);
    const b = $('btn-pass');
    b.hidden = !(mine && st.phase === 'continue');
    b.textContent = Engine.teamOf(st, st.winner) === Engine.teamOf(st, me) ? 'Ia levata' : 'Lasă levata';
  }

  function cutWord(st) {
    const parts = [];
    if (!Engine.isWild(st, { r: st.leadRank })) parts.push(ART[st.leadRank]);
    parts.push('un 7');
    if (st.wild8) parts.push('un 8');
    return parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + ' sau ' + parts[parts.length - 1];
  }

  function statusText(st, me) {
    const mine = st.turn === me, who = nameOf(st.turn);
    const myTeam = Engine.teamOf(st, me);
    if (st.phase === 'lead' || st.phase === 'draw') {
      const l = st.last, gain = l && l.points ? ` (+${l.points})` : '';
      const pre = !l ? '' : l.winner === me ? `Ai luat levata${gain}. ` : `${nameOf(l.winner)} a luat levata${gain}. `;
      if (st.phase === 'draw') return pre + (mine ? (settings.auto ? 'Tragi o carte…' : 'Apasă pe pachet ca să tragi o carte.') : `${who} trage o carte…`);
      return pre + (mine ? 'Deschizi tu. Joacă orice carte.' : `${who} deschide…`);
    }
    if (st.phase === 'respond') {
      if (!mine) return `${who} răspunde…`;
      const can = st.hands[me].some(c => Engine.cuts(st, c));
      if (st.n >= 4 && Engine.teamOf(st, st.winner) === myTeam) {
        return `Levata e la ${st.winner === me ? 'tine' : 'coechipierul tău, ' + nameOf(st.winner)}. Nu e nevoie să tai, dă orice carte.`;
      }
      const foe = st.n >= 4 ? `Levata e la adversar, ${nameOf(st.winner)}. ` : '';
      return foe + (can ? `Tai cu ${cutWord(st)} ori dai altă carte.` : 'Nu ai cu ce tăia. Dă orice carte.');
    }
    if (st.phase === 'continue') {
      if (!mine) return `${who} se gândește…`;
      return Engine.teamOf(st, st.winner) === myTeam
        ? `Levata e la ${st.winner === me ? 'tine' : 'echipa ta'}. Ia levata sau mai pune ${cutWord(st)}.`
        : `${nameOf(st.winner)} a tăiat. Taie înapoi cu ${cutWord(st)} sau lasă levata.`;
    }
    if (st.phase === 'resolve') {
      const n = Engine.pilePoints(st);
      return `Levata merge la ${st.winner === me ? 'tine' : nameOf(st.winner)}, ${n ? 'cu ' + points(n) : 'fără puncte'}.`;
    }
    return 'Partida s-a încheiat.';
  }

  // Cartea zboară din pachet spre cel care trage.
  function fly(target, big) {
    const from = $('stock').querySelector('.back').getBoundingClientRect();
    if (reduced || !target || !from.width) return;
    const box = target.getBoundingClientRect();
    const el = document.createElement('span');
    el.className = 'back fly';
    el.style.left = from.left + 'px'; el.style.top = from.top + 'px'; el.style.width = from.width + 'px';
    document.body.append(el);
    if (!el.animate) return el.remove();
    const dx = box.left + box.width / 2 - (from.left + from.width / 2);
    const dy = box.top + box.height / 2 - (from.top + from.height / 2);
    const k = big ? 1.2 : .4;
    el.animate([
      { transform: 'translate(0,0) rotate(0) scale(1)' },
      { transform: `translate(${dx * .5}px, ${dy * .5 - 26}px) rotate(${big ? 10 : -10}deg) scale(${(1 + k) / 2})`, offset: .55 },
      { transform: `translate(${dx}px, ${dy}px) perspective(600px) rotateY(90deg) scale(${k})` }
    ], { duration: 380, easing: 'ease-in-out' }).onfinish = () => el.remove();
  }

  function renderGame() {
    const st = room.game, me = seatOf(room);
    if (shownDeal !== room.deal) { shownDeal = room.deal; handShown = new Set(); trickShown = new Set(); }
    $('score').classList.remove('tabsc', 'tocisc'); $('hand').classList.remove('toci-hand');
    renderScore(st, me); renderOpps(st, me); renderStock(st, me); renderTrick(st, me); renderHand(st, me);
    $('status').textContent = statusText(st, me);
    const p = prev && prev.game;
    if (p && prev.deal === room.deal && p.deck.length === st.deck.length + 1) {
      const seat = st.hands.findIndex((h, i) => h.length > p.hands[i].length);
      if (seat >= 0) fly(seat === me ? $('hand') : $('seat-' + seat), seat === me);
    }
  }

  // Ce se întâmplă fără apăsare: strânsul levatei și mutările boților. Oricine de la masă le poate
  // declanșa; numărul mutării (mv) garantează că se aplică o singură dată.
  // ---------- Tabinet: masa ----------
  const cardName = c => (TLABEL[c.r] || c.r) + SUIT_CH[c.s];
  const selCard = st => (sel ? st.hands[seatOf(room)].find(c => c.id === sel) : null);
  const takeCards = st => st.table.filter(c => take.has(c.id));

  function tabLast(st, me) {
    const l = st.last;
    if (!l) return 'Pe masă sunt cele 4 cărți de început.';
    const who = l.by === me ? 'Ai' : nameOf(l.by) + ' a';
    if (!l.took.length) return `${who} pus ${cardName(l.card)} pe masă.`;
    return `${who} luat ${l.took.map(cardName).join(', ')} cu ${cardName(l.card)}.` + (l.tabla ? ' Tablă!' : '');
  }

  function renderTab() {
    const st = room.game, me = seatOf(room), mine = Engine.teamOf(st, me);
    if (shownDeal !== room.deal) { shownDeal = room.deal; tabShown = new Set(); handShown = new Set(); }
    if (selMv !== st.mv) { selMv = st.mv; sel = null; take = new Set(); }
    const myTurn = room.status === 'playing' && st.phase === 'play' && st.turn === me;
    if (!myTurn) { sel = null; take = new Set(); }

    // Scor: punctele sigure de până acum; bonusul pentru cele mai multe cărți vine la final.
    const live = Tab.live(st), box = $('score'), t = room.tally;
    box.textContent = ''; box.classList.remove('tocisc'); $('hand').classList.remove('toci-hand');
    box.classList.toggle('three', st.n === 3); box.classList.toggle('teams', st.n >= 4); box.classList.add('tabsc');
    const line = k => [st.n >= 4 ? membersOf(st, k, me) : '', `${st.won[k].length} cărți · ${st.tabl[k]} ${st.tabl[k] === 1 ? 'tablă' : 'table'}`, room.target && t ? `total ${t.pts[k]}` : ''].filter(Boolean).join(' · ');
    if (st.n === 3) for (let k = 0; k < 3; k++) { const s3 = (me + k) % 3; box.append(sideEl(teamLabel(st, s3, me), live[s3], 'you', line(s3))); }
    else {
      const mid = document.createElement('span'); mid.className = 'mid-note';
      mid.textContent = room.target ? `până la ${room.target}` : '';
      box.append(sideEl(teamLabel(st, mine, me), live[mine], 'you', line(mine)), mid, sideEl(teamLabel(st, 1 - mine, me), live[1 - mine], 'cpu', line(1 - mine)));
    }
    renderOpps(st, me);
    renderStock(st, me);

    // Cărțile de pe masă
    const tb = $('trick');
    tb.textContent = ''; tb.className = 'trick tabt';
    if (!st.table.length) { const e = document.createElement('p'); e.className = 'trick-empty'; e.textContent = 'Masa e goală.'; tb.append(e); }
    for (const c of st.table) {
      const el = cardEl(c, 'button', true);
      el.type = 'button';
      el.disabled = !(myTurn && sel);
      if (take.has(c.id)) { el.classList.add('pick'); el.setAttribute('aria-pressed', 'true'); } else el.setAttribute('aria-pressed', 'false');
      if (!tabShown.has(c.id)) el.classList.add('enter-c');
      el.addEventListener('click', () => { if (take.has(c.id)) take.delete(c.id); else take.add(c.id); renderTab(); });
      tb.append(el);
    }
    tabShown = new Set(st.table.map(c => c.id));
    $('pile-info').textContent = tabLast(st, me);

    // Mâna mea
    const hb = $('hand');
    hb.textContent = ''; hb.classList.add('six'); hb.classList.remove('many');
    const hand = st.hands[me].slice().sort((a, b) => a.r - b.r || a.s.localeCompare(b.s));
    for (const c of hand) {
      const el = cardEl(c, 'button', true);
      el.type = 'button';
      el.disabled = !myTurn;
      if (!myTurn) el.classList.add('wait');
      if (sel === c.id) { el.classList.add('sel'); el.setAttribute('aria-pressed', 'true'); } else el.setAttribute('aria-pressed', 'false');
      if (!handShown.has(c.id)) el.classList.add('drawn');
      el.addEventListener('click', () => {
        if (sel === c.id) { sel = null; take = new Set(); } else { sel = c.id; take = new Set(Tab.bestCapture(st, c)); }   // propun cea mai bună luare
        renderTab();
      });
      hb.append(el);
    }
    handShown = new Set(hand.map(c => c.id));

    // Butoane și mesaj
    const card = selCard(st), tk = takeCards(st), ok = !!card && tk.length > 0 && Tab.validTake(card, tk);
    $('btn-pass').hidden = true;
    $('btn-take').hidden = !(myTurn && card && tk.length);
    $('btn-take').disabled = !ok;
    $('btn-take').textContent = tk.length === 1 ? 'Ia cartea' : `Ia cele ${tk.length} cărți`;
    $('btn-drop').hidden = !(myTurn && card);
    let msg;
    if (st.phase === 'over') msg = 'Tura s-a încheiat.';
    else if (!myTurn) msg = `${nameOf(st.turn)} se gândește…`;
    else if (!card) msg = 'E rândul tău. Alege o carte din mână.';
    else if (!tk.length) msg = Tab.bestCapture(st, card).length ? `Cu ${cardName(card)} poți lua de pe masă. Atinge cărțile pe care le iei sau pune cartea jos.` : `Cu ${cardName(card)} nu poți lua nimic. Pune-o pe masă sau alege altă carte.`;
    else if (ok) msg = `Iei ${tk.map(cardName).join(', ')} cu ${cardName(card)}.` + (tk.length === st.table.length ? ' Faci tablă!' : '') + ' Atinge cărțile de pe masă ca să schimbi.';
    else msg = `Cărțile alese nu se pot lua cu ${cardName(card)}. Fiecare grupă trebuie să dea ${card.r === 1 ? '1 sau 11' : card.r}.`;
    $('status').textContent = msg;
  }

  function tabPlay(withTake) {
    if (!room || !isTab(room) || !room.game || !sel) return;
    const me = seatOf(room), id = sel, ids = withTake ? [...take] : [];
    move(room.game.mv, (s, r) => {
      if (s.phase !== 'play' || s.turn !== me) return false;
      try { Tab.play(s, id, ids); } catch (e) { return false; }
      tabOver(s, r);
    });
  }

  function showTabResult() {
    const st = room.game, me = seatOf(room), sc = Tab.score(st), mine = Engine.teamOf(st, me), t = room.tally;
    const tot = sc.map(x => x.total), top = Math.max(...tot), win = tot.map((x, i) => (x === top ? i : -1)).filter(i => i >= 0);
    const order = sc.map((x, i) => i).sort((a, b) => (a === mine ? -1 : b === mine ? 1 : a - b));
    const team = st.n >= 4, done = matchDone(room);
    let title;
    if (done) {
      const champ = t.pts.indexOf(Math.max(...t.pts));
      title = champ === mine ? (team ? 'Ați câștigat meciul' : 'Ai câștigat meciul') : (team ? 'Adversarii au câștigat meciul' : teamLabel(st, champ, me) + ' a câștigat meciul');
    } else if (win.length > 1) title = 'Egal';
    else if (win[0] === mine) title = team ? 'Ați câștigat tura' : 'Ai câștigat tura';
    else title = team ? 'Adversarii au câștigat tura' : teamLabel(st, win[0], me) + ' a câștigat tura';
    $('res-title').textContent = title;
    $('res-score').textContent = order.map(k => tot[k]).join(' – ');
    $('res-note').textContent = st.sweep && st.sweep.count ? `Cele ${st.sweep.count} cărți rămase pe masă au mers la ${st.sweep.to === me ? 'tine' : nameOf(st.sweep.to)}, care a luat ultimul.` : 'Nu a rămas nicio carte pe masă.';
    $('res-tally').textContent = room.target
      ? `Meci până la ${room.target} de puncte: ` + order.map(k => `${teamLabel(st, k, me)} ${t.pts[k]}`).join(', ') + '.'
      : 'Ture până acum: ' + order.map(k => `${teamLabel(st, k, me)} ${t.w[k]}`).join(', ') + `, egaluri ${t.d}.`;

    // De unde vin punctele
    const wrap = $('res-break'), tbl = document.createElement('table');
    const row = (tag, cells, parent) => { const tr = document.createElement('tr'); cells.forEach((x, i) => { const c = document.createElement(i === 0 && tag === 'td' ? 'th' : tag); if (i === 0) c.scope = tag === 'th' ? 'col' : 'row'; c.textContent = x; tr.append(c); }); parent.append(tr); };
    const head = document.createElement('thead'), body = document.createElement('tbody');
    row('th', ['', 'Cărți luate', 'Puncte din cărți', 'Table', 'Cele mai multe cărți', 'Total'], head);
    for (const k of order) row('td', [teamLabel(st, k, me), sc[k].count, sc[k].cards, sc[k].tabl, sc[k].most ? '+3' : '0', sc[k].total], body);
    tbl.append(head, body);
    wrap.textContent = ''; wrap.append(tbl); wrap.hidden = false;
    $('res-log-wrap').hidden = true;

    $('btn-again').textContent = done ? 'Meci nou' : room.target ? 'Tura următoare' : 'Tură nouă';
    $('btn-reshuffle').hidden = !team;
    $('res-host').hidden = !isHost(room);
    $('res-wait').hidden = isHost(room);
    if ($('result').hidden) { $('result').hidden = false; if (isHost(room)) $('btn-again').focus(); }
  }

  // ---------- Toci: masa ----------
  const oName = c => (OLABEL[c.r] || c.r) + SUIT_CH[c.s];
  const oNeed = st => { const r = Toci.need(st); return OLABEL[r] || String(r); };

  function oCard(card, tag) {
    const el = document.createElement(tag);
    el.className = 'card ' + (card.s === 'h' || card.s === 'd' ? 'red' : 'black');
    el.innerHTML = `<span class="idx"><b>${OLABEL[card.r] || card.r}</b>${suit(card.s)}</span><span class="pip">${suit(card.s)}</span>`;
    el.setAttribute('aria-label', `${ONAME[card.r]} ${SUIT_NAME[card.s]}`);
    if (tag === 'div') el.setAttribute('role', 'img');
    if (tag === 'button') el.type = 'button';
    return el;
  }

  function tociDo(m) {
    if (!room || !isToci(room) || !room.game) return;
    const me = seatOf(room);
    move(room.game.mv, (s, r) => {
      if (s.turn !== me || !Toci.allowed(s, m)) return false;
      Toci.apply(s, m); tociOver(s, r);
    });
  }

  function tociOver(s, r) {
    if (s.phase !== 'over') return;
    r.status = 'over';
    if (s.winner.length === 1) r.tally.w[s.winner[0]]++; else r.tally.d++;
  }

  function tociLast(st, me) {
    const l = st.last;
    if (!l) return 'Pachetul e în mijloc. Trageți pe rând câte o carte.';
    const who = l.by === me ? 'Ai' : nameOf(l.by) + ' a';
    if (l.type === 'draw') return l.from === 'own' ? `${l.flip ? (l.by === me ? 'Ți-ai întors pachetul. ' : nameOf(l.by) + ' și-a întors pachetul. ') : ''}${who} tras din pachetul ${l.by === me ? 'tău' : 'propriu'}.` : `${who} tras o carte.`;
    if (l.type === 'main') return `${who} pus ${oName(l.card)} în zona principală.` + (l.full ? ' Șirul s-a completat până la rege!' : '');
    if (l.type === 'give') return `${who} pus ${oName(l.card)} pe pachetul ${l.to === me ? 'tău' : 'lui ' + nameOf(l.to)}.`;
    if (l.type === 'keep') return `${who} pus ${oName(l.card)} pe pachetul ${l.by === me ? 'tău' : 'propriu'}.`;
    return `${l.by === me ? 'Ai' : nameOf(l.by) + ' a'} trecut rândul.`;
  }

  function renderToci() {
    const st = room.game, me = seatOf(room);
    Toci.counts(st);                                 // completează mesele vechi, fără pachet propriu
    if (shownDeal !== room.deal) { shownDeal = room.deal; handShown = new Set(); }
    const myTurn = room.status === 'playing' && st.phase === 'play' && st.turn === me;
    const opts = myTurn ? Toci.options(st) : [];
    const can = t => opts.some(o => o.type === t);
    const canGive = seat => opts.some(o => o.type === 'give' && o.to === seat);

    // Scor: câte cărți are fiecare în pachet; cine scapă primul câștigă.
    const box = $('score'), t = room.tally;
    box.textContent = ''; box.className = 'score tocisc';
    const line = document.createElement('p'); line.className = 'toci-line';
    line.textContent = `Zona principală: urmează ${oNeed(st)}` + (st.done ? ` · șiruri complete: ${st.done}` : '')
      + (t ? ` · partide: ${st.piles.map((p, i) => `${i === me ? 'tu' : room.players[i].name} ${t.w[i] || 0}`).join(', ')}` : '');
    box.append(line);

    // Ceilalți jucători, cu cartea de sus de pe pachetul lor.
    const ob = $('opps');
    ob.textContent = '';
    for (let k = 1; k < st.n; k++) {
      const seat = (me + k) % st.n, top = Toci.top(st, seat), cnt = Toci.counts(st)[seat];
      const d = document.createElement('div');
      d.id = 'seat-' + seat;
      d.className = 'seat toci-seat' + (st.phase === 'play' && st.turn === seat ? ' turn' : '');
      const nm = document.createElement('span'); nm.className = 'sn'; nm.textContent = nameOf(seat);
      d.append(nm);
      if (top) {
        const el = oCard(top, canGive(seat) ? 'button' : 'div');
        if (canGive(seat)) { el.classList.add('target'); el.setAttribute('aria-label', `Pune cartea pe pachetul lui ${nameOf(seat)} (${ONAME[top.r]} sus)`); el.addEventListener('click', () => tociDo({ type: 'give', to: seat })); }
        d.append(el);
      } else { const e = document.createElement('span'); e.className = 'toci-empty'; e.textContent = 'gol'; d.append(e); }
      const c = document.createElement('span'); c.className = 'more'; c.textContent = cnt === 1 ? '1 carte' : `${cnt} cărți`;
      d.append(c);
      ob.append(d);
    }

    // Pachetul din mijloc; după ce se termină, aici e pachetul tău întors.
    const sk = $('stock'), central = st.deck.length > 0;
    const n = central ? st.deck.length : (st.own[me].length || st.piles[me].length);
    sk.classList.toggle('empty', n === 0);
    sk.classList.toggle('can-draw', can('draw'));
    sk.disabled = !can('draw');
    sk.setAttribute('aria-label', can('draw') ? `Trage o carte ${central ? 'din pachet' : 'din pachetul tău'}, ${n} rămase` : `Pachet, ${n} cărți`);
    $('stock-n').textContent = n;
    $('stock-lbl').textContent = central ? (can('draw') ? 'trage o carte' : 'în pachet')
      : !n ? 'nu mai ai cărți' : can('draw') ? (st.own[me].length ? 'trage din pachetul tău' : 'întoarce-ți pachetul') : 'pachetul tău întors';

    // Zona principală: un singur șir de la As la rege.
    const tb = $('trick');
    tb.textContent = ''; tb.className = 'trick tocim';
    const mainTop = st.main.length ? st.main[st.main.length - 1] : null;
    const mz = document.createElement(can('main') ? 'button' : 'div');
    mz.className = 'toci-main' + (can('main') ? ' target' : '');
    if (can('main')) { mz.type = 'button'; mz.setAttribute('aria-label', `Pune ${ONAME[Toci.need(st)]} în zona principală`); mz.addEventListener('click', () => tociDo({ type: 'main' })); }
    if (mainTop) mz.append(oCard(mainTop, 'div'));
    else { const e = document.createElement('span'); e.className = 'toci-slot'; e.textContent = 'A'; mz.append(e); }
    const lb = document.createElement('span'); lb.className = 'toci-lbl'; lb.textContent = `zona principală · urmează ${oNeed(st)}`;
    tb.append(mz, lb);
    $('pile-info').textContent = tociLast(st, me);

    // Pachetul meu și cartea trasă.
    const hb = $('hand');
    hb.textContent = ''; hb.className = 'hand toci-hand';
    const mineTop = Toci.top(st, me), mineN = st.piles[me].length, mineDown = st.own[me].length;
    const pw = document.createElement('div'); pw.className = 'toci-pile';
    if (mineTop) {
      const own = st.turn === me && !st.held && can('main');
      const el = oCard(mineTop, own ? 'button' : 'div');
      if (own) { el.classList.add('target'); el.addEventListener('click', () => tociDo({ type: 'main' })); }
      pw.append(el);
    } else { const e = document.createElement('span'); e.className = 'toci-slot'; e.textContent = 'gol'; pw.append(e); }
    const pl = document.createElement('span'); pl.className = 'toci-lbl'; pl.textContent = `pachetul tău · ${mineN === 1 ? '1 carte' : mineN + ' cărți'}` + (mineDown ? ` (+${mineDown} întoarse)` : '');
    pw.append(pl);
    hb.append(pw);
    if (st.held && st.turn === me) {
      const hw = document.createElement('div'); hw.className = 'toci-pile';
      const el = oCard(st.held, 'div'); el.classList.add('sel');
      if (!handShown.has(st.held.id)) el.classList.add('drawn');
      const hl = document.createElement('span'); hl.className = 'toci-lbl'; hl.textContent = 'cartea trasă';
      hw.append(el, hl); hb.append(hw);
    }
    handShown = new Set(st.held ? [st.held.id] : []);

    $('btn-take').hidden = true;
    $('btn-drop').hidden = !can('keep'); $('btn-drop').textContent = 'Pune pe pachetul tău';
    $('btn-pass').hidden = !can('pass'); $('btn-pass').textContent = 'Treci rândul';

    let msg;
    if (st.phase === 'over') msg = 'Partida s-a încheiat.';
    else if (!myTurn) msg = `${nameOf(st.turn)} ${st.held ? 'pune cartea trasă…' : 'e la rând…'}`;
    else if (st.held && can('main')) msg = `Ai tras ${oName(st.held)}. Merge în zona principală, care are întâietate: atinge zona principală.`;
    else if (st.held && opts.some(o => o.type === 'give')) msg = `Ai tras ${oName(st.held)}. O poți pune pe pachetul unui jucător care are sus ${ONAME[st.held.r - 1]}, sau pe pachetul tău.`;
    else if (st.held) msg = `Ai tras ${oName(st.held)}. Nu merge nicăieri: pune-o pe pachetul tău.`;
    else if (can('main')) msg = `Cartea de sus de pe pachetul tău merge în zona principală. Atinge-o.`;
    else if (can('draw')) msg = central ? 'E rândul tău. Apasă pe pachet ca să tragi o carte.' : 'Pachetul din mijloc s-a terminat. Apasă pe pachet ca să tragi din pachetul tău, întors.';
    else msg = 'Pachetul s-a terminat și nu ai ce muta. Treci rândul.';
    $('status').textContent = msg;
  }

  function showTociResult() {
    const st = room.game, me = seatOf(room), t = room.tally, done = matchDone(room);
    const w = st.winner, cnt = Toci.counts(st);
    const label = i => (i === me ? 'Tu' : nameOf(i));
    let title;
    if (done) { const champ = t.w.indexOf(Math.max(...t.w)); title = champ === me ? 'Ai câștigat meciul' : label(champ) + ' a câștigat meciul'; }
    else if (w.length > 1) title = 'Egal';
    else title = w[0] === me ? 'Ai câștigat' : label(w[0]) + ' a câștigat';
    $('res-title').textContent = title;
    const order = cnt.map((x, i) => i).sort((a, b) => cnt[a] - cnt[b]);
    $('res-score').textContent = order.map(i => cnt[i]).join(' – ');
    $('res-note').textContent = (cnt[w[0]] === 0 ? (w[0] === me ? 'Ai scăpat primul de toate cărțile.' : `${label(w[0])} a scăpat primul de toate cărțile.`) : 'Nimeni nu mai putea muta, așa că a câștigat cine a rămas cu cele mai puține cărți.')
      + ' Cărți rămase: ' + order.map(i => `${label(i)} ${cnt[i]}`).join(', ') + '.';
    $('res-tally').textContent = (room.target ? `Meci până la ${room.target}: ` : 'Partide până acum: ') + cnt.map((x, i) => `${label(i)} ${t.w[i] || 0}`).join(', ') + `, egaluri ${t.d}.`;
    $('res-break').hidden = true; $('res-log-wrap').hidden = true;
    $('btn-again').textContent = done ? 'Meci nou' : room.target ? 'Partida următoare' : 'Partidă nouă';
    $('btn-reshuffle').hidden = true;
    $('res-host').hidden = !isHost(room);
    $('res-wait').hidden = isHost(room);
    if ($('result').hidden) { $('result').hidden = false; if (isHost(room)) $('btn-again').focus(); }
  }

  function renderAny() { if (isTab(room)) renderTab(); else if (isToci(room)) renderToci(); else renderGame(); }

  function botMove(s, r) {
    if (isToci(r)) { Toci.apply(s, Toci.aiMove(s, Math.random, r.botLevel === 'easy')); tociOver(s, r); return; }
    if (isTab(r)) { const m = Tab.aiMove(s, Math.random, r.botLevel === 'easy'); Tab.play(s, m.id, m.take); tabOver(s, r); return; }
    if (s.phase === 'draw') { Engine.drawOne(s); return; }
    const m = Engine.aiMove(s, Math.random, r.botLevel === 'easy');
    if (m.type === 'pass') Engine.pass(s); else Engine.play(s, m.id);
  }

  function beep() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime;
      [[660, 0], [880, .12]].forEach(([f, d]) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.18, t + d + .02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + .16);
        o.connect(g).connect(audio.destination); o.start(t + d); o.stop(t + d + .18);
      });
    } catch (e) { /* fără sunet pe acest dispozitiv */ }
  }

  function tickClock() {
    const st = room && room.game;
    if (!st || room.status !== 'playing' || !turnEnd) { $('clock').hidden = true; return; }
    const left = Math.max(0, turnEnd - Date.now()), sec = Math.ceil(left / 1000), me = seatOf(room);
    $('clock').hidden = false;
    $('clock').classList.toggle('low', sec <= 10);
    $('clock-fill').style.width = (100 * left / TURN) + '%';
    $('clock-txt').textContent = st.turn === me ? `Mai ai ${sec} s` : `${nameOf(st.turn)}: ${sec} s`;
  }

  // Ce se întâmplă fără apăsare: strânsul levatei, mutările boților, tragerea automată și timpul limită.
  // Oricine de la masă le poate declanșa; numărul mutării (mv) garantează că se aplică o singură dată.
  function schedule() {
    clearTimeout(timer);
    const st = room.game, mv = st.mv, me = seatOf(room), wait = ms => (reduced ? Math.min(ms, 300) : ms);
    const tab = isTab(room), playing = ['lead', 'respond', 'continue', 'draw', 'play'].includes(st.phase);
    const human = playing && !room.players[st.turn].bot;
    const key = room.deal + ':' + mv;

    // Semnal când îmi vine rândul.
    const autoDraw = !tab && st.phase === 'draw' && settings.auto;
    if (human && st.turn === me && !autoDraw && notified !== key) {
      notified = key;
      if (prev && prev.game) {
        if (settings.sound) beep();
        if (settings.vibe && navigator.vibrate) { try { navigator.vibrate(120); } catch (e) { /* nimic */ } }
      }
    }

    // Cronometrul de mutare, doar la mesele online.
    if (human && room.online) {
      if (turnKey !== key) { turnKey = key; turnEnd = Date.now() + TURN; }
      if (!clockTimer) clockTimer = setInterval(tickClock, 250);
      tickClock();
    } else { turnKey = key; turnEnd = 0; clearInterval(clockTimer); clockTimer = null; $('clock').hidden = true; }

    if (!tab && st.phase === 'resolve') {
      timer = setTimeout(() => {
        $('trick').classList.add(Engine.teamOf(st, st.winner) === Engine.teamOf(st, me) ? 'to-p' : 'to-c');
        timer = setTimeout(() => move(mv, (s, r) => {
          Engine.resolve(s);
          if (s.phase === 'over') {
            r.status = 'over';
            const sc = Engine.score(s), top = Math.max(...sc), win = sc.map((x, i) => (x === top ? i : -1)).filter(i => i >= 0);
            if (win.length === 1) r.tally.w[win[0]]++; else r.tally.d++;
          }
        }), 360);
      }, wait(1100));
      return;
    }
    if (!playing) return;
    if (!human) { timer = setTimeout(() => move(mv, botMove), wait(tab ? 1500 : isToci(room) ? 800 : st.phase === 'draw' ? 520 : 950)); return; }
    if (st.turn === me && autoDraw) { timer = setTimeout(() => move(mv, s => { if (s.phase !== 'draw' || s.turn !== me) return false; Engine.drawOne(s); }), wait(450)); return; }
    // A trecut timpul: mutarea o face un bot. Cel în cauză acționează primul, ceilalți puțin după.
    if (room.online) timer = setTimeout(() => move(mv, botMove), Math.max(0, turnEnd - Date.now()) + (st.turn === me ? 0 : 1500));
  }

  // ---------- Mesaje rapide ----------
  function closeSay() { $('say-menu').hidden = true; $('btn-say').setAttribute('aria-expanded', 'false'); }

  function bubble(target, text, who) {
    if (!target) return;
    const box = target.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'bubble';
    el.textContent = text;
    if (who) { const w = document.createElement('small'); w.textContent = who; el.prepend(w); }
    el.style.left = Math.min(window.innerWidth - 110, Math.max(110, box.left + box.width / 2)) + 'px';
    el.style.top = Math.max(8, box.top - 14) + 'px';
    document.body.append(el);
    setTimeout(() => el.remove(), 3200);
  }

  function showSays(r) {
    const list = r.say || [];
    if (seenSay === null) { seenSay = r.sayN || 0; return; }     // la intrare nu repet mesajele vechi
    const me = seatOf(r);
    for (const m of list) {
      if (m.n <= seenSay || !(m.k >= 0 && m.k < SAY.length)) continue;
      const seat = r.players.findIndex(p => p.id === m.by);
      if (seat < 0) continue;
      bubble(seat === me ? $('hand') : $('seat-' + seat), SAY[m.k], seat === me ? 'tu' : r.players[seat].name);
    }
    seenSay = Math.max(seenSay, r.sayN || 0);
  }

  function showResult() {
    if (isTab(room)) return showTabResult();
    if (isToci(room)) return showTociResult();
    $('res-break').hidden = true;
    const st = room.game, me = seatOf(room), sc = Engine.score(st), mine = Engine.teamOf(st, me);
    const top = Math.max(...sc), win = sc.map((x, i) => (x === top ? i : -1)).filter(i => i >= 0);
    const order = sc.map((x, i) => i).sort((a, b) => (a === mine ? -1 : b === mine ? 1 : a - b));
    const team = st.n >= 4, t = room.tally, done = matchDone(room);
    let title, note;
    if (win.length > 1) { title = 'Egal'; note = 'Punctele s-au împărțit la egalitate.'; }
    else if (win[0] === mine) { title = team ? 'Ați câștigat' : 'Ai câștigat'; note = team ? 'Echipa ta a strâns cei mai mulți zeci și ași.' : 'Ai strâns cei mai mulți zeci și ași.'; }
    else { title = team ? 'Au câștigat adversarii' : 'A câștigat ' + teamLabel(st, win[0], me); note = team ? 'Adversarii au strâns mai mulți zeci și ași.' : teamLabel(st, win[0], me) + ' a strâns cei mai mulți zeci și ași.'; }
    if (done) {
      const champ = t.w.indexOf(Math.max(...t.w));
      title = champ === mine ? (team ? 'Ați câștigat meciul' : 'Ai câștigat meciul') : (team ? 'Adversarii au câștigat meciul' : teamLabel(st, champ, me) + ' a câștigat meciul');
      note += ` Meciul s-a încheiat la ${room.target} partide câștigate.`;
    }
    $('res-title').textContent = title;
    $('res-score').textContent = order.map(k => sc[k]).join(' – ');
    $('res-note').textContent = note;
    $('res-tally').textContent = (room.target ? `Meci până la ${room.target}: ` : 'Partide până acum: ') + order.map(k => `${teamLabel(st, k, me)} ${t.w[k]}`).join(', ') + `, egaluri ${t.d}.`;

    // Cine a luat fiecare 10 și fiecare As.
    const log = $('res-log');
    log.textContent = '';
    for (const l of st.log || []) {
      const li = document.createElement('li');
      if (team) li.className = Engine.teamOf(st, l.w) === mine ? 'mate' : 'foe';
      const c = document.createElement('b');
      c.textContent = LABEL[l.c.r] + SUIT_CH[l.c.s];
      if (l.c.s === 'h' || l.c.s === 'd') c.className = 'red';
      const who = seat => (seat === me ? 'tine' : nameOf(seat));
      li.append(c, ` în levata ${l.t}: dat de ${who(l.by)}, luat de ${who(l.w)}`);
      log.append(li);
    }
    $('res-log-wrap').hidden = !(st.log && st.log.length);

    $('btn-again').textContent = done ? 'Meci nou' : room.target ? 'Partida următoare' : 'Partidă nouă';
    $('btn-reshuffle').hidden = !team;
    $('res-host').hidden = !isHost(room);
    $('res-wait').hidden = isHost(room);
    if ($('result').hidden) { $('result').hidden = false; $('res-log-wrap').open = false; const b = $('btn-again'); if (isHost(room)) b.focus(); }
  }

  // ---------- Butoane ----------
  function openSheet(id) { lastFocus = document.activeElement; $(id).hidden = false; const b = $(id).querySelector('button'); if (b) b.focus(); }
  function closeSheet(id) { $(id).hidden = true; if (lastFocus && document.contains(lastFocus) && lastFocus.focus) lastFocus.focus(); }

  $('btn-solo').addEventListener('click', playSolo);
  $('btn-create').addEventListener('click', createTable);
  $('btn-join').addEventListener('click', () => joinTable($('code').value));
  $('code').addEventListener('keydown', e => { if (e.key === 'Enter') joinTable($('code').value); });
  function resetLeave() { clearTimeout(leaveArm); leaveArm = null; $('btn-leave').textContent = 'Ieși'; }
  $('btn-leave').addEventListener('click', () => {
    const risky = room && (room.status === 'playing' || (room.online && room.status === 'lobby'));
    if (!risky || leaveArm) { resetLeave(); leave(); return; }
    $('btn-leave').textContent = 'Sigur? Apasă iar';
    leaveArm = setTimeout(resetLeave, 3000);
  });
  $('btn-res-leave').addEventListener('click', () => leave());
  $('opt-target').addEventListener('change', () => { const v = Number($('opt-target').value) || 0; act(r => { if (r.status !== 'lobby' || !isHost(r)) return false; r.target = v; r.tally = null; }); });
  $('opt-mode').addEventListener('change', () => { const v = $('opt-mode').value === 'chaos' ? 'chaos' : 'clasic'; act(r => { if (r.status !== 'lobby' || !isHost(r)) return false; r.mode = v; }); });
  $('opt-bots').addEventListener('change', () => { const v = $('opt-bots').value === 'easy' ? 'easy' : 'normal'; act(r => { if (r.status !== 'lobby' || !isHost(r)) return false; r.botLevel = v; }); });
  $('btn-reshuffle').addEventListener('click', () => act(r => {
    if (r.status !== 'over' || !isHost(r)) return false;
    for (let i = r.players.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r.players[i], r.players[j]] = [r.players[j], r.players[i]]; }
    r.tally = null;                                   // echipe noi, scor de la zero
    return startDeal(r);
  }));
  SAY.forEach((txt, k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = txt;
    b.addEventListener('click', () => {
      closeSay();
      act(r => { r.sayN = (r.sayN || 0) + 1; (r.say = r.say || []).push({ n: r.sayN, by: pid, k }); if (r.say.length > 6) r.say.shift(); });
    });
    $('say-menu').append(b);
  });
  $('btn-say').addEventListener('click', () => { const open = $('say-menu').hidden; $('say-menu').hidden = !open; $('btn-say').setAttribute('aria-expanded', String(open)); });
  document.addEventListener('click', e => { if (!$('say-wrap').contains(e.target)) closeSay(); });
  const saveSettings = () => store.set('septica-set', JSON.stringify(settings));
  [['set-auto', 'auto'], ['set-sound', 'sound'], ['set-vibe', 'vibe']].forEach(([id, k]) => {
    $(id).checked = !!settings[k];
    $(id).addEventListener('change', () => {
      settings[k] = $(id).checked; saveSettings();
      if (k === 'sound' && settings.sound) beep();
      if (room && room.game && room.status === 'playing') { renderAny(); schedule(); }
    });
  });
  $('btn-settings').addEventListener('click', () => openSheet('settings'));
  $('btn-settings-close').addEventListener('click', () => closeSheet('settings'));
  $('settings').addEventListener('click', e => { if (e.target === $('settings')) closeSheet('settings'); });
  $('btn-bot').addEventListener('click', () => act(r => (r.status === 'lobby' ? addBot(r) : false)));
  $('btn-shuffle').addEventListener('click', () => act(r => {
    if (r.status !== 'lobby') return false;
    for (let i = r.players.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r.players[i], r.players[j]] = [r.players[j], r.players[i]]; }
  }));
  $('btn-start').addEventListener('click', () => act(r => (r.status === 'lobby' && isHost(r) ? startDeal(r) : false)));
  $('btn-again').addEventListener('click', () => act(r => (r.status === 'over' && isHost(r) ? startDeal(r) : false)));
  $('btn-tolobby').addEventListener('click', () => act(r => { if (r.status !== 'over' || !isHost(r)) return false; r.status = 'lobby'; r.game = null; r.tally = null; }));
  $('btn-copy').addEventListener('click', () => {
    const link = $('lobby-link'), b = $('btn-copy');
    const done = ok => { b.textContent = ok ? 'Copiat' : 'Copiază de mai sus'; setTimeout(() => { b.textContent = 'Copiază linkul'; }, 2000); };
    link.select();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link.value).then(() => done(true), () => done(false));
    else done(false);
  });
  $('stock').addEventListener('click', () => {
    if (!room || !room.game || isTab(room)) return;
    if (isToci(room)) return tociDo({ type: 'draw' });
    const me = seatOf(room);
    move(room.game.mv, s => { if (s.phase !== 'draw' || s.turn !== me) return false; Engine.drawOne(s); });
  });
  $('btn-pass').addEventListener('click', () => {
    if (!room || !room.game) return;
    if (isToci(room)) return tociDo({ type: 'pass' });
    const me = seatOf(room);
    move(room.game.mv, s => { if (s.phase !== 'continue' || s.turn !== me) return false; Engine.pass(s); });
  });
  $('btn-closed').addEventListener('click', () => leave());
  $('btn-take').addEventListener('click', () => tabPlay(true));
  $('btn-drop').addEventListener('click', () => (isToci(room) ? tociDo({ type: 'keep' }) : tabPlay(false)));
  for (const k of KINDS) $('pick-' + k).addEventListener('click', () => { kind = k; store.set('septica-joc', k); showKind(k); });
  $('btn-rules').addEventListener('click', () => openSheet('rules'));
  $('btn-rules-close').addEventListener('click', () => closeSheet('rules'));
  $('rules').addEventListener('click', e => { if (e.target === $('rules')) closeSheet('rules'); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('rules').hidden) return closeSheet('rules');
    if (e.key === 'Escape' && !$('settings').hidden) return closeSheet('settings');
    if (e.key === 'Escape') closeSay();
    if ($('game').hidden || !$('rules').hidden || !$('result').hidden || !$('settings').hidden) return;
    if (e.key >= '1' && e.key <= '6' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const el = $('hand').querySelectorAll('.card')[Number(e.key) - 1];
      if (el && !el.disabled) el.click();
    }
  });

  // ---------- Pornire ----------
  $('name').value = store.get('septica-nume') || '';
  if (!onlineReady) {
    $('btn-create').disabled = true; $('btn-join').disabled = true; $('code').disabled = true;
    $('online-note').hidden = false;
  }
  show('home'); showKind(kind);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  const invited = (params.get('masa') || '').toUpperCase(), lastTable = store.get('septica-masa') || '';
  if (invited && onlineReady) {
    $('code').value = invited;
    if ($('name').value) joinTable(invited); else fail('Scrie-ți numele, apoi apasă „Intră la masă”.');
  } else if (lastTable && onlineReady && $('name').value) {
    joinTable(lastTable, true);      // revin la masa de la care am ieșit fără să vreau
  }
})();
