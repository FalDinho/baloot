/* محرك البلوت: القوانين والحسبة فقط، بدون واجهة. يشتغل في المتصفح وفي node للاختبار. */
(function (root) {
  const SUITS = ['S', 'H', 'C', 'D'];
  const SEQ = '789TJQKA', SUN = '789JQKTA', TRUMP = '78QKTA9J';
  const PTS_SUN = { A: 11, T: 10, K: 4, Q: 3, J: 2, 9: 0, 8: 0, 7: 0 };
  const PTS_TRUMP = { J: 20, 9: 14, A: 11, T: 10, K: 4, Q: 3, 8: 0, 7: 0 };
  const PROJ = {
    sun: { sra: 4, fifty: 10, hundred: 20, four: 40 },
    hokum: { sra: 2, fifty: 5, hundred: 10 }
  };
  const VALUE = { sra: 1, fifty: 2, hundred: 3, four: 4 };

  const team = s => s % 2;
  const partner = s => (s + 2) % 4;
  const next = s => (s + 1) % 4;
  const pos = (G, s) => (s - G.dealer + 3) % 4;       // 0 = على يمين الموزع
  const atPos = (G, p) => (G.dealer + 1 + p) % 4;
  const clone = o => JSON.parse(JSON.stringify(o));

  function fullDeck() { return SUITS.flatMap(s => [...SEQ].map(r => s + r)); }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const isTrump = (c, K) => K.type === 'hokum' && c[0] === K.suit;
  const points = (c, K) => (isTrump(c, K) ? PTS_TRUMP : PTS_SUN)[c[1]];
  function power(c, K, led) {
    if (isTrump(c, K)) return 20 + TRUMP.indexOf(c[1]);
    return c[0] === led ? SUN.indexOf(c[1]) : -1;
  }
  function winning(trick, K) {
    let b = trick[0];
    for (const p of trick) if (power(p.c, K, trick[0].c[0]) > power(b.c, K, trick[0].c[0])) b = p;
    return b;
  }

  /* نوع المخالفة لو لعب الورقة، أو null إذا اللعب نظامي */
  function violation(c, hand, trick, K, seat) {
    if (!trick.length)
      return K.closed && isTrump(c, K) && hand.some(x => !isTrump(x, K)) ? 'closed' : null;
    const led = trick[0].c[0], best = winning(trick, K), bp = power(best.c, K, led);
    const mine = partner(best.s) === seat;
    if (hand.some(x => x[0] === led)) {
      if (c[0] !== led) return 'revoke';
      if (K.type === 'hokum' && led === K.suit && !mine && power(c, K, led) < bp && hand.some(x => power(x, K, led) > bp)) return 'noover';
      return null;
    }
    if (K.type !== 'hokum' || mine) return null;
    const tr = hand.filter(x => isTrump(x, K));
    if (!tr.length) return null;
    if (bp >= 20) {
      if (!tr.some(x => power(x, K, led) > bp)) return null;
      return !isTrump(c, K) ? 'notrump' : power(c, K, led) > bp ? null : 'noover';
    }
    return isTrump(c, K) ? null : 'notrump';
  }
  const legal = (hand, trick, K, seat) => hand.filter(c => !violation(c, hand, trick, K, seat));

  /* إكة: في الحكم، من يبدأ بأكبر ورقة باقية من نوعها (غير الإكة والحكم) يعلنها ليعرف شريكه أنه لا يحتاج أن يقطع */
  const canIkka = (c, trick, K, done) => K.type === 'hokum' && done > 0 && !trick.length && !isTrump(c, K) && c[1] !== 'A';
  const ikkaRight = (hands, c, K) => !hands.some(h => h.some(x => x[0] === c[0] && power(x, K, c[0]) > power(c, K, c[0])));

  /* أفضل مشروعين ما يشتركون بورقة */
  function projectsOf(hand, type) {
    const all = [];
    for (const s of SUITS) {
      let i = 0;
      while (i < 8) {
        if (!hand.includes(s + SEQ[i])) { i++; continue; }
        let j = i; while (j < 8 && hand.includes(s + SEQ[j])) j++;
        for (let len = 3; len <= Math.min(5, j - i); len++)
          for (let a = i; a + len <= j; a++)
            all.push({ k: len === 3 ? 'sra' : len === 4 ? 'fifty' : 'hundred', quad: false, top: a + len - 1, cards: [...SEQ.slice(a, a + len)].map(r => s + r).reverse() });
        i = j;
      }
    }
    for (const r of 'TJQKA') if (SUITS.every(s => hand.includes(s + r)))
      all.push({ k: r === 'A' && type === 'sun' ? 'four' : 'hundred', quad: true, top: SEQ.indexOf(r), cards: SUITS.map(s => s + r) });
    const w = p => PROJ[type][p.k] * 100 + p.top;
    let best = [], bw = 0;
    all.forEach((p, i) => {
      if (w(p) > bw) { bw = w(p); best = [p]; }
      for (const q of all.slice(i + 1)) if (!p.cards.some(c => q.cards.includes(c)) && w(p) + w(q) > bw) { bw = w(p) + w(q); best = [p, q]; }
    });
    return best.sort((a, b) => rankProj(b) - rankProj(a)).map(p => ({ ...p, pts: PROJ[type][p.k] }));
  }
  /* مشروع أعلنه لاعب: يرجع المشروع إذا صحيح، أو null إذا الورق ما يطابق اللي قاله */
  function checkClaim(hand, type, a) {
    if (!a || !Array.isArray(a.cards) || !(a.k in PROJ[type])) return null;
    const c = a.cards; if (c.length < 3 || c.length > 5 || new Set(c).size !== c.length || !c.every(x => hand.includes(x))) return null;
    const i = c.map(x => SEQ.indexOf(x[1])).sort((x, y) => x - y);
    let p = null;
    if (c.every(x => x[0] === c[0][0]) && i.every((x, n) => !n || x === i[n - 1] + 1))
      p = { k: ['sra', 'fifty', 'hundred'][c.length - 3], quad: false, top: i[i.length - 1], cards: i.map(x => c[0][0] + SEQ[x]).reverse() };
    else if (c.length === 4 && i[0] === i[3] && i[0] >= SEQ.indexOf('T'))
      p = { k: c[0][1] === 'A' && type === 'sun' ? 'four' : 'hundred', quad: true, top: i[0], cards: SUITS.map(s => s + c[0][1]) };
    return p && p.k === a.k ? { ...p, pts: PROJ[type][p.k] } : null;
  }
  const rankProj = p => VALUE[p.k] * 100 + (p.quad ? 50 : 0) + p.top;

  /* ---------- المباراة ---------- */
  function newMatch(opts) {
    const G = { id: Math.random().toString(36).slice(2, 10), opts: Object.assign({ qaid: true, target: 152 }, opts), scores: [0, 0], rounds: [], dealer: Math.floor(Math.random() * 4), sayN: 0, say: [null, null, null, null] };
    startRound(G); return G;
  }
  function startRound(G, deck) {
    const d = deck ? deck.slice() : shuffle(fullDeck());
    G.hands = [[], [], [], []];
    for (let p = 0; p < 4; p++) G.hands[atPos(G, p)] = d.splice(0, 5);
    G.up = d.shift(); G.deck = d;
    Object.assign(G, { phase: 'bid', b: { r: 1, mode: 'normal', q: [], hok: null, sun: null }, K: null, d: null, trick: [], tricks: [], viol: [], say: [null, null, null, null], decl: [[], [], [], []], claims: [[], [], [], []], projTeam: null, balSeat: null, bal: false, sawa: null, result: null });
    G.turn = atPos(G, 0);
  }
  function say(G, s, t) { G.say[s] = { t, n: ++G.sayN }; }

  function bidOptions(G, s) {
    if (G.phase !== 'bid' || G.turn !== s) return [];
    const b = G.b, ash = b.r === 1 && pos(G, s) >= 2 ? [{ k: 'ashkal' }] : [];
    if (b.mode === 'confirm') return [{ k: 'confirm' }, { k: 'sun' }];
    if (b.mode === 'over') return [{ k: 'sun' }, ...ash, { k: 'pass' }];
    if (b.mode === 'pri') return [{ k: 'sun' }, { k: 'pass' }];
    const h = SUITS.filter(x => b.r === 1 ? x === G.up[0] : x !== G.up[0]).map(suit => ({ k: 'hokum', suit }));
    return [...h, { k: 'sun' }, ...ash, { k: 'pass' }];
  }
  function bid(G, s, a) {
    if (!bidOptions(G, s).some(o => o.k === a.k && o.suit === a.suit)) return false;
    const b = G.b;
    if (a.k === 'confirm') { say(G, s, 'أكّدت الحكم'); return contract(G, 'hokum', b.hok.suit, s, s); }
    if (a.k === 'sun' || a.k === 'ashkal') {
      say(G, s, a.k === 'ashkal' ? 'أشكل' : b.mode === 'pri' ? 'قبلك' : 'صن');
      const taker = a.k === 'ashkal' ? partner(s) : s;
      if (b.mode === 'normal' && b.r === 1 && pos(G, s) > 0) {
        b.sun = { by: s, taker }; b.mode = 'pri';
        b.q = [0, 1, 2, 3].filter(p => p < pos(G, s)).map(p => atPos(G, p));
        G.turn = b.q.shift(); return true;
      }
      return contract(G, 'sun', null, s, taker);
    }
    if (a.k === 'hokum') {
      say(G, s, 'حكم'); b.hok = { by: s, suit: a.suit }; b.mode = 'over';
      b.q = [0, 1, 2, 3].filter(p => b.r === 1 ? p !== pos(G, s) : p > pos(G, s)).map(p => atPos(G, p));
    } else {
      say(G, s, b.mode === 'normal' && b.r === 2 ? 'ولا' : 'بس');
      if (b.mode === 'normal') {
        if (pos(G, s) < 3) { G.turn = next(s); return true; }
        if (b.r === 1) { b.r = 2; G.turn = next(s); return true; }
        G.phase = 'redeal'; return true;
      }
    }
    if (b.q.length) { G.turn = b.q.shift(); return true; }
    if (b.mode === 'pri') return contract(G, 'sun', null, b.sun.by, b.sun.taker);
    b.mode = 'confirm'; G.turn = b.hok.by; return true;
  }
  function contract(G, type, suit, buyer, taker) {
    G.K = { type, suit, buyer, taker, mult: 1, closed: false, gahwa: false };
    // الدبل على الخمس الأولى فقط. الباقي يتوزع في beginPlay بعد ما ينتهي
    const t = team(buyer);
    if (type === 'hokum' || (G.scores[t] > 100 && G.scores[1 - t] <= 100)) {
      const q = [0, 1, 2, 3].map(p => atPos(G, p)).filter(s => team(s) !== t);
      G.d = { stage: 0, q, by: null }; G.phase = 'double'; G.turn = q.shift();
    } else beginPlay(G);
    return true;
  }
  function doubleOptions(G, s) {
    if (G.phase !== 'double' || G.turn !== s) return [];
    const o = [{ k: 'pass' }], sun = G.K.type === 'sun';
    if (G.d.stage === 0) return sun ? [{ k: 'double' }, ...o] : [{ k: 'double' }, { k: 'double', closed: true }, ...o];
    if (G.d.stage === 1) return [{ k: 'three' }, ...o];
    if (G.d.stage === 2) return [{ k: 'four' }, { k: 'four', closed: true }, ...o];
    return [{ k: 'gahwa' }, ...o];
  }
  function dbl(G, s, a) {
    if (!doubleOptions(G, s).some(o => o.k === a.k && !!o.closed === !!a.closed)) return false;
    const K = G.K, d = G.d;
    if (a.k === 'pass') {
      say(G, s, 'بس');
      if (d.stage === 0 && d.q.length) G.turn = d.q.shift(); else beginPlay(G);
      return true;
    }
    K.closed = !!a.closed;
    const tail = K.type === 'sun' ? '' : a.closed ? ' مقفول' : ' مفتوح';
    if (a.k === 'double') { K.mult = 2; d.by = s; say(G, s, 'دبل' + tail); if (K.type === 'sun') { beginPlay(G); return true; } d.stage = 1; G.turn = K.buyer; }
    if (a.k === 'three') { K.mult = 3; say(G, s, 'ثري'); d.stage = 2; G.turn = d.by; }
    if (a.k === 'four') { K.mult = 4; say(G, s, 'فور' + tail); d.stage = 3; G.turn = K.buyer; }
    if (a.k === 'gahwa') { K.gahwa = true; say(G, s, 'قهوة!'); beginPlay(G); }
    return true;
  }
  function beginPlay(G) { dealRest(G); G.phase = 'play'; G.turn = atPos(G, 0); }
  /* ثلاث لكل لاعب، وللمشتري ورقتان مع المكشوفة */
  function dealRest(G) {
    if (!G.deck.length) return;   // جلسة محفوظة من نسخة أقدم، أوراقها كاملة
    const { type, suit, taker } = G.K, d = G.deck.slice();
    for (let p = 0; p < 4; p++) {
      const s = atPos(G, p);
      if (s === taker) G.hands[s].push(G.up);
      G.hands[s].push(...d.splice(0, s === taker ? 2 : 3));
    }
    G.deck = [];
    if (type === 'hokum') for (let s = 0; s < 4; s++) if (G.hands[s].includes(suit + 'K') && G.hands[s].includes(suit + 'Q')) G.balSeat = s;
  }

  const NAMES = { sra: 'سرا', fifty: 'خمسين', hundred: 'مئة', four: 'أربعمئة' };
  function play(G, s, a) {
    if (G.phase !== 'play' || G.turn !== s || !G.hands[s].includes(a.c)) return false;
    const K = G.K, hand = G.hands[s], v = violation(a.c, hand, G.trick, K, s);
    if (v && !G.opts.qaid) return false;
    const ik = !!a.ikka && canIkka(a.c, G.trick, K, G.tricks.length), ikOk = ik && ikkaRight(G.hands, a.c, K);
    if (ik && !ikOk && !G.opts.qaid) return false;
    if (!G.tricks.length && Array.isArray(a.proj)) {
      const used = [];
      for (const x of a.proj.slice(0, 2)) {
        if (!x || !NAMES[x.k]) continue;
        let p = checkClaim(hand, K.type, x); if (p && p.cards.some(c => used.includes(c))) p = null;
        G.claims[s].push({ k: x.k, ok: !!p }); if (p) { G.decl[s].push(p); used.push(...p.cards); }
      }
      if (G.claims[s].length) say(G, s, G.claims[s].map(p => NAMES[p.k]).join(' و'));
    }
    for (const x of G.viol) if (x.seat === s && !x.shown) {
      const t = isTrump(a.c, K);
      if ((x.type === 'revoke' && a.c[0] === x.led) || (x.type === 'notrump' && t) || (x.type === 'closed' && !t) ||
        (x.type === 'noover' && t && power(a.c, K) > x.best)) x.shown = true;
    }
    for (const x of G.viol) if (x.type === 'ikka' && !x.shown && a.c[0] === x.led && power(a.c, K, x.led) > x.best) x.shown = true;
    if (ik) { say(G, s, 'إكة'); if (!ikOk) G.viol.push({ seat: s, type: 'ikka', led: a.c[0], best: power(a.c, K, a.c[0]), shown: false }); }
    if (v) {
      const led = G.trick.length ? G.trick[0].c[0] : null;
      G.viol.push({ seat: s, type: v, led, best: led ? power(winning(G.trick, K).c, K, led) : 0, shown: false });
    }
    hand.splice(hand.indexOf(a.c), 1);
    G.trick.push({ s, c: a.c });
    if (G.balSeat === s && !G.bal && isTrump(a.c, K) && 'KQ'.includes(a.c[1]) && !hand.includes(K.suit + 'K') && !hand.includes(K.suit + 'Q')) {
      const inside = G.decl[s].some(p => p.k === 'hundred' && (p.cards.includes(K.suit + 'K') || p.cards.includes(K.suit + 'Q')));
      if (!inside) { G.bal = true; say(G, s, 'بلوت!'); }
    }
    if (G.trick.length === 4) G.phase = 'trick'; else G.turn = next(s);
    return true;
  }

  /* الخطوات التلقائية: لمّ الأكلة أو إعادة التوزيع */
  function step(G) {
    if (G.phase === 'redeal') { G.dealer = next(G.dealer); startRound(G); return true; }
    if (G.phase !== 'trick') return false;
    const w = winning(G.trick, G.K).s;
    G.tricks.push({ w, cards: G.trick }); G.trick = [];
    if (G.tricks.length === 1) settleProjects(G);
    if (G.tricks.length === 8) { finish(G); return true; }
    G.turn = w; G.phase = 'play'; return true;
  }
  function settleProjects(G) {
    for (let s = 0; s < 4; s++) if (G.claims[s].some(x => !x.ok)) say(G, s, 'مشروع غير صحيح، لا يُحسب');
    let best = -1;
    for (let p = 0; p < 4; p++) for (const x of G.decl[atPos(G, p)]) if (rankProj(x) > best) { best = rankProj(x); G.projTeam = team(atPos(G, p)); }
  }

  /* السوا: صاحبها لازم ياخذ كل الباقي مهما لعبوا */
  function sawaValid(hands, seat, K) {
    const outs = [0, 1, 2, 3].filter(s => s !== seat);
    function go(mine, sets) {
      if (!mine.length) return true;
      for (const c of mine) {
        if (violation(c, mine, [], K, seat)) continue;
        const pw = power(c, K, c[0]); let ok = true; const nx = [];
        for (let i = 0; i < 3 && ok; i++) {
          const m = new Map();
          for (const h of sets[i]) {
            const inSuit = h.filter(x => x[0] === c[0]);
            const free = partner(outs[i]) === seat;
            if (inSuit.length ? inSuit.some(x => power(x, K, c[0]) > pw) : !free && !isTrump(c, K) && h.some(x => isTrump(x, K))) { ok = false; break; }
            for (const x of inSuit.length ? inSuit : h) { const r = h.filter(y => y !== x); m.set(r.join(), r); }
          }
          nx.push([...m.values()]);
        }
        if (ok && go(mine.filter(x => x !== c), nx)) return true;
      }
      return false;
    }
    return go(hands[seat], outs.map(s => [hands[s].slice().sort()]));
  }
  const canSawa = (G, s) => G.phase === 'play' && G.turn === s && !G.trick.length && G.tricks.length >= 1 && (G.hands ? G.hands[s].length : G.hand.length) >= 2;
  function sawa(G, s) {
    if (!canSawa(G, s)) return false;
    G.sawa = { by: s, ok: [] }; G.phase = 'sawa'; say(G, s, 'سوا'); return true;
  }
  function sawaVote(G, s, a) {
    if (G.phase !== 'sawa' || team(s) === team(G.sawa.by) || G.sawa.ok.includes(s)) return false;
    if (!a.ok) {
      const good = sawaValid(G.hands, G.sawa.by, G.K);
      say(G, s, 'قيد!');
      finish(G, { by: s, target: G.sawa.by, type: 'sawa', right: !good, loser: good ? team(s) : team(G.sawa.by) });
      return true;
    }
    G.sawa.ok.push(s); say(G, s, 'صحيحة');
    if (G.sawa.ok.length === 2) finish(G);
    return true;
  }
  function qaid(G, s, a) {
    if (!G.opts.qaid || !['play', 'trick', 'sawa'].includes(G.phase) || team(s) === team(a.target) || !['revoke', 'notrump', 'noover', 'closed', 'ikka'].includes(a.type)) return false;
    const right = G.viol.some(v => v.seat === a.target && v.type === a.type);
    say(G, s, 'قيد!');
    finish(G, { by: s, target: a.target, type: a.type, right, loser: right ? team(a.target) : team(s) });
    return true;
  }

  /* ---------- الحسبة ---------- */
  function finish(G, q) {
    const K = G.K, sun = K.type === 'sun', bt = team(K.buyer), ot = 1 - bt, base = sun ? 26 : 16;
    const raw = [0, 0], won = [0, 0]; let ground = null;
    G.tricks.forEach((t, i) => { won[team(t.w)]++; for (const p of t.cards) raw[team(t.w)] += points(p.c, K); if (i === 7) { raw[team(t.w)] += 10; ground = team(t.w); } });
    if (!q && G.sawa) { // انقبلت السوا: كل الباقي له
      const t = team(G.sawa.by); won[t] += 8 - G.tricks.length;
      G.hands.forEach(h => h.forEach(c => { raw[t] += points(c, K); })); raw[t] += 10; ground = t;
    }
    const sum = t => [0, 1, 2, 3].filter(s => team(s) === t).flatMap(s => G.decl[s]).reduce((a, p) => a + p.pts, 0);
    const proj = [0, 0], bal = [0, 0], pm = Math.min(K.mult, 2);
    if (G.projTeam !== null) proj[G.projTeam] = sum(G.projTeam);
    else if (q) proj[1 - q.loser] = sum(1 - q.loser);
    if (G.bal) bal[team(G.balSeat)] = 2;
    const R = { type: K.type, suit: K.suit, buyer: K.buyer, mult: K.mult, gahwa: K.gahwa, raw, ground, proj, bal, card: [0, 0], pts: [0, 0], kab: null, qaid: q || null, sawa: !q && G.sawa ? G.sawa.by : null, winner: null, buyerWon: null };
    if (q) {
      const w = 1 - q.loser; R.winner = w; R.card[w] = base * K.mult;
      R.pts[w] = base * K.mult + proj[w] * pm + bal[w];
    } else if (won[0] === 8 || won[1] === 8) {
      const w = won[0] === 8 ? 0 : 1; R.kab = w; R.winner = w; R.card[w] = (sun ? 44 : 25) * K.mult;
      R.pts[w] = R.card[w] + proj[w] * pm + bal[w];
    } else {
      const r = raw[ot];
      R.card[ot] = sun ? (r % 5 ? Math.round(r / 10) * 2 : r / 5) : Math.floor((r + 4) / 10);
      R.card[bt] = base - R.card[ot];
      const tot = t => R.card[t] + proj[t] + bal[t], full = t => raw[t] + (proj[t] + bal[t]) * (sun ? 5 : 10);
      const ok = tot(bt) !== tot(ot) ? tot(bt) > tot(ot) : full(bt) >= full(ot);
      R.winner = ok ? bt : ot;
      if (ok && K.mult === 1) R.pts = [tot(0), tot(1)];
      else R.pts[R.winner] = base * K.mult + (proj[0] + proj[1]) * pm + bal[0] + bal[1];
    }
    R.buyerWon = R.winner === bt;
    G.scores = [G.scores[0] + R.pts[0], G.scores[1] + R.pts[1]];
    if (K.gahwa) G.scores[R.winner] = Math.max(G.scores[R.winner], G.opts.target, G.scores[1 - R.winner] + 1);
    G.rounds.push({ pts: R.pts, type: R.type, buyer: K.buyer, qaid: !!q, kab: R.kab !== null, mult: K.mult, won: R.buyerWon });
    G.result = R; G.phase = 'result';
    const [a, b] = G.scores;
    R.over = K.gahwa ? R.winner : Math.max(a, b) >= G.opts.target && a !== b ? (a > b ? 0 : 1) : null;
  }
  function nextRound(G) {
    if (G.phase !== 'result') return false;
    if (G.result.over !== null) { G.phase = 'over'; return true; }
    G.dealer = next(G.dealer); startRound(G); return true;
  }

  function act(G, s, a) {
    switch (a.k) {
      case 'play': return play(G, s, a);
      case 'sawa': return sawa(G, s);
      case 'vote': return sawaVote(G, s, a);
      case 'qaid': return qaid(G, s, a);
      default: return G.phase === 'bid' ? bid(G, s, a) : G.phase === 'double' ? dbl(G, s, a) : false;
    }
  }

  /* اللي يشوفه لاعب واحد فقط: ما تنرسل له أوراق غيره */
  function view(G, s) {
    const V = {
      id: G.id || '', me: s, opts: G.opts, scores: G.scores, rounds: G.rounds, dealer: G.dealer, phase: G.phase, turn: G.turn, up: G.up,
      hand: G.hands[s], counts: G.hands.map(h => h.length), K: G.K, trick: G.trick, tricks: G.tricks, say: G.say,
      b: G.b, d: G.d, projTeam: G.projTeam, declN: G.claims.map(l => l.map(p => p.k)), bal: G.bal, result: G.result,
      shown: G.projTeam === null ? [] : [0, 1, 2, 3].filter(x => team(x) === G.projTeam).flatMap(x => G.decl[x].map(p => ({ s: x, k: p.k, cards: p.cards }))),
      sawa: G.sawa ? { by: G.sawa.by, ok: G.sawa.ok, hand: G.hands[G.sawa.by] } : null
    };
    V.bids = bidOptions(G, s); V.dbls = doubleOptions(G, s);
    return clone(V);
  }

  const api = { SUITS, SEQ, SUN, TRUMP, NAMES, team, partner, next, pos, fullDeck, shuffle, isTrump, points, power, winning, violation, legal, canIkka, ikkaRight, projectsOf, checkClaim, newMatch, startRound, act, step, nextRound, sawaValid, canSawa, finish, view, clone };
  if (typeof module !== 'undefined') module.exports = api; else root.Baloot = api;
})(this);
