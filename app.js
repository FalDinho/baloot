/* الغرفة والواجهة. جهاز صاحب الغرفة يدير اللعب، والباقي يستقبلون اللي يخصهم فقط. */
{
  const B = Baloot, AI = BalootAI, $ = id => document.getElementById(id);
  const tag = new URLSearchParams(location.search).get('p') || '';   // للتجربة بأكثر من لاعب على جهاز واحد
  const store = { get(k) { try { return JSON.parse(localStorage.getItem('blt_' + k + tag)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('blt_' + k + tag, JSON.stringify(v)); } catch { /* عادي */ } } };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const newId = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[x % 31]).join('');
  const BOTS = ['أبو صالح', 'سعيدان', 'أبو نايف', 'الدحمي'];
  const CHAT = ['العب يا خوي', 'كفو!', 'هات الإكة', 'لا تستعجل', 'الله يعين', 'ركّز معي', 'هذي عليك', 'حظ مبتدئين', 'عاشوا', 'وش سويت؟'];
  const VIOL = { revoke: 'قطع النوع وهو عنده', notrump: 'ما دق وعنده حكم', noover: 'ما كبّر بالحكم', closed: 'بدأ بحكم في المقفول', sawa: 'سوا' };
  const pid = store.get('pid') || newId(12); store.set('pid', pid);
  const cleanName = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 14);

  let S = null, net = null, P = null, code = '', heard = 0, pending = null, solo = false;

  /* ================= صاحب الغرفة ================= */
  const last = {}, acks = {}, asked = {};
  let due = 0, job = null, lastTick = Date.now();
  const human = i => S.seats[i];
  const live = i => human(i) && human(i).on && !human(i).auto;
  const nameOf = i => human(i) ? human(i).name : BOTS[i];

  function payload(p) {
    const me = S.seats.findIndex(x => x && x.pid === p);
    if (me < 0) return { full: true };
    return {
      v: S.v, ep: S.ep, me, host: S.seats.findIndex(x => x && x.pid === S.host), opts: S.opts, started: S.started, swap: S.swap,
      seats: [0, 1, 2, 3].map(i => ({ name: nameOf(i), bot: !human(i), on: !human(i) || human(i).on, auto: !!(human(i) && human(i).auto) })),
      g: S.G ? B.view(S.G, me) : null, left: job && job.limit ? Math.max(0, due - Date.now()) : 0, ack: acks[p] || null
    };
  }
  const post = p => { if (p === pid) onState(payload(p)); else if (net) net.send(p, payload(p)); };
  function changed() {
    S.v++; plan(); store.set('host', S);
    S.seats.forEach(x => x && post(x.pid));
  }
  function plan() {
    job = null; const G = S.G; if (!G || !S.started) return;
    const at = (ms, run, limit) => { due = Date.now() + ms; job = { run, limit }; };
    const T = S.opts.time * 1000;
    if (G.phase === 'trick') at(1500, () => B.step(G));
    else if (G.phase === 'redeal') at(1700, () => B.step(G));
    else if (G.phase === 'result') at(G.result.over === null ? 20000 : 6000, () => B.nextRound(G));
    else if (G.phase === 'sawa') {
      const w = [0, 1, 2, 3].filter(i => B.team(i) !== B.team(G.sawa.by) && !G.sawa.ok.includes(i));
      const vote = i => () => B.act(G, i, { k: 'vote', ok: !G.opts.qaid || B.sawaValid(G.hands, G.sawa.by, G.K) });
      const b = w.find(i => !live(i));
      if (b !== undefined) at(1900, vote(b)); else at(Math.max(T, 30000), vote(w[0]), true);
    } else if (['bid', 'double', 'play'].includes(G.phase)) {
      const s = G.turn, go = () => { if (!B.act(G, s, AI.choose(B.view(G, s)))) throw Error('حركة غلط من الكمبيوتر'); };
      const v = G.phase === 'play' && G.viol.find(x => x.shown && !x.seen && [0, 1, 2, 3].some(i => !human(i) && B.team(i) !== B.team(x.seat)));
      if (v) { v.seen = true; if (Math.random() < .8) { const by = [0, 1, 2, 3].find(i => !human(i) && B.team(i) !== B.team(v.seat)); return at(1000, () => B.act(G, by, { k: 'qaid', target: v.seat, type: v.type })); } }
      if (!human(s)) at(G.phase === 'play' ? 950 : 1100, go);
      else if (!live(s)) at(human(s).auto ? 950 : 2500, go);
      else if (T) at(T, go, true);
    }
  }
  function tick() {
    const now = Date.now(), gap = now - lastTick; lastTick = now;
    if (!S) return;
    if (job && now >= due) { const j = job; job = null; j.run(); changed(); }
    if (gap > 6000) { for (const k in last) last[k] = now; return; } // الجهاز كان نايم
    let ch = false;
    S.seats.forEach((x, i) => {
      if (!x || x.pid === pid) return;
      const on = now - (last[x.pid] || 0) < 13000;
      if (on !== x.on) { x.on = on; ch = true; }
      if (!on && !S.started && now - (last[x.pid] || 0) > 40000) { S.seats[i] = null; S.swap = null; ch = true; }
    });
    if (ch) changed();
  }
  function hostGot(d) {
    if (!S || !d || typeof d.p !== 'string') return;
    last[d.p] = Date.now();
    let i = S.seats.findIndex(x => x && x.pid === d.p);
    if (i < 0) {
      if (d.t !== 'hi' || d.gone) return;
      i = S.seats.findIndex(x => !x); if (i < 0) return post(d.p);
      let n = cleanName(d.name) || 'ضيف'; if (S.seats.some(x => x && x.name === n)) n = n.slice(0, 12) + ' ٢';
      S.seats[i] = { pid: d.p, name: n, on: true, auto: false };
      return changed();
    }
    if (d.t === 'act' && !(acks[d.p] && acks[d.p].id === d.id)) {
      const err = apply(i, d.p, d.a || {}); acks[d.p] = { id: d.id, err };
      if (err) post(d.p); else changed();
    } else if (d.t === 'act' || d.v !== S.v) post(d.p);
    else net && net.send(d.p, { pong: 1 });
    tick();
  }
  function apply(i, p, a) {
    const boss = p === S.host, G = S.G;
    const swap = (x, y) => { [S.seats[x], S.seats[y]] = [S.seats[y], S.seats[x]]; S.swap = null; };
    if (a.k === 'leave') { if (boss) return 'ما يصير'; S.seats[i] = null; S.swap = null; return null; }
    if (a.k === 'chat') { if (!CHAT[a.i]) return 'لا'; if (G) { G.say[i] = { t: CHAT[a.i], n: ++G.sayN }; } return null; }
    if (a.k === 'auto') { S.seats[i].auto = !!a.on; return null; }
    if (!S.started) {
      if (a.k === 'sit' && a.i >= 0 && a.i < 4 && a.i !== i) { if (!S.seats[a.i]) swap(i, a.i); else S.swap = { from: i, to: a.i }; return null; }
      if (a.k === 'swap' && S.swap && S.swap.to === i) { if (a.ok) swap(S.swap.from, i); else S.swap = null; return null; }
      if (a.k === 'unswap' && S.swap && S.swap.from === i) { S.swap = null; return null; }
      if (!boss) return 'هذا لصاحب الغرفة';
      if (a.k === 'draw') { B.shuffle(S.seats); S.swap = null; return null; }
      if (a.k === 'opts') { if ([0, 20, 40, 60].includes(a.time)) S.opts.time = a.time; if (typeof a.qaid === 'boolean') S.opts.qaid = a.qaid; return null; }
      if (a.k === 'start') { S.G = B.newMatch({ qaid: S.opts.qaid }); S.started = true; S.swap = null; return null; }
      return 'ما يصير الحين';
    }
    if (['lobby', 'rematch', 'next'].includes(a.k)) {
      if (!boss) return 'هذا لصاحب الغرفة';
      if (a.k === 'next') return B.nextRound(G) ? null : 'مو وقتها';
      if (a.k === 'lobby') { S.started = false; S.G = null; } else S.G = B.newMatch({ qaid: S.opts.qaid });
      S.seats.forEach(x => { if (x) x.auto = false; }); return null;
    }
    return B.act(G, i, a) ? null : 'ما تقدر تلعبها الحين';
  }

  /* ================= الاتصال ================= */
  async function openRoom(old) {
    S = old || { ep: newId(4), v: 1, code, host: pid, seats: [{ pid, name: myName(), on: true, auto: false }, null, null, null], started: false, G: null, swap: null, opts: { time: 40, qaid: true } };
    S.solo = solo; S.seats.forEach(x => { if (x) last[x.pid] = Date.now(); });
    if (!solo) { location.hash = code; net = await connect(code, 'h', hostGot, netBadge); }
    changed(); awake();
  }
  async function joinRoom() {
    location.hash = code; heard = Date.now(); say('ندخلك الغرفة…');
    net = await connect(code, pid, d => { heard = Date.now(); if (d.pong) return netBadge(); onState(d); }, () => { if (net && net.up && !P) hi(); netBadge(); });
    hi(); awake();
  }
  const hi = () => net && net.send('h', { t: 'hi', p: pid, name: myName(), v: P ? P.v : 0 });
  function act(a) {
    if (S) { const i = S.seats.findIndex(x => x && x.pid === pid), e = apply(i, pid, a); if (e) toast(e); else changed(); return; }
    pending = { t: 'act', p: pid, id: newId(8), a, at: Date.now() }; net.send('h', pending); render();
  }
  function clock() {
    const a = document.querySelector('.av.on'); if (!a || !P || !P.g) return;
    const T = P.opts.time * 1000, l = Math.max(0, (P.left || 0) - (Date.now() - P.at));
    a.classList.toggle('timed', !!(T && P.left)); a.style.setProperty('--p', T && P.left ? l / T : 1); a.lastChild.textContent = T && P.left ? Math.ceil(l / 1000) : '';
  }
  setInterval(() => {
    clock();
    if (S) return tick();
    if (!net) return;
    if (pending && Date.now() - pending.at > 1800) { pending.at = Date.now(); net.send('h', pending); }
    netBadge();
    if (!P && Date.now() - heard > 15000 && !$('home').hidden) say(net.up ? 'ما لقينا الغرفة. تأكد من الرمز، ومن إن صاحبها فاتح الصفحة.' : 'النت ما وصل للخادم. تأكد من اتصالك.');
  }, 250);
  setInterval(() => { if (!S) hi(); }, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (S) tick(); else hi(); awake(); } });
  let lock = null;
  async function awake() { try { if ((S || net) && !document.hidden) lock = await navigator.wakeLock.request('screen'); } catch { /* غير مدعوم */ } }

  function onState(d) {
    if (d.full) { say('الغرفة كاملة، أربعة لاعبين.'); show('home'); if (net && !S) { net.close(); net = null; } P = null; return; }
    if (P && P.ep === d.ep && d.v < P.v) return;
    if (pending && d.ack && d.ack.id === pending.id) { if (d.ack.err) toast(d.ack.err); pending = null; }
    const first = !P; P = d; P.at = Date.now(); heard = Date.now(); clock(); render(first);
  }

  /* ================= الواجهة ================= */
  const memo = new WeakMap();
  const put = (el, h) => { if (memo.get(el) !== h) { memo.set(el, h); el.innerHTML = h; return true; } return false; };
  const show = id => { for (const x of ['home', 'lobby', 'game']) $(x).hidden = x !== id; };
  const say = t => { $('homeErr').textContent = t; };
  const myName = () => cleanName($('name').value) || 'لاعب';
  let toastT = 0, toastS = '';
  function toast(t) { toastS = t; clearTimeout(toastT); toastT = setTimeout(() => { toastS = ''; netBadge(); }, 3000); netBadge(); }
  function netBadge() {
    let t = toastS;
    if (!t && !solo && net) t = !net.up ? 'الاتصال مقطوع، نحاول نرجع' : !S && P && Date.now() - heard > 11000 ? 'صاحب الغرفة انقطع، ننتظره يرجع' : '';
    put($('net'), esc(t));
  }
  let ctx = null, sound = store.get('snd') !== false;
  /* أصوات الورق: ملف إذا موجود في pack.js، وإلا صوت احتكاك مولد هنا */
  function hiss(at, len, freq, vol) {
    const n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.4) * Math.min(1, i / (n * .06));
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .7; g.gain.value = vol;
    s.connect(f).connect(g).connect(ctx.destination); s.start(ctx.currentTime + at);
  }
  // ملفات الصوت تتحمل بعد أول لمسة، لأن الجوال ما يسمح بالصوت قبلها
  const files = {};
  async function wake() {
    try {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); } else ctx = new AudioContext();
      if (wake.done) return; wake.done = true;
      for (const [k, f] of Object.entries((self.BALOOT_PACK || {}).sounds || {})) fetch(f).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b)).then(b => { files[k] = b; }).catch(() => { });
    } catch { /* بدون صوت */ }
  }
  document.addEventListener('pointerdown', wake); document.addEventListener('keydown', wake);
  function sfx(k) {
    if (!sound) return;
    if (k === 'play') k = ['play', 'play2', 'play3'].filter(x => files[x])[Math.floor(Math.random() * 3)] || k;
    if (files[k]) { try { const s = ctx.createBufferSource(); s.buffer = files[k]; s.connect(ctx.destination); s.start(); } catch { /* بدون صوت */ } return; }
    try {
      ctx = ctx || new AudioContext();
      if (k === 'play') { hiss(0, .05, 3200, .5); hiss(.03, .09, 700, .9); }
      if (k === 'deal') for (let i = 0; i < 5; i++) hiss(i * .09, .08, 2600 + i * 120, .45);
      if (k === 'take') hiss(0, .26, 1500, .4);
      if (k === 'boom') { beep(62, .9, .5); hiss(0, .7, 220, 1.4); }
    } catch { /* بدون صوت */ }
  }
  function beep(f, d, v) {
    if (!sound) return;
    try { ctx = ctx || new AudioContext(); const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(v, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + d); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + d); } catch { /* بدون صوت */ }
  }

  let ui = { tip: null, why: '', off: new Set(), says: [0, 0, 0, 0], round: -1, key: '', n: 0, turn: false };
  function render(first) {
    if (!P) return;
    netBadge();
    if (!P.started) { closeAll('result'); ui.round = -1; show('lobby'); return lobby(); }
    show('game'); game(first);
  }
  function closeAll(...ids) { ids.forEach(i => $(i).open && $(i).close()); }

  function lobby() {
    const n = P.seats.filter(x => !x.bot).length, boss = P.host === P.me;
    $('roomCode').textContent = code || 'بدون نت';
    document.querySelector('.share').hidden = solo;
    const link = location.origin + location.pathname + '#' + code;
    $('wa').href = 'https://wa.me/?text=' + encodeURIComponent('تعال العب بلوت معنا: ' + link);
    put($('seats'), P.seats.map((x, i) => `<button data-sit="${i}" class="p${i} t${i % 2}${x.bot ? ' free' : ''}${i === P.me ? ' me' : ''}">${x.bot ? 'اجلس هنا' : esc(x.name)}<small>${i === P.me ? 'أنت' : x.bot ? 'كمبيوتر إذا ما جاه أحد' : !x.on ? 'انقطع' : i === P.host ? 'صاحب الغرفة' : 'جاهز'}</small></button>`).join('') + `<p>المتقابلين<br>أخوياء</p>`);
    const s = P.swap;
    put($('swap'), !s ? '' : s.to === P.me ? `<span>${esc(P.seats[s.from].name)} يبي يبدل مكانه معك</span><button data-swap="1">موافق</button><button data-swap="">لا</button>`
      : s.from === P.me ? `<span>ننتظر موافقة ${esc(P.seats[s.to].name)}</span><button data-act="unswap">إلغاء</button>` : `<span>${esc(P.seats[s.from].name)} طلب يبدل مع ${esc(P.seats[s.to].name)}</span>`);
    put($('opts'), boss ? `<label>وقت الدور<select id="oTime">${[[20, '20 ثانية'], [40, '40 ثانية'], [60, 'دقيقة'], [0, 'مفتوح']].map(([v, t]) => `<option value="${v}"${v === P.opts.time ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label>الغلط والقيد<select id="oQaid"><option value="1"${P.opts.qaid ? ' selected' : ''}>مسموح، والخصم يقيد</option><option value=""${P.opts.qaid ? '' : ' selected'}>ممنوع الغلط</option></select></label>`
      : `<span>وقت الدور: ${P.opts.time ? P.opts.time + ' ثانية' : 'مفتوح'}، والقيد ${P.opts.qaid ? 'شغال' : 'مقفل'}</span>`);
    put($('lobbyBtns'), (boss ? `<button class="main" data-act="start">${n < 4 ? 'ابدأ، والكمبيوتر يكمل' : 'ابدأ اللعب'}</button><button data-act="draw">قرعة الفرق</button>` : '<p class="big">ننتظر صاحب الغرفة يبدأ</p>') + '<button data-open="rules">القوانين</button>' + `<button data-quit="1">اطلع</button>`);
  }

  const suitTxt = s => suitSVG(s);
  const label = o => ({ pass: 'بس', sun: P.g.b.mode === 'pri' && P.g.phase === 'bid' ? 'قبلك' : 'صن', ashkal: 'أشكل', confirm: 'أكد الحكم', double: 'دبل', three: 'ثري', four: 'فور', gahwa: 'قهوة' }[o.k] || '') + (o.k === 'hokum' ? 'حكم ' + suitTxt(o.suit) : '') + ((o.k === 'double' || o.k === 'four') && P.g.K.type === 'hokum' ? o.closed ? ' مقفول' : ' مفتوح' : '');
  const MULT = { 1: '', 2: ' دبل', 3: ' ثري', 4: ' فور' };
  function sortHand(h, K) {
    const reds = 'HD', by = {}; for (const c of h) (by[c[0]] = by[c[0]] || []).push(c);
    const b = Object.keys(by).filter(s => !reds.includes(s)), r = Object.keys(by).filter(s => reds.includes(s));
    const o = []; let big = b.length >= r.length ? b : r, sm = big === b ? r : b; while (big.length || sm.length) { if (big.length) o.push(big.shift()); if (sm.length) o.push(sm.shift()); }
    return o.flatMap(s => by[s].sort((x, y) => B.power(y, K || { type: 'sun' }, s) - B.power(x, K || { type: 'sun' }, s)));
  }
  const myTurn = g => ['bid', 'double', 'play'].includes(g.phase) && g.turn === P.me && !pending;

  function game(first) {
    const g = P.g, me = P.me, rel = s => (s - me + 4) % 4, K = g.K, mt = B.team(me), mine = myTurn(g);
    const key = [g.rounds.length, g.phase, g.turn, g.tricks.length, g.trick.length, g.b && g.b.mode, g.b && g.b.r].join();
    if (key !== ui.key) { ui.tip = null; ui.why = ''; ui.key = key; if (!g.tricks.length && !g.trick.length && g.phase === 'bid') ui.off.clear(); }
    $('us').textContent = g.scores[mt]; $('them').textContent = g.scores[1 - mt];
    put($('kind'), K ? (K.type === 'sun' ? 'صن' : 'حكم ' + suitTxt(K.suit)) + (K.gahwa ? ' قهوة' : MULT[K.mult]) + (K.closed ? ' مقفول' : '') + ' · ' + esc(P.seats[K.buyer].name) : g.b.r === 1 ? 'الدور الأول' : 'الدور الثاني');

    for (let s = 0; s < 4; s++) {
      const r = rel(s), el = $('s' + r), x = P.seats[s];
      if (!el.firstChild) el.innerHTML = '<div></div><div></div>';
      const on = ['bid', 'double', 'play'].includes(g.phase) && g.turn === s;
      el.className = (r ? 'seat ' + ['', 'right', 'top', 'left'][r] : 'meSeat') + ' t' + (B.team(s) === mt ? 0 : 1) + (on ? ' turn' : '') + (x.on ? '' : ' off');
      const n = g.counts[s], note = !x.on ? 'انقطع، يلعب عنه الكمبيوتر' : x.auto ? 'لعب تلقائي' : g.declN[s].length && !g.tricks.length ? g.declN[s].map(k => B.NAMES[k]).join(' و') : K && K.buyer === s ? 'المشتري' : x.bot ? 'كمبيوتر' : r === 2 ? 'خويك' : '';
      const said = g.phase === 'bid' && g.say[s] && ['بس', 'ولا', 'صن', 'حكم', 'أشكل', 'قبلك'].includes(g.say[s].t) ? g.say[s].t : '';
      const tags = `<div class="tags">${g.dealer === s ? '<em>الموزع</em>' : ''}${said ? `<span>${said}</span>` : ''}</div>`;
      put(el.children[0], (r ? `<div class="fan" style="--n:${n}">${Array.from({ length: n }, (_, i) => backSVG().replace('<svg', `<svg style="--i:${i}"`)).join('')}</div>` : '') +
        `<div class="who"><span class="av${on ? ' on' : ''}">${avatarSVG()}<i></i></span><b>${esc(x.name)}</b>${note ? `<small>${note}</small>` : ''}</div>${tags}`);
      const t = g.say[s];
      if (t && t.n !== ui.says[s]) { ui.says[s] = t.n; if (!first) sfx(t.t === 'سوا' ? 'sawa' : CHAT.includes(t.t) ? 'chat' : ''); if (!first) el.children[1].innerHTML = `<div class="say">${esc(t.t)}</div>`; }
      else if (!t) { ui.says[s] = 0; el.children[1].innerHTML = ''; }
    }

    put($('upcard'), g.phase === 'bid' || g.phase === 'redeal' ? `<div>${cardSVG(g.up)}</div>` : '');
    const tr = g.trick, win = tr.length === 4 ? B.winning(tr, K).s : -1, isNew = tr.length && tr.length !== ui.n;
    if (put($('trick'), tr.map((p, i) => `<div class="r${rel(p.s)}${p.s === win ? ' win' : ''}${isNew && i === tr.length - 1 ? ' new' : ''}" style="--z:${i};z-index:${i}">${cardSVG(p.c)}</div>`).join('')) && isNew) sfx('play'); else if (!tr.length && ui.n === 4) sfx('take');
    if (g.phase === 'bid' && ui.deal !== g.rounds.length + '-' + g.dealer) { ui.deal = g.rounds.length + '-' + g.dealer; sfx('deal'); }
    ui.n = tr.length;
    put($('shown'), g.tricks.length === 1 && g.phase !== 'result' ? g.shown.map(p => `<div>${B.NAMES[p.k]} · ${esc(P.seats[p.s].name)}<span>${p.cards.map(cardSVG).join('')}</span></div>`).join('') : '');

    // ورقي
    const hand = sortHand(g.hand, K), canPlay = mine && g.phase === 'play', ok = canPlay ? B.legal(g.hand, tr, K, me) : hand, mid = (hand.length - 1) / 2;
    $('hand').className = canPlay ? 'go' : '';
    put($('hand'), hand.map((c, i) => `<button data-c="${c}" style="--d:${i - mid}" aria-label="${AI.cardName(c)}" class="${ok.includes(c) ? '' : 'no'}${ui.tip === c ? ' tip' : ''}">${cardSVG(c)}</button>`).join(''));
    panel(g, mine, tr);

    $('qaidBtn').hidden = !P.opts.qaid; $('qaidBtn').disabled = !['play', 'trick', 'sawa'].includes(g.phase);
    $('sawaBtn').disabled = !(mine && B.canSawa(g, me)); $('hintBtn').disabled = !mine;
    const au = P.seats[me].auto; $('autoBtn').className = au ? 'on' : ''; $('autoBtn').textContent = au ? 'ألعب أنا' : 'العب عني';
    $('snd').textContent = sound ? 'الصوت' : 'صامت';
    if (mine && !ui.turn) beep(620, .22, .14); ui.turn = mine;
    results(g, mt);
  }

  function panel(g, mine, tr) {
    const why = ui.why ? `<p>${esc(ui.why)}</p>` : '', who = esc(P.seats[g.turn].name); let h = '';
    const btns = l => l.map(o => `<button data-do='${JSON.stringify(o)}' class="${o.k === 'pass' ? '' : 'main'}">${label(o)}</button>`).join('');
    if (g.phase === 'redeal') h = '<p>الكل قال ولا، نوزع من جديد</p>';
    else if (g.phase === 'sawa') {
      const s = g.sawa, vote = B.team(s.by) !== B.team(P.me) && !s.ok.includes(P.me) && !pending;
      h = `<p>${s.by === P.me ? 'قلت سوا، ننتظر الخصم' : esc(P.seats[s.by].name) + ' يقول سوا'}</p>${s.by === P.me ? '' : `<div class="cards">${sortHand(s.hand, g.K).map(cardSVG).join('')}</div>`}` + (vote ? `<button data-vote="1">صحيحة</button>${P.opts.qaid ? '<button class="main" data-vote="">قيد، ما هي سوا</button>' : ''}` : '');
    } else if (mine && g.phase === 'bid') h = (why || (g.b.mode === 'over' ? `<p>${esc(P.seats[g.b.hok.by].name)} شرى حكم. تبي تاخذها صن؟</p>` : g.b.mode === 'pri' ? `<p>${esc(P.seats[g.b.sun.by].name)} شرى صن، ولك الأولوية</p>` : g.b.mode === 'confirm' ? '<p>أكد الحكم أو اقلبها صن</p>' : '<p>دورك في الشراء</p>')) + btns(g.bids);
    else if (mine && g.phase === 'double') h = (why || `<p>${g.d.stage ? 'دبلوا عليك، ترفع؟' : 'تبي تدبل على المشتري؟'}</p>`) + btns(g.dbls);
    else if (mine) {
      const pr = g.tricks.length ? [] : B.projectsOf(g.hand, g.K.type);
      h = (why || `<p>${pr.length ? 'دورك. مشاريعك بتنعلن مع أول ورقة:' : tr.length ? 'دورك' : 'دورك، ابدأ الأكلة'}</p>`) + pr.map((p, i) => `<button data-pr="${i}" class="chip${ui.off.has(i) ? '' : ' on'}" aria-pressed="${!ui.off.has(i)}">${B.NAMES[p.k]} ${suitTxt(p.quad ? 'S' : p.cards[0][0]).repeat(p.quad ? 0 : 1)}${ui.off.has(i) ? ' (ما تنعلن)' : ''}</button>`).join('');
    } else if (['bid', 'double', 'play'].includes(g.phase)) h = `<p>${g.turn === P.me ? 'لحظة…' : 'الدور على ' + who}</p>`;
    put($('panel'), h);
  }

  function results(g, mt) {
    if (g.phase !== 'result' && g.phase !== 'over') { closeAll('result'); return; }
    const k = g.rounds.length + g.phase; if (ui.round === k) return; ui.round = k;
    const R = g.result, u = mt, t = 1 - mt, boss = P.host === P.me, N = i => esc(P.seats[i].name), us = R.winner === u;
    const row = (n, a) => `<tr><th>${n}</th><td>${a[u] || 0}</td><td>${a[t] || 0}</td></tr>`;
    const over = R.over !== null, head = over ? (R.over === u ? 'فزتوا بالجلسة!' : 'راحت عليكم الجلسة') : R.qaid ? 'قيد!' : R.kab !== null ? 'كبوت!' : R.buyerWon ? 'نجح المشتري' : 'خسر المشتري';
    const why = R.qaid ? (R.qaid.type === 'sawa' ? (R.qaid.right ? `سوا ${N(R.qaid.target)} ما كانت صحيحة` : `سوا ${N(R.qaid.target)} صحيحة، والقيد على ${N(R.qaid.by)}`) : R.qaid.right ? `${N(R.qaid.by)} قيد ${N(R.qaid.target)}: ${VIOL[R.qaid.type]}` : `${N(R.qaid.by)} قيد ${N(R.qaid.target)} غلط`)
      : `${N(R.buyer)} شرى ${R.type === 'sun' ? 'صن' : 'حكم ' + AI.SN[R.suit]}${R.gahwa ? ' قهوة' : MULT[R.mult]}${R.sawa !== null ? '، وانتهت بسوا ' + N(R.sawa) : ''}`;
    $('result').innerHTML = `${R.kab !== null || R.qaid ? `<div class="blast"><svg viewBox="0 0 300 120" aria-hidden="true"><path d="M60 45L38 30L30 34L12 14M38 30L42 10L30 2M55 75L30 82L24 98L6 104M240 40L262 26L258 8M262 26L286 18M250 78L276 86L282 106M276 86L298 80M150 96L146 112L156 119"/></svg><b>${R.qaid ? 'قيد' : 'كبوت'}</b></div>` : `<h2>${head}</h2>`}<p>${over ? head + ' ' : ''}${why}. ${R.pts[u] === R.pts[t] ? 'تعادلتوا بالنقاط' : R.pts[u] > R.pts[t] ? 'الجولة لكم' : 'الجولة لهم'}.</p><table><thead><tr><th></th><th>لنا</th><th>لهم</th></tr></thead><tbody>${R.qaid ? '' : row('الأكلات', R.raw.map((x, i) => x - (R.ground === i ? 10 : 0))) + row('الأرض', [0, 1].map(i => R.ground === i ? 10 : 0))}${row('المشاريع', R.proj.map(x => x * (R.type === 'sun' ? 5 : 10)))}${row('البلوت', R.bal.map(x => x * 10))}<tr class="sum"><th>النتيجة</th><td>${R.pts[u]}</td><td>${R.pts[t]}</td></tr><tr class="sum"><th>المجموع</th><td>${g.scores[u]}</td><td>${g.scores[t]}</td></tr></tbody></table>
      <div class="btns">${over ? (boss ? '<button class="main" data-act="rematch">جلسة جديدة</button><button data-act="lobby">غيّروا الفرق</button>' : '<p>ننتظر صاحب الغرفة يبدأ جلسة جديدة</p>') : boss ? '<button class="main" data-act="next">الجولة الجاية</button>' : '<button data-close="1">تمام</button>'}</div>`;
    closeAll('ask', 'qaid', 'chat', 'more', 'sheet'); if (!$('result').open) $('result').showModal();
    if (R.kab !== null || R.qaid) sfx('boom'); else if (us && files.win) sfx('win'); else beep(us ? 780 : 240, .4, .15);
  }

  const open = {
    rules() { }, chat() { $('chat').innerHTML = `<h2>تعابير</h2><div class="grid">${CHAT.map((t, i) => `<button data-chat="${i}">${t}</button>`).join('')}</div><form method="dialog"><button>سكر</button></form>`; },
    sheet() {
      const g = P.g, u = B.team(P.me), s = [0, 0];
      $('sheet').innerHTML = `<h2>النشرة</h2><table><thead><tr><th>الجولة</th><th>لنا</th><th>لهم</th></tr></thead><tbody>${g.rounds.map(r => { s[0] += r.pts[u]; s[1] += r.pts[1 - u]; return `<tr><td>${r.type === 'sun' ? 'صن' : 'حكم'}${MULT[r.mult]}${r.qaid ? '، قيد' : r.kab ? '، كبوت' : ''}</td><td>${r.pts[u]}</td><td>${r.pts[1 - u]}</td></tr>`; }).join('') || '<tr><td colspan="3">ما انتهت أي جولة للحين</td></tr>'}<tr class="sum"><td>المجموع</td><td>${g.scores[u]}</td><td>${g.scores[1 - u]}</td></tr></tbody></table>${g.tricks.length ? `<h3>آخر أكلة</h3><div class="cards">${g.tricks[g.tricks.length - 1].cards.map(p => cardSVG(p.c)).join('')}</div>` : ''}<p class="note">الفوز من 152.</p><form method="dialog"><button>سكر</button></form>`;
    },
    more() {
      $('more').innerHTML = `<h2>المزيد</h2>${solo ? '' : `<p>رمز الغرفة: <b dir="ltr">${code}</b></p>`}<div class="grid">${solo ? '' : '<button data-copy="1">انسخ الرابط</button>'}<button data-open="rules">القوانين</button>${P.host === P.me ? '<button data-act="lobby">غيّر الفرق</button>' : ''}<button data-quit="1">اطلع</button></div>${P.host === P.me ? '<p class="note">تغيير الفرق ينهي الجلسة الحالية. خل صفحتك مفتوحة، لأن اللعب ماشي من جهازك.</p>' : ''}<form method="dialog"><button>سكر</button></form>`;
    }
  };
  let qd = { target: null, type: null };
  function qaidDialog() {
    const foes = [B.next(P.me), (P.me + 3) % 4];
    $('qaid').innerHTML = `<h2>قيدها</h2><p>مين غلط؟</p><div class="grid">${foes.map(i => `<button data-qt="${i}" class="${qd.target === i ? 'on' : ''}">${esc(P.seats[i].name)}</button>`).join('')}</div><h3>وش سوى؟</h3><div class="grid">${['revoke', 'notrump', 'noover', 'closed'].filter(k => k === 'revoke' || P.g.K.type === 'hokum').map(k => `<button data-qk="${k}" class="${qd.type === k ? 'on' : ''}">${VIOL[k]}</button>`).join('')}</div><p class="note">إذا طلع القيد غلط تروح الجولة لهم.</p><div class="btns"><button class="main" data-q="1" ${qd.target === null || !qd.type ? 'disabled' : ''}>قيد</button><button data-close="1">تراجع</button></div>`;
    if (!$('qaid').open) $('qaid').showModal();
  }
  function playCard(c) { act({ k: 'play', c, proj: P.g.tricks.length ? undefined : B.projectsOf(P.g.hand, P.g.K.type).map((_, i) => i).filter(i => !ui.off.has(i)) }); }
  function copyLink(b) {
    const t = location.origin + location.pathname + '#' + code, was = b.textContent;
    navigator.clipboard.writeText(t).then(() => { b.textContent = 'تم النسخ'; }, () => { b.textContent = 'الرمز: ' + code; });
    setTimeout(() => { b.textContent = was; }, 1800);
  }
  function quit() { if (S) { store.set('host', null); S = null; } else if (net) act({ k: 'leave' }); setTimeout(() => { location.href = location.pathname + location.search; }, 350); }

  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; if (!b.dataset.c) sfx('click'); const d = b.dataset, dlg = b.closest('dialog');
    if (d.open) { if (dlg) dlg.close(); open[d.open](); $(d.open).showModal(); }
    else if (d.sit) { if (+d.sit !== P.me) act({ k: 'sit', i: +d.sit }); }
    else if (d.swap !== undefined) act({ k: 'swap', ok: !!d.swap });
    else if (d.act) { if (dlg) dlg.close(); act({ k: d.act }); }
    else if (d.do) act(JSON.parse(d.do));
    else if (d.vote !== undefined) act({ k: 'vote', ok: !!d.vote });
    else if (d.pr) { ui.off.has(+d.pr) ? ui.off.delete(+d.pr) : ui.off.add(+d.pr); render(); }
    else if (d.chat) { act({ k: 'chat', i: +d.chat }); dlg.close(); }
    else if (d.qt) { qd.target = +d.qt; qaidDialog(); }
    else if (d.qk) { qd.type = d.qk; qaidDialog(); }
    else if (d.q) { dlg.close(); act({ k: 'qaid', ...qd }); }
    else if (d.anyway) { dlg.close(); if (P.g.hand.includes(d.anyway) && myTurn(P.g)) playCard(d.anyway); }
    else if (d.close) dlg.close();
    else if (d.copy || b.id === 'copy') copyLink(b);
    else if (d.quit) quit();
    else if (d.c) {
      const g = P.g; if (g.phase !== 'play' || !myTurn(g)) return;
      const v = B.violation(d.c, g.hand, g.trick, g.K, P.me);
      if (!v) return playCard(d.c);
      const msg = { revoke: 'عندك من نفس النوع ولازم تتبعه.', notrump: 'الأكلة للخصم ولازم تدق بحكم.', noover: 'لازم تكبر بالحكم.', closed: 'الحكم مقفول، ما تبدأ بحكم.' }[v];
      $('ask').innerHTML = `<h2>هذي مخالفة</h2><p>${msg}${P.opts.qaid ? ' تقدر تلعبها، بس لو انتبهوا وقيدوك تروح الجولة.' : ''}</p><div class="btns"><button class="main" data-close="1">ألعب غيرها</button>${P.opts.qaid ? `<button data-anyway="${d.c}">ألعبها بكيفي</button>` : ''}</div>`;
      sfx('error'); $('ask').showModal();
    }
  });
  $('qaidBtn').onclick = () => { qd = { target: null, type: null }; qaidDialog(); };
  $('sawaBtn').onclick = () => act({ k: 'sawa' });
  $('hintBtn').onclick = () => { const h = AI.hint(P.g); if (h) { ui.why = h.why; ui.tip = h.a.c || null; render(); } };
  $('autoBtn').onclick = () => act({ k: 'auto', on: !P.seats[P.me].auto });
  $('snd').onclick = () => { sound = !sound; store.set('snd', sound); render(); };
  $('opts').addEventListener('change', () => act({ k: 'opts', time: +$('oTime').value, qaid: !!$('oQaid').value }));
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d && d.id !== 'result') d.close(); }));

  /* البداية */
  const readCode = () => location.hash.slice(1).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const needName = () => { if (cleanName($('name').value)) { store.set('name', myName()); return true; } say('اكتب اسمك أول.'); $('name').focus(); return false; };
  const guard = f => f().catch(() => say('المتصفح ما قدر يفتح الاتصال. افتح الرابط من كروم أو سفاري.'));
  $('create').onclick = () => { if (needName()) { solo = false; code = newId(6); guard(() => openRoom()); } };
  $('solo').onclick = () => { solo = true; code = ''; if (!cleanName($('name').value)) $('name').value = 'أنا'; guard(() => openRoom()); };
  $('enter').onclick = () => { code = $('code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (code.length !== 6) return say('رمز الغرفة ست خانات.'); if (needName()) guard(joinRoom); };
  $('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('enter').click(); });
  $('name').value = store.get('name') || ''; $('code').value = readCode();
  $('fan').innerHTML = ['HQ', 'SK', 'HA', 'DJ'].map((c, i) => cardSVG(c).replace('<svg', `<svg style="--i:${i}"`)).join('');
  const old = store.get('host');
  show('home');
  if (old && !old.solo && old.code === readCode()) { code = old.code; guard(() => openRoom(old)); }
  else if (readCode()) { $('enter').className = 'main'; $('create').className = ''; if (store.get('room') === readCode() && $('name').value) { code = readCode(); guard(joinRoom); } else say('وصلك رابط غرفة. اكتب اسمك واضغط ادخل.'); }
  addEventListener('hashchange', () => { if (!P && !net) $('code').value = readCode(); });
  addEventListener('pagehide', () => { if (P && !solo) store.set('room', code); });
}
