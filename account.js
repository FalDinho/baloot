/* حساب اللاعب على Supabase. إذا الرابط والمفتاح فاضيين، الإنجازات تنحفظ على الجهاز بس.
   المفتاح هنا هو المفتاح العام (publishable)، مسموح يكون ظاهر. لا تحط المفتاح السري هنا أبدًا. */
self.BALOOT_DB = { url: 'https://huxcmzgbizrmgwmhsacf.supabase.co', key: 'sb_publishable_iBSykNHrMFROpTCXH_IIWQ_6FVnJdQl' };

self.makeAccount = function (cfg, store) {
  const A = { ready: !!(cfg.url && cfg.key), get user() { return ses ? ses.user : null; } };
  let ses = A.ready ? store.get('ses') : null, fresh = null;
  const keep = s => { ses = s; store.set('ses', s); };
  const MSG = [[/already.registered|already.exists/i, 'هذا البريد مسجل من قبل. سجّل الدخول به.'], [/invalid login|invalid_credentials/i, 'البريد أو كلمة المرور غير صحيحة.'], [/password/i, 'كلمة المرور ضعيفة. اجعلها 8 خانات أو أكثر.'], [/rate|too.many/i, 'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.'], [/email/i, 'تأكد من البريد الإلكتروني.']];
  async function call(path, body, token) {
    let r; try { r = await fetch(cfg.url + path, { method: 'POST', headers: { apikey: cfg.key, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) }); }
    catch { throw Object.assign(Error('تعذّر الوصول إلى الخادم. تأكد من اتصالك.'), { net: true }); }
    const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { /* رد مو JSON */ }
    if (!r.ok) { const m = String(d && (d.error_code || d.code) || '') + ' ' + String(d && (d.msg || d.message || d.error_description) || ''); throw Object.assign(Error((MSG.find(x => x[0].test(m)) || [0, 'حدث خطأ في الحساب. أعد المحاولة.'])[1]), { status: r.status }); }
    return d;
  }
  const take = d => { if (!d || !d.access_token) return false; keep({ at: d.access_token, rt: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, user: { id: d.user.id, email: d.user.email } }); return true; };
  async function token() {
    if (!ses) throw Error('سجّل دخولك أولًا.');
    if (Date.now() < ses.exp - 60000) return ses.at;
    // تجديد واحد في نفس الوقت، لأن رمز التجديد يستخدم مرة وحدة
    fresh = fresh || call('/auth/v1/token?grant_type=refresh_token', { refresh_token: ses.rt }).then(take).finally(() => { fresh = null; });
    try { await fresh; } catch (e) { if (!e.net) keep(null); throw e; }
    return ses.at;
  }
  const rpc = async (name, body) => call('/rest/v1/rpc/' + name, body, await token());
  A.signup = async (email, password) => { if (!take(await call('/auth/v1/signup', { email, password }))) throw Error('وصلتك رسالة تأكيد. افتحها ثم سجّل الدخول.'); };
  A.login = async (email, password) => { take(await call('/auth/v1/token?grant_type=password', { email, password })); };
  A.logout = async () => { const s = ses; keep(null); if (s) call('/auth/v1/logout?scope=local', {}, s.at).catch(() => { }); };
  A.load = () => rpc('my_profile');
  A.save = (name, data) => rpc('save_progress', { p_name: name, p_data: data });
  A.savePic = d => rpc('save_pic', { p_pic: d });
  A.top = () => rpc('top_players');
  A.league = back => rpc('league', { p_back: back });
  A.social = (room, show) => rpc('social', { p_room: room, p_show: !!show });
  A.friendAdd = tag => rpc('friend_add', { p_tag: tag });
  A.friendSet = (tag, ok) => rpc('friend_set', { p_tag: tag, p_ok: ok });
  A.friendInvite = (tag, room) => rpc('friend_invite', { p_tag: tag, p_room: room });
  A.newCode = () => rpc('new_code');
  A.recover = async (email, code, password) => { if (await call('/rest/v1/rpc/recover', { p_email: email, p_code: code, p_new: password }) !== true) throw Error('البريد أو الرمز غير صحيح. بعد خمس محاولات خاطئة انتظر ساعة.'); };
  A.remove = async () => { await rpc('delete_me'); keep(null); };
  return A;
};
