/* النقاط والمستويات والشارات والمظاهر: حساب فقط، بدون واجهة. يشتغل في المتصفح وفي node للاختبار. */
(function (root) {
  // مجموع النقاط اللازم لكل مستوى: 2=100، 3=300، 5=1000، 10=4500، 20=19000
  const needOf = l => 50 * l * (l - 1), MAX = 50;
  const levelOf = xp => { let l = 1; while (l < MAX && xp >= needOf(l + 1)) l++; return l; };
  const TITLES = [[1, 'مبتدئ'], [5, 'لاعب ماهر'], [10, 'محترف'], [15, 'خبير'], [20, 'أسطورة الجلسة']];
  const titleOf = l => TITLES.filter(t => l >= t[0]).pop()[1];

  // المظاهر: رقم المستوى اللي يفتحها
  const AV = [['me', 'صورتي', 1], ['avatar', 'الأساسية', 1], ['S', 'سبيت', 2], ['H', 'هاص', 3], ['D', 'ديمن', 4], ['C', 'شيريا', 5], ['J', 'الخنجر', 7], ['Q', 'العقد', 9], ['K', 'التاج', 12]].map(([id, n, lv]) => ({ id, n, lv }));
  const BACK = [['0', 'الأساسي', 1], ['1', 'أخضر', 3], ['2', 'أزرق', 6], ['3', 'بنفسجي', 10], ['4', 'ذهبي', 15]].map(([id, n, lv]) => ({ id, n, lv }));
  const RUG = [['0', 'الأساسية', 1], ['1', 'خضراء', 4], ['2', 'زرقاء', 8], ['3', 'بنفسجية', 13], ['4', 'ليلية', 18]].map(([id, n, lv]) => ({ id, n, lv }));
  // المتجر: ذهب اللعبة فقط، ولا يُشترى بمال. كل 10 نقاط = ذهبة
  const shop = l => l.map(([id, n, price]) => ({ id, n, lv: 1, price }));
  BACK.push(...shop([['5', 'برتقالي', 30], ['6', 'أسود', 60], ['7', 'لؤلؤي', 100]]));
  RUG.push(...shop([['5', 'برتقالية', 30], ['6', 'لؤلؤية', 60], ['7', 'فيروزية', 100]]));
  const RING = [{ id: '0', n: 'بلا إطار', lv: 1 }, ...shop([['1', 'ذهبي', 20], ['2', 'زمردي', 50], ['3', 'ياقوتي', 90], ['4', 'لؤلؤي', 150]])];
  const KINDS = { av: AV, ring: RING, back: BACK, rug: RUG };
  const PACKS = [['joke', 'مزاح', 15, ['أين التركيز؟', 'لا تزعل', 'هذه هدية مني', 'القهوة عليك']], ['hype', 'حماس', 25, ['لا يوقفنا أحد', 'هذه جولتنا', 'شدّوا الهمة', 'فوز نظيف']], ['calm', 'مجاملة', 25, ['لعبة موفقة', 'تستاهل الفوز', 'شكرًا يا شريكي', 'نعيدها مرة أخرى']]].map(([id, n, price, l]) => ({ id, n, price, l }));
  const item = k => { const [t, id] = String(k).split(':'); return (t === 'say' ? PACKS : KINDS[t] || []).find(x => x.id === id && x.price); };
  const gold = p => Math.floor(p.xp / 10) - p.buy.reduce((s, k) => s + item(k).price, 0);
  function buy(p, k) { const x = item(k); if (!x || p.buy.includes(k) || gold(p) < x.price) return false; p.buy.push(k); return true; }

  const BADGES = [
    ['win1', 'أول فوز', 'فز بجلسة كاملة', p => p.wins >= 1], ['win10', 'عشر جلسات', 'فز بعشر جلسات', p => p.wins >= 10], ['win50', 'خمسون جلسة', 'فز بخمسين جلسة', p => p.wins >= 50],
    ['streak3', 'ثلاث متتالية', 'فز بثلاث جلسات متتالية', p => p.best >= 3], ['kab1', 'كبوت', 'اربح كل الأكلات في جولة', p => p.kab >= 1], ['kab10', 'ملك الكبوت', 'عشر جولات كبوت', p => p.kab >= 10],
    ['sawa5', 'سوا', 'خمس مرات سوا صحيحة', p => p.sawa >= 5], ['qaid1', 'العين الساهرة', 'قيد صحيح على خصمك', p => p.qaid >= 1], ['proj10', 'صاحب مشاريع', 'عشرة مشاريع محسوبة', p => p.proj >= 10],
    ['four', 'أربعمئة', 'مشروع أربع إكك في الصن', p => p.four >= 1], ['gahwa', 'قهوة', 'اكسب جولة قهوة', p => p.gahwa >= 1], ['friend', 'شريك النجاح', 'فز بجلسة وشريكك لاعب حقيقي', p => p.friend >= 1]
  ].map(([id, n, how, ok]) => ({ id, n, how, ok }));

  const NUM = ['xp', 'matches', 'wins', 'rounds', 'kab', 'sawa', 'qaid', 'proj', 'four', 'gahwa', 'friend', 'streak', 'best'];
  const blank = () => ({ ...Object.fromEntries(NUM.map(k => [k, 0])), badges: [], buy: [], eq: { av: 'avatar', ring: '0', back: '0', rug: '0' }, last: '' });
  const own = (p, kind, id) => { const x = KINDS[kind].find(y => y.id === id); return !!x && (x.price ? p.buy.includes(kind + ':' + id) : levelOf(p.xp) >= x.lv); };
  /* أي بيانات جاية من التخزين أو الخادم تتنظف هنا */
  function clean(d) {
    const p = blank(); if (!d || typeof d !== 'object') return p;
    for (const k of NUM) p[k] = Math.min(1e7, Math.max(0, Math.floor(Number(d[k]) || 0)));
    if (Array.isArray(d.badges)) p.badges = BADGES.map(b => b.id).filter(b => d.badges.includes(b));
    if (Array.isArray(d.buy)) d.buy.slice(0, 40).forEach(k => buy(p, k));
    for (const k in KINDS) if (d.eq && own(p, k, d.eq[k])) p.eq[k] = d.eq[k];
    p.last = typeof d.last === 'string' ? d.last.slice(0, 40) : ''; return p;
  }
  function look(d) { // شكل اللاعب اللي يشوفه غيره
    d = d && typeof d === 'object' ? d : {}; const lv = Math.min(MAX, Math.max(1, Math.floor(Number(d.lv) || 1)));
    const ok = (l, id) => l.some(x => x.id === id && lv >= x.lv);
    const o = { lv, av: ok(AV, d.av) ? d.av : 'avatar', back: ok(BACK, d.back) ? d.back : '0' };
    if (d.ring !== '0' && ok(RING, d.ring)) o.ring = d.ring;
    if (o.av === 'me') { if (/^[a-f0-9]{16}$/.test(d.pic)) o.pic = d.pic; else o.av = 'avatar'; } // pic بصمة الصورة، والصورة نفسها تنرسل لحالها
    return o;
  }

  /* نهاية جولة. c: {key, me, R, mine: أنواع مشاريعي المحسوبة, people: لاعبين حقيقيين غيري, mate: خويي حقيقي, auto} */
  function award(p, c) {
    if (p.last === c.key) return null;
    p.last = c.key; if (c.auto) return { xp: 0, why: [], badges: [], auto: true };
    const R = c.R, t = c.me % 2, why = [], add = (n, w) => why.push([w, n]), before = levelOf(p.xp);
    p.rounds++; add(10, 'لعبت الجولة');
    if (R.winner === t) add(15, 'فزت بالجولة');
    if (R.kab === t) { p.kab++; add(20, 'كبوت'); }
    if (R.sawa === c.me) { p.sawa++; add(10, 'سوا صحيحة'); }
    if (R.qaid && R.qaid.by === c.me && R.qaid.right) { p.qaid++; add(15, 'قيد صحيح'); }
    if (c.mine.length) { p.proj += c.mine.length; if (c.mine.includes('four')) p.four++; add(10 * c.mine.length, 'مشاريع'); }
    if (R.gahwa && R.winner === t) p.gahwa++;
    if (R.over !== null) {
      p.matches++;
      if (R.over === t) { p.wins++; p.streak++; p.best = Math.max(p.best, p.streak); if (c.mate) p.friend++; add(60, 'فزت بالجلسة'); } else { p.streak = 0; add(25, 'أكملت الجلسة'); }
    }
    const xp = Math.round(why.reduce((a, x) => a + x[1], 0) * (c.people ? 1 : .5)); p.xp += xp;
    const badges = BADGES.filter(b => !p.badges.includes(b.id) && b.ok(p)); p.badges.push(...badges.map(b => b.id));
    const now = levelOf(p.xp), opened = Object.values(KINDS).flat().filter(x => x.lv > before && x.lv <= now);
    return { xp, why, badges, level: now > before ? now : 0, opened, half: !c.people };
  }
  const api = { needOf, levelOf, titleOf, KINDS, PACKS, item, gold, buy, BADGES, blank, clean, own, look, award, MAX };
  if (typeof module !== 'undefined') module.exports = api; else root.BalootProg = api;
})(this);
