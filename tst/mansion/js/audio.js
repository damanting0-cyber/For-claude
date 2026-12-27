// 소리도 전부 계산으로 합성. 위치가 있는 소리는 이어폰에서 방향이 들림
const SR = 24000, PI2 = Math.PI * 2;
let duck, vo = null, ac, master, rev, dry, muf, B = {}, loops = {}, vol = 1;
const rn = () => Math.random() * 2 - 1, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function lp(fc) { let y = 0; return (x, f = fc) => (y += (1 - Math.exp(-PI2 * f / SR)) * (x - y)); }
function bp(f0, q) { let l = 0, b = 0; return (x, f = f0) => { const k = 2 * Math.sin(Math.PI * Math.min(f, SR / 7) / SR); l += k * b; const h = x - l - b / q; b += k * h; return b; }; }
function make(dur, f, { peak = .9, fade = .01, loop } = {}) {
  const n = dur * SR | 0, d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = f(i / SR, i);
  if (loop) { const m = loop * SR | 0; for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * Math.sqrt(k) + d[n - m + i] * Math.sqrt(1 - k); } }
  let mx = 1e-6; for (const v of d) mx = Math.max(mx, Math.abs(v)); const e = fade * SR | 0; for (let i = 0; i < n; i++) d[i] *= peak / mx * (loop ? 1 : Math.min(1, (n - i) / e, i / 24));
  return loop ? d.subarray(0, n - (loop * SR | 0)) : d;
}
const DEF = {
  wood: () => { const a = bp(95, 3), b = bp(240, 5), c = lp(1800); return make(.32, (t) => { const n = rn(); return a(n * Math.exp(-t * 60)) * 3 + b(n * Math.exp(-t * 45)) * 1.2 + c(n) * Math.exp(-t * 90) * .5 + Math.sin(PI2 * 62 * t) * Math.exp(-t * 28) * .5; }); },
  tile: () => { const a = bp(1400, 3), b = bp(420, 4); return make(.25, (t) => { const n = rn(); return a(n * Math.exp(-t * 110)) + b(n * Math.exp(-t * 60)) + (t > .03 ? a(rn() * Math.exp(-(t - .03) * 90)) * .4 : 0); }); },
  creakstep: () => { const a = bp(520, 14), b = bp(1130, 18); let p = 0; return make(.55, (t) => { p += (60 + 130 * t + 30 * Math.sin(t * 40)) / SR; const s = (p % 1) < .06 ? 1 : 0; return (a(s + rn() * .02) + b(s) * .6) * Math.sin(Math.PI * Math.min(1, t / .5)); }); },
  door: () => { const a = bp(640, 16), b = bp(1500, 20), c = bp(290, 8); let p = 0; return make(1.9, (t) => { const f = 34 + 70 * Math.sin(t * 1.9) ** 2 + 18 * Math.sin(t * 13); p += f / SR; const s = (p % 1) < .05 ? .7 + Math.random() * .3 : 0, m = 1 + .3 * Math.sin(t * 2.3); return (a(s, 640 * m) + b(s, 1500 * m) * .6 + c(s) * .7) * Math.sin(Math.PI * t / 1.9) ** .6; }); },
  thud: () => { const l = lp(300); return make(.6, (t) => Math.sin(PI2 * (70 - 40 * t) * t) * Math.exp(-t * 9) + l(rn()) * Math.exp(-t * 20) * 2); },
  knock: () => { const a = bp(230, 7), b = bp(610, 8); return make(1.3, (t) => { let e = 0; for (const s of [0, .34, .68]) if (t >= s) e += Math.exp(-(t - s) * 70); const n = rn() * e; return a(n) * 2 + b(n); }); },
  heart: () => make(.62, (t) => { const f = (s, a) => t < s ? 0 : Math.sin(PI2 * (52 - 14 * (t - s)) * (t - s)) * Math.exp(-(t - s) * 17) * a; return f(0, 1) + f(.24, .7); }),
  click: () => { const a = bp(2600, 4), b = bp(900, 5); return make(.09, (t) => { const e = Math.exp(-t * 200) + (t > .035 ? Math.exp(-(t - .035) * 160) * .7 : 0); const n = rn() * e; return a(n) + b(n); }); },
  rustle: () => { const a = bp(3200, 1.2), b = bp(5200, 2); let g = 0; return make(.75, (t, i) => { if (i % 300 === 0) g = Math.random() ** 2; const n = rn(); return (a(n) + b(n) * .6) * g * Math.exp(-t * 2.6); }); },
  chime: () => make(2.6, (t) => [[440, 1], [466.2, .7], [659, .5], [987, .25], [1320, .12]].reduce((s, [f, a], i) => s + Math.sin(PI2 * f * t + Math.sin(t * 5) * .4) * a * Math.exp(-t * (1.3 + i * .5)), 0)),
  burn: () => { const l = lp(700), h = bp(2400, 1); let c = 0; return make(3.4, (t) => { if (Math.random() < .0011) c = 1; c *= .994; const e = Math.min(1, t * 5) * Math.exp(-t * .8); return (l(rn(), 300 + 1100 * Math.exp(-t)) * 2 + h(rn()) * c * .9) * e; }); },
  beep: () => make(.09, (t) => Math.sign(Math.sin(PI2 * 1180 * t)) * .5 + Math.sin(PI2 * 1180 * t)),
  blip: () => make(.16, (t) => Math.sin(PI2 * 720 * t) * Math.exp(-t * 22)),
  stat: () => { let g = 0; const a = bp(2600, .9); return make(1.1, (t, i) => { if (i % 220 === 0) g = Math.random() < .45 ? Math.random() : .04; return a(rn()) * g * (1 - t / 1.1); }); },
  buzz: () => { const a = bp(2200, 2); return make(.35, (t) => { const s = Math.sin(PI2 * 100 * t) > .2 ? 1 : 0; return a(rn() * s) * (Math.random() < .995 ? 1 : 0) * Math.exp(-t * 5); }); },
  focus: () => make(1.4, (t) => (Math.sin(PI2 * (160 + 720 * t * t) * t) + .4 * Math.sin(PI2 * (322 + 1500 * t * t) * t)) * Math.min(1, t * 3)),
  banish: () => { const a = bp(900, 2), l = lp(2000); let p = 0; return make(2, (t) => { const f = 900 * Math.exp(-t * 1.5) + 120; p += (f + 60 * Math.sin(t * 90)) / SR; return (l(((p % 1) * 2 - 1)) + a(rn(), 2600 * Math.exp(-t * 1.6) + 200) * 1.5) * Math.exp(-t * 1.7); }); },
  scream: () => { const f1 = bp(1050, 5), f2 = bp(2300, 7), f3 = bp(3150, 8); let p = 0, q = 0; return make(1.9, (t) => { const f = (t < .08 ? 520 + t * 6000 : 1000 - 240 * t) + 50 * Math.sin(t * 190) + 90 * rn(); p += f / SR; q += f * 1.06 / SR; const s = (p % 1) * 2 - 1 + ((q % 1) * 2 - 1) * .7 + rn() * .6; const v = f1(s) * 1.1 + f2(s) + f3(s) * .8 + s * .12; return Math.tanh(v * 2.6) * Math.min(1, t * 60) * (t > 1.1 ? Math.exp(-(t - 1.1) * 5) : 1) + Math.sin(PI2 * 46 * t) * Math.exp(-t * 3) * .9; }); },
  sting: () => { const l = lp(1500), ps = new Float32Array(6); return make(2.8, (t) => { let s = 0; [92, 97.5, 185, 277, 294, 415].forEach((f, i) => { ps[i] += f * (1 + .004 * Math.sin(t * 33 + i)) / SR; s += (ps[i] % 1) * 2 - 1; }); return l(s, 500 + 2600 * Math.exp(-t * 2)) * Math.exp(-t * 1.5) * Math.min(1, t * 90) + Math.sin(PI2 * 40 * t) * Math.exp(-t * 3) * 3; }); },
  whisper: () => { const a = bp(1500, 4), b = bp(2900, 5), h = bp(5200, 1); let g = 0, tg = 0, f = 1500, tf = 1500; return make(2.6, (t, i) => { if (i % 2100 === 0) { tg = Math.random() < .25 ? 0 : .4 + Math.random() * .6; tf = 700 + Math.random() * 1400; } g += (tg - g) * .002; f += (tf - f) * .0012; const n = rn(); return (a(n, f) * 1.3 + b(n, f * 1.9) + h(n) * .15) * g * Math.sin(Math.PI * t / 2.6); }); },
  giggle: () => { const a = bp(1100, 5), b = bp(2700, 7); let p = 0; return make(1.7, (t) => { const k = t % .19, e = Math.sin(Math.PI * Math.min(1, k / .13)) * (k < .13 ? 1 : 0), f = 520 - 90 * t + 150 * Math.exp(-k * 20); p += f / SR; const s = (p % 1 < .3 ? 1 : -.3) + rn() * .35; return (a(s) + b(s) * .5) * e * (1 - t / 1.9); }); },
  gasp: () => { const a = bp(1200, 1.5), b = bp(2600, 2); return make(.8, (t) => { const n = rn(), e = Math.sin(Math.PI * t / .8) ** 1.5; return (a(n, 900 + 1200 * t) + b(n) * .6) * e; }); },
  unlock: () => { const a = bp(1900, 9), b = bp(780, 7), l = lp(160); return make(2.6, (t) => { let e = 0; for (const s of [0, .11, .27, .33, .52, .6, .7]) if (t >= s) e += Math.exp(-(t - s) * 55); const n = rn() * e; const g = t > 1 ? Math.exp(-(t - 1) * 3) : 0; return a(n) + b(n) + (l(rn()) * 5 + Math.sin(PI2 * 48 * t)) * g; }); },
  thunder: () => { const l = lp(120), m = lp(900); let g = 1; return make(5.5, (t, i) => { if (i % 1400 === 0) g = .35 + Math.random() * .8; const e = Math.min(1, t * 14) * Math.exp(-t * .75); return (l(rn(), 70 + 160 * Math.exp(-t)) * 7 + m(rn()) * Math.exp(-t * 7) * 1.4) * e * g; }, { fade: .6 }); },
  bait: () => make(2.8, (t) => { let s = 0; for (let k = 0; k < 14; k++) { const u = t - k * .19; if (u > 0) s += [2100, 3170, 4480, 5720].reduce((q, f, i) => q + Math.sin(PI2 * (f + k * 7) * u) / (i + 1.3), 0) * Math.exp(-u * 13) * (1 - k * .05); } return s; }),
  bell: () => make(5, (t) => [[196, 1], [233, .5], [392, .5], [523, .3], [784, .16]].reduce((s, [f, a], i) => s + Math.sin(PI2 * f * t) * a * Math.exp(-t * (.7 + i * .4)), 0)),
  dawn: () => { const l = lp(1400); return make(7, (t) => l([146.8, 220, 293.7, 370, 440].reduce((s, f, i) => s + Math.sin(PI2 * f * t + Math.sin(t * 3 + i)) * Math.min(1, Math.max(0, t - i * .4)), 0)) * Math.exp(-Math.max(0, t - 4) * 1.1)); },
  // 되풀이되는 소리
  L_rain: () => { const a = lp(2600), h = lp(300), d = bp(3800, 3); let c = 0; return make(6, () => { const n = rn(); if (Math.random() < .006) c = Math.random(); c *= .985; return a(n) - h(n) * .8 + d(rn()) * c * .8; }, { loop: 1, peak: .5 }); },
  L_drone: () => { const l = lp(170), w = bp(260, 6); return make(14, (t) => { const s = Math.sin(PI2 * 41 * t) + Math.sin(PI2 * 43.3 * t) * .8 + Math.sin(PI2 * 61.7 * t + Math.sin(t * .8) * 2) * .5; return s * .5 + l(rn()) * 2.4 + w(rn(), 230 + 110 * Math.sin(t * .9) + 60 * Math.sin(t * 2.1)) * (.5 + .5 * Math.sin(t * .45)) * .9; }, { loop: 2, peak: .7 }); },
  L_cry: () => { const f1 = bp(620, 6), f2 = bp(1250, 8), f3 = bp(2900, 9), br = bp(1900, 1.4); let p = 0; const N = [[0, 1.5, 392, 330], [1.75, .32, 415, 380], [2.15, .32, 430, 370], [2.55, 1.5, 415, 294], [4.6, .8, 349, 330], [5.6, 2, 440, 311]]; return make(9, (t) => { let e = 0, f = 330; for (const [s, d, a, b] of N) if (t >= s && t < s + d) { const k = (t - s) / d; e = Math.sin(Math.PI * k) ** .7; f = a + (b - a) * k; } f *= 1 + .022 * Math.sin(t * 38) + .008 * rn(); p += f / SR; const g = (p % 1) < .35 ? Math.sin((p % 1) / .35 * Math.PI) : -.2; const s = g * e + rn() * .12 * e; const i = t > 7.8 && t < 8.6 ? Math.sin(Math.PI * (t - 7.8) / .8) : 0; return f1(s) * 1.2 + f2(s) * .7 + f3(s) * .3 + br(rn()) * i * .5; }, { loop: .3 }); },
  L_drag: () => { const a = bp(420, 2), b = lp(200); return make(3, (t) => { const k = t % 1.5, e = k < .9 ? Math.sin(Math.PI * k / .9) : 0; return a(rn(), 300 + 260 * k) * e + (k > .95 ? b(rn()) * 5 * Math.exp(-(k - .95) * 22) : 0); }, { loop: .2 }); },
  L_tick: () => { const a = bp(1700, 8), b = bp(420, 7); return make(2.2, (t) => { const k = t % 1, n = rn() * Math.exp(-k * 160); return a(n) * (t < 1 ? 1 : .7) + b(n); }, { loop: .2 }); },
  L_music: () => { const seq = [76, 71, 72, 76, 74, 69, 0, 72, 71, 68, 69, 71, 72, 64, 0, 0, 77, 76, 72, 69, 71, 68, 64, 0]; const ev = seq.map((m, i) => [i * .46 + (i % 5) * .025, 440 * 2 ** ((m - 69) / 12) * (1 - (i % 7 === 3 ? .014 : 0)), m]); return make(seq.length * .46 + 1.2, (t) => { let s = 0; for (const [a, f, m] of ev) if (m && t > a && t < a + 2) { const u = t - a, w = 1 + .003 * Math.sin(t * 9); s += (Math.sin(PI2 * f * 2 * w * u) + .35 * Math.sin(PI2 * f * 5.4 * u) * Math.exp(-u * 9)) * Math.exp(-u * 3); } return s; }, { loop: .2 }); },
  L_chase: () => { const ps = new Float32Array(8), l = lp(1800); return make(6.857, (t) => { let s = 0; [110, 116.5, 164.8, 174.6, 220, 233, 466, 494].forEach((f, i) => { ps[i] += f * (1 + .006 * Math.sin(t * 41 + i * 2)) / SR; s += ((ps[i] % 1) * 2 - 1) * (.6 + .4 * Math.sin(PI2 * t * 7 + i)); }); const k = t % .4286, d = Math.sin(PI2 * (75 * Math.exp(-k * 9) + 38) * k) * Math.exp(-k * 9); return l(s) * .2 + d * 1.7; }, { loop: .001 }); },
  L_fire: () => { const l = lp(260), a = bp(2100, 2); let c = 0; return make(5, () => { if (Math.random() < .0007) c = 1; c *= .99; return l(rn()) * 1.4 + a(rn()) * c; }, { loop: .5 }); },
};
export async function initAudio(step = async () => {}) {
  if (ac) { ac.resume(); return; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  ac = new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
  master = ac.createGain(); master.gain.value = vol; const cp = ac.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; master.connect(cp); duck = ac.createGain(); cp.connect(duck); duck.connect(ac.destination);
  muf = ac.createBiquadFilter(); muf.type = 'lowpass'; muf.frequency.value = 20000; muf.connect(master); dry = ac.createGain(); dry.connect(muf);
  rev = ac.createConvolver(); const n = 2.2 * ac.sampleRate | 0, ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / ac.sampleRate; y += (rn() - y) * (.12 + .5 * Math.exp(-t * 4)); d[i] = y * Math.exp(-t * 3.1) * (t < .012 ? 0 : 1); } } rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = .55; rev.connect(rg); rg.connect(muf);
  const L = ac.listener; if (L.upY) { L.upY.value = 1; } let k = 0;
  for (const [name, f] of Object.entries(DEF)) { const d = f(), b = ac.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); B[name] = b; if (++k % 3 === 0) await step(); }
}
export function levels() { const o = {}; for (const k in DEF) { const d = DEF[k](); let s = 0, bad = 0; for (const v of d) { s += v * v; if (!isFinite(v)) bad++; } o[k] = [d.length / SR, Math.sqrt(s / d.length), bad]; } return o; }
function out(pos, g, wet) {
  const n = ac.createGain(); n.gain.value = g; let h = n, pan = null;
  if (pos) { pan = ac.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'exponential'; pan.refDistance = 1.6; pan.rolloffFactor = 1.35; place(pan, pos); n.connect(pan); h = pan; }
  h.connect(dry); const w = ac.createGain(); w.gain.value = wet; h.connect(w); w.connect(rev); return { n, pan };
}
function place(p, [x, y, z]) { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); }
export function play(name, { pos, g = 1, rate = 1, wet = .35, delay = 0 } = {}) {
  if (globalThis.__slog) globalThis.__slog.push([name, g, pos]); if (!ac || !B[name]) return null; const s = ac.createBufferSource(); s.buffer = B[name]; s.playbackRate.value = rate * (.96 + Math.random() * .08); s.connect(out(pos, g, wet).n); s.start(ac.currentTime + delay); return { stop(t = .1) { try { s.stop(ac.currentTime + t); } catch (e) {} } };
}
export function loop(name, { pos, g = 0, wet = .3, rate = 1 } = {}) { // 이름마다 하나씩 유지, 크기·위치만 바꿈
  if (!ac || !B[name]) return; let l = loops[name]; if (!l) { if (g <= 0) return; const s = ac.createBufferSource(); s.buffer = B[name]; s.loop = true; const o = out(pos, 0, wet); s.connect(o.n); s.start(0, Math.random() * B[name].duration); l = loops[name] = { s, ...o, g: 0 }; }
  if (Math.abs(l.g - g) > .004 || (g === 0 && l.g)) { l.g = g; l.n.gain.setTargetAtTime(g, ac.currentTime, .25); } if (pos && l.pan) place(l.pan, pos); l.s.playbackRate.value = rate;
}
export function quiet() { for (const k in loops) if (k !== 'L_rain' && k !== 'L_drone') loop(k, { g: 0 }); }
export function listen(x, y, z, yaw) { if (!ac) return; const L = ac.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw); if (L.positionX) { L.positionX.value = x; L.positionY.value = y; L.positionZ.value = z; L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz; } else { L.setPosition(x, y, z); L.setOrientation(fx, 0, fz, 0, 1, 0); } }
export function muffle(on) { if (ac) muf.frequency.setTargetAtTime(on ? 700 : 20000, ac.currentTime, .15); }
export function volume(v) { vol = clamp(v, 0, 1); if (master) master.gain.value = vol; }
export function talkMode(on) { try { if (navigator.audioSession) navigator.audioSession.type = on ? 'play-and-record' : 'playback'; } catch (e) {} }
// 친구 목소리: 속삭이면 크게 키우고, 말하는 동안 게임 소리를 줄임. 조용할 때는 잡음이 커지지 않게 다시 내림
export function friend(stream) {
  if (vo) { clearInterval(vo.t); vo.s.disconnect(); vo.g.disconnect(); vo.v.disconnect(); vo.c.disconnect(); duck.gain.setTargetAtTime(1, ac.currentTime, .3); vo = null; } if (!stream || !ac) return false;
  const s = ac.createMediaStreamSource(stream), h = ac.createBiquadFilter(), a = ac.createAnalyser(), g = ac.createGain(), v = ac.createGain(), c = ac.createDynamicsCompressor(), d = new Float32Array(2048);
  h.type = 'highpass'; h.frequency.value = 140; a.fftSize = 2048; g.gain.value = 1; v.gain.value = fvol * .8; c.threshold.value = -9; c.ratio.value = 20; c.knee.value = 4; c.attack.value = .002; c.release.value = .12;
  s.connect(h); h.connect(a); h.connect(g); g.connect(c); c.connect(v); v.connect(ac.destination); let floor = .0015, lvl = 0, hold = 0;
  vo = { s, g, v, c, on: false, gain: 1, t: setInterval(() => {
    a.getFloatTimeDomainData(d); let e = 0; for (const x of d) e += x * x; e = Math.sqrt(e / d.length); if (e < 1e-6) { lvl = 0; hold = 0; } else floor = clamp(e < floor ? floor + (e - floor) * .3 : floor * 1.004, .0002, .012);
    const talk = e > Math.max(floor * 2, .0008); if (talk) { hold = 12; lvl = lvl ? lvl + (e - lvl) * (e > lvl ? .5 : .08) : e; } else hold = Math.max(0, hold - 1);
    const on = hold > 0; vo.gain = lvl ? clamp(.2 / lvl, 1, 40) : 1; g.gain.setTargetAtTime(on ? vo.gain : Math.min(vo.gain, 2), ac.currentTime, on ? .03 : .15); if (on !== vo.on) { vo.on = on; duck.gain.setTargetAtTime(on ? .35 : 1, ac.currentTime, on ? .08 : .5); }
  }, 40) }; return true;
}
let fvol = 1; export function friendVolume(v) { fvol = clamp(v, 0, 2); if (vo) vo.v.gain.value = fvol * .8; }
export const friendTalking = () => !!(vo && vo.on);
export const friendTap = () => vo && { ac, v: vo.v, duck, gain: vo.gain }; // 시험용
export function suspend(on) { if (ac) on ? ac.suspend() : ac.resume(); }
