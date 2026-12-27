// 두 사람 연결. 언제나 "내 상태 전체"를 보내므로 메시지가 빠지거나 뒤바뀌어도 어긋나지 않음.
//  - 웹(GitHub Pages): 공용 MQTT 중계로 서로를 찾고 → WebRTC로 폰끼리 직접 연결. 직접 연결이 안 되는 통신망이면 중계로 계속
//  - Claude 페이지: room 기능 (음성은 안 됨)
// 음성: 직접 연결에 소리 통로를 처음부터 열어 두고, 마이크를 켜면 그 자리에 끼워 넣음
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('');
const AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => AB[b % AB.length]).join('');
export const okCode = (c) => /^[A-HJKMNP-Z2-9]{6}$/.test(c);
const now = () => performance.now();

export function connect({ code, host, onMsg, onState, onVoice }) {
  const me = rid(); let peer = null, last = 0, closed = false, via = '', latest = null, sentAt = 0, seq = 0, seen = 0;
  const base = { me, host, get alive() { return peer && now() - last < 4500; }, get via() { return via; }, get full() { return full; }, get voice() { return !!(pc && pc.connectionState === 'connected' && tx); }, setMic(t) { mic = t; if (tx) tx.sender.replaceTrack(t).catch(() => {}); } }; let pc = null, tx = null, mic = null; let full = false;
  function got(m, how) { // 상대는 한 명만. 그 사람이 사라지면 새로 들어온 사람을 받음
    if (closed || !m || typeof m !== 'object' || m.h === host || typeof m.i !== 'string' || !m.d) return;
    if (m.to && m.to !== me) { if (!host && !peer) { full = true; onState && onState('full'); } return; }
    if (peer !== m.i) { if (peer && now() - last < 4500) return; peer = m.i; seen = 0; full = false; }
    if (m.q <= seen && seen - m.q < 1000) return; seen = m.q; last = now(); if (how === 'p2p' || via !== 'p2p' || now() - p2pAt > 2500) via = how; if (how === 'p2p') p2pAt = now(); onMsg(m.d);
  }
  let p2pAt = -1e9, raw = null; // raw(문자열): 느린 길로 보내기
  const pack = (d) => ({ i: me, h: host, to: host && peer && now() - last < 4500 ? peer : undefined, q: ++seq, d });

  // ---- Claude 페이지
  if (window.claude && window.claude.use && !/github\.io$/.test(location.hostname)) {
    let room = null;
    window.claude.use('room').then((r) => { if (!r) throw 0; return r.join('manor-' + code); }).then((r) => { if (closed) return r.leave(); room = r; onState && onState('wait'); r.onPeers(({ peers }) => { for (const p of peers) if (!p.isMe) got(p.presence && p.presence.s, 'room'); }); }).catch(() => onState && onState('fail'));
    return Object.assign(base, { send(d) { latest = d; if (room && now() - sentAt > 110) { sentAt = now(); room.presence({ s: pack(d) }).catch(() => {}); } }, close() { closed = true; if (room) room.leave(); } });
  }

  // ---- MQTT + WebRTC
  const q = new URLSearchParams(location.search).get('broker'), urls = q && /^wss?:\/\//.test(q) ? [q] : BROKERS, cl = []; let key = null, topic = '', dc = null, pcAt = -1e9, sigId = '';
  const enc = new TextEncoder(), dec = new TextDecoder();
  (async () => { // 방 코드로 만든 열쇠로 잠가서 중계 서버가 내용을 못 보게 함
    if (crypto.subtle) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('manor-topic-' + code))); topic = Array.from(h.slice(0, 9), (b) => b.toString(16).padStart(2, '0')).join(''); const k = await crypto.subtle.importKey('raw', enc.encode('manor-key-' + code), 'PBKDF2', false, ['deriveKey']); key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('manor'), iterations: 60000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); } else topic = 'x' + code;
    if (!window.mqtt) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../vendor/mqtt.min.js', import.meta.url); s.onload = ok; s.onerror = no; document.head.append(s); });
    if (closed) return; let up = 0;
    urls.forEach((u) => { const c = window.mqtt.connect(u, { clientId: 'dt_' + rid(), keepalive: 20, reconnectPeriod: 2500, connectTimeout: 8000, clean: true }); cl.push(c); c.on('connect', () => { up++; c.subscribe('dtg9k2/manor/' + topic + '/' + (host ? 'g' : 'h')); onState && onState('wait'); }); c.on('error', () => {}); c.on('message', async (t, b) => { try { if (key) b = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: (b = Uint8Array.from(atob(dec.decode(b)), (c) => c.charCodeAt(0))).slice(0, 12) }, key, b.slice(12)); const m = JSON.parse(dec.decode(b)); if (m.r) signal(m); else got(m, 'mqtt'); } catch (e) {} }); });
    setTimeout(() => { if (!up && !closed) onState && onState('fail'); }, 12000);
  })().catch(() => onState && onState('fail'));
  raw = async (o) => { let b = JSON.stringify(o); if (key) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(b))); b = btoa(String.fromCharCode(...iv, ...c)); } for (const c of cl) if (c.connected) c.publish('dtg9k2/manor/' + topic + '/' + (host ? 'h' : 'g'), b, { qos: 0 }); };
  function newPc() {
    if (pc) try { pc.close(); } catch (e) {} pcAt = now(); dc = null; tx = null; pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }] }); pc.ontrack = (e) => onVoice && onVoice(e.streams[0] || new MediaStream([e.track])); return pc;
  }
  const hook = (c) => { c.onopen = () => { dc = c; }; c.onclose = () => { if (dc === c) dc = null; }; c.onmessage = (e) => { try { got(JSON.parse(e.data), 'p2p'); } catch (x) {} }; };
  const gathered = (p) => new Promise((ok) => { if (p.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 2500); p.onicegatheringstatechange = () => { if (p.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }; });
  async function signal(m) {
    if (m.i !== peer || m.to !== me || !window.RTCPeerConnection) return;
    if (m.r === 'offer' && host && m.id !== sigId) { sigId = m.id; const p = newPc(); p.ondatachannel = (e) => hook(e.channel); await p.setRemoteDescription({ type: 'offer', sdp: m.sdp }); const a = p.getTransceivers().find((t) => t.receiver.track.kind === 'audio'); if (a) { a.direction = 'sendrecv'; tx = a; if (mic) await a.sender.replaceTrack(mic); } await p.setLocalDescription(await p.createAnswer()); await gathered(p); raw({ r: 'answer', id: m.id, i: me, to: peer, sdp: p.localDescription.sdp }); }
    else if (m.r === 'answer' && !host && m.id === sigId && pc && pc.signalingState === 'have-local-offer') await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
  }
  const tm = setInterval(async () => { // 손님이 직접 연결을 제안. 끊기면 12초마다 다시
    if (host || closed || !window.RTCPeerConnection || !base.alive || (dc && dc.readyState === 'open' && now() - p2pAt < 6000) || now() - pcAt < 12000) return;
    try { const p = newPc(); sigId = rid(); hook(p.createDataChannel('g', { ordered: false, maxRetransmits: 0 })); tx = p.addTransceiver('audio', { direction: 'sendrecv' }); if (mic) await tx.sender.replaceTrack(mic); await p.setLocalDescription(await p.createOffer()); await gathered(p); raw({ r: 'offer', id: sigId, i: me, to: peer, sdp: p.localDescription.sdp }); } catch (e) {}
  }, 1000);
  return Object.assign(base, {
    send(d) {
      if (closed) return; const t = now(), open = dc && dc.readyState === 'open', p2p = open && t - p2pAt < 2500; if (open && dc.bufferedAmount < 60000) try { dc.send(JSON.stringify(pack(d))); } catch (e) {}
      if (t - sentAt > (p2p ? 1500 : 110) && raw && topic) { sentAt = t; raw(pack(d)); }
    },
    close() { closed = true; clearInterval(tm); if (pc) try { pc.close(); } catch (e) {} cl.forEach((c) => { try { c.end(true); } catch (e) {} }); },
  });
}
