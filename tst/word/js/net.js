// 두 사람 연결: 공용 MQTT 중계 두 곳에 동시에 보내고, 방 코드로 만든 열쇠로 암호화. 언제나 "내 상태 전체"를 보내므로 빠지거나 뒤바뀌어도 어긋나지 않음
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n)), rid = () => Array.from(rnd(8), (b) => (b % 36).toString(36)).join('');
export const newCode = () => Array.from(rnd(6), (b) => AB[b % AB.length]).join('');
export const okCode = (c) => /^[A-HJKMNP-Z2-9]{6}$/.test(c);
const now = () => Date.now(), LIVE = 6000;

export function connect({ code, host, getState, onMsg, onFull, onFail }) {
  const me = rid(), cl = [], enc = new TextEncoder(), dec = new TextDecoder(); let peer = null, last = 0, seen = 0, seq = 0, closed = false, key = null, topic = '';
  const alive = () => !!peer && now() - last < LIVE;
  function got(m) {
    if (closed || !m || typeof m.i !== 'string' || m.h === host || !m.d) return;
    if (m.to && m.to !== me) { if (!host && !peer) onFull(); return; }
    if (peer !== m.i) { if (alive()) return; peer = m.i; seen = 0; }
    if (m.q <= seen) return; seen = m.q; last = now(); onMsg(m.d);
  }
  async function send() {
    if (closed || !key) return; const iv = rnd(12), body = enc.encode(JSON.stringify({ i: me, h: host, to: host && alive() ? peer : undefined, q: ++seq, d: getState() }));
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, body)), b = btoa(String.fromCharCode(...iv, ...c));
    for (const x of cl) if (x.connected) x.publish('dtg9k2/meld/' + topic + '/' + (host ? 'h' : 'g'), b, { qos: 0 });
  }
  (async () => {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('meld-topic-' + code))); topic = Array.from(h.slice(0, 9), (b) => b.toString(16).padStart(2, '0')).join('');
    const k = await crypto.subtle.importKey('raw', enc.encode('meld-key-' + code), 'PBKDF2', false, ['deriveKey']); key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('meld'), iterations: 60000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    if (!window.mqtt) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../vendor/mqtt.min.js', import.meta.url); s.onload = ok; s.onerror = no; document.head.append(s); });
    if (closed) return; let up = 0; const q = new URLSearchParams(location.search).get('broker');
    for (const u of q && /^wss?:\/\//.test(q) ? [q] : BROKERS) {
      const c = window.mqtt.connect(u, { clientId: 'wm_' + rid(), keepalive: 20, reconnectPeriod: 2000, connectTimeout: 8000, clean: true }); cl.push(c); c.on('error', () => {});
      c.on('connect', () => { up++; c.subscribe('dtg9k2/meld/' + topic + '/' + (host ? 'g' : 'h')); send(); });
      c.on('message', async (t, b) => { try { const r = Uint8Array.from(atob(dec.decode(b)), (x) => x.charCodeAt(0)); got(JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.slice(0, 12) }, key, r.slice(12))))); } catch (e) {} });
    }
    setTimeout(() => { if (!up && !closed) onFail(); }, 12000);
  })().catch(() => onFail());
  const tm = setInterval(send, 1000);
  return { alive, send, close() { closed = true; clearInterval(tm); cl.forEach((c) => { try { c.end(true); } catch (e) {} }); } };
}
