/* الاتصال بين الأجهزة: رسائل مشفرة برمز الغرفة تمر عبر وسطاء MQTT عامين ومجانيين.
   نتصل بأكثر من وسيط بنفس الوقت، فلو طاح واحد تكمل اللعبة على الثاني. */
(function (root) {
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const enc = new TextEncoder(), dec = new TextDecoder();
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  function packet(head, body) {
    const len = []; let n = body.length;
    do { let d = n % 128; n = Math.floor(n / 128); len.push(n ? d | 128 : d); } while (n);
    const p = new Uint8Array(1 + len.length + body.length); p[0] = head; p.set(len, 1); p.set(body, 1 + len.length); return p;
  }
  function broker(url, topic, onMsg, onChange) {
    const me = { up: false, dead: false, send(t, body) { if (me.up) { const h = str(t), b = new Uint8Array(h.length + body.length); b.set(h); b.set(body, h.length); me.ws.send(packet(0x30, b)); } } };
    let wait = 1000, ping, again, buf = new Uint8Array(0);
    function open() {
      if (me.dead) return;
      let ws; try { ws = me.ws = new WebSocket(url, 'mqtt'); } catch { return; }
      ws.binaryType = 'arraybuffer'; buf = new Uint8Array(0);
      const slow = setTimeout(() => { if (!me.up) ws.close(); }, 9000);
      ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('b' + Math.random().toString(36).slice(2, 14))]));
      ws.onmessage = e => {
        const a = new Uint8Array(e.data), j = new Uint8Array(buf.length + a.length); j.set(buf); j.set(a, buf.length); buf = j;
        for (;;) {
          let i = 1, len = 0, m = 1, d;
          do { if (i >= buf.length) return; d = buf[i++]; len += (d & 127) * m; m *= 128; } while (d & 128);
          if (buf.length < i + len) return;
          const type = buf[0] >> 4, body = buf.slice(i, i + len); buf = buf.slice(i + len);
          if (type === 2) { if (body[1]) { ws.close(); return; } ws.send(packet(0x82, [0, 1, ...str(topic), 0])); }
          if (type === 9) { me.up = true; wait = 1000; onChange(); }
          if (type === 3) onMsg(body.slice(2 + body[0] * 256 + body[1]));
        }
      };
      ws.onclose = () => { clearTimeout(slow); clearInterval(ping); me.up = false; onChange(); if (!me.dead) again = setTimeout(open, wait = Math.min(wait * 1.7, 15000)); };
      ping = setInterval(() => { if (me.up) ws.send(packet(0xC0, [])); }, 25000);
    }
    open();
    // إعادة فورية بدل انتظار الموعد التالي
    me.retry = () => { if (!me.dead && !me.up && (!me.ws || me.ws.readyState === 3)) { clearTimeout(again); wait = 1000; open(); } };
    me.close = () => { me.dead = true; if (me.ws) me.ws.close(); };
    return me;
  }

  /* who = 'h' لصاحب الغرفة، أو معرف اللاعب */
  root.connect = async function (code, who, onMsg, onChange) {
    const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
    const base = 'blt1/' + [...(await hash('room:' + code)).slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('') + '/';
    const key = await crypto.subtle.importKey('raw', await hash('key:' + code), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const seen = new Set();
    async function got(raw) {
      try {
        const m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12))));
        if (seen.has(m.i)) return; seen.add(m.i); if (seen.size > 800) seen.delete(seen.values().next().value);
        onMsg(m.d);
      } catch { /* رسالة ما هي لنا */ }
    }
    const net = { get up() { return list.some(b => b.up); }, get count() { return list.filter(b => b.up).length; } };
    const list = BROKERS.map(u => broker(u, base + who, got, () => onChange && onChange()));
    net.send = async (to, d) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify({ i: Math.random().toString(36).slice(2), d }))));
      const m = new Uint8Array(12 + c.length); m.set(iv); m.set(c, 12);
      list.forEach(b => b.send(base + to, m));
    };
    net.retry = () => list.forEach(b => b.retry());
    net.close = () => list.forEach(b => b.close());
    return net;
  };
})(self);
