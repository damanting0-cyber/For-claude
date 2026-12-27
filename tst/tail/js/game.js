import { connect, newCode, okCode } from './net.js';
import * as R from './rules.js';
const $ = (id) => document.getElementById(id), show = (id) => { for (const e of document.querySelectorAll('main>section')) e.hidden = e.id !== id; };
const RE = ['헐', '빨리', '한방 ㅡㅡ', '천재냐', 'ㅋㅋㅋ'], store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('tail.' + k)); localStorage.setItem('tail.' + k, JSON.stringify(v)); } catch (e) { return null; } };
let net = null, host = false, code = '', S = R.fresh(), mode = 0, started = false, drawn = -1, dg = 0, typing = 0, palTy = false, re = [0, 0], reSeen = 0, note = '', wasLive = false, left = R.LIMIT, judging = false, ended = '';
const I = () => (host ? 'h' : 'g'), mine = () => R.turn(S) === I();

// ---- 사전: 시비 걸 때만 씀
let dict = null; const loadDict = () => (dict ||= fetch(new URL('../data/words.txt', import.meta.url)).then((r) => { if (!r.ok) throw 0; return r.text(); }).then((t) => new Set(t.split('\n'))).catch((e) => { dict = null; throw e; }));

// ---- 소리
let ac; const beep = (f, t = .12, d = 0, g = .12, type = 'triangle') => { if (!ac) return; const o = ac.createOscillator(), v = ac.createGain(), s = ac.currentTime + d; o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, s); v.gain.exponentialRampToValueAtTime(.0001, s + t); o.connect(v); v.connect(ac.destination); o.start(s); o.stop(s + t); };
const wake = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) {} }, buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} }, wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 방
function open(isHost, c) {
  if (net) net.close(); host = isHost; code = c; const old = store('room'), keep = old && old.code === c && old.host === isHost && Date.now() - old.at < 36e5; // 새로고침해도 이어서
  S = keep ? old.S : R.fresh(); mode = keep ? old.mode : 0; started = false; drawn = -1; note = ''; wasLive = false; ended = ''; left = R.LIMIT; judging = false; loadDict().catch(() => {});
  $('code').textContent = c; show('lobby'); if (!isHost) history.replaceState(null, '', '#' + c);
  net = connect({ code: c, host, getState: () => ({ s: S, ty: Date.now() - typing < 1800, md: mode, re }), onMsg, onFull: () => { note = '이미 둘이 하고 있는 방이에요'; ui(); }, onFail: () => { note = '연결할 수 없어요. 인터넷을 확인하고 다시 열어 주세요'; ui(); } }); ui();
}
const save = () => store('room', { code, host, S, mode, at: Date.now() });
function onMsg(m) {
  const d = R.parse(m); if (!host) mode = d.md; palTy = d.ty; if (d.re[0] > reSeen) { if (reSeen || d.re[0] === 1) pop(RE[d.re[1]] || '', false); reSeen = d.re[0]; }
  const o = S; S = R.merge(S, d.s); if (!started) { started = true; show('play'); beep(520); if (!matchMedia('(pointer:coarse)').matches) $('word').focus(); }
  if (S.g !== o.g || S.ch.length !== o.ch.length || S.pd !== o.pd) { left = R.LIMIT; if (S.ch.length > o.ch.length) { beep(330, .1); buzz(30); } net.send(); } save(); ui();
}
function set(s) { S = s; left = R.LIMIT; save(); net.send(); ui(); }
function submit() {
  if (!mine() || S.ov || judging) return; const v = R.clean($('word').value), bad = R.check(v, S); if (bad) { hint(bad); buzz(40); return; }
  $('word').value = ''; typing = 0; beep(440, .08); set({ ...S, ch: [...S.ch, v] });
}
const hint = (t) => { $('hint').textContent = t; $('hint').className = t ? 'bad' : ''; };
async function dare() { // 이상한 단어라고 시비 걸기: 사전에 없으면 내가 이기고, 있으면 내가 짐
  if (!mine() || S.ov || judging || !S.ch.length) return; judging = true; ui(); const g = S.g, n = S.ch.length; beep(180, .3, 0, .15, 'sawtooth');
  try { const [d] = await Promise.all([loadDict(), wait(700)]); judging = false; if (S.g !== g || S.ch.length !== n || S.ov) return ui(); const real = d.has(S.ch[n - 1]); set(R.end(S, real ? I() : R.other(I()), real ? 'real' : 'weird')); } catch (e) { judging = false; ui(); hint('사전을 불러오지 못했어요. 다시 눌러 주세요'); }
}

// ---- 이어진 단어 그리기: 이어지는 글자는 두 잉크를 겹쳐 찍음
const ink = (i) => (R.by(S, i) === I() ? 'a' : 'b'), sp = (t, c) => { const s = document.createElement('span'); s.textContent = t; s.className = c; return s; };
const joint = (p, q, i) => { const s = sp('', 'j'); s.append(sp(p, ink(i - 1)), sp(q, ink(i))); return s; };
function draw() {
  const n = S.ch.length; if (drawn === n && dg === S.g) return; const h = $('hist'), c = $('cur'); h.replaceChildren(); c.replaceChildren(); drawn = n; dg = S.g; if (!n) return;
  for (let i = 0; i < n - 1; i++) { const w = S.ch[i], p = S.ch[i - 1]; h.append(p ? joint(p[p.length - 1], w[0], i) : sp(w[0], ink(0))); for (const x of w.slice(1, i === n - 2 ? undefined : -1)) h.append(sp(x, ink(i))); }
  const w = S.ch[n - 1], p = S.ch[n - 2]; c.style.setProperty('--n', Math.max(2, w.length)); c.append(p ? joint(p[p.length - 1], w[0], n - 1) : sp(w[0], ink(n - 1))); for (const x of w.slice(1)) c.append(sp(x, ink(n - 1))); c.lastChild.classList.add('tail'); c.style.animation = 'none'; c.offsetWidth; c.style.animation = ''; bottom();
}
const bottom = () => requestAnimationFrame(() => { $('mid').scrollTop = 1e6; });

// ---- 끝
const topic = (w) => { const t = (w.charCodeAt(w.length - 1) - 44032) % 28; return `‘${w}’${t ? '은' : '는'}`; };
async function finish() {
  const o = S.ov, key = S.g + ':' + o.k + ':' + o.why; if (ended === key) return; ended = key; const win = o.lo !== I(), w = S.ch[S.ch.length - 1] || '', st = $('stamp');
  if (o.why === 'weird' || o.why === 'real') { st.textContent = o.why === 'real' ? '진짜 있음' : '사전에 없음'; st.className = o.why; st.hidden = false; beep(o.why === 'real' ? 500 : 140, .35, 0, .2, 'square'); buzz([80, 40, 80]); await wait(1500); if (ended !== key || !S.ov) return; }
  (win ? [523, 659, 784, 1047] : [392, 330, 262]).forEach((f, i) => beep(f, .3, i * .12)); $('er').textContent = win ? '이겼다' : '졌다'; $('er').className = win ? 'a' : 'b';
  $('en').textContent = { weird: `${topic(w)} 사전에 없는 단어`, real: `${topic(w)} 진짜 있는 단어`, time: win ? '친구가 시간 안에 못 냈어요' : '시간이 다 됐어요', quit: win ? '친구가 포기했어요' : '포기했어요' }[o.why];
  const sc = R.next(S).sc; $('eb').textContent = `${S.ch.length}개 이었어요. 지금까지 ${sc[host ? 0 : 1]} 대 ${sc[host ? 1 : 0]}`; $('mercy').hidden = !win; $('end').hidden = false; document.activeElement && document.activeElement.blur();
}

// ---- 화면 글자
function ui() {
  const live = !!net && net.alive(), my = mine(), n = S.ch.length, last = S.ch[n - 1], go = my && !S.ov && !judging;
  $('lst').textContent = note || (host ? '친구가 링크를 열면 바로 시작해요' : '방에 들어가는 중'); $('share').hidden = !host; $('modes').hidden = !host; for (const b of $('modes').children) b.setAttribute('aria-pressed', +b.dataset.m === mode); if (!started) return;
  draw(); $('rn').textContent = my ? '내 차례' : '친구 차례'; $('rn').className = my ? 'a' : 'b'; $('ps').textContent = !live ? '친구와 연결이 끊겼어요. 기다리는 중' : !my && palTy ? '친구가 쓰는 중' : `${n}개째 잇는 중`; $('ps').className = live ? '' : 'off';
  const hs = last ? R.heads(last[last.length - 1]) : []; $('ask').textContent = judging ? '사전 뒤지는 중' : S.ov ? '' : !last ? (my ? '아무 단어로 시작하세요' : '친구가 첫 단어를 고르는 중') : `${hs.map((c) => `‘${c}’`).join('이나 ')}${R.ro(hs[hs.length - 1])} 시작하는 단어`;
  $('form').classList.toggle('lock', !go); $('word').readOnly = !go; $('go').disabled = !go; if (!go) hint(''); $('dare').hidden = !my || !n || !!S.ov; $('dare').disabled = judging; $('giveup').hidden = !go || !n; $('time').hidden = !!mode || !!S.ov;
  if (S.ov) finish(); else { ended = ''; $('end').hidden = true; $('stamp').hidden = true; }
}
function pop(t, me) { const e = document.createElement('b'); e.className = 'pop ' + (me ? 'a' : 'b'); e.textContent = t; $('pops').append(e); if (!me) beep(700, .06); setTimeout(() => e.remove(), 1900); }

// ---- 단추
$('mk').onclick = () => { wake(); open(true, newCode()); };
$('jf').onsubmit = (e) => { e.preventDefault(); wake(); const c = $('ci').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!okCode(c)) { $('tm').textContent = '방 코드 여섯 글자를 확인해 주세요'; return; } open(false, c); };
$('share').onclick = async () => { const u = location.origin + location.pathname + location.search + '#' + code; try { if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: '끝말잇기', text: '끝말잇기 한 판 하자', url: u }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(u); $('share').textContent = '링크를 복사했어요'; } catch (e) { prompt('이 링크를 친구에게 보내세요', u); } };
for (const b of $('modes').children) b.onclick = () => { mode = +b.dataset.m; save(); ui(); };
$('form').onsubmit = (e) => { e.preventDefault(); wake(); submit(); }; $('word').oninput = () => { const t = Date.now(), n = t - typing > 1500; typing = t; hint(''); if (n && net) net.send(); };
$('dare').onclick = () => { wake(); dare(); }; $('giveup').onclick = () => { if (mine() && !S.ov && !judging) set(R.end(S, I(), 'quit')); };
$('again').onclick = () => { wake(); if (S.ov) set(R.next(S)); }; $('mercy').onclick = () => { if (S.ov && S.ov.lo !== I()) set(R.pardon(S)); };
$('copy').onclick = async () => { const t = `끝말잇기 ${S.ch.length}개\n${S.ch.join(' > ')}`; try { await navigator.clipboard.writeText(t); $('copy').textContent = '복사했어요'; } catch (e) { prompt('기록', t); } setTimeout(() => ($('copy').textContent = '기록 복사'), 1500); };
$('quit').onclick = () => { if (net) net.close(); net = null; store('room', null); history.replaceState(null, '', location.pathname + location.search); $('ci').value = ''; $('jf').classList.remove('inv'); $('jb').textContent = '들어가기'; $('cont').hidden = true; started = false; $('end').hidden = true; show('title'); };
$('rs').append(...RE.map((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { re = [re[0] + 1, i]; pop(t, true); net && net.send(); }; return b; }));
const fit = () => { const v = window.visualViewport; document.documentElement.style.setProperty('--vh', (v ? v.height : innerHeight) + 'px'); scrollTo(0, 0); bottom(); }; (window.visualViewport || window).addEventListener('resize', fit); fit();
document.addEventListener('visibilitychange', () => { if (!document.hidden && net) net.send(); });
let tk = Date.now(); setInterval(() => { // 시간은 차례인 사람 폰에서 잼. 연결이 끊기면 멈춤
  const t = Date.now(), dt = Math.min(1, (t - tk) / 1000); tk = t; if (!net || !started || mode || S.ov || judging || !S.ch.length || !net.alive()) return; const b = Math.ceil(left); left = Math.max(0, left - dt); $('time').style.transform = `scaleX(${left / R.LIMIT})`; $('time').className = left < 6 ? 'hot' : ''; if (mine() && left < 5 && Math.ceil(left) < b) beep(880, .06, 0, .08); if (!left && mine()) set(R.end(S, I(), 'time'));
}, 100);
setInterval(() => { if (!net) return; const l = net.alive(); if (l && !wasLive) net.send(); wasLive = l; ui(); }, 700);
const h = location.hash.slice(1).toUpperCase(); if (okCode(h)) { $('ci').value = h; $('jb').textContent = '친구 방에 들어가기'; $('jf').classList.add('inv'); }
const old = store('room'); if (old && old.host && Date.now() - old.at < 36e5 && !okCode(h)) { $('cont').hidden = false; $('cont').onclick = () => { wake(); open(true, old.code); }; } show('title');
