/* الصوت: اتصال مباشر بين أجهزة اللاعبين (WebRTC). الغرفة توصل رسائل التعارف فقط، والصوت ما يمر عليها.
   صاحب المعرف الأصغر هو اللي يبدأ الاتصال، عشان ما يبدأ الاثنين مع بعض. */
self.makeVoice = function ({ send, muted, change }) {
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const rnd = () => Math.random().toString(36).slice(2, 10);
  const peers = new Map();
  const V = { on: false, mic: false, deaf: false, sid: null, canTalk: false };
  let stream = null, me = '', turn = 0, was = false;

  const vol = new Map();
  const hush = () => peers.forEach((p, u) => { p.audio.volume = vol.has(u) ? vol.get(u) : 1; p.audio.muted = V.deaf || muted(u); });
  const applyMic = () => { if (stream) stream.getAudioTracks().forEach(t => { t.enabled = V.mic; }); };
  function drop(u) { const p = peers.get(u); if (!p) return; peers.delete(u); clearTimeout(p.timer); if (p.pc) p.pc.close(); p.audio.srcObject = null; }

  function build(u, p) {
    if (p.pc) { p.pc.onconnectionstatechange = null; p.pc.close(); }
    const pc = p.pc = new RTCPeerConnection({ iceServers: ICE });
    pc.ontrack = e => { p.audio.srcObject = e.streams[0] || new MediaStream([e.track]); p.audio.play().catch(() => { }); };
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
    if (!V.on || !p || !d || d.yours !== V.sid || d.mine !== p.sid) return;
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
      const audio = new Audio(); audio.autoplay = true;
      const p = { sid: x.sid, audio, pc: null, state: 'wait', tries: 0, k: '' }; peers.set(x.u, p);
      if (me < x.u) offer(x.u, p);
    }
    hush();
  };
  V.join = async () => {
    const n = ++turn; let err = null, s = null;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { err = e && e.name === 'NotAllowedError' ? 'المايك مرفوض من المتصفح، فتسمعهم بس.' : 'ما لقينا مايك، فتسمعهم بس.'; }
    if (n !== turn) { if (s) s.getTracks().forEach(t => t.stop()); return null; }
    stream = s; V.on = true; V.deaf = false; V.canTalk = V.mic = !!s; V.sid = rnd(); applyMic(); return err;
  };
  V.leave = () => { turn++; [...peers.keys()].forEach(drop); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; V.on = V.mic = V.deaf = V.canTalk = false; V.sid = null; };
  V.setMic = b => { V.mic = !!b && V.canTalk; if (V.mic) V.deaf = false; applyMic(); hush(); };
  V.setDeaf = b => { if (b) { was = V.mic; V.deaf = true; V.mic = false; } else { V.deaf = false; V.mic = was && V.canTalk; } applyMic(); hush(); };
  V.hush = hush;
  V.vol = (u, v) => { if (v === undefined) return vol.has(u) ? vol.get(u) : 1; vol.set(u, Math.min(1, Math.max(0, v))); hush(); };
  V.state = u => peers.has(u) ? peers.get(u).state : '';
  V.talking = u => {
    const p = peers.get(u); if (!p || !p.pc || p.audio.muted) return false;
    const r = p.pc.getReceivers()[0], s = r && r.getSynchronizationSources ? r.getSynchronizationSources()[0] : null;
    return !!s && s.audioLevel > .015;
  };
  return V;
};
