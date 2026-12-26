/* الغرفة والواجهة. جهاز صاحب الغرفة يدير اللعب، والباقي يستقبلون اللي يخصهم فقط. */
{
  const B = Baloot, AI = BalootAI, $ = id => document.getElementById(id);
  const tag = new URLSearchParams(location.search).get('p') || '';   // للتجربة بأكثر من لاعب على جهاز واحد
  const store = { get(k) { try { return JSON.parse(localStorage.getItem('blt_' + k + tag)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('blt_' + k + tag, JSON.stringify(v)); } catch { /* عادي */ } } };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const newId = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[x % 31]).join('');
  const BOTS = [['أبو صالح', 'p4'], ['سعيدان', 'p2'], ['أبو نايف', 'p6'], ['الدحمي', 'p9'], ['أبو فهد', 'p1'], ['الأستاذ', 'p3'], ['الملثم', 'p5'], ['الصقار', 'p7'], ['أبو راشد', 'p10'], ['أبو سعود', 'p11'], ['أبو متعب', 'p12']];
  const drawBots = () => B.shuffle(BOTS.map((_, i) => i).filter(i => !S.seats.some(x => x && x.name === BOTS[i][0]))).slice(0, 4);
  const CHAT = ['العب يا صديقي', 'أحسنت!', 'هات الإكة', 'لا تستعجل', 'الله المستعان', 'ركّز معي', 'هذه عليك', 'حظ مبتدئين', 'لعب جميل', 'ماذا فعلت؟'];
  const VIOL = { revoke: 'لم يتبع النوع وهو لديه', notrump: 'لم يقطع ولديه حكم', noover: 'لم يلعب حكمًا أكبر', closed: 'بدأ بالحكم في المقفول', ikka: 'قال إكة وهناك أكبر منها', sawa: 'سوا' };
  const pid = store.get('pid') || newId(12); store.set('pid', pid);
  const cleanName = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 14);

  /* ================= ملف اللاعب: نقاط، مستوى، شارات، مظهر ================= */
  const PG = BalootProg, acc = makeAccount(self.BALOOT_DB || {}, store);
  const PICS = (self.BALOOT_PACK || { images: [] }).images, botPic = x => PICS.includes(x.pic) ? x.pic : 'bot';
  const slot = () => 'prof_' + (acc.user ? acc.user.id : 'guest');
  let prof = PG.clean(store.get(slot())), saveT = 0, saveMsg = '';
  const myLook = () => PG.look({ lv: PG.levelOf(prof.xp), av: prof.eq.av, back: prof.eq.back, ring: prof.eq.ring, pic: mine && mine.id });

  /* صورة اللاعب: مربع 192 بصيغة JPEG. تنعرف ببصمتها، وتنرسل مرة وحدة لكل واحد بالغرفة */
  const SIDE = 192, pics = new Map(), askedPic = {};
  const picId = async d => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(d))).slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('');
  function picBlob(d) { // نقبل JPEG بمقاسنا بالضبط، وغيره ينرفض
    if (typeof d !== 'string' || d.length > 40000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(d)) return null;
    let a; try { a = Uint8Array.from(atob(d.slice(23)), c => c.charCodeAt(0)); } catch { return null; }
    if (a[0] !== 255 || a[1] !== 216) return null;
    for (let i = 2; i + 8 < a.length && a[i] === 255;) {
      const m = a[i + 1]; if (m >= 0xC0 && m <= 0xC2) return a[i + 5] * 256 + a[i + 6] === SIDE && a[i + 7] * 256 + a[i + 8] === SIDE ? new Blob([a], { type: 'image/jpeg' }) : null;
      i += 2 + a[i + 2] * 256 + a[i + 3];
    }
    return null;
  }
  async function addPic(id, d) {
    if (pics.has(id)) return true; const b = picBlob(d); if (!b || await picId(d) !== id) return false;
    if (pics.has(id)) return true; if (pics.size > 40) { const k = pics.keys().next().value; URL.revokeObjectURL(pics.get(k).url); pics.delete(k); }
    pics.set(id, { d, url: URL.createObjectURL(b) }); return true;
  }
  const picSlot = () => 'pic_' + (acc.user ? acc.user.id : 'guest');
  let picErr = '', mine = null; // {id, d, ok: محفوظة في الحساب}
  const img = u => `<img src="${u}" alt="">`;
  const myFace = () => prof.eq.av === 'me' && mine && pics.has(mine.id) ? img(pics.get(mine.id).url) : avatarSVG(prof.eq.av);
  const faceOf = x => { const l = x.look; return l && l.pic && pics.has(l.pic) && !muteV.has(x.u) ? img(pics.get(l.pic).url) : avatarSVG(l && l.av); };
  const ringOf = l => l && l.ring && l.ring !== '0' ? ' g' + l.ring : '';
  async function loadMine() { const m = store.get(picSlot()); mine = m && await addPic(m.id, m.d) ? m : null; if (!mine && prof.eq.av === 'me') prof.eq.av = 'avatar'; applyLook(); }
  async function sendMine() { if (!acc.user || !mine || mine.ok) return; const m = mine, at = picSlot(); await acc.savePic(m.d); m.ok = true; store.set(at, m); }
  async function setPic(file) {
    picErr = '';
    let s; try { s = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { picErr = 'تعذّر فتح الصورة. جرّب صورة بصيغة JPG أو PNG.'; return drawMe(); }
    const c = document.createElement('canvas'), n = Math.min(s.width, s.height); c.width = c.height = SIDE;
    const x = c.getContext('2d'); x.fillStyle = '#fdf3df'; x.fillRect(0, 0, SIDE, SIDE); x.imageSmoothingQuality = 'high';
    x.drawImage(s, (s.width - n) / 2, (s.height - n) * .25, n, n, 0, 0, SIDE, SIDE); s.close();
    let d = '', q = .88; do { d = c.toDataURL('image/jpeg', q); q -= .15; } while (d.length > 40000 && q > .1);
    const id = await picId(d); if (!await addPic(id, d)) { picErr = 'تعذّر تجهيز الصورة. جرّب غيرها.'; return drawMe(); }
    mine = { id, d, ok: false }; store.set(picSlot(), mine); prof.eq.av = 'me'; saveProf(); applyLook(); drawMe();
    sendMine().catch(e => { saveMsg = 'لم تُحفظ الصورة في حسابك: ' + e.message; });
  }
  async function dropPic() {
    const had = mine; mine = null; store.set(picSlot(), null); if (prof.eq.av === 'me') prof.eq.av = 'avatar'; saveProf(); applyLook(); drawMe();
    if (acc.user && had) acc.savePic('').catch(e => { toast('ما زالت الصورة في حسابك: ' + e.message); });
  }
  const askPic = (id, go) => { if (id && !pics.has(id) && Date.now() - (askedPic[id] || 0) > 4000) { askedPic[id] = Date.now(); go(); } };
  function wantPics() { if (P && net && !S) P.seats.forEach(x => x.look && x.look.pic && askPic(x.look.pic, () => net.send('h', { t: 'getpic', p: pid, id: x.look.pic }))); }
  function saveProf() { store.set(slot(), prof); if (acc.user) { clearTimeout(saveT); saveT = setTimeout(cloudSave, 1200); } }
  async function cloudSave() {
    if (!acc.user) return; const at = slot();
    try { const d = await acc.save(cleanName($('name').value) || 'لاعب', prof); if (at !== slot()) return; const p = PG.clean(d); if (p.xp !== prof.xp && prof.last === p.last) { prof = p; store.set(at, prof); applyLook(); } saveMsg = 'محفوظة في حسابك'; }
    catch (e) { saveMsg = 'لم تُحفظ بعد: ' + e.message; }
    if ($('me').open && meTab === 'acc') drawMe();
  }
  async function cloudLoad() { // بعد الدخول: حساب جديد ياخذ إنجازات الضيف، والقديم يرجع محفوظه
    const guest = PG.clean(store.get('prof_guest')), here = PG.clean(store.get(slot())), d = await acc.load(), at = store.get(picSlot()), gp = store.get('pic_guest');
    if (d && d.pic && !(at && !at.ok)) store.set(picSlot(), { id: await picId(d.pic), d: d.pic, ok: true });
    else if (d && !d.pic && at && at.ok) store.set(picSlot(), null);
    else if (!d && gp) { store.set(picSlot(), gp); store.set('pic_guest', null); }
    if (d) { const p = PG.clean(d); prof = here.xp > p.xp ? here : p; (prof === p ? here : p).buy.forEach(k => PG.buy(prof, k)); if (d.name && !cleanName($('name').value)) { $('name').value = cleanName(d.name); store.set('name', $('name').value); } }
    else { prof = guest; store.set('prof_guest', PG.blank()); }
    store.set(slot(), prof); await loadMine(); await cloudSave(); await sendMine();
  }
  function applyLook() {
    document.body.dataset.rug = prof.eq.rug;
    const lv = PG.levelOf(prof.xp), pct = bar();
    put($('meChip'), `<span class="pfp${ringOf(prof.eq)}">${myFace()}</span><span class="t"><b>${PG.titleOf(lv)}، مستوى ${lv}</b><span class="bar"><i style="width:${pct}%"></i></span></span><span>ملفي</span>`);
    put($('mini'), [['النقاط', prof.xp], ['الذهب', PG.gold(prof)], ['الفوز', prof.wins], ['الشارات', prof.badges.length]].map(x => `<span><b>${x[1]}</b>${x[0]}</span>`).join(''));
    if (S) { const x = S.seats.find(y => y && y.pid === pid); if (x) { x.look = myLook(); tell(); } } else if (net) hi();
  }
  const bar = () => { const l = PG.levelOf(prof.xp), a = PG.needOf(l), b = PG.needOf(l + 1); return Math.min(100, Math.round((prof.xp - a) / (b - a) * 100)); };
  let meTab = 'look', topList = null, accMode = 'start', accErr = '', busy = false;
  function drawMe() {
    const lv = PG.levelOf(prof.xp), T = [['badges', 'الشارات'], ['look', 'المظهر']];
    const pick = (kind, title, pic) => `<h3>${title}</h3><div class="picks">${PG.KINDS[kind].filter(x => (x.id !== 'me' || mine) && (!x.price || PG.own(prof, kind, x.id))).map(x => { const ok = PG.own(prof, kind, x.id); return `<button data-eq="${kind}:${x.id}" aria-pressed="${prof.eq[kind] === x.id}" ${ok ? '' : 'disabled'}>${pic(x.id)}<span>${x.n}</span>${ok ? '' : `<small>مستوى ${x.lv}</small>`}</button>`; }).join('')}</div>`;
    const body = {
      badges: () => `<p class="stats">${[['الجلسات', prof.matches], ['الفوز', prof.wins], ['الجولات', prof.rounds], ['الكبوت', prof.kab]].map(x => `<span><b>${x[1]}</b>${x[0]}</span>`).join('')}</p><div class="badges">${PG.BADGES.map(b => { const has = prof.badges.includes(b.id); return `<div class="${has ? 'got' : ''}"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2l5 5 7-1 1 7 5 6-5 6-1 7-7-1-5 5-5-5-7 1-1-7-5-6 5-6 1-7 7 1Z"/><path d="M12 20l5.500 6L28.500 14"/></svg><div><b>${b.n}</b><small>${b.how}</small></div></div>`; }).join('')}</div>`,
      look: () => `<div class="up"><label class="file">${mine ? 'تغيير الصورة' : 'رفع صورة'}<input type="file" id="picFile" accept="image/*"></label>${mine ? '<button data-nopic="1">حذف صورتي</button>' : ''}</div><p class="bad" role="alert">${picErr}</p>` + pick('av', 'صورتك', id => `<span class="pfp">${id === 'me' ? img(pics.get(mine.id).url) : avatarSVG(id)}</span>`) + pick('ring', 'إطار الصورة', id => `<span class="pfp${ringOf({ ring: id })}">${myFace()}</span>`) + pick('back', 'ظهر أوراقك', id => `<span class="bk">${backSVG().replace('<svg', `<svg class="b${id}"`)}</span>`) + pick('rug', 'الأرضية', id => `<span class="rg r${id}"></span>`) + '<button class="wide" data-open="shop">المزيد في المتجر</button>' + '<p class="note">يرى صورتك وظهر أوراقك كل من يلعب معك. أما الأرضية فتظهر لك وحدك.</p>'
    };
    put($('me'), `<div class="mehead"><span class="pfp${ringOf(prof.eq)}">${myFace()}</span><div class="t"><h2>${esc(cleanName($('name').value) || 'لاعب')}</h2><b>${PG.titleOf(lv)}، مستوى ${lv}</b><span class="bar"><i style="width:${bar()}%"></i></span><small>${lv >= PG.MAX ? 'وصلت أعلى مستوى' : `باقي ${PG.needOf(lv + 1) - prof.xp} نقطة للمستوى ${lv + 1}`}</small></div></div><div class="tabs">${T.map(t => `<button data-me="${t[0]}" aria-pressed="${meTab === t[0]}">${t[1]}</button>`).join('')}</div><div class="mebody">${body[meTab]()}</div><div class="btns"><button data-close="1">إغلاق</button></div>`);
  }
  /* الدوري: نقاط الشهر بتوقيت الرياض، والدرجة حسب نقاط الشهر */
  const TIERS = [['بلاتينية', 3000], ['ذهبية', 1000], ['فضية', 300], ['برونزية', 0]];
  let cup = { when: 0, tier: 3 }, cupN = 0;
  async function loadTop() {
    const n = ++cupN; topList = null; if (acc.user) { let l; try { l = (cup.when < 2 ? await acc.league(cup.when) : await acc.top()) || []; } catch (e) { l = e.message; } if (n !== cupN) return; topList = l; const m = Array.isArray(l) && l.find(x => x.me); if (m && cup.when < 2 && !cup.touch) cup.tier = 4 - m.tier; }
    drawCup(); drawBoard();
  }
  const seg2 = (k, v, l) => `<div class="seg">${l.map((t, i) => `<button data-cup="${k}:${i}" aria-pressed="${v === i}">${t}</button>`).join('')}</div>`;
  function cupHTML() {
    if (!acc.user) return '<div class="nil"><p>سجّل دخولك لتدخل الدوري وترى ترتيبك.</p><button class="go" data-lg="start">تسجيل الدخول</button></div>';
    const all = cup.when > 1, l = !Array.isArray(topList) ? [] : all ? topList : topList.filter(x => x.tier === 4 - cup.tier), T = TIERS[cup.tier];
    const row = (x, i) => `<div class="rw${x.me ? ' me' : ''}"><i>${all ? i + 1 : +x.pos}</i><b>${esc(cleanName(x.name))}</b><small>مستوى ${PG.levelOf(+x.xp || 0)}</small><em>${+(all ? x.xp : x.pts) || 0}</em></div>`;
    return seg2('when', cup.when, ['هذا الشهر', 'الشهر الماضي', 'الكل']) + (all ? '' : `<div class="tiers">${TIERS.map((t, i) => `<button data-cup="tier:${i}" class="k${i}" aria-pressed="${cup.tier === i}">${t[0]}</button>`).join('')}</div><p class="note">${T[1] ? `للوصول إلى هذه الدرجة: ${T[1]} نقطة في الشهر` : 'يدخلها كل من لعب هذا الشهر بحسابه'}</p>`)
      + `<div class="lst">${!topList ? '<p class="nil">جارٍ تحميل القائمة…</p>' : typeof topList === 'string' ? `<p class="nil">${esc(topList)}</p>` : l.map(row).join('') || '<p class="nil">لا يوجد أحد في هذه القائمة بعد.</p>'}</div>`;
  }
  function drawCup() { if ($('cup').open || drawCup.on) put($('cup'), `<h2>الدوري</h2>${cupHTML()}<div class="btns"><button data-close="1">إغلاق</button></div>`); }
  /* المتجر */
  function drawShop() {
    const y = $('shop').scrollTop, G = PG.gold(prof), pic = { ring: id => `<span class="pfp${ringOf({ ring: id })}">${myFace()}</span>`, back: id => `<span class="bk">${backSVG().replace('<svg', `<svg class="b${id}"`)}</span>`, rug: id => `<span class="rg r${id}"></span>` };
    const one = (k, x, art) => { const key = k + ':' + x.id, has = prof.buy.includes(key), on = k !== 'say' && prof.eq[k] === x.id; return `<div class="it">${art}<b>${x.n}</b>${has ? k === 'say' ? '<small>في دردشتك</small>' : `<button data-eq="${key}" ${on ? 'disabled' : ''}>${on ? 'مستخدم' : 'استخدام'}</button>` : `<button class="buy" data-buy="${key}" ${G < x.price ? 'disabled' : ''}>${x.price} ذهب</button>`}</div>`; };
    $('shop').innerHTML = `<div class="hd"><h2>المتجر</h2><b class="gold">${G} ذهب</b></div><p>كل 10 نقاط من اللعب تساوي ذهبة. لا شيء هنا يُشترى بالمال، والشراء لا يُنقص نقاطك.</p>` + [['ring', 'إطار الصورة'], ['back', 'ظهر الأوراق'], ['rug', 'الأرضية']].map(([k, t]) => `<h3>${t}</h3><div class="its">${PG.KINDS[k].filter(x => x.price).map(x => one(k, x, pic[k](x.id))).join('')}</div>`).join('')
      + `<h3>عبارات الدردشة</h3><div class="its say3">${PG.PACKS.map(x => one('say', x, `<small>${x.l.join('، ')}</small>`)).join('')}</div><div class="btns"><button data-close="1">إغلاق</button></div>`; $('shop').scrollTop = y;
  }
  /* الأصدقاء: نبضة كل فترة تجيب من متصل والطلبات والدعوات */
  let pals = null, palErr = '', palAt = 0, palBusy = false; const oldInv = new Set(), asked2 = {};
  async function pulse(now) {
    if (!acc.user) { if (pals) { pals = null; drawPals(); } return; }
    if (palBusy || document.hidden || !now && Date.now() - palAt < (P ? 40000 : 20000)) return;
    palBusy = true; palAt = Date.now(); const who = slot();
    try { const d = await acc.social(P && !solo && !P.watch && P.opts.pub ? code : null, pref.seen); if (who === slot() && d) { pals = { inv: [], ...d }; palErr = ''; news(); } } catch (e) { palErr = e.message; }
    palBusy = false; drawPals();
  }
  function news() {
    for (const v of pals.inv) {
      const k = v.tag + v.room; if (!/^[A-Z0-9]{6}$/.test(v.room)) continue; asked2[k] = { ...v, at: Date.now() };
      if (P || document.querySelector('dialog[open]')) { toast(`وصلتك دعوة من ${cleanName(v.name)}. افتح الأصدقاء`); continue; }
      memo.delete($('ask')); $('ask').innerHTML = `<h2>دعوة إلى جلسة</h2><p>وصلتك دعوة للعب من ${esc(cleanName(v.name))}.</p><div class="btns"><button class="main" data-room="${v.room}">دخول</button><button data-close="1">ليس الآن</button></div>`; $('ask').showModal();
    }
  }
  function drawPals() {
    const n = pals ? pals.reqs.length : 0; $('palN').textContent = n || ''; if (!$('pals').open && !drawPals.on) return;
    const inv = Object.values(asked2).filter(v => Date.now() - v.at < 600000), here = P && !solo && !P.watch, V = $('palTag') ? $('palTag').value : '', F = document.activeElement === $('palTag');
    const face = x => `<span class="pfp">${avatarSVG(x.av && x.av !== 'me' && PG.KINDS.av.some(y => y.id === x.av) ? x.av : 'avatar')}</span>`, nm = x => `<span class="t"><b>${esc(cleanName(x.name))}</b><small>${x.on === undefined ? `مستوى ${PG.levelOf(+x.xp || 0)}` : x.on ? x.room ? 'في جلسة عامة' : 'متصل' : 'غير متصل'}</small></span>`;
    const ok = t => /^[A-Z0-9]{8}$/.test(t);
    const html = !acc.user ? '<h2>الأصدقاء</h2><p>سجّل دخولك لتضيف أصدقاءك وتدعوهم إلى جلستك.</p><div class="btns"><button class="main" data-lg="start">تسجيل الدخول</button><button data-close="1">إغلاق</button></div>'
      : `<h2>الأصدقاء</h2>${!pals ? `<p>${esc(palErr || 'جارٍ التحميل…')}</p>` : `<div class="mytag"><span>رمزك <b dir="ltr">${esc(pals.tag)}</b></span><button data-tagcopy="1">نسخ</button></div>
      <form id="palForm"><input id="palTag" maxlength="8" autocomplete="off" autocapitalize="characters" dir="ltr" aria-label="رمز صديقك" placeholder="رمز صديقك"><button class="main">إضافة</button></form>
      ${inv.length ? `<h3>دعوات</h3>${inv.map(v => `<div class="pal"><span class="t"><b>${esc(cleanName(v.name))}</b><small>دعوة إلى جلسة</small></span><button class="main" data-room="${v.room}" ${here ? 'disabled' : ''}>دخول</button></div>`).join('')}` : ''}
      ${n ? `<h3>طلبات جديدة</h3>${pals.reqs.filter(x => ok(x.tag)).map(x => `<div class="pal">${face(x)}${nm(x)}<button class="main" data-pal="yes:${x.tag}">قبول</button><button data-pal="no:${x.tag}">رفض</button></div>`).join('')}` : ''}
      <h3>أصدقاؤك</h3>${pals.friends.filter(x => ok(x.tag)).map(x => `<div class="pal${x.on ? ' on' : ''}">${face(x)}${nm(x)}${here ? `<button class="main" data-pal="inv:${x.tag}" ${x.on ? '' : 'disabled'}>دعوة</button>` : x.on && /^[A-Z0-9]{6}$/.test(x.room || '') && !P ? `<button class="main" data-room="${x.room}">دخول</button>` : ''}<button data-pal="ask:${x.tag}">حذف</button></div>`).join('') || '<p>لا يوجد أصدقاء بعد. أرسل رمزك لصديقك، أو اكتب رمزه هنا.</p>'}
      ${pals.sent.length ? `<h3>في انتظار الموافقة</h3>${pals.sent.filter(x => ok(x.tag)).map(x => `<div class="pal">${face(x)}${nm(x)}<button data-pal="no:${x.tag}">إلغاء</button></div>`).join('')}` : ''}`}<div class="btns"><button data-close="1">إغلاق</button></div>`;
    if (put($('pals'), html) && $('palTag')) { $('palTag').value = V; if (F) $('palTag').focus(); }
  }
  async function palDo(k, tg) {
    if (k === 'ask') { const x = pals.friends.find(y => y.tag === tg); memo.delete($('ask')); $('ask').innerHTML = `<h2>حذف ${esc(cleanName(x && x.name))}؟</h2><p>لن يرى أحدكما الآخر في قائمة الأصدقاء.</p><div class="btns"><button class="main" data-pal="no:${tg}">حذف</button><button data-close="1">تراجع</button></div>`; $('ask').showModal(); return; }
    try {
      if (k === 'inv') { await acc.friendInvite(tg, code); toast('أُرسلت الدعوة'); note('أُرسلت الدعوة، وتصله خلال نصف دقيقة'); return; }
      if (k === 'add') note({ sent: 'أُرسل الطلب', now: 'أصبحتما صديقين', self: 'هذا رمزك أنت', none: 'لا يوجد لاعب بهذا الرمز', full: 'اكتملت القائمة' }[await acc.friendAdd(tg)] || '');
      else await acc.friendSet(tg, k === 'yes');
      palAt = 0; palBusy = false; await pulse(true);
    } catch (e) { note(e.message); }
  }
  let noteT = 0; function note(t) { let el = $('pals').querySelector('.flash'); if (!$('pals').open) return toast(t); if (!el) { el = document.createElement('p'); el.className = 'flash'; el.setAttribute('role', 'status'); $('pals').append(el); } el.textContent = t; clearTimeout(noteT); noteT = setTimeout(() => el.remove(), 3500); }
  const refresh = () => { palAt = 0; pulse(true); if ($('me').open) drawMe(); if ($('cfg').open) drawCfg(); if (acc.user && wide()) loadTop(); else { topList = null; drawBoard(); } };
  /* الدخول وإنشاء الحساب */
  const ICO = { mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3ZM3 7l9 7 9-7"/></svg>', lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v10H5ZM8 11V8a4 4 0 0 1 8 0v3M12 15v2"/></svg>' };
  async function showCode() {
    const k = await acc.newCode(); memo.delete($('ask'));
    $('ask').innerHTML = `<h2>رمز الاستعادة</h2><p>احفظه في مكان آمن. إذا نسيت كلمة المرور فهو الطريقة الوحيدة لاستعادة حسابك، ولن يظهر مرة أخرى.</p><p class="rec" dir="ltr" id="recCode">${esc(k)}</p><div class="btns"><button class="main" data-codecopy="1">نسخ الرمز</button><button data-close="1">حفظته</button></div>`;
    if (!$('ask').open) $('ask').showModal(); if ($('cfg').open) drawCfg();
  }
  function drawLogin() {
    const st = accMode === 'start', nw = accMode === 'new', fg = accMode === 'forgot';
    $('login').innerHTML = `<div class="top"><b class="ttl">جلسة بلوت</b></div><div class="in">` + (st
      ? `<p>أنشئ حسابًا يحفظ نقاطك وشاراتك وصورتك، وتصل إليها من أي جهاز.</p>${acc.ready ? '<button class="go" data-lg="new">إنشاء حساب جديد</button><button data-lg="login">تسجيل الدخول</button>' : ''}<button data-lg="guest">اللعب ضيفًا</button>`
      : `<div class="hd"><h2>${fg ? 'استعادة الحساب' : nw ? 'إنشاء حساب جديد' : 'تسجيل الدخول'}</h2><button type="button" class="x" data-lg="guest" aria-label="إغلاق">&#10005;</button></div><form id="accForm"><label for="lgMail">البريد الإلكتروني</label><span class="fld">${ICO.mail}<input id="lgMail" name="email" type="email" dir="ltr" autocomplete="email" placeholder="name@example.com" required></span>${fg ? `<label for="lgCode">رمز الاستعادة</label><span class="fld">${ICO.lock}<input id="lgCode" name="code" dir="ltr" autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX" required></span>` : ''}<label for="lgPw">${fg ? 'كلمة المرور الجديدة' : 'كلمة المرور'}</label><span class="fld">${ICO.lock}<input id="lgPw" name="pw" type="password" dir="ltr" minlength="8" maxlength="72" autocomplete="${nw || fg ? 'new-password' : 'current-password'}" required></span>${nw ? '<p class="note">8 خانات أو أكثر. سيظهر لك بعدها رمز لاستعادة الحساب.</p>' : fg ? '<p class="note">الرمز ظهر لك عند إنشاء الحساب، أو أنشأته من الإعدادات.</p>' : '<button type="button" class="lnk" data-lg="forgot">نسيت كلمة المرور؟</button>'}<p class="bad" role="alert">${esc(accErr)}</p><button class="go" ${busy ? 'disabled' : ''}>${busy ? 'لحظة…' : fg ? 'تغيير كلمة المرور' : nw ? 'إنشاء الحساب' : 'دخول'}</button><button type="button" data-lg="${nw || fg ? 'login' : 'new'}">${fg ? 'رجوع إلى الدخول' : nw ? 'لدي حساب' : 'ليس لدي حساب'}</button></form>`) + '</div>';
  }
  /* الإعدادات: تنحفظ على الجهاز */
  const pref = { shade: true, sawa: false, ready: true, pre: true, buzz: true, say: true, ping: true, seen: true, ...(store.get('pref') || {}) };
  const applyPref = () => document.body.classList.toggle('noshade', !pref.shade);
  function drawCfg() {
    const sw = (k, t, s) => `<button class="sw" role="switch" data-pf="${k}" aria-checked="${k === 'snd' ? sound : pref[k]}"><span><b>${t}</b><small>${s}</small></span><i></i></button>`, y = $('cfg').scrollTop;
    $('cfg').innerHTML = `<section class="sec"><h3>التحكم في اللعب</h3>${sw('shade', 'تظليل الأوراق', 'تُعتَّم الأوراق التي لا يصح لعبها') + sw('ready', 'تجهيز الورقة', 'اختر ورقتك قبل دورك وتُلعب تلقائيًا') + sw('pre', 'تجهيز الشراء', 'اختر بس أو حكم أو صن قبل دورك') + sw('sawa', 'تأكيد السوا', 'سؤال قبل إعلان السوا') + sw('buzz', 'الاهتزاز', 'يهتز الجوال عندما يصل دورك')}</section>
      <section class="sec"><h3>التحكم في الصوت</h3>${sw('snd', 'كل أصوات اللعبة', 'لا يؤثر في أصوات اللاعبين بالميكروفون') + sw('say', 'نطق اللاعبين', 'حكم، صن، بس، والمشاريع') + sw('ping', 'تنبيه الدور', 'نغمة قصيرة عندما يصل دورك')}</section>
      <section class="sec"><h3>الحساب</h3>${!acc.ready ? '<p>إنجازاتك محفوظة على هذا الجهاز فقط.</p>' : acc.user ? `<p class="mail" dir="ltr">${esc(acc.user.email)}</p><p class="note">${esc(saveMsg || 'تُحفظ إنجازاتك في حسابك بعد كل جولة.')}</p>${sw('seen', 'ظهورك لأصدقائك', 'يرون أنك متصل، وجلستك إذا كانت عامة')}<button data-newcode="1">إنشاء رمز استعادة جديد</button><button data-out="1">تسجيل الخروج</button><button class="red" data-del="1">حذف الحساب</button>` : '<p>أنت تلعب ضيفًا، وإنجازاتك محفوظة على هذا الجهاز فقط.</p><button class="go" data-lg="new">إنشاء حساب جديد</button><button data-lg="login">تسجيل الدخول</button>'}</section>
      <section class="sec"><h3>المساعدة</h3><button data-open="rules">كيف تُلعب البلوت؟</button><button data-priv="1">الخصوصية</button></section><button class="back" data-close="1">عودة</button>`; $('cfg').scrollTop = y;
  }
  /* لوحة الشاشة العريضة: المتصدرون والغرف المفتوحة بجانب زر اللعب */
  const wide = () => matchMedia('(min-width:1180px) and (min-height:561px)').matches; let cur = '', bTab = 'top';
  function drawBoard() {
    if (cur !== 'home' || !wide()) return;
    const l = [...rooms].filter(([, r]) => Date.now() - r.at < 20000).sort((x, y) => (x[1].n > 3) - (y[1].n > 3) || x[1].st - y[1].st);
    const two = (r, i) => `<span class="tm"><small>${i ? 'الفريق الثاني' : 'الفريق الأول'}</small><span>${[i, i + 2].map(s => `<i>${avatarSVG(r.f[s] || 'seat')}</i>`).join('')}</span></span>`;
    const rms = () => l.map(([k, r]) => `<div class="rc"><b>${esc(r.nm || 'جلسة ' + r.h)}</b><p>${r.q ? 'لعب حر' : 'لعب محدود'}، ${r.v ? 'صوت وكتابة' : 'كتابة فقط'}</p><div>${two(r, 0)}<span class="md">${r.sc ? `<em dir="rtl"><span>${r.sc[0]}</span><span>${r.sc[1]}</span></em>` : `<small>${r.n} من 4</small>`}${r.n < 4 || !(r.st && r.w) ? `<button data-room="${k}" ${r.n > 3 ? 'disabled' : ''}>${r.n > 3 ? 'مكتملة' : 'دخول'}</button>` : ''}${r.st && r.w ? `<button class="eye" data-watch="${k}">شاهد</button>` : ''}</span>${two(r, 1)}</div></div>`).join('') || '<div class="nil"><p>لا توجد غرف عامة الآن.</p><button class="go" data-newroom="1">أنشئ غرفة</button></div>';
    put($('board'), `${bTab === 'top' ? cupHTML() : `<div class="lst">${rms()}</div>`}<div class="tabs"><button data-bt="top" aria-pressed="${bTab === 'top'}">الدوري</button><button data-bt="rooms" aria-pressed="${bTab === 'rooms'}">الغرف المفتوحة${l.length ? ` (${l.length})` : ''}</button></div>`);
  }
  /* نقاط الجولة، تنحسب مرة وحدة لكل جولة */
  function gain(g) {
    const me = P.seats[P.me], mate = P.seats[(P.me + 2) % 4], people = P.seats.filter((x, i) => !x.bot && i !== P.me).length;
    const r = PG.award(prof, { key: g.id + ':' + g.rounds.length, me: P.me, R: g.result, mine: g.shown.filter(x => x.s === P.me).map(x => x.k), people, mate: !mate.bot, auto: ui.auto || me.auto });
    if (r) { ui.gain = r; if (!r.auto) { saveProf(); applyLook(); } }
  }
  const gainHTML = () => { const r = ui.gain; return !r ? '' : r.auto ? '<p class="note">لعب الكمبيوتر هذه الجولة بدلًا منك، فلا نقاط فيها.</p>' : `<div class="gain"><b>+${r.xp} نقطة</b><small>${r.why.map(x => x[0]).join('، ')}${r.half ? '، والنصف فقط لأن اللعب ضد الكمبيوتر' : ''}</small><span class="bar"><i style="width:${bar()}%"></i></span>${r.level ? `<b>وصلت مستوى ${r.level}${r.opened.length ? ' وفُتح لك: ' + r.opened.map(x => x.n).join('، ') : ''}</b>` : ''}${r.badges.length ? `<b>شارة جديدة: ${r.badges.map(x => x.n).join('، ')}</b>` : ''}</div>`; };

  let S = null, net = null, P = null, code = '', heard = 0, pending = null, solo = false;

  /* ================= صاحب الغرفة ================= */
  const last = {}, acks = {}, asked = {};
  let due = 0, job = null, lastTick = Date.now();
  const human = i => S.seats[i];
  const live = i => human(i) && human(i).on && !human(i).auto;
  const nameOf = i => human(i) ? human(i).name : BOTS[S.bots[i]][0];

  /* المشاهدون: يشوفون الطاولة بدون أوراق أي أحد */
  const watchers = new Map(), canWatch = () => S.started && S.opts.watch !== false;
  const blind = g => Object.assign(g, { hand: [], bids: [], dbls: [] });
  function hostWatch(d) {
    if (S.seats.some(x => x && x.pid === d.p)) return;
    if (d.t === 'getpic') { const m = watchers.has(d.p) && pics.get(d.id); if (m && S.seats.some(y => y && y.look && y.look.pic === d.id)) net.send(d.p, { pic: { id: d.id, d: m.d } }); return; }
    if (!canWatch() || !watchers.has(d.p) && watchers.size >= 20) { watchers.delete(d.p); return net.send(d.p, { nowatch: !S.started ? 1 : canWatch() ? 3 : 2 }); }
    const nw = !watchers.has(d.p); watchers.set(d.p, Date.now());
    if (nw) tell(); else if (d.v !== S.v) net.send(d.p, payload(d.p, true)); else net.send(d.p, { pong: 1 });
  }
  function payload(p, eye) {
    const me = eye ? 0 : S.seats.findIndex(x => x && x.pid === p);
    if (me < 0) return { full: true, w: canWatch() };
    return {
      watch: !!eye, eyes: watchers.size, v: S.v, ep: S.ep, me, host: S.seats.findIndex(x => x && x.pid === S.host), opts: S.opts, started: S.started, swap: S.swap, end: S.end || null,
      seats: [0, 1, 2, 3].map(i => { const x = human(i); return { name: nameOf(i), bot: !x, on: !x || x.on, pic: x ? '' : BOTS[S.bots[i]][1], auto: !!(x && x.auto), afk: !!(x && x.afk), u: x ? x.u : '', look: x && x.look || null, vc: x && x.on && x.vc || null, mic: !!(x && x.mic) }; }),
      g: S.G ? eye ? blind(B.view(S.G, 0)) : B.view(S.G, me) : null, left: job && job.limit ? Math.max(0, due - Date.now()) : 0, ack: acks[p] || null
    };
  }
  const post = p => { if (p === pid) onState(payload(p)); else if (net) net.send(p, payload(p)); };
  function tell() { S.v++; store.set('host', S); S.seats.forEach(x => x && post(x.pid)); if (net) for (const w of watchers.keys()) net.send(w, payload(w, true)); }   // بدون لمس وقت الدور
  function changed() { if (!dropAfk()) { plan(); tell(); } }
  /* فات وقته مرتين ورا بعض: غائب ويلعب عنه الكمبيوتر، وإذا انتهت الجولة وهو غائب يطلع من الجلسة */
  function missed(i) { const x = human(i); if (!x) return; x.miss = (x.miss || 0) + 1; if (x.miss > 1 && !x.auto) { x.afk = x.auto = true; x.afkAt = S.G.rounds.length; } }
  const back2 = x => { x.miss = 0; if (x.afk) x.afk = x.auto = false; };
  function dropAfk() {
    if (!S.started || !S.G) return false;
    for (let i = 0; i < 4; i++) {
      const x = human(i); if (!x || !x.afk || S.G.rounds.length <= x.afkAt) continue;
      if (x.pid !== pid) { S.seats[i] = null; S.swap = null; if (S.end === x.u) S.end = null; S.out = [...(S.out || []), x.pid].slice(-20); net.send(x.pid, { kick: 1 }); continue; }
      // الغرفة شغالة من جهازي، فما أطلع منها وفيها أحد غيري
      if (S.seats.some(y => y && y !== x && y.on)) continue;
      if (S.opts.pub) { S.opts.pub = false; advert(); } store.set('host', null); history.replaceState(null, '', location.pathname + location.search); code = ''; leaveHere('انتهت الجلسة لأنك لم تلعب.'); return true;
    }
    return false;
  }
  const KICK = 'خرجت من الجلسة لأنك لم تلعب. اضغط دخول إذا أردت العودة.';
  /* رسائل الغرفة والتعارف الصوتي تمر على صاحب الغرفة */
  const seatOf = u => S.seats.find(x => x && x.u === u), sent = new Map(), lastMsg = {};
  function hostMsg(x, id, t) {
    t = cleanText(t); if (!t || typeof id !== 'string') return;
    let m = sent.get(id);
    if (!m) {
      if (Date.now() - (lastMsg[x.u] || 0) < 500) return;
      lastMsg[x.u] = Date.now(); m = { id, u: x.u, n: x.name, t }; sent.set(id, m); if (sent.size > 200) sent.delete(sent.keys().next().value);
      S.seats.forEach(y => y && y !== x && (y.pid === pid ? gotMsg(m) : net.send(y.pid, { msg: m })));
    }
    if (x.pid === pid) gotMsg(m); else net.send(x.pid, { msg: m });
  }
  function hostSig(from, to, d) {
    const y = seatOf(to); if (!y || !S.opts.voice || !seatOf(from)) return;
    if (y.pid === pid) voice.signal(from, d); else net.send(y.pid, { sig: { f: from, d } });
  }
  function plan() {
    job = null; const G = S.G; if (!G || !S.started) return;
    const at = (ms, run, limit) => { due = Date.now() + ms; job = { run, limit }; };
    const T = S.opts.time * 1000;
    if (G.phase === 'trick') at(1500, () => B.step(G));
    else if (G.phase === 'redeal') at(1700, () => B.step(G));
    else if (G.phase === 'result') at(G.result.over === null ? 15000 : 6000, () => B.nextRound(G));
    else if (G.phase === 'sawa') {
      const w = [0, 1, 2, 3].filter(i => B.team(i) !== B.team(G.sawa.by) && !G.sawa.ok.includes(i));
      const vote = i => () => B.act(G, i, { k: 'vote', ok: !G.opts.qaid || B.sawaValid(G.hands, G.sawa.by, G.K) });
      const b = w.find(i => !live(i));
      if (b !== undefined) at(1900, vote(b)); else at(T, () => { missed(w[0]); vote(w[0])(); }, true);
    } else if (['bid', 'double', 'play'].includes(G.phase)) {
      const s = G.turn, go = () => { const a = AI.choose(B.view(G, s)); if (live(s)) delete a.proj; if (!B.act(G, s, a)) throw Error('حركة غير صحيحة من الكمبيوتر'); };
      const v = G.phase === 'play' && G.viol.find(x => x.shown && !x.seen && [0, 1, 2, 3].some(i => !human(i) && B.team(i) !== B.team(x.seat)));
      if (v) { v.seen = true; if (Math.random() < .8) { const by = [0, 1, 2, 3].find(i => !human(i) && B.team(i) !== B.team(v.seat)); return at(1000, () => B.act(G, by, { k: 'qaid', target: v.seat, type: v.type })); } }
      if (!human(s)) at(G.phase === 'play' ? 950 : 1300, go);
      else if (!live(s)) at(human(s).auto ? 950 : 2500, go);
      else at(T, () => { go(); missed(s); }, true);
    }
  }
  function tick() {
    const now = Date.now(), gap = now - lastTick; lastTick = now;
    if (!S) return;
    if (job && now >= due) { const j = job; job = null; j.run(); changed(); if (!S) return; }
    if (gap > 6000) { for (const k in last) last[k] = now; return; } // الجهاز كان نايم
    let ch = false;
    S.seats.forEach((x, i) => {
      if (!x || x.pid === pid) return;
      const on = now - (last[x.pid] || 0) < 13000;
      if (on !== x.on) { x.on = on; ch = true; }
      // بعد 20 ثانية يلعب الكمبيوتر مكانه، ومكانه محفوظ له إذا رجع
      if (!on && now - (last[x.pid] || 0) > 20000) { if (S.started) S.gone = [...(S.gone || []).filter(y => y.i !== i), { ...x, i }]; if (S.end === x.u) S.end = null; S.seats[i] = null; S.swap = null; ch = true; }
    });
    let eye = false; for (const [w, at] of watchers) if (now - at > 13000) { watchers.delete(w); eye = true; }
    if (ch) changed(); else if (eye) tell();
  }
  const claims = {};
  function take(x, p) { const o = x.pid === p ? '' : x.pid; Object.assign(x, { pid: p, on: true, auto: false, afk: false, miss: 0, vc: null, mic: false }); last[p] = Date.now(); delete acks[p]; if (o) net.send(o, { moved: 1 }); }
  function hostGot(d) {
    if (!S || !d || typeof d.p !== 'string') return;
    if (d.t === 'watch' || d.t === 'getpic' && watchers.has(d.p)) return hostWatch(d);
    watchers.delete(d.p); last[d.p] = Date.now();
    let i = S.seats.findIndex(x => x && x.pid === d.p);
    if (i < 0) {
      if ((S.out || []).includes(d.p)) { if (d.t !== 'hi' || d.v) return net.send(d.p, { kick: 1 }); S.out = S.out.filter(q => q !== d.p); }
      if (d.t !== 'hi' || d.gone) return;
      const nm = cleanName(d.name) || 'ضيف', gone = S.started ? (S.gone || []).filter(x => !S.seats[x.i]) : [], back = (x, p) => { S.gone = S.gone.filter(y => y !== x); const { i: at, ...s } = x; S.seats[at] = s; take(s, p); changed(); };
      const g0 = gone.find(x => x.pid === d.p) || d.same && gone.find(x => (x.nm || x.name) === nm); if (g0) return back(g0, d.p);
      if (!d.other && gone.some(x => (x.nm || x.name) === nm)) return net.send(d.p, { who: nm });
      const twins = d.other ? [] : S.seats.filter(x => x && (x.nm || x.name) === nm), y = twins.find(x => !x.on) || twins[0];
      if (y) {
        const boss = y.pid === S.host, open = boss || y.on;
        if (d.same && !open) { take(y, d.p); return changed(); }
        if (d.same && !boss) { claims[d.p] = y.pid; net.send(y.pid, { claim: d.p }); }
        return net.send(d.p, { who: nm, boss, wait: !!d.same });
      }
      i = S.seats.findIndex(x => !x); if (i < 0) return post(d.p);
      let n = nm; if (S.seats.some(x => x && x.name === n)) n = n.slice(0, 12) + ' ٢';
      S.seats[i] = { pid: d.p, name: n, nm, on: true, auto: false, u: newId(6), look: PG.look(d.look) };
      return changed();
    }
    const x = S.seats[i];
    if (d.t === 'give') { if (claims[d.to] === d.p && x.pid !== S.host) { delete claims[d.to]; take(x, d.to); changed(); } return; }
    if (d.t === 'msg') return hostMsg(x, d.id, d.x);
    if (d.t === 'sig') return hostSig(x.u, d.to, d.d);
    if (d.t === 'getpic') { const m = pics.get(d.id); if (m && S.seats.some(y => y && y.look && y.look.pic === d.id)) net.send(d.p, { pic: { id: d.id, d: m.d } }); return; }
    if (d.t === 'pic') { if (x.look && x.look.pic === d.id && !pics.has(d.id)) addPic(d.id, d.d).then(ok => { if (!ok || !S) return; S.seats.forEach(y => y && y !== x && y.pid !== pid && net.send(y.pid, { pic: { id: d.id, d: d.d } })); render(); }); return; }
    if (d.t === 'hi' && x.look) askPic(x.look.pic, () => net.send(d.p, { want: x.look.pic }));
    if (d.t === 'hi') { const lk = PG.look(d.look); if (JSON.stringify(lk) !== JSON.stringify(x.look)) { x.look = lk; return tell(); } }
    if (d.t === 'hi') { const vc = S.opts.voice && typeof d.vc === 'string' ? d.vc.slice(0, 12) : null, mic = !!(vc && d.mic); if (vc !== (x.vc || null) || mic !== !!x.mic) { x.vc = vc; x.mic = mic; return tell(); } }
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
    if (a.k === 'leave') { if (boss) return 'لا يمكن ذلك'; S.seats[i] = null; S.swap = null; return null; }
    back2(S.seats[i]);
    if (a.k === 'auto') { S.seats[i].auto = !!a.on; return null; }
    if (!S.started) {
      if (a.k === 'sit' && a.i >= 0 && a.i < 4 && a.i !== i) { if (!S.seats[a.i]) swap(i, a.i); else S.swap = { from: i, to: a.i }; return null; }
      if (a.k === 'swap' && S.swap && S.swap.to === i) { if (a.ok) swap(S.swap.from, i); else S.swap = null; return null; }
      if (a.k === 'unswap' && S.swap && S.swap.from === i) { S.swap = null; return null; }
      if (a.k === 'draw') { B.shuffle(S.seats); S.swap = null; return null; }
      if (a.k === 'opts') { for (const k of ['qaid', 'voice', 'pub', 'watch']) if (typeof a[k] === 'boolean') S.opts[k] = a[k]; if (p === pid && typeof a.pub === 'boolean') store.set('pub', a.pub); if (!S.opts.voice) S.seats.forEach(x => { if (x) x.vc = null; }); advert(true); return null; }
      if (a.k === 'start') { S.gone = []; S.bots = drawBots(); S.G = B.newMatch({ qaid: S.opts.qaid }); S.started = true; S.swap = null; return null; }
      return 'لا يمكن ذلك الآن';
    }
    // تغيير الفرق وسط الجلسة ينهيها، فلازم يوافق لاعب ثاني
    const me = S.seats[i].u;
    if (a.k === 'agree') { if (!S.end || S.end === me) return 'لا يوجد طلب'; S.end = null; if (!a.ok) return null; a = { k: 'lobby' }; }
    else if (a.k === 'unend') { if (S.end === me) S.end = null; return null; }
    else if (a.k === 'lobby' && !['result', 'over'].includes(G.phase) && S.seats.some(x => x && x.u !== me && x.on)) { S.end = me; return null; }
    if (['lobby', 'rematch', 'next'].includes(a.k)) {
      if (a.k === 'rematch' && !(G.phase === 'over' || G.phase === 'result' && G.result.over !== null)) return null;
      S.end = null;
      if (a.k === 'next') { B.nextRound(G); return null; }
      if (a.k === 'lobby') { S.started = false; S.G = null; } else S.G = B.newMatch({ qaid: S.opts.qaid });
      S.seats.forEach(x => { if (x) { x.auto = x.afk = false; x.miss = 0; } }); return null;
    }
    return B.act(G, i, a) ? null : 'لا يمكنك لعبها الآن';
  }

  /* ================= الاتصال ================= */
  const tabs = self.BroadcastChannel ? new BroadcastChannel('blt' + tag) : { postMessage() { } };
  tabs.onmessage = e => { if (!solo && (S || net) && e.data === code) leaveHere('الغرفة مفتوحة الآن في صفحة أخرى. لإكمالها هنا اضغط دخول.'); };
  function leaveHere(t) {
    voice.leave(); talk(null); document.querySelectorAll('dialog[open]').forEach(d => d.close());
    if (net) net.close(); net = S = P = pending = null; watching = false; as = ''; $('code').value = code; show('home'); say(t);
  }
  /* الاسم موجود في الغرفة: نسأله هل هو نفسه، بدل ما يصير لاعبين */
  let as = ''; const refused = new Set();
  function onWho(d) {
    if (P) { voice.leave(); talk(null); document.querySelectorAll('dialog[open]').forEach(x => x.close()); P = pending = null; show('home'); }
    put($('ask'), `<h2>${d.wait ? 'في انتظار الصفحة الأخرى' : 'هل دخلت من قبل؟'}</h2><p>${d.boss ? `الاسم «${esc(d.who)}» لمنشئ الغرفة. إذا كنت أنت المنشئ فأكمل من صفحتك الأولى، لأن الغرفة تعمل منها.` : d.wait ? 'مكانك مفتوح في صفحة أخرى. وافق منها أو أغلقها، وستدخل تلقائيًا.' : `في الغرفة لاعب باسم «${esc(d.who)}».`}</p><div class="btns">${d.boss || d.wait ? '' : '<button class="main" data-as="same">هذا أنا، أعدني إلى مكاني</button>'}<button data-as="other">أنا لاعب آخر</button><button data-as="">تراجع</button></div>`);
    if (!$('ask').open) $('ask').showModal();
  }
  function onClaim(p) {
    if (refused.has(p) || $('ask').open) return;
    memo.delete($('ask')); $('ask').innerHTML = `<h2>هل تنتقل إلى صفحة أخرى؟</h2><p>يوجد طلب دخول باسمك من جهاز أو متصفح آخر.</p><div class="btns"><button data-give="${esc(p)}">هذا أنا، انقلني</button><button class="main" data-deny="${esc(p)}">لست أنا</button></div>`;
    $('ask').showModal();
  }
  let watching = false;
  async function openRoom(old, o) {
    watching = false; watchers.clear();
    if (!solo) { tabs.postMessage(code); if (old) { await new Promise(r => setTimeout(r, 200)); const z = store.get('host'); if (z && z.code === code) old = z; } }
    S = old || { ep: newId(4), v: 1, code, host: pid, seats: [{ pid, name: myName(), on: true, auto: false, u: newId(6), look: myLook() }, null, null, null], started: false, G: null, swap: null, opts: { time: 15, qaid: true, voice: true, pub: store.get('pub') !== false, ...(solo ? {} : o || {}) } };
    if (S.G && !S.G.claims) { S.G = null; S.started = false; }   // جلسة محفوظة من نسخة أقدم
    if (!Array.isArray(S.bots) || S.bots.length !== 4) S.bots = drawBots();
    S.opts.time = 15;
    if (S.opts.voice === undefined) S.opts.voice = true;
    S.seats.forEach(x => { if (x) { x.u = x.u || newId(6); x.vc = null; x.mic = false; } });
    S.solo = solo; S.seats.forEach(x => { if (x) last[x.pid] = Date.now(); });
    if (!solo) { location.hash = code; net = await connect(code, 'h', hostGot, netBadge); }
    changed(); awake();
  }
  const watchRoom = () => joinRoom(true);
  async function joinRoom(eye) {
    const mineRoom = store.get('host'); if (mineRoom && !mineRoom.solo && mineRoom.code === code) return openRoom(mineRoom);
    if (net) net.close(); if (P && P.watch) P = null; as = ''; watching = eye === true; if (!watching) { tabs.postMessage(code); location.hash = code; }
    heard = Date.now(); say(watching ? 'جارٍ فتح الجلسة للمشاهدة…' : 'جارٍ دخول الغرفة…');
    net = await connect(code, pid, d => { heard = Date.now(); if (d.pong) return netBadge(); if (d.nowatch) return leaveHere(['', 'لم يبدأ اللعب في هذه الجلسة. يمكنك دخولها لتلعب.', 'المشاهدة ممنوعة في هذه الجلسة.', 'اكتمل عدد المشاهدين. حاول بعد قليل.'][d.nowatch] || ''); if (d.who) return onWho(d); if (d.kick) { store.set('room', null); return leaveHere(KICK); } if (d.moved) return leaveHere('انتقل مكانك إلى الصفحة الأخرى.'); if (d.claim) return onClaim(d.claim); if (d.msg) return gotMsg(d.msg); if (d.sig) return voice.signal(d.sig.f, d.sig.d); if (d.want) { if (mine && mine.id === d.want) net.send('h', { t: 'pic', p: pid, id: mine.id, d: mine.d }); return; } if (d.pic) { if (P && P.seats.some(x => x.look && x.look.pic === d.pic.id)) addPic(d.pic.id, d.pic.d).then(ok => ok && render()); return; } onState(d); }, () => { if (net && net.up && !P) hi(); netBadge(); });
    hi(); awake();
  }
  const hi = () => net && net.send('h', watching ? { t: 'watch', p: pid, v: P ? P.v : 0 } : { t: 'hi', p: pid, name: myName(), v: P ? P.v : 0, vc: voice.sid, mic: voice.mic, look: myLook(), same: as === 'same', other: as === 'other' });
  function act(a) {
    if (watching) return;
    if (S) { const i = S.seats.findIndex(x => x && x.pid === pid), e = apply(i, pid, a); if (e) toast(e); else changed(); return; }
    pending = { t: 'act', p: pid, id: newId(8), a, at: Date.now() }; net.send('h', pending); render();
  }
  function clock() {
    const a = document.querySelector('.av.on'); if (!a || !P || !P.g) return;
    const T = P.opts.time * 1000, l = Math.max(0, (P.left || 0) - (Date.now() - P.at));
    a.classList.toggle('timed', !!(T && P.left)); a.style.setProperty('--p', T && P.left ? l / T : 1); a.lastChild.textContent = T && P.left ? Math.ceil(l / 1000) : '';
  }
  setInterval(() => {
    clock(); lights(); resend();
    if (S) { advert(); return tick(); }
    if (!net) return;
    if (pending && Date.now() - pending.at > 1800) { pending.at = Date.now(); net.send('h', pending); }
    netBadge();
    if (!P && Date.now() - heard > 15000 && !$('home').hidden) say(net.up ? 'لم نجد الغرفة. تأكد من الرمز، ومن أن منشئها يبقي صفحته مفتوحة.' : 'تعذّر الوصول إلى الخادم. تأكد من اتصالك.');
  }, 250);
  setInterval(() => { if (!S) { hi(); wantPics(); } }, 3000);
  /* انقطاع الاتصال: نافذة تعيد الاتصال أو تنقله للعب ضد الكمبيوتر، وتختفي وحدها إذا رجع */
  let downAt = 0, offSeen = false, tryAt = 0;
  const lineDown = () => !solo && !document.hidden && (navigator.onLine === false || net && !net.up);
  function line() {
    const D = $('off');
    if (!lineDown()) { downAt = tryAt = 0; offSeen = false; if (D.open) D.close(); return; }
    downAt = downAt || Date.now();
    if (!offSeen && Date.now() - downAt > (navigator.onLine === false ? 1500 : 7000)) {
      offSeen = true; memo.delete(D);
      D.innerHTML = '<h2>انقطع الاتصال</h2><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 9a14 14 0 0 1 19 0M6 12.700a9 9 0 0 1 12 0M9.300 16.200a4 4 0 0 1 5.400 0M12 19.500h.01M4 3l16 18"/></svg><p id="offTxt" role="status">تأكد من اتصالك بالإنترنت، ثم أعد المحاولة، أو العب ضد الكمبيوتر.</p><div class="btns"><button class="main" data-retry="1">إعادة الاتصال</button><button data-alone="1">اللعب ضد الكمبيوتر</button></div>';
      if (!D.open) D.showModal();
    }
    if (tryAt && Date.now() - tryAt > 8000) { tryAt = 0; $('offTxt').textContent = 'لم يعد الاتصال بعد. تأكد من الشبكة ثم أعد المحاولة.'; D.querySelector('[data-retry]').disabled = false; }
  }
  function retry() { for (const x of [net, pub]) if (x && x.retry) x.retry(); }
  setInterval(line, 500); addEventListener('online', retry);
  // المتصفح يبطئ الصفحة المخفية، والعامل يبقي الغرفة شغالة إذا راح منشئها لصفحة ثانية
  try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000)']))); w.onmessage = () => { if (document.hidden && S) { advert(); tick(); } }; } catch { /* نكتفي بالمؤقت */ }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { retry(); if (S) tick(); else hi(); awake(); } });
  let lock = null;
  async function awake() { try { if ((S || net) && !document.hidden) lock = await navigator.wakeLock.request('screen'); } catch { /* غير مدعوم */ } }

  function onState(d) {
    if (d.watch !== watching && !d.full && (d.watch || watching)) return;
    if (d.watch && !d.started) return leaveHere('انتهى اللعب في هذه الجلسة.');
    if (d.full && d.w) setTimeout(() => askRoom(code, true)); if (d.full) { say('الغرفة مكتملة، فيها أربعة لاعبين.'); voice.leave(); talk(null); closeAll('result', 'ask', 'qaid', 'more', 'sheet', 'set'); show('home'); if (net && !S) { net.close(); net = null; } P = null; return; }
    if (P && P.ep === d.ep && d.v < P.v) return;
    if (pending && d.ack && d.ack.id === pending.id) { if (d.ack.err) toast(d.ack.err); pending = null; }
    const first = !P; if (as) as = ''; if (first && !S && $('ask').open) $('ask').close(); P = d; P.at = Date.now(); heard = Date.now(); clock(); syncVoice(); wantPics(); render(first);
  }

  /* ================= الكلام: صوت، دردشة الغرفة، الدردشة العامة، قائمة الغرف ================= */
  const cleanText = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const others = () => P ? P.seats.map((x, i) => ({ ...x, i })).filter(x => !x.bot && x.i !== P.me) : [];
  const muteV = new Set(), muteT = muteV;   // ميوت واحد: صوته وكتابته عندي أنا بس
  let tab = null, unread = 0, roomLog = [], outbox = [];

  let told = false;
  const voice = makeVoice({
    muted: u => muteV.has(u), change: () => { drawTalk(); if (voice.stuck() && !told) { told = true; toast('المس الشاشة لتسمع اللاعبين'); } },
    send: (to, d) => S ? hostSig(P.seats[P.me].u, to, d) : net && net.send('h', { t: 'sig', p: pid, to, d })
  });
  function syncVoice() {
    if (P.watch) return; if (!P.opts.voice || solo) { if (voice.on) { voice.leave(); toast('أصبحت الغرفة للكتابة فقط'); } return; }
    voice.sync(P.seats[P.me].u, others().filter(x => x.vc).map(x => ({ u: x.u, sid: x.vc, mic: x.mic })));
  }
  function pushVoice() {
    if (S) { const x = S.seats.find(y => y && y.pid === pid); x.vc = voice.sid; x.mic = voice.mic; tell(); } else hi();
    render(); drawTalk();
  }
  voice.out = store.get('spk') || '';
  let joining = false, quiet = false; voice.dev = store.get('micdev') || '';
  async function micTap() {
    if (joining) return;
    if (!voice.on) { joining = true; const err = await voice.join(); joining = false; if (!P || !P.opts.voice) return voice.leave(); if (err) talk('room'); else { store.set('micdev', voice.dev); toast('دخلت الصوت، وميكروفونك مفتوح'); } if (P) syncVoice(); }
    else if (!voice.canTalk) { voice.leave(); return micTap(); }
    else voice.setMic(!voice.mic);
    pushVoice();
  }
  function lights() {
    if (voice.on) { const l = voice.level(), q = voice.silent(), el = $('myLevel'); if (el) el.style.transform = `scaleX(${l})`; if (q !== quiet) { quiet = q; if (q && tab !== 'room') toast('لا يصل صوت من ميكروفونك. افتح الدردشة لاختيار غيره'); drawTalk(); } }
    { const me = voice.on && voice.level() > .06; for (const el of document.querySelectorAll('#s0 .who,#lobbyMe .who')) el.classList.toggle('talk', me); }
    if (voice.on && P) others().forEach(x => { const r = (x.i - P.me + 4) % 4, on = voice.talking(x.u); for (const el of document.querySelectorAll(`#s${r} .who,#seats [data-sit="${x.i}"] .who`)) el.classList.toggle('talk', on); }); }

  function gotMsg(m) {
    if (!m || typeof m.id !== 'string' || roomLog.some(x => x.id === m.id)) return;
    outbox = outbox.filter(x => x.id !== m.id);
    roomLog.push({ id: m.id, u: String(m.u), n: cleanName(m.n), t: cleanText(m.t) }); if (roomLog.length > 80) roomLog.shift();
    const i = P ? P.seats.findIndex(x => x.u && x.u === m.u) : -1;
    if (!muteT.has(m.u)) {
      if (tab !== 'room' && i !== P.me) unread++;
      if (i >= 0 && P.started) { const el = $('s' + (i - P.me + 4) % 4); if (el.children[2]) { el.children[1].innerHTML = ''; el.children[2].innerHTML = `<div class="say txt">${esc(cleanText(m.t))}</div>`; } }
    }
    drawTalk();
  }
  function sendRoom(t) {
    const id = newId(8); if (S) return hostMsg(S.seats.find(x => x && x.pid === pid), id, t);
    outbox.push({ id, t, n: 0, at: 0 }); resend();
  }
  function resend() {
    if (S || !net) return;
    for (const m of [...outbox]) if (Date.now() - m.at > 2200) {
      if (m.n++ > 5) { outbox = outbox.filter(x => x !== m); toast('لم تصل رسالتك'); continue; }
      m.at = Date.now(); net.send('h', { t: 'msg', p: pid, id: m.id, x: m.t });
    }
  }

  /* العام: قناة وحدة مفتوحة لكل من فتح الصفحة */
  const gid = store.get('gid') || newId(10); store.set('gid', gid);
  const hidden = new Set(store.get('hidden') || []), rooms = new Map(), quickBy = {};
  let pub = null, pubLog = [], pubAsked = false, histT = 0, adAt = 0, adOn = false;
  function goPublic() {
    if (pub) return; pub = { up: false, send() { } };
    connect('*public', 'all', pubGot, () => { if (pub.up && !pubAsked) { pubAsked = Date.now(); pub.send('all', { t: 'ask', p: gid }); } drawTalk(); drawRooms(); })
      .then(n => { pub = n; }, () => { pub = null; });
  }
  function pubMsg(m, old) {
    if (!m || typeof m.id !== 'string' || typeof m.p !== 'string' || pubLog.some(x => x.id === m.id)) return;
    const x = { id: m.id.slice(0, 20), p: m.p.slice(0, 20), n: cleanName(m.n) || 'ضيف', t: cleanText(m.x || m.t) }; if (!x.t) return;
    if (!old) { if (Date.now() - (quickBy[x.p] || 0) < 700) return; quickBy[x.p] = Date.now(); pubLog.push(x); if (pubLog.length > 100) pubLog.shift(); }
    return x;
  }
  function pubGot(d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'chat') { if (pubMsg(d)) drawTalk(); }
    else if (d.t === 'ask') { if (S && S.opts.pub) advert(true); if (d.p !== gid && pubLog.length) { clearTimeout(histT); histT = setTimeout(() => pub.send('all', { t: 'hist', to: d.p, l: pubLog.slice(-25) }), Math.random() * 1200); } }
    else if (d.t === 'hist') { clearTimeout(histT); if (d.to === gid && Array.isArray(d.l)) { pubLog = [...d.l.slice(-25).map(m => pubMsg(m, true)).filter(Boolean), ...pubLog]; drawTalk(); } }
    else if (d.t === 'room' && /^[A-Z0-9]{6}$/.test(d.c)) { if (rooms.size < 200 || rooms.has(d.c)) rooms.set(d.c, { h: cleanName(d.h) || 'لاعب', n: Math.min(4, Math.max(1, d.n | 0)), st: !!d.st, v: !!d.v, w: d.w === true, q: d.q !== false, nm: cleanText(d.nm).slice(0, 20), sc: Array.isArray(d.sc) ? [0, 1].map(i => Math.max(0, Math.min(999, d.sc[i] | 0))) : null, f: [0, 1, 2, 3].map(i => Array.isArray(d.f) ? String(d.f[i] || '').slice(0, 8) : i < d.n ? 'avatar' : ''), at: Date.now() }); drawRooms(); }
    else if (d.t === 'gone') { rooms.delete(d.c); drawRooms(); }
  }
  /* غرفتي تنعرض للناس إذا خليتها عامة بس */
  function advert(now) {
    if (!S || solo) return;
    if (!S.opts.pub) { if (adOn && pub) pub.send('all', { t: 'gone', c: code }); adOn = false; return; }
    if (!pub) goPublic(); if (!pub.up || (!now && Date.now() - adAt < 5000)) return;
    adAt = Date.now(); adOn = true;
    pub.send('all', { t: 'room', c: code, h: S.seats.find(x => x && x.pid === S.host).name, n: S.seats.filter(Boolean).length, st: S.started, v: S.opts.voice, nm: S.opts.name || '', q: S.opts.qaid, sc: S.G ? S.G.scores : null, w: S.opts.watch !== false, f: S.seats.map((x, i) => x ? x.look && x.look.av || 'avatar' : S.started ? BOTS[S.bots[i]][1] : '') });
  }
  const ROOMS = ['room1', 'room2', 'room3', 'room4'].filter(n => self.BALOOT_PACK.images.includes(n));
  const roomPic = c => { const k = [...c].reduce((a, x) => a + x.charCodeAt(0), 0); return ROOMS.length ? `" style="background-image:url(${BALOOT_PACK.dir}${ROOMS[k % ROOMS.length]}.${BALOOT_PACK.ext})` : ' r' + k % 4; };
  function drawRooms() {
    drawBoard(); if (!$('rooms').open) return;
    for (const [c, r] of rooms) if (Date.now() - r.at > 20000) rooms.delete(c);
    const l = [...rooms].sort((a, b) => (a[1].n > 3) - (b[1].n > 3) || a[1].st - b[1].st);
    // شبكة 4×4: طاولات مفتوحة، ثم طاولات فاضية تكمل الشبكة
    const face = f => `<i>${avatarSVG(f || 'seat')}</i>`, wait = !l.length && !(pub && pub.up && Date.now() - pubAsked > 6000);
    const tiles = l.map(([c, r]) => { const here = P && c === code, full = r.n > 3, eye = r.st && r.w; return `<button class="tile" ${eye ? 'data-ask' : 'data-room'}="${c}" ${full && !eye || P ? 'disabled' : ''} aria-label="غرفة ${esc(r.h)}، ${r.n} من 4"><span class="pic${roomPic(c)}">${r.f.map(face).join('')}</span><b>${esc(r.nm || r.h)}</b><span class="ln"><small>${r.n} من 4<s>، ${r.v ? 'صوت' : 'كتابة'}</s></small><em class="${here || full ? '' : r.st ? 'st' : 'go'}">${here ? 'غرفتك' : full ? eye ? 'شاهد' : 'مكتملة' : r.st ? 'يلعبون' : 'دخول'}</em></span></button>`; });
    if (!P) tiles.push('<button class="tile new" data-newroom="1"><span class="pic"><svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 14V46M14 30H46" stroke="currentColor" stroke-width="6" stroke-linecap="round"/></svg></span><b>أنشئ غرفة</b></button>');
    while (tiles.length < 16 || tiles.length % 4) tiles.push('<div class="tile off" aria-hidden="true"><span class="pic"></span></div>');
    put($('rooms'), `<header><h2>الغرف المفتوحة</h2><form method="dialog"><button>إغلاق</button></form></header><p>${wait ? 'جارٍ البحث عن الغرف…' : l.length ? 'اضغط على الطاولة لتدخلها.' : 'لا توجد غرف عامة الآن. الغرفة الخاصة تدخلها بالرابط أو الرمز.'}</p><div class="tables">${tiles.join('')}</div>`);
  }
  setInterval(drawRooms, 2000);

  function talk(t) { tab = t && (solo || !P || P.watch) ? 'pub' : t; if (tab === 'room') unread = 0; if (tab === 'pub') goPublic(); $('talk').hidden = !tab; document.body.classList.toggle('chatting', !!tab); drawTalk(); }
  const devSel = (id, t, l, v) => l.length > 1 ? `<label class="dev">${t}<select id="${id}">${l.map(d => `<option value="${esc(d.id)}"${d.id === v ? ' selected' : ''}>${esc(d.n.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, ''))}</option>`).join('')}</select></label>` : '';
  /* القوائم المنسدلة بتصميم اللعبة: القائمة الأصلية مخفية وتحمل القيمة، وفوقها زر وخياراتنا */
  function skin(root) {
    root.querySelectorAll('select:not([hidden])').forEach(s => {
      s.hidden = true; const box = document.createElement('span'); box.className = 'dd';
      box.innerHTML = `<button type="button" class="ddb" aria-haspopup="listbox" aria-expanded="false"><span dir="auto">${esc(s.selectedOptions[0] ? s.selectedOptions[0].text : '')}</span></button><span class="ddl" role="listbox" hidden>${[...s.options].map((o, i) => `<button type="button" role="option" data-ddi="${i}" aria-selected="${o.selected}"><span dir="auto">${esc(o.text)}</span></button>`).join('')}</span>`;
      const b = box.firstChild, l = box.lastChild, set = on => { if (on) document.querySelectorAll('.ddb[aria-expanded=true]').forEach(x => x !== b && x.click()); l.hidden = !on; b.setAttribute('aria-expanded', on); if (on) { (l.querySelector('[aria-selected=true]') || l.firstChild).focus(); l.scrollIntoView({ block: 'nearest' }); } };
      b.onclick = () => set(l.hidden);
      l.onclick = e => { const o = e.target.closest('[data-ddi]'); if (!o) return; set(false); b.focus(); if (s.selectedIndex === +o.dataset.ddi) return; s.selectedIndex = +o.dataset.ddi; b.firstChild.textContent = s.selectedOptions[0].text; l.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === o)); s.dispatchEvent(new Event('change', { bubbles: true })); };
      box.onkeydown = e => {
        if (e.key === 'Escape' && !l.hidden) { e.preventDefault(); e.stopPropagation(); set(false); b.focus(); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (l.hidden) return set(true); const a = [...l.children], i = a.indexOf(document.activeElement); a[(i + (e.key === 'ArrowDown' ? 1 : a.length - 1)) % a.length].focus(); }
      };
      s.before(box);
    });
  }
  document.addEventListener('click', e => { if (!e.target.closest('.dd')) document.querySelectorAll('.ddb[aria-expanded=true]').forEach(x => x.click()); });
  function drawTalk() {
    if (!$('talk')) return;
    document.querySelectorAll('.n').forEach(e => { e.textContent = unread || ''; });
    const V = P && P.opts.voice && !solo && !P.watch, mic = !voice.on ? 'دخول الصوت' : voice.mic ? 'الميكروفون مفتوح' : !voice.canTalk ? 'أعد المحاولة' : 'الميكروفون مغلق';
    document.querySelectorAll('[data-mic]').forEach(e => { e.hidden = !V; e.textContent = mic; e.classList.toggle('live', voice.mic); });
    if (!tab) return;
    const room = tab === 'room', log = $('log');
    document.querySelectorAll('[data-tab]').forEach(e => { e.hidden = e.dataset.tab === 'room' && (!P || solo || P.watch); e.setAttribute('aria-pressed', e.dataset.tab === tab); });
    const st = x => !V ? '' : !x.vc ? 'لم يدخل الصوت' : !voice.on ? 'في الصوت' : { on: (x.mic ? 'ميكروفونه مفتوح' : 'ميكروفونه مغلق') + (voice.mic ? { ok: '، ويصله صوتك', silent: '، والاتصال يصله بلا صوت. تكلّم للتأكد', none: '، ولا يصله صوتك', deaf: '، وأوقف السماع عنده', stuck: '، ومتصفحه ينتظر أن يلمس الشاشة' }[voice.heard(x.u)] || '' : '') + (x.mic ? { none: '. لا يصلك صوته', silent: '. ميكروفونه لا يلتقط صوتًا' }[voice.got(x.u)] || '' : ''), wait: 'جارٍ توصيل صوته…', fail: 'تعذّر الاتصال الصوتي به' }[voice.state(x.u)] || '';
    if (!$('people').querySelector('.ddb[aria-expanded=true]') || !room) put($('people'), !room ? `<p>يراها كل من فتح اللعبة، فلا تكتب رقمك أو معلوماتك.${hidden.size ? ` <button data-unhide="1">إظهار المخفيين (${hidden.size})</button>` : ''}</p>`
      : (V ? `<div class="vc"><button data-mic2="1" class="${voice.mic ? 'live' : ''}">${mic}</button>${voice.on ? `<button data-deaf="1" aria-pressed="${voice.deaf}" class="${voice.deaf ? 'cutoff' : ''}">${voice.deaf ? 'سماع الجميع' : 'كتم الجميع'}</button><button data-hang="1">مغادرة الصوت</button>` : ''}</div>${voice.on && voice.err ? `<p class="bad" role="alert">${voice.err} يمكنك سماع الآخرين الآن.</p>` : ''}${voice.on && others().some(x => x.vc) ? '<button class="route" data-route="1">لا أسمع أحدًا</button>' : ''}${voice.stuck() ? '<button class="unmute">اضغط هنا لسماع اللاعبين</button>' : ''}${voice.canTalk ? `<div class="lvl"><span>مستوى صوتك</span><i><b id="myLevel"></b></i></div>${quiet ? '<p class="bad">لا يصل صوت من هذا الميكروفون. اختر ميكروفونًا آخر.</p>' : ''}${devSel('micDev', 'الميكروفون', voice.devs, voice.dev)}${devSel('spkDev', 'السماعة', voice.outs, voice.outNow)}` : ''}` : '<p>الغرفة للكتابة فقط.</p>')
      + others().map(x => `<div class="man"><div><b>${esc(x.name)}</b><small>${st(x)}</small></div><button data-mv="${x.u}" aria-pressed="${muteV.has(x.u)}">${muteV.has(x.u) ? 'إلغاء الكتم' : 'كتم'}</button></div>`).join(''));
    skin($('people'));
    const end = log.scrollHeight - log.scrollTop - log.clientHeight < 60 || log.dataset.t !== tab; log.dataset.t = tab;
    const l = room ? roomLog.filter(m => !muteT.has(m.u)) : pubLog.filter(m => !hidden.has(m.p));
    if (put(log, l.map(m => { const me = room ? P && m.u === P.seats[P.me].u : m.p === gid; return `<div class="${me ? 'me' : ''}"><b>${esc(m.n)}${room || me ? '' : `<button data-hide="${esc(m.p)}">إخفاء</button>`}</b><span>${esc(m.t)}</span></div>`; }).join('') || `<p>${room || (pub && pub.up) ? 'لا توجد رسائل بعد.' : 'جارٍ الاتصال…'}</p>`) && end) log.scrollTop = log.scrollHeight;
    put($('quick'), room ? [...PG.PACKS.filter(x => prof.buy.includes('say:' + x.id)).flatMap(x => x.l), ...CHAT].map(t => `<button data-quick="${t}">${t}</button>`).join('') : '');
  }
  $('sayForm').addEventListener('submit', e => {
    e.preventDefault(); const t = cleanText($('sayText').value); if (!t) return;
    if (tab === 'room') sendRoom(t);
    else {
      if (!needName()) return toast('اكتب اسمك أولًا');
      if (!pub || !pub.up) return toast('في انتظار الاتصال');
      if (Date.now() - (quickBy[gid] || 0) < 1500) return toast('تمهّل قليلًا');
      const m = { t: 'chat', id: newId(10), p: gid, n: myName(), x: t }; pub.send('all', m); pubMsg(m); drawTalk();
    }
    $('sayText').value = '';
  });

  /* ================= الواجهة ================= */
  const memo = new WeakMap();
  const put = (el, h) => { if (memo.get(el) !== h) { memo.set(el, h); el.innerHTML = h; return true; } return false; };
  const show = id => {
    const was = cur; cur = id; for (const x of ['home', 'lobby', 'game']) $(x).hidden = x !== id; if (was === id) return;
    if (id === 'home') setTimeout(() => { if (cur !== 'home' || !wide()) return; if (!tab) talk('pub'); if (acc.user && !topList) loadTop(); drawBoard(); });
    else if (was === 'home' && tab === 'pub') talk(null);
  };
  const say = t => { $('homeErr').textContent = t; };
  const myName = () => cleanName($('name').value) || 'لاعب';
  let toastT = 0, toastS = '';
  function toast(t) { toastS = t; clearTimeout(toastT); toastT = setTimeout(() => { toastS = ''; netBadge(); }, 3000); netBadge(); }
  function netBadge() {
    let t = toastS;
    if (!t && !solo && net) t = !net.up ? 'انقطع الاتصال، نحاول استعادته' : !S && P && Date.now() - heard > 11000 ? 'انقطع جهاز منشئ الغرفة، ننتظر عودته' : '';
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
  /* نطق الكلمة: ملف مسجل باسم الكلمة في pack.js إذا موجود، وإلا الصوت العربي في الجهاز، وإذا ما فيه تكفي الفقاعة */
  const SAID = { 'بس': 'بَسّ', 'حكم': 'حُكُم', 'صن': 'صَنّ', 'أشكل': 'أَشْكَل', 'قبلك': 'قَبْلَك', 'ولا': 'وَلا', 'أكّدت الحكم': 'حُكُم' };
  function speak(t) {
    if (!sound || !pref.say) return; if (files[t]) return sfx(t);
    try {
      const Y = self.speechSynthesis, v = Y && Y.getVoices().filter(x => /^ar/i.test(x.lang)).sort((x, y) => /SA/i.test(y.lang) - /SA/i.test(x.lang))[0]; if (!v) return;
      if (Y.pending) Y.cancel();
      const u = new SpeechSynthesisUtterance(SAID[t] || t.replace('!', '')); u.voice = v; u.lang = v.lang; u.rate = 1.15; Y.speak(u);
    } catch { /* بدون صوت */ }
  }
  try { speechSynthesis.getVoices(); } catch { /* المتصفح ما يدعمه */ }
  function beep(f, d, v) {
    if (!sound) return;
    try { ctx = ctx || new AudioContext(); const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(v, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + d); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + d); } catch { /* بدون صوت */ }
  }

  let ui = { ready: null, tray: false, pick: new Set(), claims: [], note: '', tip: null, why: '', says: [0, 0, 0, 0], round: -1, key: '', n: 0, turn: false };
  function render(first) {
    if (!P) return;
    netBadge(); drawTalk();
    if (!P.started) { closeAll('result'); ui.round = -1; show('lobby'); return lobby(); }
    show('game'); game(first);
  }
  function closeAll(...ids) { ids.forEach(i => $(i).open && $(i).close()); }

  const micOf = x => x.u && muteV.has(x.u) ? '<i class="mk cut" title="مكتوم عندك"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9ZM17 9l5 6M22 9l-5 6"/></svg></i>' : x.vc ? `<i class="mk${x.mic ? '' : ' off'}" title="${x.mic ? 'ميكروفونه مفتوح' : 'ميكروفونه مغلق'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v4${x.mic ? '' : 'M4 4l16 16'}"/></svg></i>` : '';
  function lobby() {
    $('roomCode').textContent = code || 'بلا اتصال';
    document.querySelectorAll('.share').forEach(e => { e.hidden = solo; });
    const link = location.origin + location.pathname + '#' + code;
    $('wa').href = 'https://wa.me/?text=' + encodeURIComponent('انضم إلينا في لعبة بلوت: ' + link);
    const seat = i => { const x = P.seats[i], r = (i - P.me + 4) % 4, note = !x.on && !x.bot ? 'انقطع' : r === 2 ? 'شريكك' : 'خصمك';
      return `<button data-sit="${i}" class="seat ${['', 'right', 'top', 'left'][r]} t${r % 2}${x.bot ? ' free' : ''}"><div class="fan" style="--n:5">${x.bot ? '' : [0, 1, 2, 3, 4].map(n => backSVG().replace('<svg', `<svg class="b${x.look ? x.look.back : 0}" style="--i:${n}"`)).join('')}</div><div class="who"><span class="av${ringOf(x.look)}">${x.bot ? avatarSVG('seat') : faceOf(x)}</span><small>${note}</small><b>${x.bot ? 'اجلس هنا' : esc(x.name)}</b></div>${micOf(x)}</button>`; };
    put($('seats'), [2, 1, 3].map(r => seat((P.me + r) % 4)).join(''));
    put($('lobbyMe'), `<div class="who"><span class="av${ringOf(prof.eq)}">${myFace()}</span><b>${esc(P.seats[P.me].name)}</b></div>`);
    const s = P.swap;
    put($('swap'), !s ? '<p>اختاروا الفرق<small>اضغط على مكان لتجلس فيه، ومن يقابلك هو شريكك. المكان الفارغ يلعب فيه الكمبيوتر.</small></p>' : s.to === P.me ? `<span>${esc(P.seats[s.from].name)} يريد تبديل مكانه معك</span><button data-swap="1">موافق</button><button data-swap="">لا</button>`
      : s.from === P.me ? `<span>في انتظار موافقة ${esc(P.seats[s.to].name)}</span><button data-act="unswap">إلغاء</button>` : `<span>${esc(P.seats[s.from].name)} طلب التبديل مع ${esc(P.seats[s.to].name)}</span>`);
    const O = P.opts;
    put($('opts'), `<p>${[esc(O.name || ''), solo ? '' : O.pub ? 'غرفة عامة' : 'غرفة خاصة', solo ? '' : O.voice ? 'صوت وكتابة' : 'كتابة فقط', O.time + ' ثانية للدور', O.qaid ? 'لعب حر' : 'لعب محدود'].filter(Boolean).join('، ')}</p>${solo ? '' : `<button data-do='{"k":"opts","pub":${!O.pub}}'>${O.pub ? 'اجعلها خاصة' : 'اجعلها عامة'}</button>${acc.ready ? '<button data-open="pals">دعوة صديق</button>' : ''}`}`);
    put($('lobbyBtns'), `<button class="main" data-act="start">ابدأ اللعب</button><button data-act="draw">قرعة الفرق</button><button data-open="set">الإعدادات</button>`);
  }

  const suitTxt = s => suitSVG(s), buyTxt = s => `حكم ${AI.SN[s]} ${suitSVG(s)}`;
  const label = o => ({ pass: 'بس', sun: P.g.b.mode === 'pri' && P.g.phase === 'bid' ? 'قبلك' : 'صن', ashkal: 'أشكل', confirm: 'أكّد الحكم', double: 'دبل', three: 'ثري', four: 'فور', gahwa: 'قهوة' }[o.k] || '') + (o.k === 'hokum' ? 'حكم ' + suitTxt(o.suit) : '') + ((o.k === 'double' || o.k === 'four') && P.g.K.type === 'hokum' ? o.closed ? ' مقفول' : ' مفتوح' : '');
  const MULT = { 1: '', 2: ' دبل', 3: ' ثري', 4: ' فور' };
  function sortHand(h, K) {
    const reds = 'HD', by = {}; for (const c of h) (by[c[0]] = by[c[0]] || []).push(c);
    const b = Object.keys(by).filter(s => !reds.includes(s)), r = Object.keys(by).filter(s => reds.includes(s));
    const o = []; let big = b.length >= r.length ? b : r, sm = big === b ? r : b; while (big.length || sm.length) { if (big.length) o.push(big.shift()); if (sm.length) o.push(sm.shift()); }
    return o.flatMap(s => by[s].sort((x, y) => B.power(y, K || { type: 'sun' }, s) - B.power(x, K || { type: 'sun' }, s)));
  }
  const myTurn = g => ['bid', 'double', 'play'].includes(g.phase) && g.turn === P.me && !pending && !P.watch;

  function game(first) {
    const g = P.g, me = P.me, rel = s => (s - me + 4) % 4, K = g.K, mt = B.team(me), mine = myTurn(g);
    const key = [g.rounds.length, g.phase, g.turn, g.tricks.length, g.trick.length, g.b && g.b.mode, g.b && g.b.r].join();
    if (key !== ui.key) { ui.tip = null; ui.why = ''; ui.key = key; ui.ikka = false; if (!g.tricks.length && !g.trick.length && g.phase === 'bid') { ui.auto = false; ui.gain = null; ui.claims = []; ui.pre = null; ui.pick.clear(); ui.note = ''; ui.tray = false; } }
    const W = !!P.watch; document.body.classList.toggle('watching', W); $('usL').textContent = W ? 'الأول' : 'لنا'; $('themL').textContent = W ? 'الثاني' : 'لهم';
    $('eyes').hidden = !P.eyes; $('eyes').textContent = P.eyes ? 'المشاهدون: ' + P.eyes : '';
    $('us').textContent = g.scores[mt]; $('them').textContent = g.scores[1 - mt];
    put($('kind'), K ? (K.type === 'sun' ? 'صن' : 'حكم ' + suitTxt(K.suit)) + (K.gahwa ? ' قهوة' : MULT[K.mult]) + (K.closed ? ' مقفول' : '') + ' · ' + esc(P.seats[K.buyer].name) : g.b.r === 1 ? 'الدور الأول' : 'الدور الثاني');

    for (let s = 0; s < 4; s++) {
      const r = rel(s), el = $('s' + r), x = P.seats[s];
      if (!el.firstChild) el.innerHTML = '<div></div><div></div><div></div>';
      const on = ['bid', 'double', 'play'].includes(g.phase) && g.turn === s;
      el.className = (r ? 'seat ' + ['', 'right', 'top', 'left'][r] : 'meSeat') + ' t' + (B.team(s) === mt ? 0 : 1) + (on ? ' turn' : '') + (x.on ? '' : ' off');
      const n = g.counts[s], note = !x.on ? 'انقطع' : x.afk ? 'غائب AFK' : x.auto ? 'لعب تلقائي' : x.bot ? 'كمبيوتر' : 'مستوى ' + (x.look ? x.look.lv : 1);
      const said = g.phase === 'bid' ? g.say[s] && ['صن', 'حكم', 'أشكل', 'قبلك'].includes(g.say[s].t) ? [g.say[s].t === 'حكم' && g.b.hok && g.b.hok.by === s ? buyTxt(g.b.hok.suit) : g.say[s].t] : []
        : !g.tricks.length ? g.declN[s].map(k => B.NAMES[k]) : g.tricks.length === 1 ? g.shown.filter(p => p.s === s).map(p => B.NAMES[p.k]) : [];
      const buy = K && K.buyer === s ? K.type === 'hokum' ? buyTxt(K.suit) : K.taker !== undefined && K.taker !== K.buyer ? 'أشكل' : 'صن' : '';
      const tags = `<div class="tags">${g.dealer === s ? '<em>الموزع</em>' : ''}${buy ? `<span class="buy">${buy}</span>` : ''}${said.map(t => `<span>${t}</span>`).join('')}</div>`;
      put(el.children[0], (r ? `<div class="fan" style="--n:${n}">${Array.from({ length: n }, (_, i) => backSVG().replace('<svg', `<svg class="b${x.look ? x.look.back : 0}" style="--i:${i}"`)).join('')}</div>` : '') +
        `<div class="who"><span class="av${on ? ' on' : ''}${ringOf(x.look)}">${x.bot ? avatarSVG(botPic(x)) : faceOf(x)}<i></i></span><small>${note}</small><b>${esc(x.name)}</b></div>${tags}${micOf(x)}`);
      const t = g.say[s];
      if (t && t.n !== ui.says[s]) { ui.says[s] = t.n; if (!first) { if (t.t === 'سوا') sfx('sawa'); else speak(t.t); el.children[2].innerHTML = ''; } if (!first) el.children[1].innerHTML = `<div class="say">${esc(t.t)}</div>`; }
      else if (!t) { ui.says[s] = 0; el.children[1].innerHTML = ''; }
    }

    put($('upcard'), g.phase === 'bid' || g.phase === 'redeal' || g.phase === 'double' && g.counts[me] < 8 ? `<div>${cardSVG(g.up)}</div>` : '');
    const tr = g.trick, win = tr.length === 4 ? B.winning(tr, K).s : -1, isNew = tr.length && tr.length !== ui.n;
    if (put($('trick'), tr.map((p, i) => `<div class="r${rel(p.s)}${p.s === win ? ' win' : ''}${isNew && i === tr.length - 1 ? ' new' : ''}" style="--z:${i};z-index:${i}">${cardSVG(p.c)}</div>`).join('')) && isNew) sfx('play'); else if (!tr.length && ui.n === 4) sfx('take');
    $('trick').className = win < 0 ? '' : 'got w' + rel(win);
    // الأكلات مقلوبة كومة عند اللي أكلها
    put($('piles'), g.phase === 'bid' || g.phase === 'double' ? '' : [0, 1, 2, 3].map(s => { const n = Math.min(4, g.tricks.filter(t => t.w === s).length), k = P.seats[s].look; return n ? `<div class="r${rel(s)}">${Array.from({ length: n }, (_, i) => backSVG().replace('<svg', `<svg class="b${k ? k.back : 0}" style="--i:${i}"`)).join('')}</div>` : ''; }).join(''));
    if (g.phase === 'bid' && ui.deal !== g.rounds.length + '-' + g.dealer) { ui.deal = g.rounds.length + '-' + g.dealer; sfx('deal'); }
    ui.n = tr.length;
    put($('shown'), g.tricks.length === 1 && g.phase !== 'result' ? [0, 1, 2, 3].map(s => g.shown.filter(p => p.s === s)).filter(l => l.length).map(l => `<div class="r${rel(l[0].s)}">${l.map(p => `<span role="img" aria-label="${B.NAMES[p.k]}" style="--n:${p.cards.length}">${p.cards.map((c, i) => cardSVG(c).replace('<svg', `<svg style="--i:${i};--k:${i - (p.cards.length - 1) / 2}"`)).join('')}</span>`).join('')}</div>`).join('') : '');

    // ورقي
    const early = g.phase === 'play' && !g.tricks.length && !tr.some(x => x.s === me) && !!g.hand.length; if (!early) ui.tray = false;
    const pick = ui.tray, held = new Set(ui.claims.flatMap(x => x.cards));
    const hand = sortHand(g.hand, K), canPlay = mine && g.phase === 'play', ok = canPlay ? B.legal(g.hand, tr, K, me) : hand, mid = (hand.length - 1) / 2;
    const au0 = P.seats[me].auto, canReady = pref.ready && !canPlay && !au0 && !pick && ['play', 'trick'].includes(g.phase);
    if (ui.ready && (au0 || !hand.includes(ui.ready) || !['play', 'trick'].includes(g.phase))) ui.ready = null;
    if (ui.ready && canPlay && !pick) {
      if (!ok.includes(ui.ready)) { ui.ready = null; toast('ورقتك الجاهزة لا تناسب هذه الأكلة. اختر غيرها'); }
      else if (!ui.fire) ui.fire = setTimeout(() => { ui.fire = 0; const c = ui.ready, q = P && P.g; if (!c || !q || q.phase !== 'play' || !myTurn(q) || ui.tray) return; ui.ready = null; if (B.legal(q.hand, q.trick, q.K, P.me).includes(c)) playCard(c); else render(); }, 450);
    }
    $('hand').className = canPlay || pick || canReady ? 'go' : '';
    if (W) put($('hand'), Array.from({ length: g.counts[me] }, (_, i) => `<button disabled tabindex="-1" aria-hidden="true" style="--d:${i - (g.counts[me] - 1) / 2}">${backSVG()}</button>`).join('')); else put($('hand'), hand.map((c, i) => `<button data-c="${c}" style="--d:${i - mid}" aria-label="${AI.cardName(c)}" ${pick ? `aria-pressed="${ui.pick.has(c) || held.has(c)}"` : ''} class="${pick || ok.includes(c) ? '' : 'no'}${ui.tip === c && !pick ? ' tip' : ''}${ui.ready === c ? ' ready' : ''}${early && held.has(c) ? ' held' : pick && ui.pick.has(c) ? ' pick' : ''}">${cardSVG(c)}</button>`).join(''));
    if (ui.pre && (g.phase !== 'bid' || ui.pre === 'hokum' && g.b.r > 1)) ui.pre = null;
    if (ui.pre && mine) {
      const o = g.bids.find(x => x.k === ui.pre && (x.k === 'pass' || g.b.mode === 'normal')); ui.pre = null;
      if (o) setTimeout(() => { const q = P && P.g; if (q && q.phase === 'bid' && myTurn(q) && q.bids.some(x => x.k === o.k && x.suit === o.suit)) act(o); }, 500);
    }
    panel(g, mine, tr);

    const acts = !$('panel').innerHTML; $('acts').hidden = !acts;
    $('qaidBtn').hidden = !P.opts.qaid; $('qaidBtn').disabled = !['play', 'trick', 'sawa'].includes(g.phase);
    $('ikkaBtn').hidden = !(mine && g.phase === 'play' && g.hand.some(c => B.canIkka(c, tr, K, g.tricks.length))); $('ikkaBtn').setAttribute('aria-pressed', !!ui.ikka);
    $('sawaBtn').disabled = !(mine && B.canSawa(g, me)); $('hintBtn').disabled = !mine;
    const au = P.seats[me].auto; if (au) ui.auto = true; $('autoBtn').className = au ? 'on' : ''; $('autoBtn').textContent = au ? 'سألعب بنفسي' : 'العب بدلًا مني';
    if (mine && !ui.turn) { if (pref.ping) beep(620, .22, .14); if (pref.buzz && navigator.vibrate) try { navigator.vibrate(60); } catch { /* غير مدعوم */ } } ui.turn = mine;
    const en = P.end && !W ? P.seats.find(x => x.u === P.end) : null;
    put($('end'), !en ? '' : en === P.seats[me] ? '<span>في انتظار موافقة لاعب على تغيير الفرق</span><button data-act="unend">إلغاء</button>' : `<span>${esc(en.name)} يريد تغيير الفرق، وستنتهي الجلسة</span><button data-agree="1">موافق</button><button data-agree="">متابعة اللعب</button>`);
    results(g, mt);
  }

  function panel(g, mine, tr) {
    const why = ui.why ? `<p>${esc(ui.why)}</p>` : ''; let m = '', h = '', tray = '';
    const btns = l => l.map(o => `<button data-do='${JSON.stringify(o)}'>${label(o)}</button>`).join('');
    const first = g.phase === 'play' && !g.tricks.length && !tr.some(p => p.s === P.me) && !!g.hand.length;
    if (P.watch) h = `${P.seats.some(x => x.bot) ? `<button data-room="${code}">العب معهم</button>` : ''}<button data-quit="1">إنهاء المشاهدة</button>`;
    if (g.phase === 'redeal') m = '<p>قال الجميع ولا، يُعاد التوزيع</p>';
    else if (g.phase === 'sawa') {
      const s = g.sawa, vote = B.team(s.by) !== B.team(P.me) && !s.ok.includes(P.me) && !pending && !P.watch;
      m = `<p>${s.by === P.me && !P.watch ? 'قلت سوا، في انتظار الخصم' : esc(P.seats[s.by].name) + ' يقول سوا'}</p>${s.by === P.me && !P.watch ? '' : `<div class="cards">${sortHand(s.hand, g.K).map(cardSVG).join('')}</div>`}`;
      if (vote) h = `<button data-vote="1">صحيحة</button>${P.opts.qaid ? '<button data-vote="">قيد</button>' : ''}`;
    } else if (mine && g.phase === 'bid') { m = why || (g.b.mode === 'over' ? `<p>${esc(P.seats[g.b.hok.by].name)} اشترى حكم. هل تأخذها صن؟</p>` : g.b.mode === 'pri' ? `<p>${esc(P.seats[g.b.sun.by].name)} اشترى صن، ولك الأولوية</p>` : g.b.mode === 'confirm' ? '<p>أكّد الحكم أو حوّله إلى صن</p>' : ''); h = btns(g.bids); }
    else if (mine && g.phase === 'double') { m = why || `<p>${g.d.stage ? 'أعلن الخصم الدبل، هل ترفع؟' : 'هل تعلن الدبل على المشتري؟'}</p>`; h = btns(g.dbls); }
    else if (mine) m = why;
    else if (pref.pre && !P.watch && g.phase === 'bid' && (g.b.mode === 'normal' || g.b.q.includes(P.me)) &&!pending && !P.seats[P.me].auto) {
      h = [['pass', 'بس'], ...(g.b.r === 1 && g.b.mode === 'normal' ? [['hokum', 'حكم ' + suitTxt(g.up[0])]] : []), ...(g.b.mode === 'normal' ? [['sun', 'صن']] : [])].map(([k, t]) => `<button class="pre" data-pre="${k}" aria-pressed="${ui.pre === k}">${t}</button>`).join('');
      m = `<p>${ui.pre ? 'قرارك جاهز ويُعلن عند دورك. اضغطه للإلغاء' : 'يمكنك تجهيز قرارك قبل دورك'}</p>`;
    }
    if (first && !h && !ui.why) m = ui.tray ? `<p>${ui.pick.size ? `حددت ${ui.pick.size}، والآن اضغط نوع المشروع` : ui.claims.length > 1 ? 'أعلنت مشروعين. اضغط على النوع لإلغائه' : 'اضغط على أوراق المشروع في يدك'}</p>` : ui.note ? `<p>${ui.note}</p>` : m;
    if (ui.ikka && mine) m = '<p>اضغط الورقة التي تعلن عليها إكة. إذا بقي أكبر منها فللخصم أن يقيّدك</p>';
    if (P.seats[P.me].afk && !P.watch) m = '<p>أنت غائب والكمبيوتر يلعب بدلًا منك. اضغط «سألعب بنفسي» قبل نهاية الجولة حتى لا تخرج من الجلسة</p>';
    if (ui.ready && !m && !h) m = '<p>ورقتك جاهزة وتُلعب عند دورك. اضغطها للإلغاء</p>';
    if (first && ui.tray) tray = ['sra', 'fifty', 'hundred', 'four'].map(k => {
      const n = ui.claims.filter(x => x.k === k).length, can = ui.pick.size > 2 && ui.claims.length < 2 && !(k === 'four' && g.K.type === 'hokum');
      return `<button data-pk="${k}" class="${n ? 'on' : ''}" ${can || (n && !ui.pick.size) ? '' : 'disabled'}><span>${{ sra: 'سرا', fifty: 'خمسين', hundred: 'مئة', four: '٤٠٠' }[k]}</span>${n ? `<b>${n}</b>` : ''}</button>`;
    }).join('');
    put($('msg'), m); put($('panel'), h); $('panel').hidden = !h; $('panel').className = 'acts' + (h.split('<button').length > 5 ? ' many' : '');
    put($('tray'), tray); $('tray').hidden = !tray; $('projBtn').disabled = !first; $('projBtn').setAttribute('aria-expanded', !!tray);
  }

  function results(g, mt) {
    if (g.phase !== 'result' && g.phase !== 'over') { closeAll('result'); return; }
    const k = g.rounds.length + g.phase; if (ui.round === k) return; ui.round = k; const W = P.watch, L = W ? ['الأول', 'الثاني'] : ['لنا', 'لهم'];
    if (!W) gain(g);
    const R = g.result, u = mt, t = 1 - mt, N = i => esc(P.seats[i].name), us = R.winner === u;
    const row = (n, a) => `<tr><th>${n}</th><td>${a[u] || 0}</td><td>${a[t] || 0}</td></tr>`;
    const over = R.over !== null, head = over && W ? `فاز الفريق ${L[R.over]}` : over ? (R.over === u ? 'فزتم بالجلسة!' : 'خسرتم الجلسة') : R.qaid ? 'قيد!' : R.kab !== null ? 'كبوت!' : R.buyerWon ? 'نجح المشتري' : 'خسر المشتري';
    const why = R.qaid ? (R.qaid.type === 'sawa' ? (R.qaid.right ? `سوا ${N(R.qaid.target)} لم تكن صحيحة` : `سوا ${N(R.qaid.target)} صحيحة، والقيد على ${N(R.qaid.by)}`) : R.qaid.right ? `${N(R.qaid.by)} قيّد ${N(R.qaid.target)}: ${VIOL[R.qaid.type]}` : `${N(R.qaid.by)} قيّد ${N(R.qaid.target)} خطأً`)
      : `${N(R.buyer)} اشترى ${R.type === 'sun' ? 'صن' : 'حكم ' + AI.SN[R.suit]}${R.gahwa ? ' قهوة' : MULT[R.mult]}${R.sawa !== null ? '، وانتهت بسوا ' + N(R.sawa) : ''}`;
    const pic = over ? (W || R.over === u ? 'win' : 'lose') : R.qaid ? 'qaid' : R.kab !== null ? 'kaboot' : R.buyerWon ? 'made' : 'down', PK = self.BALOOT_PACK || { images: [] };
    $('result').innerHTML = `${PK.images.includes(pic) ? `<div class="blast pic"><img src="${PK.dir + pic + '.' + PK.ext}" alt="${head}"></div>` : R.kab !== null || R.qaid ? `<div class="blast"><svg viewBox="0 0 300 120" aria-hidden="true"><path d="M60 45L38 30L30 34L12 14M38 30L42 10L30 2M55 75L30 82L24 98L6 104M240 40L262 26L258 8M262 26L286 18M250 78L276 86L282 106M276 86L298 80M150 96L146 112L156 119"/></svg><b>${R.qaid ? 'قيد' : 'كبوت'}</b></div>` : `<h2>${head}</h2>`}<p>${over ? head + ' ' : ''}${why}. ${R.pts[u] === R.pts[t] ? 'تعادلتم في النقاط' : R.pts[u] > R.pts[t] ? W ? 'الجولة للفريق الأول' : 'الجولة لكم' : W ? 'الجولة للفريق الثاني' : 'الجولة لهم'}.</p><table><thead><tr><th></th><th>${L[0]}</th><th>${L[1]}</th></tr></thead><tbody>${R.qaid ? '' : row('الأكلات', R.raw.map((x, i) => x - (R.ground === i ? 10 : 0))) + row('الأرض', [0, 1].map(i => R.ground === i ? 10 : 0))}${row('المشاريع', R.proj.map(x => x * (R.type === 'sun' ? 5 : 10)))}${row('البلوت', R.bal.map(x => x * 10))}<tr class="sum"><th>النتيجة</th><td>${R.pts[u]}</td><td>${R.pts[t]}</td></tr><tr class="sum"><th>المجموع</th><td>${g.scores[u]}</td><td>${g.scores[t]}</td></tr></tbody></table>${W ? '' : gainHTML()}
      <div class="btns">${W ? '<button class="main" data-close="1">متابعة المشاهدة</button>' : over ? '<button class="main" data-act="rematch">جلسة جديدة</button><button data-act="lobby">تغيير الفرق</button>' : '<button class="main" data-act="next">الجولة التالية</button>'}</div>`;
    closeAll('ask', 'qaid', 'more', 'sheet'); if (!$('result').open) $('result').showModal();
    if (R.kab !== null || R.qaid) sfx('boom'); else if (us && files.win) sfx('win'); else beep(us ? 780 : 240, .4, .15);
  }

  /* الدروس وتمارين القيد. كل تمرين: من لعب وماذا لعب بالترتيب */
  let ruTab = 'play', qz = { i: 0, pick: null };
  const WHO = ['أنت', 'يمينك', 'شريكك', 'يسارك'], Qx = { ...VIOL, sawa: 'السوا غير صحيحة', none: 'لا توجد مخالفة' };
  const QUIZ = [
    { k: 'صن', t: [[0, 'SA', 'SK', 'SQ', 'H9'], [0, 'SJ', 'S8', 'S7', 'ST']], q: 'ما مخالفة من على يسارك؟', a: 'revoke', o: ['revoke', 'none', 'notrump'], w: 'رمى تسعة هاص في الأكلة الأولى، ثم ظهرت معه عشرة سبيت.' },
    { k: 'حكم هاص', t: [[0, 'CA', 'C7', 'C8', 'H7'], [3, 'CQ', 'CJ', 'CK', 'D7']], q: 'ما مخالفة من على يسارك؟', a: 'revoke', o: ['noover', 'revoke', 'none'], w: 'قطع الشيريا بالحكم، ثم بدأ ببنت الشيريا، فكانت عنده وقتها.' },
    { k: 'حكم سبيت', t: [[0, 'DA', 'DK', 'D7', 'C8'], [0, 'DT', 'D8', 'D9', 'S9']], q: 'ما مخالفة من على يسارك؟', a: 'notrump', o: ['notrump', 'revoke', 'none'], w: 'ليس عنده ديمن والأكلة لك، فكان عليه أن يقطع بالسبيت، ثم ظهر الحكم معه.' },
    { k: 'حكم هاص', t: [[0, 'HA', 'H7', 'H8', 'HQ'], [0, 'HK', 'C7', 'S7', 'HJ']], q: 'ما مخالفة من على يسارك؟', a: 'noover', o: ['none', 'notrump', 'noover'], w: 'لعب البنت تحت الإكة، ومعه ولد الحكم وهو أكبر منها.' },
    { k: 'حكم شيريا مقفول', t: [[3, 'C9', 'C7', 'C8', 'CT'], [3, 'D7', 'DA', 'D8', 'D9']], q: 'ما مخالفة من على يسارك؟', a: 'closed', o: ['closed', 'none', 'revoke'], w: 'بدأ بالحكم واللعب مقفول، ثم ظهر معه ديمن كان يمكنه أن يبدأ به.' },
    { k: 'صن', t: [], h: ['HA', 'DA', 'SK'], q: 'خصمك قال سوا وكشف هذا الورق، ومعك إكة سبيت. ما الحكم؟', a: 'sawa', o: ['none', 'sawa'], w: 'إكة السبيت معك تأخذ الشايب، فلن يأخذ كل الباقي.' },
    { k: 'حكم سبيت', t: [[1, 'HT', 'H7', 'H8', 'HA']], q: 'من على يمينك بدأ بعشرة هاص وقال إكة. ما الحكم؟', a: 'ikka', o: ['ikka', 'none', 'closed'], w: 'إكة الهاص لم تكن قد نزلت، فالعشرة ليست أكبر ورقة باقية.' },
    { k: 'حكم ديمن', t: [[0, 'H9', 'HA', 'H7', 'S8'], [0, 'HT', 'H8', 'HK', 'D9']], q: 'هل خالف من على يسارك؟', a: 'none', o: ['notrump', 'none', 'noover'], w: 'كانت الأكلة الأولى لشريكه، فلا يلزمه أن يقطع.' }
  ];
  function drawRules() {
    const box = $('rules'); box.querySelectorAll('[data-ru]').forEach(x => x.setAttribute('aria-pressed', x.dataset.ru === ruTab));
    box.querySelectorAll('[data-rus]').forEach(x => { x.hidden = x.dataset.rus !== ruTab; });
    box.querySelectorAll('[data-cards]').forEach(x => { x.innerHTML = x.dataset.cards.split(' ').reverse().map(cardSVG).join(''); delete x.dataset.cards; });
    box.querySelectorAll('[data-suit]').forEach(x => { x.insertAdjacentHTML('afterbegin', suitSVG(x.dataset.suit)); delete x.dataset.suit; });
    const q = QUIZ[qz.i], done = qz.pick !== null;
    put($('quiz'), `<p class="big">${q.k}<small>${qz.i + 1} من ${QUIZ.length}</small></p>${q.h ? `<div class="cards">${q.h.map(cardSVG).join('')}</div>` : ''}${q.t.map(([s, ...l]) => `<div class="tk">${l.map((x, i) => `<span>${cardSVG(x)}<small>${WHO[(s + i) % 4]}</small></span>`).join('')}</div>`).join('')}<p>${q.q}</p><div class="grid">${q.o.map(x => `<button data-qz="${x}" class="${done ? x === q.a ? 'yes' : x === qz.pick ? 'nope' : '' : ''}" ${done ? 'disabled' : ''}>${Qx[x]}</button>`).join('')}</div>${done ? `<p role="status"><b>${qz.pick === q.a ? 'إجابة صحيحة.' : 'إجابة خاطئة.'}</b> ${q.w}</p><button class="main" data-qzn="1">${qz.i === QUIZ.length - 1 ? 'إعادة التمارين' : 'التمرين التالي'}</button>` : ''}`);
  }
  const open = {
    rules() { drawRules(); }, me() { accErr = ''; drawMe(); }, shop() { drawShop(); }, cup() { drawCup.on = 1; loadTop(); drawCup(); drawCup.on = 0; }, pals() { drawPals.on = 1; drawPals(); drawPals.on = 0; pulse(true); }, rooms() { goPublic(); setTimeout(drawRooms); }, cfg() { drawCfg(); }, login() { accErr = ''; drawLogin(); },
    set() {
      const O = P.opts, sel = (id, t, l, v) => `<label>${t}<select id="${id}">${l.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
      $('set').innerHTML = `<h2>إعدادات الغرفة</h2>${solo ? '' : sel('oPub', 'من يمكنه الدخول؟', [['', 'خاصة: بالرابط أو الرمز'], ['1', 'عامة: تظهر في الغرف المفتوحة']], O.pub ? '1' : '') + sel('oVoice', 'الكلام', [['1', 'صوت وكتابة'], ['', 'كتابة فقط بلا ميكروفونات']], O.voice ? '1' : '') + sel('oWatch', 'المشاهدة', [['1', 'مسموحة، بلا رؤية الأوراق'], ['', 'ممنوعة']], O.watch !== false ? '1' : '')}${sel('oQaid', 'نوع اللعب', [['1', 'لعب حر: يمكن القيد'], ['', 'لعب محدود: تُمنع المخالفة']], O.qaid ? '1' : '')}<form method="dialog"><button class="main">تم</button></form>`; skin($('set'));
    },
    sheet() {
      const g = P.g, u = B.team(P.me), s = [0, 0];
      $('sheet').innerHTML = `<h2>النشرة</h2><table><thead><tr><th>الجولة</th><th>لنا</th><th>لهم</th></tr></thead><tbody>${g.rounds.map(r => { s[0] += r.pts[u]; s[1] += r.pts[1 - u]; return `<tr><td>${r.type === 'sun' ? 'صن' : 'حكم'}${MULT[r.mult]}${r.qaid ? '، قيد' : r.kab ? '، كبوت' : ''}</td><td>${r.pts[u]}</td><td>${r.pts[1 - u]}</td></tr>`; }).join('') || '<tr><td colspan="3">لم تنتهِ أي جولة بعد</td></tr>'}<tr class="sum"><td>المجموع</td><td>${g.scores[u]}</td><td>${g.scores[1 - u]}</td></tr></tbody></table>${g.tricks.length ? `<h3>آخر أكلة</h3><div class="cards">${g.tricks[g.tricks.length - 1].cards.map(p => cardSVG(p.c)).join('')}</div>` : ''}<p class="note">الفوز من 152.</p><form method="dialog"><button>إغلاق</button></form>`;
    },
    more() {
      $('more').innerHTML = `<h2>المزيد</h2>${solo || P.watch ? '' : `<p>رمز الغرفة: <b dir="ltr">${code}</b></p>`}<div class="grid">${solo || P.watch ? '' : '<button data-copy="1">نسخ الرابط</button><button data-open="pals">الأصدقاء</button>'}<button data-open="me">ملفي</button><button data-open="rules">القوانين</button><button data-open="cfg">الإعدادات</button>${P.watch ? '' : '<button data-act="lobby">تغيير الفرق</button>'}<button data-quit="1">خروج</button></div>${P.host === P.me && !P.watch ? '<p class="note">أبقِ صفحتك مفتوحة، لأن اللعبة تعمل من جهازك.</p>' : ''}<form method="dialog"><button>إغلاق</button></form>`;
    }
  };
  function askRoom(c, full) {
    if (P || $('ask').open) return; memo.delete($('ask'));
    $('ask').innerHTML = `<h2>${full ? 'الجلسة مكتملة' : 'اللعب بدأ في هذه الجلسة'}</h2><p>${full ? 'يمكنك مشاهدتها الآن. لا تظهر لك أوراق اللاعبين.' : 'ادخل لتلعب مكان كمبيوتر، أو شاهد من دون أن تلعب.'}</p><div class="btns">${full ? '' : `<button class="main" data-room="${c}">دخول</button>`}<button ${full ? 'class="main" ' : ''}data-watch="${c}">مشاهدة</button><button data-close="1">تراجع</button></div>`;
    $('ask').showModal();
  }
  let qd = { target: null, type: null };
  function qaidDialog() {
    const foes = [B.next(P.me), (P.me + 3) % 4];
    $('qaid').innerHTML = `<h2>قيد</h2><p>من المخالف؟</p><div class="grid">${foes.map(i => `<button data-qt="${i}" class="${qd.target === i ? 'on' : ''}">${esc(P.seats[i].name)}</button>`).join('')}</div><h3>ما المخالفة؟</h3><div class="grid">${['revoke', 'notrump', 'noover', 'closed', 'ikka'].filter(k => k === 'revoke' || P.g.K.type === 'hokum').map(k => `<button data-qk="${k}" class="${qd.type === k ? 'on' : ''}">${VIOL[k]}</button>`).join('')}</div><p class="note">إذا كان القيد خاطئًا ذهبت الجولة لهم.</p><div class="btns"><button class="main" data-q="1" ${qd.target === null || !qd.type ? 'disabled' : ''}>قيد</button><button data-close="1">تراجع</button></div>`;
    if (!$('qaid').open) $('qaid').showModal();
  }
  function playCard(c) {
    const g = P.g, ik = !!ui.ikka;
    if (ik && !B.canIkka(c, g.trick, g.K, g.tricks.length)) return toast('تُقال إكة على أكبر ورقة باقية من نوعها، غير الإكة وغير الحكم');
    act({ k: 'play', c, proj: g.tricks.length ? undefined : ui.claims, ikka: ik || undefined });
  }
  function copyLink(b) {
    const t = location.origin + location.pathname + '#' + code, was = b.textContent;
    navigator.clipboard.writeText(t).then(() => { b.textContent = 'تم النسخ'; }, () => { b.textContent = 'الرمز: ' + code; });
    setTimeout(() => { b.textContent = was; }, 1800);
  }
  function quit() { voice.leave(); if (S && S.opts.pub) { S.opts.pub = false; advert(); } if (S) { store.set('host', null); S = null; } else if (net && !watching) act({ k: 'leave' }); setTimeout(() => { location.href = location.pathname + location.search; }, 350); }

  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; if (!b.dataset.c) sfx('click'); const d = b.dataset, dlg = b.closest('dialog');
    if (d.open) { if (dlg) dlg.close(); open[d.open](); $(d.open).showModal(); $(d.open).scrollTop = 0; }
    else if (d.sit) { if (+d.sit !== P.me) act({ k: 'sit', i: +d.sit }); }
    else if (d.swap !== undefined) act({ k: 'swap', ok: !!d.swap });
    else if (d.as !== undefined) { dlg.close(); as = d.as; if (as) hi(); else { net.close(); net = null; say(''); } }
    else if (d.give) { dlg.close(); net.send('h', { t: 'give', p: pid, to: d.give }); }
    else if (d.deny) { dlg.close(); refused.add(d.deny); }
    else if (d.act) { if (dlg) dlg.close(); act({ k: d.act }); }
    else if (d.do) act(JSON.parse(d.do));
    else if (d.vote !== undefined) act({ k: 'vote', ok: !!d.vote });
    else if (d.pk) {
      if (ui.pick.size) { ui.claims.push({ k: d.pk, cards: [...ui.pick] }); ui.pick.clear(); ui.tray = false; ui.note = `سُجّل مشروع ${B.NAMES[d.pk]}، ويُعلن مع أول ورقة تلعبها`; ui.why = ''; }
      else { ui.claims = ui.claims.filter(x => x.k !== d.pk); ui.note = ''; }
      render();
    }
    else if (d.metab) { meTab = d.metab; open.me(); if (!$('me').open) $('me').showModal(); }
    else if (d.me) { meTab = d.me; accErr = ''; drawMe(); }
    else if (d.eq) { const [k, id] = d.eq.split(':'); if (PG.own(prof, k, id)) { prof.eq[k] = id; saveProf(); applyLook(); if ($('shop').open) drawShop(); else drawMe(); } }
    else if (d.buy) { const x = PG.item(d.buy); if (x) { memo.delete($('ask')); $('ask').innerHTML = `<h2>شراء ${x.n}؟</h2><p>السعر ${x.price} ذهب، ويبقى معك ${PG.gold(prof) - x.price}.</p><div class="btns"><button class="main" data-buy2="${d.buy}">شراء</button><button data-close="1">تراجع</button></div>`; $('ask').showModal(); } }
    else if (d.buy2) { dlg.close(); if (PG.buy(prof, d.buy2)) { const [k, id] = d.buy2.split(':'); if (k !== 'say') prof.eq[k] = id; saveProf(); applyLook(); drawTalk(); drawShop(); sfx('win'); } }
    else if (d.cup) { const [k, v] = d.cup.split(':'); cup[k] = +v; if (k === 'when') { cup.touch = false; loadTop(); } else cup.touch = true; drawCup(); drawBoard(); }
    else if (d.pal) { if (dlg && dlg.id === 'ask') dlg.close(); palDo(...d.pal.split(':')); }
    else if (d.tagcopy) navigator.clipboard.writeText(pals.tag).then(() => note('نُسخ رمزك'), () => note('انسخ الرمز يدويًا: ' + pals.tag));
    else if (d.retry) { b.disabled = true; tryAt = Date.now(); $('offTxt').textContent = 'جارٍ إعادة الاتصال…'; retry(); }
    else if (d.alone) { leaveHere(''); history.replaceState(null, '', location.pathname + location.search); $('code').value = ''; $('solo').click(); }
    else if (d.newcode) { b.disabled = true; showCode().catch(er => { saveMsg = er.message; drawCfg(); }); }
    else if (d.codecopy) navigator.clipboard.writeText($('recCode').textContent).then(() => { b.textContent = 'تم النسخ'; }, () => { b.textContent = 'انسخه يدويًا'; });
    else if (d.nopic) dropPic();
    else if (d.lg) { if (dlg && dlg.id !== 'login') dlg.close(); accErr = ''; if (d.lg === 'guest') { if (dlg) dlg.close(); } else { accMode = d.lg; drawLogin(); if (!$('login').open) $('login').showModal(); const f = $('lgMail'); if (f) f.focus(); } }
    else if (d.pf) { if (d.pf === 'snd') { sound = !sound; store.set('snd', sound); } else { pref[d.pf] = !pref[d.pf]; store.set('pref', pref); applyPref(); } drawCfg(); const f = $('cfg').querySelector(`[data-pf=${d.pf}]`); if (f) f.focus(); if (P && P.g) render(); }
    else if (d.mk) { if (d.mk === 'pub') store.set('pub', !!d.v); else mk[d.mk] = !!d.v; drawMake(); const f = $('make').querySelector(`[data-mk=${d.mk}][data-v="${d.v}"]`); if (f) f.focus(); }
    else if (d.pre) { ui.pre = ui.pre === d.pre ? null : d.pre; render(); }
    else if (d.ru) { ruTab = d.ru; drawRules(); }
    else if (d.qz !== undefined) { qz.pick = d.qz; drawRules(); }
    else if (d.qzn) { qz = { i: (qz.i + 1) % QUIZ.length, pick: null }; drawRules(); }
    else if (d.bt) { bTab = d.bt; if (bTab === 'top' && acc.user) loadTop(); drawBoard(); }
    else if (d.sawa) { dlg.close(); act({ k: 'sawa' }); }
    else if (d.priv) { $('ask').innerHTML = '<h2>الخصوصية</h2><p>نحفظ في حسابك بريدك واسمك ونقاطك وشاراتك ومشترياتك وصورتك وقائمة أصدقائك وآخر ظهور لك، ويمكنك حذفها كلها من الإعدادات. اسمك ونقاطك تظهر في الدوري. الضيف تبقى بياناته على جهازه.</p><p>صوتك ينتقل مباشرة بين أجهزة اللاعبين، ولا نسجله. ورسائل الغرفة لمن فيها، أما الدردشة العامة فيراها كل من فتح اللعبة.</p><div class="btns"><button class="main" data-close="1">فهمت</button></div>'; memo.delete($('ask')); $('ask').showModal(); }
    else if (d.out) { clearTimeout(saveT); cloudSave().then(() => acc.logout()).then(async () => { prof = PG.clean(store.get(slot())); await loadMine(); refresh(); }); }
    else if (d.del) { $('ask').innerHTML = '<h2>هل تريد حذف حسابك؟</h2><p>ستُحذف نقاطك وشاراتك وصورتك نهائيًا ولا يمكن استعادتها.</p><div class="btns"><button class="main" data-del2="1">حذف نهائي</button><button data-close="1">تراجع</button></div>'; $('ask').showModal(); }
    else if (d.del2) { dlg.close(); const at = slot(), ap = picSlot(); acc.remove().then(async () => { store.set(at, null); store.set(ap, null); prof = PG.clean(store.get(slot())); await loadMine(); refresh(); toast('حُذف حسابك'); }, er => { saveMsg = er.message; refresh(); }); }
    else if (d.talk) talk(tab ? null : d.talk);
    else if (d.tab) talk(d.tab);
    else if (d.shut) talk(null);
    else if (d.mic || d.mic2) micTap();
    else if (d.deaf) { voice.setDeaf(!voice.deaf); pushVoice(); }
    else if (d.route) voice.reroute().then(ok => { toast(ok ? 'شغّلنا نغمة، وبدّلنا طريقة الصوت. إذا لم تسمع النغمة فارفع صوت الجهاز' : 'المتصفح يمنع الصوت. اضغط الزر مرة أخرى'); });
    else if (d.hang) { voice.leave(); pushVoice(); }
    else if (d.mv) { if (!muteV.delete(d.mv)) muteV.add(d.mv); voice.hush(); render(); }
    else if (d.agree !== undefined) act({ k: 'agree', ok: !!d.agree });
    else if (d.hide) { hidden.add(d.hide); store.set('hidden', [...hidden].slice(-200)); drawTalk(); }
    else if (d.unhide) { hidden.clear(); store.set('hidden', []); drawTalk(); }
    else if (d.quick) sendRoom(d.quick);
    else if (d.ask) { if (dlg) dlg.close(); const r = rooms.get(d.ask); askRoom(d.ask, !r || r.n > 3); }
    else if (d.watch) { if (dlg) dlg.close(); solo = false; code = d.watch; guard(watchRoom); }
    else if (d.room) { if (dlg) dlg.close(); if (!needName()) { if (P) toast('اكتب اسمك في الصفحة الرئيسية أولًا'); return; } solo = false; code = d.room; guard(joinRoom); }
    else if (d.newroom) { if (dlg) dlg.close(); $('create').click(); }
    else if (d.qt) { qd.target = +d.qt; qaidDialog(); }
    else if (d.qk) { qd.type = d.qk; qaidDialog(); }
    else if (d.q) { dlg.close(); act({ k: 'qaid', ...qd }); }
    else if (d.anyway) { dlg.close(); if (P.g.hand.includes(d.anyway) && myTurn(P.g)) playCard(d.anyway); }
    else if (d.close) dlg.close();
    else if (d.copy || b.id === 'copy') copyLink(b);
    else if (d.quit) quit();
    else if (d.c && ui.tray) {
      const i = ui.claims.findIndex(x => x.cards.includes(d.c)); if (i >= 0) { ui.claims.splice(i, 1); ui.note = ''; } else if (!ui.pick.delete(d.c)) ui.pick.add(d.c);
      ui.why = ''; render();
    } else if (d.c) {
      const g = P.g;
      if (ui.ready && myTurn(g)) { const same = ui.ready === d.c; clearTimeout(ui.fire); ui.fire = 0; ui.ready = null; if (same) return render(); }
      if (g.phase !== 'play' || !myTurn(g)) {
        if (!['play', 'trick'].includes(g.phase) || P.seats[P.me].auto || pending && pending.a.c === d.c) return;
        ui.ready = ui.ready === d.c ? null : d.c; return render();
      }
      const v = B.violation(d.c, g.hand, g.trick, g.K, P.me);
      if (!v) return playCard(d.c);
      const msg = { revoke: 'لديك ورق من النوع نفسه، ويجب أن تتبعه.', notrump: 'الأكلة للخصم، ويجب أن تقطع بالحكم.', noover: 'يجب أن تلعب حكمًا أكبر.', closed: 'الحكم مقفول، فلا يمكنك البدء به.' }[v];
      $('ask').innerHTML = `<h2>هذه مخالفة</h2><p>${msg}${P.opts.qaid ? ' يمكنك لعبها، لكن إذا قيّدك الخصم خسرتم الجولة.' : ''}</p><div class="btns"><button class="main" data-close="1">اختيار ورقة أخرى</button>${P.opts.qaid ? `<button data-anyway="${d.c}">ألعبها رغم ذلك</button>` : ''}</div>`;
      sfx('error'); $('ask').showModal();
    }
  });
  /* الدردشة تغطي الشاشة في الجوال: أي ضغطة خارجها تغلقها فقط، ولا تلعب ورقة بالخطأ */
  addEventListener('click', e => {
    if (!tab || matchMedia('(min-width:1000px) and (min-aspect-ratio:9/10)').matches || e.target.closest('#talk,#menu,dialog,[data-talk]')) return;
    e.stopPropagation(); e.preventDefault(); if (document.activeElement) document.activeElement.blur(); talk(null);
  }, true);
  /* كليك يمين على لاعب، أو ضغطة مطولة بالجوال: قائمتنا بدل قائمة المتصفح */
  let openedAt = 0, press = 0, from = null;
  const shut = () => { $('menu').hidden = true; };
  const seatAt = el => { const s = el.closest && el.closest('.seat,.meSeat'); if (!s || !P) return -1; return s.dataset.sit !== undefined ? +s.dataset.sit : s.id === 'lobbyMe' ? P.me : (P.me + +s.id.slice(1)) % 4; };
  function menu(i, x, y) {
    if (P.watch) return;
    const p = P.seats[i], V = P.opts.voice && !solo, b = (a, t) => `<button role="menuitem" ${a}>${t}</button>`;
    $('menu').innerHTML = `<p>${esc(p.name)}</p>` + (i === P.me
      ? !V ? '<small>هذا أنت</small>' : b('data-mic="1"', !voice.on ? 'دخول الصوت' : voice.mic ? 'إغلاق ميكروفوني' : !voice.canTalk ? 'أعد المحاولة' : 'فتح ميكروفوني') + (voice.on ? b('data-deaf="1"', voice.deaf ? 'سماع الجميع' : 'كتم الجميع') + b('data-hang="1"', 'مغادرة الصوت') : '')
      : p.bot ? (P.started ? '<small>كمبيوتر، لا صوت له</small>' : b(`data-sit="${i}"`, 'اجلس هنا'))
      : `<small>${!p.on ? 'انقطع' : muteV.has(p.u) ? 'مكتوم عندك' : !V ? 'كتابة فقط' : !p.vc ? 'لم يدخل الصوت' : p.mic ? 'ميكروفونه مفتوح' : 'ميكروفونه مغلق'}</small>` + (V && p.vc && voice.on ? `<label>صوته<input type="range" min="0" max="100" value="${Math.round(voice.vol(p.u) * 100)}" data-vol="${p.u}"></label>` : '') + (p.look ? `<small>${PG.titleOf(p.look.lv)}، مستوى ${p.look.lv}</small>` : '') + b(`data-mv="${p.u}"`, muteV.has(p.u) ? 'إلغاء الكتم' : 'كتم') + (P.started ? '' : b(`data-sit="${i}"`, 'تبديل المكان معه')) + b('data-tab="room"', 'الدردشة'));
    const m = $('menu'); m.hidden = false; openedAt = Date.now();
    m.style.left = Math.max(6, Math.min(x, innerWidth - m.offsetWidth - 6)) + 'px'; m.style.top = Math.max(6, Math.min(y, innerHeight - m.offsetHeight - 6)) + 'px';
  }
  document.addEventListener('contextmenu', e => {
    if ($('menu').contains(e.target)) return e.preventDefault();
    if (!e.target.closest('.scene')) return shut();
    e.preventDefault(); clearTimeout(press); const i = seatAt(e.target); if (i < 0) shut(); else menu(i, e.clientX, e.clientY);
  });
  document.addEventListener('touchstart', e => { const t = e.touches[0], i = seatAt(e.target); clearTimeout(press); if (i < 0 || e.touches.length > 1) return; from = t; press = setTimeout(() => menu(i, t.clientX, t.clientY), 480); }, { passive: true });
  document.addEventListener('touchmove', e => { if (from && Math.hypot(e.touches[0].clientX - from.clientX, e.touches[0].clientY - from.clientY) > 10) clearTimeout(press); }, { passive: true });
  for (const n of ['touchend', 'touchcancel']) document.addEventListener(n, () => clearTimeout(press));
  document.addEventListener('click', e => {
    if ($('menu').hidden) return;
    if ($('menu').contains(e.target)) { if (e.target.closest('button')) setTimeout(shut); return; }
    if (Date.now() - openedAt < 700) { e.stopPropagation(); e.preventDefault(); } else shut();   // رفعة الأصبع بعد الضغطة المطولة ما تنحسب ضغطة
  }, true);
  $('menu').addEventListener('input', e => { if (e.target.dataset.vol) voice.vol(e.target.dataset.vol, e.target.value / 100); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); }); addEventListener('resize', shut);
  $('people').addEventListener('change', async e => { if (e.target.id === 'spkDev') { await voice.speaker(e.target.value); store.set('spk', voice.out); return toast('تغيّرت السماعة'); } if (e.target.id !== 'micDev') return; const err = await voice.pick(e.target.value); if (err) toast(err); else store.set('micdev', voice.dev); memo.delete($('people')); drawTalk(); });
  $('me').addEventListener('change', e => { if (e.target.id === 'picFile' && e.target.files[0]) setPic(e.target.files[0]); });
  $('pals').addEventListener('submit', e => { e.preventDefault(); const t = $('palTag').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (t.length !== 8) return note('رمز الصديق من ثماني خانات'); $('palTag').value = ''; palDo('add', t); });
  setInterval(pulse, 5000); setTimeout(() => pulse(true), 2500);
  $('login').addEventListener('submit', async e => {
    if (e.target.id !== 'accForm') return; e.preventDefault(); if (busy) return;
    const f = new FormData(e.target), em = String(f.get('email')).trim(), pw = String(f.get('pw')); busy = true; accErr = ''; e.target.querySelector('.go').disabled = true; let ok = false;
    const was = accMode;
    try { if (was === 'forgot') await acc.recover(em, String(f.get('code')), pw); await (was === 'new' ? acc.signup(em, pw) : acc.login(em, pw)); await cloudLoad(); ok = true; } catch (er) { accErr = er.message; }
    busy = false; if (ok) { accMode = 'start'; $('login').close(); refresh(); if (was !== 'login') showCode().catch(() => toast('أنشئ رمز الاستعادة من الإعدادات')); return toast('تم تسجيل الدخول'); } drawLogin(); $('lgMail').value = em;
  });
  $('qaidBtn').onclick = () => { qd = { target: null, type: null }; qaidDialog(); };
  $('ikkaBtn').onclick = () => { ui.ikka = !ui.ikka; render(); };
  $('projBtn').onclick = () => { ui.tray = !ui.tray; ui.pick.clear(); ui.why = ''; render(); };
  $('sawaBtn').onclick = () => { if (!pref.sawa) return act({ k: 'sawa' }); memo.delete($('ask')); $('ask').innerHTML = '<h2>هل تعلن السوا؟</h2><p>إذا كانت غير صحيحة وقيّدك الخصم خسرتم الجولة.</p><div class="btns"><button class="main" data-sawa="1">نعم، سوا</button><button data-close="1">تراجع</button></div>'; $('ask').showModal(); };
  $('hintBtn').onclick = () => {
    const g = P.g, used = ui.claims.flatMap(x => x.cards), pr = g.phase === 'play' && !g.tricks.length && !ui.tray ? B.projectsOf(g.hand, g.K.type).find(x => !x.cards.some(c => used.includes(c))) : null;
    if (pr && ui.claims.length < 2) { ui.tray = true; ui.pick = new Set(pr.cards); ui.why = `لديك مشروع ${B.NAMES[pr.k]}. لإعلانه اضغط ${pr.k === 'four' ? '٤٠٠' : B.NAMES[pr.k]}`; return render(); }
    const h = AI.hint(P.g); if (h) { ui.why = h.why; ui.tip = h.a.c || null; render(); } };
  $('autoBtn').onclick = () => act({ k: 'auto', on: !P.seats[P.me].auto });
  $('set').addEventListener('change', () => act({ k: 'opts', qaid: !!$('oQaid').value, ...(solo ? {} : { voice: !!$('oVoice').value, watch: !!$('oWatch').value, pub: !!$('oPub').value }) }));
  for (const s of [1, 2, 3]) $('s' + s).addEventListener('click', () => { if (!solo && P && !P.watch && !P.seats[(P.me + s) % 4].bot) talk('room'); });
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d && d.id !== 'result') d.close(); }));

  /* شاشة التحميل: تعد الصور اللي تحتاجها أول شاشة وتختفي إذا جهزت، والباقي يتحمل بعدها */
  (() => {
    const box = $('load'), K = self.BALOOT_PACK || { images: [] }, src = n => K.dir + n + '.' + K.ext;
    const need = ['frame', 'S', 'D', 'H', 'C', 'K', 'Q', 'J', 'back', 'rug', 'bg', 'avatar', 'seat', 'bot', innerWidth / innerHeight < .9 ? 'home-m' : 'home'].filter(n => K.images.includes(n));
    const get = n => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = src(n); });
    const jobs = [...need.map(get), document.fonts ? document.fonts.ready : 0]; let n = 0, over = false;
    const step = () => { const p = Math.round(++n / jobs.length * 100); box.querySelector('.track span').style.width = p + '%'; box.querySelector('.pc').textContent = p + '%'; };
    const end = () => { if (over) return; over = true; box.classList.add('gone'); setTimeout(() => box.remove(), 400); if (cur === 'home' && acc.ready && !acc.user && !readCode() && !store.get('greet')) { store.set('greet', 1); open.login(); $('login').showModal(); } K.images.filter(x => !need.includes(x) && !x.startsWith('home')).forEach(get); };
    jobs.forEach(j => Promise.resolve(j).then(step, step)); Promise.allSettled(jobs).then(() => setTimeout(end, 250)); setTimeout(end, 9000);
  })();
  /* البداية */
  const readCode = () => location.hash.slice(1).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const needName = () => { if (cleanName($('name').value)) { store.set('name', myName()); return true; } say('اكتب اسمك أولًا.'); $('name').focus(); return false; };
  const guard = f => f().catch(() => say('تعذّر الاتصال من هذا المتصفح. افتح الرابط من كروم أو سفاري.'));
  const mk = { qaid: true, voice: true, watch: true, ...(store.get('mk') || {}) };
  const newRoom = () => { if (needName()) { solo = false; code = newId(6); guard(() => openRoom(null, { ...mk, name: cleanText(mk.name).slice(0, 20), pub: store.get('pub') !== false })); } };
  function drawMake() {
    const pubOn = store.get('pub') !== false, seg = (k, v, l) => `<div class="seg">${l.map(([x, t]) => `<button type="button" data-mk="${k}" data-v="${x ? 1 : ''}" aria-pressed="${v === x}">${t}</button>`).join('')}</div>`;
    const n = $('mkName'); if (n) mk.name = n.value;
    $('make').innerHTML = `<section class="sec"><h3>إنشاء جلسة</h3><form id="mkForm"><label for="mkName">اسم الجلسة</label><span class="fld"><input id="mkName" maxlength="20" autocomplete="off" placeholder="جلسة ${esc(myName())}" value="${esc(mk.name || '')}"></span>
      <b>من يدخلها؟</b>${seg('pub', pubOn, [[true, 'عامة'], [false, 'خاصة']])}<small>${pubOn ? 'تظهر في الغرف المفتوحة لكل من فتح اللعبة.' : 'لا يدخلها إلا من لديه الرابط أو الرمز.'}</small>
      <b>نوع اللعب</b>${seg('qaid', mk.qaid, [[true, 'لعب حر'], [false, 'لعب محدود']])}<small>${mk.qaid ? 'يمكن للاعب أن يخالف، وللخصم أن يقيّده.' : 'تُمنع المخالفة، ولا يوجد قيد.'}</small>
      <b>الكلام</b>${seg('voice', mk.voice, [[true, 'صوت وكتابة'], [false, 'كتابة فقط']])}
      <b>المشاهدة</b>${seg('watch', mk.watch, [[true, 'مسموحة'], [false, 'ممنوعة']])}<small>المشاهد لا يرى أوراق أحد.</small><button class="go">إنشاء الجلسة</button></form></section><button class="back" data-close="1">عودة</button>`;
  }
  $('make').addEventListener('submit', ev => { ev.preventDefault(); mk.name = $('mkName').value; store.set('mk', mk); $('make').close(); newRoom(); });
  $('create').onclick = () => { if (needName()) { drawMake(); $('make').showModal(); } };
  /* أقرب غرفة عامة فيها مكان وما بدأت، وإذا ما فيه ننشئ غرفة */
  $('playNow').onclick = async () => {
    if (!needName()) return;
    const b = $('playNow'); b.disabled = true; say('نبحث لك عن غرفة…'); goPublic(); if (pub && pub.up) pub.send('all', { t: 'ask', p: gid });
    const near = () => [...rooms].filter(([, r]) => !r.st && r.n < 4 && Date.now() - r.at < 12000).sort((x, y) => y[1].n - x[1].n)[0];
    let c; for (let i = 0, ups = 0; i < 28 && ups < 9 && !(c = near()); i++) { await new Promise(r => setTimeout(r, 250)); if (pub && pub.up) ups++; }
    b.disabled = false; if (P || net || S) return;
    if (c) { solo = false; code = c[0]; guard(joinRoom); } else { say(''); newRoom(); }
  };
  $('solo').onclick = () => { solo = true; code = ''; if (!cleanName($('name').value)) $('name').value = 'أنا'; guard(() => openRoom()); };
  $('enter').onclick = () => { code = $('code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (code.length !== 6) return say('رمز الغرفة من ست خانات.'); if (needName()) guard(joinRoom); };
  $('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('enter').click(); });
  $('name').value = store.get('name') || ''; $('code').value = readCode();
  loadMine(); if (acc.user) cloudLoad().catch(() => { });
  $('fan').innerHTML = ['HQ', 'SK', 'HA', 'DJ'].map((c, i) => cardSVG(c).replace('<svg', `<svg style="--i:${i}"`)).join('');
  applyPref(); const old = store.get('host');
  show('home');
  if (old && !old.solo && old.code === readCode()) { code = old.code; guard(() => openRoom(old)); }
  else if (readCode()) { $('enter').className = 'main'; if (store.get('room') === readCode() && $('name').value) { code = readCode(); guard(joinRoom); } else say('وصلك رابط غرفة. اكتب اسمك ثم اضغط دخول.'); }
  addEventListener('hashchange', () => { if (!P && !net) $('code').value = readCode(); });
  addEventListener('pagehide', () => { if (P && !solo && !watching) store.set('room', code); });
}
