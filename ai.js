/* ذكاء بسيط: يتخيل توزيعات ممكنة للورق ويجربها. يشوف ورقه فقط (نفس اللي يشوفه اللاعب). */
(function (root) {
  const B = typeof module !== 'undefined' ? require('./engine.js') : root.Baloot;
  const rnd = a => a[Math.floor(Math.random() * a.length)];

  function known(V) {
    const seen = new Set(V.hand), voids = [new Set(), new Set(), new Set(), new Set()];
    for (const t of [...V.tricks.map(x => x.cards), V.trick]) t.forEach((p, i) => {
      seen.add(p.c); if (i && p.c[0] !== t[0].c[0]) voids[p.s].add(t[0].c[0]);
    });
    return { rest: B.fullDeck().filter(c => !seen.has(c)), voids };
  }
  /* توزيع عشوائي منطقي للورق المخفي */
  function sample(V, K, need, info) {
    const { rest, voids } = info;
    for (let n = 0; n < 12; n++) {
      const hands = [[], [], [], []], cap = need.slice(); hands[V.me] = V.hand.slice(); cap[V.me] = 0;
      const pool = B.shuffle(rest.slice());
      if (K && rest.includes(V.up) && cap[K.taker] > 0) { hands[K.taker].push(V.up); cap[K.taker]--; pool.splice(pool.indexOf(V.up), 1); }
      const can = c => [0, 1, 2, 3].filter(s => cap[s] > 0 && (n === 11 || !voids[s].has(c[0])));
      pool.sort((a, b) => can(a).length - can(b).length);
      let ok = true;
      for (const c of pool) {
        const o = can(c); if (!o.length) { ok = false; break; }
        const bag = o.flatMap(s => Array(cap[s]).fill(s)), s = rnd(bag); hands[s].push(c); cap[s]--;
      }
      if (ok) return hands;
    }
    return null;
  }
  /* لاعب سريع داخل التجربة */
  function quick(hand, trick, K, s) {
    const L = B.legal(hand, trick, K, s), val = c => B.points(c, K) + (B.isTrump(c, K) ? 6 : 0);
    const low = () => L.reduce((a, c) => val(c) < val(a) ? c : a);
    if (L.length === 1) return L[0];
    if (!trick.length) {
      const aces = L.filter(c => !B.isTrump(c, K) && c[1] === 'A'); if (aces.length) return rnd(aces);
      const j = L.find(c => B.isTrump(c, K) && c[1] === 'J'); if (j && B.team(s) === B.team(K.buyer)) return j;
      return Math.random() < .5 ? low() : rnd(L);
    }
    const led = trick[0].c[0], best = B.winning(trick, K), bp = B.power(best.c, K, led);
    if (B.partner(best.s) === s) {
      if (trick.length === 3 || bp >= 6) { const f = L.filter(c => !B.isTrump(c, K)); if (f.length) return f.reduce((a, c) => B.points(c, K) > B.points(a, K) ? c : a); }
      return low();
    }
    const w = L.filter(c => B.power(c, K, led) > bp);
    if (!w.length) return low();
    return trick.length === 3 ? w.reduce((a, c) => B.points(c, K) > B.points(a, K) && !B.isTrump(c, K) ? c : a) : w.reduce((a, c) => B.power(c, K, led) > B.power(a, K, led) ? c : a);
  }
  /* يكمل الجولة ويرجع أبناط الفريقين */
  function rollout(hands, trick, turn, K, done) {
    const raw = [0, 0], n = [0, 0]; let k = done;
    hands = hands.map(h => h.slice()); trick = trick.slice();
    while (k < 8) {
      while (trick.length < 4) { const c = quick(hands[turn], trick, K, turn); hands[turn].splice(hands[turn].indexOf(c), 1); trick.push({ s: turn, c }); turn = B.next(turn); }
      const w = B.winning(trick, K).s, t = B.team(w);
      for (const p of trick) raw[t] += B.points(p.c, K);
      n[t]++; k++; if (k === 8) raw[t] += 10; turn = w; trick = [];
    }
    return { raw, n };
  }
  /* نسبة فوز المشتري المتوقعة */
  function chance(V, K, N) {
    const info = known(V), done = V.hand.length >= 8, bt = B.team(K.buyer); let w = 0, m = 0;
    for (let i = 0; i < N; i++) {
      const need = [8, 8, 8, 8]; let v = V, inf = info;
      if (!done) { // ورقي ناقص، أكمله من المجهول
        const pool = B.shuffle(info.rest.filter(c => c !== V.up)), mine = V.hand.slice();
        if (K.taker === V.me) mine.push(V.up); while (mine.length < 8) mine.push(pool.pop());
        v = { ...V, hand: mine }; inf = { voids: info.voids, rest: K.taker === V.me ? pool : [...pool, V.up] };
      }
      const h = sample(v, K, need, inf); if (!h) continue;
      const r = rollout(h, [], B.next(V.dealer), K, 0); m++;
      const bonus = s => B.projectsOf(h[s], K.type).reduce((a, p) => a + p.pts, 0) * (K.type === 'sun' ? 5 : 10);
      if (r.raw[bt] + bonus(K.buyer) * .7 >= r.raw[1 - bt]) w++;
    }
    return m ? w / m : 0;
  }
  const mk = (type, suit, buyer, taker) => ({ type, suit, buyer, taker, mult: 1, closed: false });

  function chooseBid(V) {
    const o = V.bids, has = k => o.some(x => x.k === k), me = V.me, N = 60;
    const sun = has('sun') ? chance(V, mk('sun', null, me, me), N) : 0;
    const ash = has('ashkal') ? chance(V, mk('sun', null, me, B.partner(me)), N) : 0;
    if (has('confirm')) return sun > .8 ? { k: 'sun' } : { k: 'confirm' };
    const mate = V.b.hok ? B.partner(V.b.hok.by) === me : V.b.sun ? B.partner(V.b.sun.by) === me : false;
    const need = mate ? .88 : .67;
    let h = null, hp = 0;
    for (const x of o.filter(x => x.k === 'hokum')) { const p = chance(V, mk('hokum', x.suit, me, me), N); if (p > hp) { hp = p; h = x; } }
    if (sun >= need && sun >= ash && sun + .08 >= hp) return { k: 'sun' };
    if (ash >= need + .06 && ash + .05 >= hp) return { k: 'ashkal' };
    if (h && hp >= (mate ? .85 : .52)) return h;
    return { k: 'pass' };
  }
  function chooseDouble(V) {
    const p = chance(V, V.K, 80), mine = B.team(V.K.buyer) === B.team(V.me) ? p : 1 - p, k = V.dbls[0].k;
    if (mine < { double: .74, three: .82, four: .88, gahwa: .95 }[k]) return { k: 'pass' };
    const trumps = V.hand.filter(c => B.isTrump(c, V.K)).length;
    return (k === 'double' || k === 'four') && trumps <= 2 && V.dbls.some(x => x.closed) ? { k, closed: true } : { k };
  }
  /* سوا مضمونة من ورقي بس، بدون ما أدري وش عندهم */
  function sureSawa(V) {
    if (!B.canSawa(V, V.me) || V.hand.length > 7) return false;
    const { rest } = known(V);
    if (V.K.type === 'hokum' && rest.some(c => B.isTrump(c, V.K))) return false;
    if (V.K.closed && V.hand.some(c => B.isTrump(c, V.K))) return false;
    return V.hand.every(c => !rest.some(x => x[0] === c[0] && B.power(x, V.K, c[0]) > B.power(c, V.K, c[0])));
  }
  function choosePlay(V, N) {
    const K = V.K, me = V.me, L = B.legal(V.hand, V.trick, K, me), t = B.team(me);
    const proj = !V.tricks.length ? B.projectsOf(V.hand, K.type).map(p => ({ k: p.k, cards: p.cards })) : undefined;
    if (L.length === 1) return { k: 'play', c: L[0], proj };
    const info = known(V), score = L.map(() => 0);
    for (let i = 0; i < (N || 70); i++) {
      const h = sample(V, K, V.counts, info); if (!h) continue;
      L.forEach((c, j) => {
        const hh = h.slice(); hh[me] = V.hand.filter(x => x !== c);
        const r = rollout(hh, [...V.trick, { s: me, c }], B.next(me), K, V.tricks.length);
        score[j] += r.raw[t] - r.raw[1 - t] + (r.n[t] - r.n[1 - t]);
      });
    }
    // عند التقارب نفضل الورقة الأرخص
    L.forEach((c, j) => { score[j] -= (B.points(c, K) + (B.isTrump(c, K) ? 5 : 0)) * .02 * (N || 70); });
    return { k: 'play', c: L[score.indexOf(Math.max(...score))], proj };
  }
  /* يعلن إكة إذا متأكد أن الأكبر منها نزل */
  function ikka(V, a) {
    if (!B.canIkka(a.c, V.trick, V.K, V.tricks.length)) return a;
    return B.ikkaRight([known(V).rest, V.hand], a.c, V.K) ? { ...a, ikka: true } : a;
  }
  function choose(V) {
    if (V.phase === 'bid') return chooseBid(V);
    if (V.phase === 'double') return chooseDouble(V);
    if (V.phase === 'play') return sureSawa(V) ? { k: 'sawa' } : ikka(V, choosePlay(V));
    return null;
  }

  const SN = { S: 'سبيت', H: 'هاص', D: 'ديمن', C: 'شيريا' };
  const RN = { A: 'إكة', K: 'شايب', Q: 'بنت', J: 'ولد', T: 'عشرة', 9: 'تسعة', 8: 'ثمانية', 7: 'سبعة' };
  const cardName = c => RN[c[1]] + ' ' + SN[c[0]];
  /* نصيحة مكتوبة للمبتدئ */
  function hint(V) {
    const a = choose(V); if (!a) return null;
    let why = '';
    if (V.phase === 'bid') why = {
      pass: 'أوراقك لا تكفي للشراء، قل بس وانتظر.', sun: 'لديك أوراق كبيرة، اشترِ صن.', ashkal: 'أوراقك مناسبة للصن، والورقة المكشوفة أنفع لشريكك.',
      hokum: 'لديك قوة في ' + SN[a.suit] + '، اشترِ حكم.', confirm: 'أكّد الحكم، فأوراقك مناسبة له.'
    }[a.k];
    else if (V.phase === 'double') why = a.k === 'pass' ? 'لا تغامر بالدبل، وأكمل اللعب.' : 'أوراقك أقوى منهم، ارفعها.';
    else if (a.k === 'sawa') why = 'كل أوراقك رابحة ولا يملكون أكبر منها، قل سوا.';
    else {
      const n = cardName(a.c), K = V.K;
      if (!V.trick.length) {
        const { rest } = known(V), top = !rest.some(x => x[0] === a.c[0] && B.power(x, K, a.c[0]) > B.power(a.c, K, a.c[0]));
        why = top ? `ابدأ بـ${n}، لم يبقَ أكبر منها في نوعها.` : `ابدأ بـ${n} واحتفظ بالقوي لوقته.`;
      } else {
        const led = V.trick[0].c[0], b = B.winning(V.trick, K), beat = B.power(a.c, K, led) > B.power(b.c, K, led);
        if (B.legal(V.hand, V.trick, K, V.me).length === 1) why = `ليس لديك إلا ${n}.`;
        else if (B.partner(b.s) === V.me && !beat) why = B.points(a.c, K) >= 10 ? `الأكلة لشريكك، زده أبناطًا بـ${n}.` : `الأكلة لشريكك، العب ${n}.`;
        else if (beat) why = a.c[0] !== led ? `اقطع بالحكم: ${n}.` : `خذها بـ${n}.`;
        else why = `لا تصرف ورقة قوية هنا، ارمِ ${n}.`;
      }
    }
    return { a, why };
  }
  const api = { choose, hint, sureSawa, cardName, SN, RN };
  if (typeof module !== 'undefined') module.exports = api; else root.BalootAI = api;
})(this);
