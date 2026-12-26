/* الصوت: اتصال مباشر بين أجهزة اللاعبين (WebRTC). الغرفة توصل رسائل التعارف فقط، والصوت ما يمر عليها.
   صاحب المعرف الأصغر هو اللي يبدأ الاتصال، عشان ما يبدأ الاثنين مع بعض. */
self.makeVoice = function ({ send, muted, change }) {
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const rnd = () => Math.random().toString(36).slice(2, 10);
  const peers = new Map();
  const early = new Map(); // عرض وصل قبل قائمة اللاعبين
  const V = { outs: [], out: '', alt: false, devs: [], dev: '', err: '', on: false, mic: false, deaf: false, sid: null, canTalk: false };
  let stream = null, me = '', turn = 0, was = false;

  /* السماعة: كروم في ويندوز يطلع صوت المكالمة من السماعة المرتبطة بالمايك، حتى لو كانت فاضية. نحدد السماعة الأساسية بالاسم */
  let sink = '';
  const toSink = a => { if (sink && a.setSinkId) a.setSinkId(sink).catch(() => { }); };
  function speakers(all) {
    const o = all.filter(d => d.kind === 'audiooutput' && d.deviceId), def = o.find(d => d.deviceId === 'default'), real = o.filter(d => !['default', 'communications'].includes(d.deviceId));
    V.outs = 'setSinkId' in HTMLMediaElement.prototype ? real.map(d => ({ id: d.deviceId, n: d.label })) : [];
    const d = V.outs.find(x => x.id === V.out) || def && (V.outs.find(x => x.n && def.label.endsWith(x.n)) || V.outs.find(x => x.id === (real.find(r => r.groupId === def.groupId) || {}).deviceId));
    sink = d ? d.id : ''; V.outNow = sink; peers.forEach(p => toSink(p.audio)); if (ac && ac.setSinkId && sink) ac.setSinkId(sink).catch(() => { });
  }
  V.speaker = async id => { V.out = id; await list(); change(); };
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', async () => { if (V.on && stream) { await list(); change(); } });

  const vol = new Map();
  const hush = () => peers.forEach((p, u) => { const v = vol.has(u) ? vol.get(u) : 1; p.off = V.deaf || muted(u); p.audio.volume = v; p.audio.muted = p.off || V.alt; if (p.gain) p.gain.gain.value = p.off ? 0 : v; });
  const applyMic = () => { if (stream) stream.getAudioTracks().forEach(t => { t.enabled = V.mic; }); };
  function drop(u) { const p = peers.get(u); if (!p) return; if (p.src) p.src.disconnect(); peers.delete(u); clearTimeout(p.timer); if (p.pc) p.pc.close(); p.audio.srcObject = null; p.audio.remove(); }

  /* المتصفح قد يمنع تشغيل الصوت حتى يلمس اللاعب الشاشة. لمسة الجوال تنحسب عند رفع الأصبع (click) لا عند نزوله */
  function play(p) { p.audio.play().then(() => { if (p.stuck) { p.stuck = false; change(); } }, e => { if (e.name === 'NotAllowedError' && !p.stuck) { p.stuck = true; change(); } }); }
  for (const n of ['click', 'touchend', 'keydown']) addEventListener(n, () => peers.forEach(p => { if (p.audio.srcObject && p.audio.paused) play(p); }), true);
  /* طريق ثاني لتشغيل الصوت: عبر AudioContext بدل عنصر الصوت، لجوال ما يطلع منه شيء بالطريق العادي */
  function wire(p) {
    if (p.src) { p.src.disconnect(); p.src = p.gain = null; }
    if (!V.alt || !p.audio.srcObject) return;
    p.src = ac.createMediaStreamSource(p.audio.srcObject); p.gain = ac.createGain(); p.src.connect(p.gain).connect(ac.destination);
  }
  /* زر «لا أسمع أحدًا»: يبدل الطريق ويشغل نغمة من نفس الطريق */
  V.reroute = async () => {
    ac = ac || new AudioContext(); const up = ac.resume(); V.alt = !V.alt; peers.forEach(p => { wire(p); if (p.audio.srcObject) play(p); }); hush();
    await Promise.race([up, new Promise(r => setTimeout(r, 1500))]);
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .9); o.frequency.value = 660;
    let el = null; if (V.alt) o.connect(g).connect(ac.destination); else { const d = ac.createMediaStreamDestination(); o.connect(g).connect(d); el = new Audio(); el.srcObject = d.stream; toSink(el); el.play().catch(() => { }); }
    o.start(t); o.stop(t + 1); change(); return ac.state === 'running';
  };
  V.stuck = () => [...peers.values()].some(p => p.stuck);
  V.got = u => peers.has(u) ? peers.get(u).got || 'ok' : 'ok';
  V.heard = u => peers.has(u) ? peers.get(u).hears || '' : '';
  /* كل طرف يخبر الثاني: هل يصله صوته فعلًا؟ وإذا انقطع الصوت والاتصال قائم نعيد بناءه */
  setInterval(() => peers.forEach(async (p, u) => {
    const pc = p.pc; if (!V.on || !pc || pc.connectionState !== 'connected') return;
    let n = 0, en = null; try { (await pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') { n += r.packetsReceived || 0; if (r.totalAudioEnergy !== undefined) en = (en || 0) + r.totalAudioEnergy; } }); } catch { return; }
    if (p.pc !== pc || peers.get(u) !== p) return;
    const flow = p.seenPc === pc && n > p.pk; const first = p.seenPc !== pc, loud = en === null || en - (p.en || 0) > 1e-6; p.seenPc = pc; p.pk = n; p.en = en; if (first) return;
    if (p.audio.paused && p.audio.srcObject) play(p);
    const got = !flow ? 'none' : loud ? 'ok' : 'silent'; p.hush = got === 'ok' ? 0 : (p.hush || 0) + 1; const show = p.hush >= 3 ? got : 'ok'; if (show !== p.got) { p.got = show; change(); }
    p.dry = flow || !p.mic ? 0 : (p.dry || 0) + 1;
    const st = !flow ? 'none' : V.deaf ? 'deaf' : (V.alt ? ac.state !== 'running' : p.audio.paused) ? 'stuck' : loud ? 'ok' : 'silent';
    if (st !== p.said || Date.now() - p.saidAt > 12000) { p.said = st; p.saidAt = Date.now(); send(u, { mine: V.sid, yours: p.sid, st }); }
    if (p.dry >= 3 && (p.fix = (p.fix || 0) + 1) <= 3) { p.dry = 0; p.tries = 0; if (me < u) offer(u, p); else send(u, { mine: V.sid, yours: p.sid, re: 1 }); }
  }), 2500);

  function build(u, p) {
    if (p.pc) { p.pc.onconnectionstatechange = null; p.pc.close(); }
    const pc = p.pc = new RTCPeerConnection({ iceServers: ICE });
    pc.ontrack = e => { p.audio.srcObject = e.streams[0] || new MediaStream([e.track]); play(p); if (V.alt) wire(p); hush(); };
    pc.onconnectionstatechange = () => {
      if (p.pc !== pc) return;
      const s = pc.connectionState;
      if (s === 'connected') { p.state = 'on'; p.tries = 0; clearTimeout(p.timer); }
      if (s === 'failed') { p.state = 'wait'; if (me < u) offer(u, p); }
      change();
    };
    return pc;
  }
  // ننتظر العناوين تكتمل ونرسلها برسالة وحدة
  const gathered = pc => new Promise(ok => {
    if (pc.iceGatheringState === 'complete') return ok();
    const t = setTimeout(ok, 1800);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } });
  });
  async function offer(u, p) {
    clearTimeout(p.timer);
    if (p.tries++ >= 5) { p.state = 'fail'; return change(); }
    const pc = build(u, p), k = p.k = rnd();
    p.timer = setTimeout(() => { if (peers.get(u) === p && p.pc === pc && pc.connectionState !== 'connected') offer(u, p); }, 9000);
    try {
      if (stream) stream.getTracks().forEach(t => pc.addTrack(t, stream)); else pc.addTransceiver('audio', { direction: 'recvonly' });
      await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
      if (p.pc === pc) send(u, { k, mine: V.sid, yours: p.sid, o: pc.localDescription.sdp });
    } catch { /* المؤقت يعيد المحاولة */ }
  }
  V.signal = async (u, d) => {
    const p = peers.get(u);
    if (V.on && d && d.yours === V.sid && typeof d.o === 'string' && (!p || p.sid !== d.mine)) { early.set(u, d); return; }
    if (!V.on || !p || !d || d.yours !== V.sid || d.mine !== p.sid) return;
    if (typeof d.st === 'string') { if (p.hears !== d.st) { p.hears = d.st; change(); } return; }
    if (d.re) { if (me < u) { p.tries = 0; offer(u, p); } return; }
    try {
      if (typeof d.o === 'string') {
        if (me < u) return;
        const pc = build(u, p); await pc.setRemoteDescription({ type: 'offer', sdp: d.o });
        if (stream) stream.getTracks().forEach(t => pc.addTrack(t, stream));
        await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc);
        if (p.pc === pc) send(u, { k: d.k, mine: V.sid, yours: p.sid, a: pc.localDescription.sdp });
      } else if (typeof d.a === 'string' && d.k === p.k && p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription({ type: 'answer', sdp: d.a });
    } catch { /* نعيد المحاولة بعدين */ }
  };
  /* list: اللي داخلين الصوت غيري [{u, sid}] */
  V.sync = (myU, list) => {
    if (!V.on) return; me = myU;
    for (const [u, p] of [...peers]) if (!list.some(x => x.u === u && x.sid === p.sid)) drop(u);
    for (const x of list) if (!peers.has(x.u)) {
      const audio = document.createElement('audio'); audio.autoplay = true; audio.setAttribute('playsinline', ''); audio.hidden = true; document.body.append(audio); toSink(audio);
      const p = { sid: x.sid, audio, pc: null, state: 'wait', tries: 0, k: '' }; peers.set(x.u, p);
      if (me < x.u) offer(x.u, p); else if (early.has(x.u)) { const d = early.get(x.u); early.delete(x.u); V.signal(x.u, d); }
    }
    for (const x of list) if (peers.has(x.u)) peers.get(x.u).mic = !!x.mic;
    hush();
  };
  V.join = async () => {
    const n = ++turn; let err = null, s = null;
    session('play-and-record');
    try { s = await grab(V.dev).catch(e => { if (!V.dev || e.name === 'NotAllowedError') throw e; V.dev = ''; return grab(''); }); }
    catch (e) { err = WHY[e && e.name] || 'تعذّر تشغيل الميكروفون.'; }
    if (n !== turn) { if (s) s.getTracks().forEach(t => t.stop()); return null; }
    if (!s) session('auto'); stream = s; watch(); V.err = err || ''; meter(); V.on = true; V.deaf = false; V.canTalk = V.mic = !!s; V.sid = rnd(); applyMic(); await list(); return err;
  };
  const WHY = { NotAllowedError: 'المتصفح يمنع الميكروفون. اسمح به من رمز القفل بجانب عنوان الموقع، ثم اضغط «أعد المحاولة».', NotFoundError: 'لا يوجد ميكروفون موصول بهذا الجهاز.', NotReadableError: 'الميكروفون مشغول ببرنامج آخر. أغلق البرنامج ثم أعد المحاولة.', TypeError: 'هذا المتصفح لا يدعم الميكروفون. افتح الرابط من كروم أو سفاري.' };
  const grab = id => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(id ? { deviceId: { exact: id } } : {}) } });
  async function list() {
    try { const all = stream ? await navigator.mediaDevices.enumerateDevices() : []; speakers(all); V.devs = all.filter(d => d.kind === 'audioinput' && d.deviceId && !['default', 'communications'].includes(d.deviceId)).map(d => ({ id: d.deviceId, n: d.label })); } catch { V.devs = []; }
    const t = stream && stream.getAudioTracks()[0], id = t && t.getSettings().deviceId, d = V.devs.find(x => x.id === id) || V.devs.find(x => t && x.n && t.label.includes(x.n)); V.dev = d ? d.id : V.dev;
  }
  /* تغيير الميكروفون بدون قطع الاتصال */
  V.pick = async id => {
    const n = turn; let s; try { s = await grab(id); } catch (e) { return WHY[e.name] || 'تعذّر تشغيل هذا الميكروفون.'; }
    if (n !== turn || !stream) { s.getTracks().forEach(t => t.stop()); return null; }
    stream.getTracks().forEach(t => t.stop()); stream = s; V.dev = id; V.err = ''; applyMic(); meter(); watch();
    for (const p of peers.values()) if (p.pc) for (const x of p.pc.getSenders()) if (x.track || p.pc.getSenders().length === 1) x.replaceTrack(s.getAudioTracks()[0]).catch(() => { });
    return null;
  };
  /* الجوال يوقف المايك إذا طلع اللاعب من الصفحة أو جاه اتصال، فنفتحه له من جديد */
  let fixing = false;
  function watch() { const t = stream && stream.getAudioTracks()[0]; if (t) t.onended = t.onmute = () => setTimeout(revive, 800); }
  async function revive() {
    const t = stream && stream.getAudioTracks()[0];
    if (!t || fixing || document.hidden || t.readyState === 'live' && !t.muted) return;
    fixing = true; const err = await V.pick(V.dev); fixing = false; if (err) { V.err = err; change(); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (ac) ac.resume(); setTimeout(revive, 500); } });
  /* مستوى صوتي أنا، ليعرف اللاعب أن ميكروفونه يلتقط */
  let ac = null, src = null, an = null, buf = null, openAt = 0, heard = false;
  function meter() {
    if (src) { src.disconnect(); src = an = null; } heard = false; openAt = Date.now(); if (!stream) return;
    try { ac = ac || new AudioContext(); ac.resume(); an = ac.createAnalyser(); an.fftSize = 1024; buf = new Float32Array(1024); src = ac.createMediaStreamSource(stream); src.connect(an); } catch { an = null; }
  }
  V.level = () => { if (!an || !V.mic) { openAt = Date.now(); return 0; } an.getFloatTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x)); if (m > .004) heard = true; return Math.min(1, m * 3); };
  V.silent = () => !!an && V.mic && ac.state === 'running' && !heard && Date.now() - openAt > 5000;
  // آيفون: يوضح للنظام أننا نتكلم ونسمع معًا، فلا يخفض الصوت أو يوقفه
  const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch { /* غير مدعوم */ } };
  V.leave = () => { turn++; session('auto'); early.clear(); if (src) { src.disconnect(); src = an = null; } V.devs = []; V.err = ''; [...peers.keys()].forEach(drop); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; V.on = V.mic = V.deaf = V.canTalk = false; V.sid = null; };
  V.setMic = b => { V.mic = !!b && V.canTalk; if (V.mic) V.deaf = false; applyMic(); hush(); };
  V.setDeaf = b => { if (b) { was = V.mic; V.deaf = true; V.mic = false; } else { V.deaf = false; V.mic = was && V.canTalk; } applyMic(); hush(); };
  V.hush = hush;
  V.vol = (u, v) => { if (v === undefined) return vol.has(u) ? vol.get(u) : 1; vol.set(u, Math.min(1, Math.max(0, v))); hush(); };
  V.state = u => peers.has(u) ? peers.get(u).state : '';
  V.talking = u => {
    const p = peers.get(u); if (!p || !p.pc || p.off) return false;
    const r = p.pc.getReceivers()[0], s = r && r.getSynchronizationSources ? r.getSynchronizationSources()[0] : null;
    return !!s && s.audioLevel > .015;
  };
  return V;
};
