import { connect, newCode, okCode } from './net.js';
import * as R from './rules.js';
const $ = (id) => document.getElementById(id), show = (id) => { for (const e of document.querySelectorAll('main>section')) e.hidden = e.id !== id; };
const RE = ['헐', '아깝다', '왜??', '천재냐', 'ㅋㅋㅋ'], store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('meld.' + k)); localStorage.setItem('meld.' + k, JSON.stringify(v)); } catch (e) { return null; } };
let net = null, host = false, code = '', me = R.fresh(), pal = { g: 0, n: 0, w: [], ag: 0 }, mode = 0, started = false, shown = 0, busy = false, typing = 0, re = [0, 0], reSeen = 0, done = false, note = '', wasLive = false;

// ---- 소리
let ac; const beep = (f, t = .12, d = 0, g = .12, type = 'triangle') => { if (!ac) return; const o = ac.createOscillator(), v = ac.createGain(), s = ac.currentTime + d; o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, s); v.gain.exponentialRampToValueAtTime(.0001, s + t); o.connect(v); v.connect(ac.destination); o.start(s); o.stop(s + t); };
const wake = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) {} }, buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 방
function open(isHost, c) {
  if (net) net.close(); host = isHost; code = c; const old = store('room'); // 새로고침해도 이어서
  const keep = old && old.code === c && old.host === isHost && Date.now() - old.at < 36e5; me = keep ? old.me : R.fresh(); mode = keep ? old.mode : 0; pal = { g: 0, n: 0, w: [], ag: 0 }; shown = 0; started = false; done = false; busy = false; note = ''; wasLive = false; $('hist').replaceChildren();
  $('code').textContent = c; show('lobby'); if (!isHost) history.replaceState(null, '', '#' + c);
  net = connect({ code: c, host, getState: () => R.pack(me, pal, { ty: Date.now() - typing < 1800, md: mode, re }), onMsg, onFull: () => { note = '이미 둘이 하고 있는 방이에요'; ui(); }, onFail: () => { note = '연결할 수 없어요. 인터넷을 확인하고 다시 열어 주세요'; ui(); } }); ui();
}
const save = () => store('room', { code, host, me, mode, at: Date.now() });
function onMsg(d) {
  const p = R.parse(d); if (!host) mode = p.md;
  if (p.g > me.g) { me = R.fresh(p.g); reset(); } else if (p.g === me.g && p.o.length > me.w.length) me.w = p.o; // 새 판 / 다시 들어온 경우 복구
  if (p.g < me.g) p.w = [], p.n = 0, p.ag = 0; else if (pal.g === p.g && pal.w.length > p.w.length) p.w = pal.w, p.n = Math.max(p.n, pal.n); // 늦게 온 옛 소식
  const news = p.n > pal.n; pal = p; if (p.re[0] > reSeen) { if (reSeen || p.re[0] === 1) pop(RE[p.re[1]] || '', false); reSeen = p.re[0]; }
  if (!started) { started = true; show('play'); beep(520); if (!matchMedia('(pointer:coarse)').matches) $('word').focus(); } if (news) { net.send(); if (me.w.length < p.n) beep(330, .08); } save(); ui(); step();
}
function reset() { shown = 0; done = false; busy = false; $('hist').replaceChildren(); $('word').value = ''; $('end').hidden = true; show(started ? 'play' : 'lobby'); }
const start = () => (mode ? R.startPair(code, me.g) : null);
function submit() {
  if (busy || done || me.w.length > R.rounds(me, pal)) return; const v = R.clean($('word').value), bad = R.check(v, me, pal, start()); if (bad) { $('hint').textContent = bad; $('hint').className = 'bad'; buzz(40); return; }
  me.w.push(v); $('word').value = ''; typing = 0; beep(440, .08); save(); net.send(); ui(); step();
}

// ---- 공개
function row(a, b, cls = '') { const li = document.createElement('li'); li.className = cls; for (const [t, c] of [[a, 'a'], [b, 'b']]) { const s = document.createElement('span'); s.className = 'w ' + c; const i = document.createElement('i'); i.textContent = t; s.append(i); s.style.setProperty('--n', Math.max(3, [...t].length)); li.append(s); } return li; }
async function step() {
  if (busy || done || !started) return; const r = R.rounds(me, pal), gid = me.g; if (mode && !$('hist').firstChild) { $('hist').append(row(...start(), 'seed')); }
  if (shown < r) {
    busy = true; ui(); const k = shown, a = me.w[k], b = pal.w[k], live = k === r - 1, li = row(a, b, live ? 'hide' : ''); $('hist').append(li); bottom();
    if (live) { for (let i = 0; i < 3; i++) { beep(260 + i * 60, .1); li.dataset.c = 3 - i; await wait(420); if (me.g !== gid) return; } delete li.dataset.c; li.classList.remove('hide'); const same = R.norm(a) === R.norm(b); beep(same ? 660 : 200, .2); buzz(same ? [60, 40, 120] : 30); }
    shown++; busy = false; if (!R.matched(me, pal) || shown < r) { ui(); return step(); }
  }
  if (r && shown === r && R.matched(me, pal)) { done = true; ui(); const li = $('hist').lastChild; await wait(450); if (me.g !== gid) return; finish(li, r); } else ui();
}
function finish(li, r) {
  li.classList.add('meld'); [523, 659, 784, 1047].forEach((f, i) => beep(f, .35, .25 + i * .11)); const best = store('best'), rec = !best || r < best; if (rec) store('best', r); const a = me.w[r - 1], b = pal.w[r - 1];
  $('ew').replaceChildren(...row(a, R.norm(a) === R.norm(b) ? a : b).children); $('ew').className = R.norm(a) === R.norm(b) ? 'one' : 'two'; $('en').textContent = r === 1 ? '한 번에 통했다' : `${r}번 만에 통했다`; $('eb').textContent = rec ? '최고 기록' : `최고 기록은 ${best}번`;
  setTimeout(() => { if (done) { $('end').hidden = false; bottom(); } }, 900);
}
const bottom = () => requestAnimationFrame(() => { $('mid').scrollTop = 1e6; });

// ---- 화면 글자
const josa = (w) => { const c = w.charCodeAt(w.length - 1) - 44032; return c >= 0 && c < 11172 && c % 28 ? '과' : '와'; };
function ui() {
  const live = !!net && net.alive(), r = R.rounds(me, pal), sent = me.w.length > r, got = pal.g === me.g && pal.n > r, near = shown && shown === r && !done && !busy && !sent;
  $('lst').textContent = note || (host ? '친구가 링크를 열면 바로 시작해요' : '방에 들어가는 중'); $('share').hidden = !host; $('modes').hidden = !host; for (const b of $('modes').children) b.setAttribute('aria-pressed', +b.dataset.m === mode);
  $('rn').textContent = done ? '' : `${Math.max(1, shown + (busy ? 0 : 1))}번째`; $('ps').textContent = !live ? '친구와 연결이 끊겼어요. 기다리는 중' : done || busy ? '' : got ? '친구는 골랐어요' : pal.ty ? '친구가 쓰는 중' : '친구가 고민 중'; $('ps').className = !live ? 'off' : got && !done ? 'ok' : '';
  const last = shown ? [me.w[shown - 1], pal.w[shown - 1]] : start(); $('ask').textContent = busy ? '' : sent ? `‘${me.w[r]}’ 냈어요. 친구를 기다려요` : last ? `‘${last[0]}’${josa(last[0])} ‘${last[1]}’, 둘 사이에 떠오르는 단어는?` : '아무 단어나 하나 떠올려 보세요';
  $('form').classList.toggle('lock', sent || busy); $('bar').hidden = done; $('word').readOnly = sent || busy; $('go').disabled = sent || busy; if (sent || busy) $('hint').textContent = '';
  $('agree').hidden = !near; if (near) { const mine = me.ag === shown, his = pal.ag === shown; $('agree').textContent = mine ? '친구도 누르면 끝나요' : his ? '친구가 같은 단어로 치재요. 좋아요!' : '이 정도면 같은 단어로 치자'; $('agree').className = 'lnk' + (his && !mine ? ' his' : ''); $('agree').disabled = mine; }
}
function pop(t, mine) { const e = document.createElement('b'); e.className = 'pop ' + (mine ? 'a' : 'b'); e.textContent = t; $('pops').append(e); if (!mine) beep(700, .06); setTimeout(() => e.remove(), 1900); }

// ---- 단추
$('mk').onclick = () => { wake(); open(true, newCode()); };
const join = () => { wake(); const c = $('ci').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!okCode(c)) { $('tm').textContent = '방 코드 여섯 글자를 확인해 주세요'; return; } open(false, c); };
$('jf').onsubmit = (e) => { e.preventDefault(); join(); };
$('share').onclick = async () => { const u = location.origin + location.pathname + location.search + '#' + code; try { if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: '이심전심', text: '같은 단어가 나올 때까지!', url: u }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(u); $('share').textContent = '링크를 복사했어요'; } catch (e) { prompt('이 링크를 친구에게 보내세요', u); } };
for (const b of $('modes').children) b.onclick = () => { mode = +b.dataset.m; save(); ui(); };
$('form').onsubmit = (e) => { e.preventDefault(); wake(); submit(); }; $('word').oninput = () => { const t = Date.now(), n = t - typing > 1500; typing = t; $('hint').textContent = ''; $('hint').className = ''; if (n) net && net.send(); };
$('agree').onclick = () => { me.ag = shown; save(); net.send(); ui(); step(); };
$('again').onclick = () => { wake(); me = R.fresh(me.g + 1); pal = { ...pal, g: 0, n: 0, w: [], ag: 0 }; reset(); save(); net.send(); ui(); step(); };
$('copy').onclick = async () => { const n = R.rounds(me, pal), s = start(), t = [`이심전심: ${n}번 만에 통했다`, ...(s ? [`시작: ${s[0]} / ${s[1]}`] : []), ...me.w.slice(0, n).map((w, i) => `${i + 1}. ${w} / ${pal.w[i]}`)].join('\n'); try { await navigator.clipboard.writeText(t); $('copy').textContent = '복사했어요'; } catch (e) { prompt('기록', t); } setTimeout(() => ($('copy').textContent = '기록 복사'), 1500); };
$('quit').onclick = () => { if (net) net.close(); net = null; store('room', null); history.replaceState(null, '', location.pathname + location.search); $('ci').value = ''; $('ci').hidden = false; reset(); started = false; show('title'); };
$('rs').append(...RE.map((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { re = [re[0] + 1, i]; pop(t, true); net && net.send(); }; return b; }));
const fit = () => { const v = window.visualViewport; document.documentElement.style.setProperty('--vh', (v ? v.height : innerHeight) + 'px'); scrollTo(0, 0); bottom(); }; (window.visualViewport || window).addEventListener('resize', fit); fit();
document.addEventListener('visibilitychange', () => { if (!document.hidden && net) net.send(); });
setInterval(() => { if (!net) return; const l = net.alive(); if (l && !wasLive) net.send(); wasLive = l; ui(); }, 700);
const h = location.hash.slice(1).toUpperCase(); if (okCode(h)) { $('ci').value = h; $('jb').textContent = '친구 방에 들어가기'; $('jf').classList.add('inv'); }
const old = store('room'); if (old && old.host && Date.now() - old.at < 36e5 && !okCode(h)) { $('cont').hidden = false; $('cont').onclick = () => { wake(); open(true, old.code); }; } show('title');
