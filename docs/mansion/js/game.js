// 심야 저택 — 게임 본체. 방장(host)이 귀신과 규칙을 계산하고, 손님은 자기 상태와 "한 일"만 보냄
import * as THREE from '../vendor/three.module.min.js';
import * as Map_ from './map.js';
import { makeSurfaces, talisman } from './textures.js';
import { buildHouse, shared } from './house.js';
import { makeGhost, makeBuddy, torchModel, handModel, detectorModel } from './actors.js';
import { Batch, cyl } from './geo.js';
import { Post } from './post.js';
import * as Snd from './audio.js';
import { connect, newCode, okCode } from './net.js';
const { DOORS, HIDES, BRAZIER, SPAWN, ROOMS, BOXES, EXIT, collide, sight, findPath, layout, roomAt } = Map_;
const $ = (id) => document.getElementById(id), PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (dt, k) => 1 - Math.exp(-dt * k), hyp = Math.hypot;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), num = (v, a, b, d = 0) => Number.isFinite(v) ? clamp(v, a, b) : d, rnd = (a, b) => a + Math.random() * (b - a);
const TEST = new URLSearchParams(location.search).has('test');
const cfg = { bright: 1, sens: 1, vol: 1, fr: 1 }; try { Object.assign(cfg, JSON.parse(localStorage.getItem('manor') || '{}')); } catch (e) {}
const N = 5, REVIVE = 2.5, BURN = 3, BLEED = 60, SIGS = ['여기야!', '이리 와!', '귀신이다!', '기다려!'];

// ================= 화면 준비
const canvas = $('c'), R3 = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
R3.shadowMap.enabled = true; R3.shadowMap.type = THREE.PCFSoftShadowMap; R3.info.autoReset = false; R3.setPixelRatio(1);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(74, .5, .03, 45), post = new Post(R3); scene.background = new THREE.Color(0x010203); scene.fog = new THREE.FogExp2(0x05080c, .075); scene.add(cam); cam.rotation.order = 'YXZ';
let quality = Math.min(1.5, devicePixelRatio || 1), W0 = 0, H0 = 0;
function resize() { W0 = innerWidth; H0 = innerHeight; const w = Math.max(2, W0 * quality | 0), h = Math.max(2, H0 * quality | 0); R3.setSize(w, h, false); post.size(w, h); cam.aspect = W0 / H0; cam.fov = cam.aspect < 1 ? 76 : 62; cam.updateProjectionMatrix(); handCam.aspect = cam.aspect; handCam.fov = cam.fov; handCam.updateProjectionMatrix(); }
addEventListener('resize', resize);

const hemi = new THREE.HemisphereLight(0x5a7396, 0x1c1712, .5); scene.add(hemi);
const eye = new THREE.PointLight(0x7f95b8, .5, 5, 1.6); scene.add(eye);
const cookie = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 126); [[0, '#fff'], [.16, '#fffdf4'], [.3, '#d8cfb8'], [.36, '#e6dcc4'], [.5, '#8f8670'], [.72, '#5a5344'], [.8, '#6a6150'], [.88, '#2a261e'], [1, '#000']].forEach(([a, b]) => r.addColorStop(a, b)); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.fillStyle = r; g.fillRect(0, 0, 256, 256); g.globalAlpha = .1; g.strokeStyle = '#000'; for (let i = 0; i < 26; i++) { g.lineWidth = Math.random() * 5; g.beginPath(); g.arc(128 + Math.random() * 14 - 7, 128 + Math.random() * 14 - 7, 10 + Math.random() * 110, Math.random() * 6, Math.random() * 6 + 2); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
function spot(size) { const l = new THREE.SpotLight(0xffe2b4, 0, 22, .47, .45, 1.15); l.castShadow = true; l.map = cookie; l.shadow.mapSize.set(size, size); l.shadow.camera.near = .15; l.shadow.bias = -.0006; l.shadow.normalBias = .025; l.shadow.radius = 3; scene.add(l, l.target); return l; }
const mySpot = spot(1024), otSpot = spot(512), glow = [new THREE.PointLight(0x7dff9a, 0, 3.4, 1.7), new THREE.PointLight(0x7dff9a, 0, 3, 1.7)], pool = [0, 1, 2].map(() => new THREE.PointLight(0xff8a38, 0, 6.5, 1.7)); scene.add(...glow, ...pool);
const faceL = new THREE.PointLight(0xbfd4ff, 0, 2.4, 1.5), dawnL = new THREE.PointLight(0xa8c4ff, 0, 11, 1.2); dawnL.position.set(EXIT.x, 1.6, EXIT.z - .7); scene.add(faceL, dawnL);
const lensMat = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: 0, fog: false }));

// 손에 든 장비는 따로 그림: 벽에 파묻히지 않고, 자기 손전등 빛에 타지 않음
const handScene = new THREE.Scene(), handCam = new THREE.PerspectiveCamera(74, .5, .02, 3), handKey = new THREE.DirectionalLight(0xffe0b8, 0), handHemi = new THREE.HemisphereLight(0x8fa6c8, 0x2a2018, .5), handGlow = new THREE.PointLight(0x7dff9a, 0, 1, 1.5); handKey.position.set(.4, .7, -.9); handGlow.position.set(0, -.08, -.28); handScene.add(handKey, handHemi, handGlow);
let house, ghost, phantom, buddy, hands, flameMesh, dust, papers = [], batts = [], fireFx;
const det = { c: document.createElement('canvas') }; det.c.width = det.c.height = 256; det.g = det.c.getContext('2d'); det.tex = new THREE.CanvasTexture(det.c); det.tex.colorSpace = THREE.SRGBColorSpace;

function buildActors() {
  ghost = makeGhost(); phantom = makeGhost(); scene.add(ghost, phantom);
  const M = house.M; hands = { t: new THREE.Group(), d: new THREE.Group() };
  hands.t.add(torchModel(M, lensMat[0]), handModel(0xb98a1c)); hands.d.add(detectorModel(M, det.tex)); { const h = handModel(0x7a2018, -1); h.rotation.set(1.15, -.35, 0); h.position.set(-.07, -.1, -.012); hands.d.add(h); } handScene.add(hands.t, hands.d);
  // 촛불
  const g = new THREE.PlaneGeometry(.05, .1); g.translate(0, .012, 0); flameMesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, uK: { value: 1 } },
    vertexShader: 'varying vec2 v; varying float s; uniform float uTime,uK; void main(){ v=uv; vec3 o=instanceMatrix[3].xyz; s=fract(sin(dot(o.xz,vec2(12.9,78.2)))*437.5); vec4 m=viewMatrix*vec4(o,1.); float k=(.85+.15*sin(uTime*(9.+s*6.)+s*40.))*(.35+.65*uK); m.xy+=vec2(position.x+sin(uTime*(5.+s*4.)+s*9.)*.006*(uv.y+(1.-uK)*4.*uv.y),position.y*k); gl_Position=projectionMatrix*m; }',
    fragmentShader: 'varying vec2 v; varying float s; uniform float uK; void main(){ vec2 p=(v-vec2(.5,.38))*vec2(3.4,1.); p.x/=1.-.75*smoothstep(-.1,.6,p.y); float d=length(p*vec2(1.,1.35)); vec3 c=mix(vec3(3.2,2.1,.9),vec3(1.8,.42,.05),smoothstep(.1,.42,d)); c+=vec3(.1,.2,.9)*smoothstep(-.16,-.36,p.y)*.8; gl_FragColor=vec4(c*smoothstep(.45,.16,d)*uK,1.); }' }), house.flames.length);
  const m = new THREE.Matrix4(); house.flames.forEach((p, i) => flameMesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z))); flameMesh.frustumCulled = false; flameMesh.renderOrder = 4; scene.add(flameMesh);
  // 빛줄기 속 먼지
  const dg = new THREE.BufferGeometry(), a = new Float32Array(900); for (let i = 0; i < 900; i++) a[i] = Math.random() * 7; dg.setAttribute('position', new THREE.BufferAttribute(a, 3));
  dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, a: { value: mySpot.position }, ad: { value: new THREE.Vector3() }, ai: { value: 0 }, b: { value: otSpot.position }, bd: { value: new THREE.Vector3() }, bi: { value: 0 }, px: { value: 1 } },
    vertexShader: 'uniform float uTime,ai,bi,px; uniform vec3 a,ad,b,bd; varying float k; float q(vec3 w,vec3 o,vec3 d,float i){ vec3 e=w-o; float l=length(e); return i*smoothstep(.84,.97,dot(e/l,d))/(1.+l*l*.35)*smoothstep(.25,.7,l); } void main(){ vec3 p=position+vec3(sin(uTime*.21+position.y*3.)*.4+uTime*.03,sin(uTime*.17+position.x*4.)*.3-uTime*.02,cos(uTime*.19+position.x)*.4); vec3 c=cameraPosition; p=c+mod(p-c,7.)-3.5; k=q(p,a,ad,ai)+q(p,b,bd,bi); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(px*.011/-m.z,1.,9.); }',
    fragmentShader: 'varying float k; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.85,.62)*k*smoothstep(.5,.0,d)*.55,1.); }' })); dust.frustumCulled = false; dust.renderOrder = 7; scene.add(dust);
  // 부적과 건전지 (자리는 판마다 바뀜)
  const pt = talisman(); for (let i = 0; i < N; i++) { const p = new THREE.Group(), pm = new THREE.MeshStandardMaterial({ map: pt, color: 0x8a8a8a, transparent: true, opacity: 0, roughness: .9, emissiveMap: pt, emissive: 0xffa040, emissiveIntensity: 0, side: THREE.DoubleSide, depthWrite: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(.17, .34, 4, 8), pm); { const v = q.geometry.attributes.position; for (let k = 0; k < v.count; k++) v.setZ(k, .012 + (v.getY(k) < 0 ? v.getY(k) ** 2 * .7 : 0)); q.geometry.computeVertexNormals(); } p.add(q); p.userData = { m: pm, q, rev: 0 }; q.renderOrder = 3; scene.add(p); papers.push(p); }
  for (let i = 0; i < 5; i++) { const b = new Batch(); for (const s of [-1, 1]) { b.add(house.M.metal, cyl(.014, .014, .05, 14), { p: [s * .016, .014, .008], r: [PI / 2, 0, 0], c: 0xc09030 }); b.add(house.M.black, cyl(.0143, .0143, .032, 14), { p: [s * .016, .014, -.002], r: [PI / 2, 0, 0], c: 0x181818 }); b.add(house.M.metal, cyl(.005, .005, .006, 10), { p: [s * .016, .014, .036], r: [PI / 2, 0, 0] }); } const g2 = b.build(new THREE.Group()); g2.scale.setScalar(1.5); scene.add(g2); batts.push(g2); }
  const fg = new THREE.PlaneGeometry(1, 1.7); fireFx = new THREE.Mesh(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, uNoise: shared.uNoise, k: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.); m.xy+=position.xy; gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec2 v; uniform float uTime,k; uniform sampler2D uNoise; void main(){ float n=texture2D(uNoise,vec2(v.x*.6,v.y*.35-uTime*.55)).r*.65+texture2D(uNoise,vec2(v.x*1.3+.3,v.y*.6-uTime*.9)).g*.45; float s=1.-abs(v.x-.5)*2.6/(1.05-v.y*.7); float f=smoothstep(.0,.55,s*n*1.9-v.y*1.05/max(k,.01)+.12); gl_FragColor=vec4(mix(vec3(1.6,.25,.03),vec3(3.,1.7,.5),f)*f*step(.02,k),1.); }' })); fireFx.position.set(BRAZIER.x, 1.4, BRAZIER.z); fireFx.renderOrder = 5; scene.add(fireFx);
}

// ================= 상태
let mode = 'title', host = true, solo = false, net = null, code = '', T = 0; // T: 게임 시계(초)
const fresh = () => ({ run: 0, seed: 1, roles: ['torch', 'det'], ph: 'lobby', t: 0, mask: 0, bat: 0, burn: 0, dn: [0, 0], dc: [0, 0], g: [11.5, -1, 0, 0], k: 0 });
let W = fresh(), prev = fresh(), claim = null, me, ot, A, spots = layout(1), doorOpen = DOORS.map(() => 0), doorS = DOORS.map(() => ({ dir: 1, hold: 0 }));
const input = { mx: 0, mz: 0, run: 0, act: 0, skill: 0, keys: {} };
const freshMe = (i) => ({ x: SPAWN[i].x, z: SPAWN[i].z, yaw: 0, pitch: 0, sp: 0, stam: 1, san: 100, bat: 100, light: 1, focus: 0, hide: -1, sg: [0, 0], dec: [0, 0, 0], rv: -1, bait: 0, dist: 0 });
me = freshMe(0); ot = { ...freshMe(1), tx: SPAWN[1].x, tz: SPAWN[1].z, tyaw: 0, tp: 0, on: false };
const idx = () => (host ? 0 : 1), roleOf = (i) => (solo ? 'both' : W.roles[i]), hasTorch = (i) => roleOf(i) !== 'det', hasDet = (i) => roleOf(i) !== 'torch', count = (m) => { let c = 0; for (let i = 0; i < N; i++) c += m >> i & 1; return c; };
const FX = { fear: 0, hurt: 0, fade: 0, white: 0, scare: 0, shake: 0, flash: 0, flashQ: [], flick: 1, flickT: 0, nextBolt: 9, nextOdd: 14, ph: 0, land: 0, roll: 0, camY: 1.58, stepD: 0, ghostStep: 0, otStep: 0, heart: 0, beep: 0, detT: 0, inv: 0, kt: 0, room: '', hold: 0, actK: '', adapt: 1, gd: 99, slats: 0, fire: 0, toastT: 0, cry: 0 };

// ================= 통신
function packet() {
  const d = { p: [+me.x.toFixed(2), +me.z.toFixed(2), +me.yaw.toFixed(2), +me.pitch.toFixed(2), +me.sp.toFixed(1)], f: (me.light ? 1 : 0) | (me.focus ? 2 : 0) | (FX.scare > 0 ? 4 : 0) | (MIC.on ? 8 : 0), hi: me.hide, s: me.san | 0, b: me.bat | 0, sg: me.sg, dec: me.dec, sw };
  if (host) d.W = W; else d.cl = claim; return d;
}
let sw = 0, swSeen = 0;
function onMsg(d) {
  if (!Array.isArray(d.p)) return; const first = !ot.on; ot.on = true;
  ot.tx = num(d.p[0], -1, 24, ot.tx); ot.tz = num(d.p[1], -4, 31, ot.tz); ot.tyaw = num(d.p[2], -1e4, 1e4); ot.tp = num(d.p[3], -1.6, 1.6); ot.sp = num(d.p[4], 0, 5); if (first || hyp(ot.x - ot.tx, ot.z - ot.tz) > 3) { ot.x = ot.tx; ot.z = ot.tz; }
  ot.light = d.f & 1; ot.focus = d.f & 2 ? 1 : 0; ot.busy = d.f & 4; if (!!(d.f & 8) !== !!ot.mic && !first && mode === 'play') toast(d.f & 8 ? '친구가 마이크를 켰다' : '친구가 마이크를 껐다'); ot.mic = d.f & 8; ot.hide = Number.isInteger(d.hi) && HIDES[d.hi] ? d.hi : -1; ot.san = num(d.s, 0, 100, 100); ot.bat = num(d.b, 0, 100, 100);
  if (Array.isArray(d.sg)) { const n = num(d.sg[0], 0, 1e6); if (n !== ot.sg[0]) { if (!first && SIGS[d.sg[1]]) { toast('친구: ' + SIGS[d.sg[1]]); Snd.play('blip', { g: .8 }); buzz(30); } ot.sg = [n, d.sg[1]]; } }
  if (Array.isArray(d.dec)) { const n = num(d.dec[0], 0, 1e6); if (n !== ot.dec[0]) { ot.dec = [n, num(d.dec[1], 0, 23), num(d.dec[2], -3, 30)]; if (!first) baitAt(ot.dec[1], ot.dec[2]); } }
  if (host) {
    if (Number.isInteger(d.sw) && d.sw !== swSeen) { swSeen = d.sw; if (W.ph === 'lobby' && !first) W.roles.reverse(); }
    const c = d.cl; if (c && c.run === W.run && W.ph === 'play') { W.mask |= num(c.m, 0, 31); W.bat |= num(c.b, 0, 31); if (c.f && W.mask === 31) doBurn(); if (c.rv === W.dc[0] && W.dn[0]) revive(0); }
  } else if (d.W && typeof d.W === 'object') {
    const w = d.W; if (!Array.isArray(w.g) || !Array.isArray(w.dn) || !Array.isArray(w.dc) || !Array.isArray(w.roles)) return;
    const n = { run: num(w.run, 0, 1e6), seed: num(w.seed, 0, 2 ** 32), roles: w.roles[0] === 'det' ? ['det', 'torch'] : ['torch', 'det'], ph: ['lobby', 'play', 'win', 'lose'].includes(w.ph) ? w.ph : 'lobby', t: num(w.t, 0, 1e6), mask: num(w.mask, 0, 31), bat: num(w.bat, 0, 31), burn: w.burn ? 1 : 0, dn: w.dn.slice(0, 2).map((v) => num(v, 0, 1e6)), dc: w.dc.slice(0, 2).map((v) => num(v, 0, 1e6)), g: [num(w.g[0], -1, 24), num(w.g[1], -4, 31), num(w.g[2], -1e4, 1e4), num(w.g[3], 0, 5)], k: num(w.k, 0, 1) };
    if (n.run !== W.run && n.ph === 'play') begin(n); if (claim && claim.run === n.run) { n.mask |= claim.m; n.bat |= claim.b; } W = n;
  }
}

// ================= 판 시작·끝
function begin(w) {
  W = { ...fresh(), ...w }; prev = JSON.parse(JSON.stringify({ ...W, mask: 0, bat: 0, burn: 0, dn: [0, 0], dc: [0, 0] })); const i = idx(), o = 1 - i; me = Object.assign(freshMe(i), { sg: me.sg, dec: me.dec }); Object.assign(ot, { x: SPAWN[o].x, z: SPAWN[o].z, tx: SPAWN[o].x, tz: SPAWN[o].z, hide: -1 });
  claim = { run: W.run, m: 0, b: 0, f: 0, rv: -1 }; spots = layout(W.seed); A = { t: 0, st: 0, path: [], stun: 0, re: 0, lost: 0, target: -1, inv: [0, 0], tele: 0, away: 22, seenHide: -1, res: 0, cut: 0 };
  papers.forEach((p, k) => { const s = spots.papers[k]; p.position.set(s.x, s.y, s.z); p.rotation.set(0, s.r * PI / 2, 0); p.userData.q.rotation.set(s.flat ? -PI / 2 : 0, 0, s.flat ? k * 1.3 : 0); p.userData.rev = 0; p.visible = true; }); batts.forEach((b, k) => { const s = spots.batteries[k]; b.position.set(s.x, s.y, s.z); b.rotation.y = k * 2; b.visible = true; });
  Object.assign(FX, { fear: 0, hurt: 0, fade: 1, white: 0, scare: 0, nextBolt: 8, nextOdd: 16, room: '', hold: 0, roll: 0, fire: 0, inv: 0, cry: 0 }); house.exit.forEach((g) => (g.rotation.y = 0)); house.chain.visible = true; house.exitK = 0;
  mode = 'play'; show(''); $('hud').hidden = false; $('hint').hidden = false; $('sigs').hidden = true; $('sig').hidden = solo; micUi(); setRoleUi(); card(); Snd.play('bell', { g: .5 }); Snd.play('door', { pos: [11.5, 1.4, 30], g: .8 });
}
function start() { if (host) begin({ run: W.run + 1, seed: Math.random() * 2 ** 31 | 0, roles: W.roles, ph: 'play' }); }
function doBurn() { if (W.burn) return; W.burn = 1; if (host && A) { A.st = 0; A.away = 2.4; A.cut = solo ? 0 : 1; W.g = [11.5, -1.4, 0, 0]; } }
function revive(i) { W.dn[i] = 0; A.inv[i] = 5; }
function finish(ph) { W.ph = ph; }

// ================= 방장: 귀신 머리
function players() { const a = [{ i: 0, ...pick(me), run: me.running }]; if (!solo) a.push({ i: 1, ...pick(ot), run: ot.sp > 2.4 }); return a.filter((p) => !W.dn[p.i]); }
const pick = (p) => ({ x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch, hide: p.hide, sp: p.sp, san: p.san, light: p.light, focus: p.focus, bat: p.bat, busy: p.busy });
function goal(x, z) { A.path = findPath(W.g[0], W.g[1], x, z) || []; A.re = .45; }
function walk(sp, dt) {
  const g = W.g; if (!A.path.length) return true; const p = A.path[0], dx = p.x - g[0], dz = p.z - g[1], d = hyp(dx, dz); if (d < .12 || d < sp * dt) { A.path.shift(); return !A.path.length; }
  g[0] += dx / d * sp * dt; g[1] += dz / d * sp * dt; g[2] += wrap(Math.atan2(dx, dz) - g[2]) * ease(dt, 7); return false;
}
function farSpawn(ps) { let best = null, bd = -1; for (const r of ROOMS) { const x = (r.x0 + r.x1) / 2 + rnd(-1, 1), z = (r.z0 + r.z1) / 2 + rnd(-1, 1), d = Math.min(...ps.map((p) => hyp(p.x - x, p.z - z)), 99) + Math.random() * 5; if (d > bd) { bd = d; const n = findPath(x, z, x, z); best = n ? n[0] : { x, z }; } } return best; }
function noise(x, z, r) { const g = W.g; if (A.st !== 1 && A.st !== 2) return; if (hyp(g[0] - x, g[1] - z) < r) { A.st = 2; goal(x, z); A.wait = 2.5; } }
function ai(dt) {
  const g = W.g, ps = players(), prog = count(W.mask) / N, mad = W.burn; A.inv = A.inv.map((v) => Math.max(0, v - dt)); g[3] = A.st;
  for (let i = 0; i < 2; i++) if (W.dn[i] && W.t - W.dn[i] > (solo ? 5 : BLEED)) { if (solo && W.dc[0] < 3) { revive(0); me.x = SPAWN[0].x; me.z = SPAWN[0].z; A.st = 0; A.away = 12; } else return finish('lose'); }
  if (!ps.length && !solo) return finish('lose');
  if (mad && ps.length === (solo ? 1 : 2) && ps.every((p) => p.z > 28.7 && Math.abs(p.x - EXIT.x) < 1.5)) return finish('win');
  if (A.st === 0 || A.st === 4 || A.st === 5) { A.away -= dt; if (A.st === 5) { g[3] = 5; } if (A.away > 0 || !ps.length) return; if (!mad || A.st !== 0) { const s = farSpawn(ps); g[0] = s.x; g[1] = s.z; } A.st = 1; A.path = []; A.stun = 0; }
  if (mad && A.cut) { const p = ps.reduce((a, b) => (a.z > b.z ? a : b)); if (p.z > 7 && p.z < 13 && Math.min(...ps.map((q) => hyp(q.x - g[0], q.z - g[1]))) > 6) { A.cut = 0; const s = p.x < 10 ? [14.4, 16] : p.x > 13 ? [8.8, 20.5] : Math.random() < .5 ? [8.6, 19] : [14.4, 17]; if (hyp(s[0] - p.x, s[1] - p.z) > 5) { g[0] = s[0]; g[1] = s[1]; A.path = []; A.re = 0; A.st = 3; A.target = p.i; A.last = [p.x, p.z]; A.lost = 0; A.wind = 1.3; } } } // 도망가는 앞쪽 옆문에서 한 번 앞지름
  const seen = (p) => sight(g[0], g[1], p.x, p.z, doorOpen);
  // 집중 조명에 맞는가
  let lit = false; for (const p of ps) if (p.focus && p.bat > 0 && p.hide < 0) { const dx = g[0] - p.x, dz = g[1] - p.z, d = hyp(dx, dz); if (d < 7.5 && Math.abs(wrap(Math.atan2(-dx, -dz) - p.yaw)) < .2 + .25 / Math.max(d, .5) && seen(p)) lit = true; }
  A.stun = clamp(A.stun + (lit ? dt : -dt * .7), 0, 9); if (A.stun > 1 + Math.min(1.2, A.res * .22) + (mad ? .2 : 0)) { A.res++; W.k = 0; A.st = 4; g[3] = 4; A.away = mad ? 4 : 9 - prog * 5; A.target = -1; return; }
  W.k = +clamp(A.stun / (1 + Math.min(1.2, A.res * .22) + (mad ? .2 : 0)), 0, 1).toFixed(2);
  // 잡기
  for (const p of ps) { const d = hyp(p.x - g[0], p.z - g[1]); if (d < .85 && p.hide < 0 && !A.inv[p.i] && seen(p) && !p.busy) return caught(p.i); if (p.hide >= 0 && A.seenHide === p.i && d < 1.5) return caught(p.i); }
  // 보기·듣기
  let best = null, bs = 0; for (const p of ps) { if (p.hide >= 0 || A.inv[p.i]) continue; const dx = p.x - g[0], dz = p.z - g[1], d = hyp(dx, dz), alone = ps.length > 1 && hyp(ps[0].x - ps[1].x, ps[0].z - ps[1].z) > 8, range = (p.light && hasTorch(p.i) ? 9 : 6) * (p.san < 35 ? 1.3 : 1) * (alone ? 1.15 : 1), front = Math.abs(wrap(Math.atan2(dx, dz) - g[2])) < 1.5; if (d < range && (front || d < 2.2) && seen(p)) { const s = 20 - d + (p.i === A.target ? 4 : 0) + (alone ? 2 : 0) + (prog > .5 && !hasTorch(p.i) ? 4 : 0); if (s > bs) { bs = s; best = p; } } }
  if (mad && !best) { const c = ps.filter((p) => p.hide < 0 && !A.inv[p.i]).sort((a, b) => hyp(a.x - g[0], a.z - g[1]) - hyp(b.x - g[0], b.z - g[1]))[0]; if (c) best = c; }
  if (best) { if (A.st !== 3) A.wind = mad ? 0 : .7; A.st = 3; A.target = best.i; A.lost = 0; A.last = [best.x, best.z]; } else if (A.st !== 3) for (const p of ps) { if (p.hide >= 0 || A.inv[p.i]) continue; const r = p.run ? 8 : p.sp > .4 ? 3.4 : 1.2; if (Math.random() < dt * 2) noise(p.x, p.z, r); }
  const slow = lit ? .35 : 1;
  if (A.st === 3) {
    const p = ps.find((q) => q.i === A.target); if (!p) { A.st = 1; A.path = []; return; }
    if (p.hide >= 0 && A.lost < .7 && A.seenHide !== p.i && hyp(p.x - g[0], p.z - g[1]) < 4) A.seenHide = p.i; if (p.hide < 0) A.seenHide = -1;
    if (!best) { A.lost += dt; if (A.lost > 3.2 && A.seenHide < 0) { A.st = 2; A.wait = 3; goal(...A.last); return; } if (A.lost < 1) A.last = [p.x, p.z]; }
    if ((A.wind -= dt) > 0) { g[2] += wrap(Math.atan2(p.x - g[0], p.z - g[1]) - g[2]) * ease(dt, 8); g[3] = 3; return; }
    if ((A.re -= dt) <= 0) goal(A.seenHide >= 0 ? p.x : A.last[0], A.seenHide >= 0 ? p.z : A.last[1]); const sp = (2.2 + prog * .45 + (mad ? .15 : 0)) * slow; const end = walk(sp, dt), d = hyp(p.x - g[0], p.z - g[1]);
    if (end && best && d > .3 && d < 2.2) { g[0] += (p.x - g[0]) / d * sp * dt; g[1] += (p.z - g[1]) / d * sp * dt; }
  } else if (walk((A.st === 2 ? 1.5 : 1 + prog * .3) * slow, dt)) { if ((A.wait = (A.wait || 0) - dt) <= 0) { A.st = 1; const p = ps[Math.random() * ps.length | 0], rs = Math.random() < .5 + prog * .2 ? ROOMS.filter((r) => hyp((r.x0 + r.x1) / 2 - p.x, (r.z0 + r.z1) / 2 - p.z) < 10) : ROOMS, r = rs[Math.random() * rs.length | 0]; goal(rnd(r.x0 + 1, r.x1 - 1), rnd(r.z0 + 1, r.z1 - 1)); A.wait = rnd(.5, 3); } else g[2] += Math.sin(T * 1.3) * dt * 1.2; }
  g[3] = A.st;
}
function caught(i) { W.dc[i]++; W.dn[i] = Math.max(W.t, .01); A.st = 5; W.g[3] = 5; A.away = solo ? 6 : 14 - count(W.mask); A.target = -1; A.seenHide = -1; }

// ================= 매 순간 계산
function tick(dt) {
  T += dt; shared.uTime.value = T; const i = idx(), playing = mode === 'play' && W.ph === 'play', paused = playing && !solo && !(net && net.alive), down = playing && W.dn[i] > 0;
  if (playing && host && !paused) { W.t += dt; ai(dt); }
  if (mode === 'play') { if (playing) move(dt, down, paused); gauges(dt, down, paused); react(dt); interact(dt, down); }
  ot.x += (ot.tx - ot.x) * ease(dt, 11); ot.z += (ot.tz - ot.z) * ease(dt, 11); ot.yaw += wrap(ot.tyaw - ot.yaw) * ease(dt, 13); ot.pitch += (ot.tp - ot.pitch) * ease(dt, 13);
  doors(dt); if (net) net.send(packet());
}
function move(dt, down, paused) {
  const k = input.keys; let mx = input.mx + (k.d ? 1 : 0) - (k.a ? 1 : 0), mz = input.mz + (k.w ? 1 : 0) - (k.s ? 1 : 0), l = hyp(mx, mz); if (l > 1) { mx /= l; mz /= l; l = 1; }
  const can = !down && FX.scare <= 0 && me.hide < 0 && !paused && $('card').hidden; let run = can && l > .3 && (input.run || k.shift) && me.stam > (me.running ? 0 : .25) && mz > -.3; me.running = run ? 1 : 0; me.stam = clamp(me.stam + (run ? -dt / 6.5 : dt / 7), 0, 1); if (run && me.stam < .05) Snd.play('gasp', { g: .5 });
  const sp = can ? l * (run ? 3.15 : 1.75) * (me.focus ? .55 : 1) : 0, s = Math.sin(me.yaw), c = Math.cos(me.yaw), p = { x: me.x + (mx * c - mz * s) * sp * dt, z: me.z + (-mx * s - mz * c) * sp * dt };
  if (can && l > .3) for (const d of DOORS) { const ax = d.axis === 'x', off = ax ? d.x - p.x : d.z - p.z, far = ax ? Math.abs(d.z - p.z) : Math.abs(d.x - p.x), go = ax ? Math.abs(p.z - me.z) : Math.abs(p.x - me.x); if (far < .75 && Math.abs(off) < d.w / 2 + .3 && go > sp * dt * .5) { const s = clamp(off, -1.4 * dt, 1.4 * dt); ax ? (p.x += s) : (p.z += s); } } // 문 가운데로 살짝 밀어 줌
  if (can) { collide(p, .29); me.sp += (hyp(p.x - me.x, p.z - me.z) / dt - me.sp) * ease(dt, 12); FX.stepD += hyp(p.x - me.x, p.z - me.z); me.x = p.x; me.z = p.z; } else me.sp = 0;
  if (FX.stepD > (run ? 1.25 : .82)) { FX.stepD = 0; step(me, run ? .5 : .26, false); }
}
function step(p, g, at) { const r = roomAt(p.x, p.z), pos = at ? [p.x, .1, p.z] : null; Snd.play(r.floor === 'tile' ? 'tile' : 'wood', { g, pos, rate: rnd(.9, 1.1) }); if (r.floor !== 'tile' && Math.random() < .07) Snd.play('creakstep', { g: g * .6, pos }); }
function gauges(dt, down, paused) {
  const i = idx(), gd = hyp(W.g[0] - me.x, W.g[1] - me.z), near = W.g[3] >= 1 && W.g[3] <= 3; FX.gd = near ? gd : 99; if (paused || W.ph !== 'play') return;
  const od = hyp(ot.x - me.x, ot.z - me.z), withPal = solo || (od < 5 && !W.dn[1 - i]); let ds = withPal ? 1.3 : od > 9 ? -1.7 : -.7; if (solo) ds = -.25; if (near && gd < 6 && sight(me.x, me.z, W.g[0], W.g[1], doorOpen)) ds -= 4; if (nearCandle() < 2.6) ds += 1.4; me.san = clamp(me.san + ds * dt, 0, 100);
  if (hasTorch(i)) { me.focus = input.skill && !down && me.hide < 0 && me.bat > 0 && FX.scare <= 0 ? 1 : 0; if (me.focus) me.light = 1; me.bat = clamp(me.bat - (me.focus ? (W.k > .02 ? 6 : 3.5) : me.light ? .3 : 0) * dt, 0, 100); }
  if (roleOf(i) === 'det') me.bait = Math.max(0, me.bait - dt); if (FX.inv > 0) FX.inv -= dt;
}
function nearCandle() { let b = 99; for (const l of house.lights) b = Math.min(b, hyp(l.p.x - me.x, l.p.z - me.z)); return b; }
function landing() { let x = me.x, z = me.z; for (let d = .3; d < 6; d += .3) { const a = me.x - Math.sin(me.yaw) * d, b = me.z - Math.cos(me.yaw) * d; if (!sight(me.x, me.z, a, b, doorOpen)) break; x = a; z = b; } return [x, z]; }
function throwBait() { if (me.bait > 0 || W.dn[idx()] || me.hide >= 0) return; const [x, z] = landing(), g = W.g; me.bait = 25; me.dec = [me.dec[0] + 1, +x.toFixed(1), +z.toFixed(1)]; baitAt(x, z); toast(!(g[3] >= 1 && g[3] <= 3) || hyp(g[0] - x, g[1] - z) >= 16 ? '방울을 던졌지만 근처에 귀신이 없다' : hyp(x - me.x, z - me.z) < 2.5 ? '방울이 막혀 바로 앞에 떨어졌다. 피해!' : '귀신이 방울 소리를 쫓아간다'); }
function baitAt(x, z) { Snd.play('bait', { pos: [x, .1, z], g: 1.3 }); if (host && A && W.ph === 'play' && [1, 2, 3].includes(A.st) && hyp(W.g[0] - x, W.g[1] - z) < 16) { A.st = 2; A.target = -1; A.wait = W.burn ? 1 : 6; A.inv = A.inv.map((v) => Math.max(v, W.burn ? 2.8 : 3.5)); goal(x, z); } }
function doors(dt) {
  const ac = [[me.x, me.z]]; if (!solo && ot.on) ac.push([ot.x, ot.z]); if (W.g[3] >= 1 && W.g[3] <= 3) ac.push([W.g[0], W.g[1]]);
  DOORS.forEach((d, i) => { if (d.arch) { doorOpen[i] = 1; return; } const s = doorS[i]; let a = null; for (const q of ac) if (hyp(q[0] - d.x, q[1] - d.z) < 1.45) a = q; const o = doorOpen[i]; if (a && mode === 'play') { if (o < .02) { s.dir = (d.axis === 'x' ? a[1] < d.z : a[0] < d.x) ? -1 : 1; Snd.play('door', { pos: [d.x, 1.2, d.z], g: .75, rate: rnd(.85, 1.25) }); } s.hold = 3; } else s.hold -= dt; doorOpen[i] = clamp(o + (s.hold > 0 ? 2 : -.6) * dt, 0, 1); if (o > 0 && doorOpen[i] === 0) Snd.play('thud', { pos: [d.x, 1.2, d.z], g: .35, rate: 1.5 }); const k = doorOpen[i]; house.doors[i].rotation.y = s.dir * k * k * (3 - 2 * k) * 1.75; });
}

// 상황이 바뀐 순간의 소리·문구 (두 폰이 각자 W를 비교)
function react(dt) {
  const i = idx(), o = 1 - i;
  if (W.mask !== prev.mask) { for (let k = 0; k < N; k++) if ((W.mask & ~prev.mask) >> k & 1) { const s = spots.papers[k]; papers[k].visible = false; Snd.play('rustle', { pos: [s.x, s.y, s.z], g: 1.2 }); Snd.play('chime', { g: .4, delay: .25 }); } const n = count(W.mask); toast(n === N ? '부적을 다 모았다. 신당 화로로 가자' : `부적 ${n}장째`); if (n === 3) Snd.play('giggle', { g: .5, delay: 1.5, wet: 1 }); }
  if (W.bat !== prev.bat) for (let k = 0; k < 5; k++) if ((W.bat & ~prev.bat) >> k & 1) { batts[k].visible = false; Snd.play('click', { g: .8 }); if (hasTorch(i)) { me.bat = Math.min(100, me.bat + 40); toast('손전등 건전지 +40'); } else toast('건전지를 손전등에 넘겨줬다'); }
  if (W.burn && !prev.burn) { FX.fire = 1; Snd.play('burn', { pos: [BRAZIER.x, .8, BRAZIER.z], g: 1.6 }); Snd.play('scream', { g: .5, wet: 1.2, rate: .8, delay: .8 }); Snd.play('unlock', { pos: [11.5, 1, 29.5], g: 2, delay: 2 }); toast('현관이 열렸다. 뛰어!'); bolt(1); buzz([80, 60, 200]); }
  if (W.dc[i] !== prev.dc[i]) { FX.scare = 1.55; me.hide = -1; me.focus = 0; Snd.play('scream', { g: 1.25, wet: .15 }); Snd.play('sting', { g: .8 }); buzz([300, 50, 300]); }
  if (!solo && W.dc[o] !== prev.dc[o]) { Snd.play('scream', { pos: [ot.x, 1.5, ot.z], g: 1.3, wet: .9 }); toast('친구가 쓰러졌다! 가서 일으켜야 한다', 4); }
  if (!W.dn[i] && prev.dn[i]) { FX.inv = 5; FX.fade = Math.max(FX.fade, .7); me.san = Math.max(me.san, 45); Snd.play('gasp', { g: .8 }); toast(solo ? `정신을 차렸다. 남은 기회 ${3 - W.dc[0]}번` : '친구가 일으켜 줬다'); }
  if (!solo && !W.dn[o] && prev.dn[o]) toast('친구를 일으켰다');
  if (W.g[3] === 4 && prev.g[3] !== 4) { Snd.play('banish', { pos: [prev.g[0], 1.4, prev.g[1]], g: 1.6 }); toast('귀신이 물러났다'); } if (W.g[3] === 3 && prev.g[3] !== 3 && FX.gd < 11) { Snd.play('sting', { g: .7 }); buzz(120); FX.flickT = .8; }
  if (W.ph !== prev.ph && W.ph !== 'play') ending();
  prev = JSON.parse(JSON.stringify(W)); if (W.burn && house.exitK < 1) house.exitK = Math.min(1, house.exitK + dt * .35);
}
function interact(dt, down) {
  const i = idx(), fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw); let c = null, cd = 9; const ok = !down && FX.scare <= 0 && W.ph === 'play';
  const cand = (key, x, z, r, label, hold, face = .35) => { const dx = x - me.x, dz = z - me.z, d = hyp(dx, dz); if (d < r && d < cd && (d < .7 || (dx * fx + dz * fz) / d > face)) { cd = d; c = { key, label, hold }; } };
  if (ok) {
    if (me.hide >= 0) c = { key: 'out', label: '나오기' }; else {
      spots.papers.forEach((s, k) => { if (!(W.mask >> k & 1) && papers[k].userData.rev > .93) cand('p' + k, s.x, s.z, 2, '부적 줍기', 0, .15); }); spots.batteries.forEach((s, k) => { if (!(W.bat >> k & 1)) cand('b' + k, s.x, s.z, 1.7, '건전지 줍기'); });
      if (!solo && W.dn[1 - i]) { cd = 9; cand('rv', ot.x, ot.z, 1.8, '일으키기', REVIVE, -1); } if (W.mask === 31 && !W.burn) cand('burn', BRAZIER.x, BRAZIER.z, 1.9, '부적 태우기', BURN);
      if (!c) HIDES.forEach((h, k) => { if (solo || ot.hide !== k) cand('h' + k, h.x, h.z, 1.45, '장롱에 숨기'); });
    }
  }
  const el = $('act'), pressed = input.act || input.keys.e; if (!c) { el.hidden = true; FX.hold = 0; FX.actK = ''; return; } if (FX.actK !== c.key) { FX.hold = 0; FX.actK = c.key; el.lastElementChild.textContent = c.label + (c.hold ? ' (꾹)' : ''); } el.hidden = false; el.dataset.key = c.key;
  if (c.hold) { FX.hold = pressed ? FX.hold + dt : 0; el.firstElementChild.style.transform = `scaleX(${Math.min(1, FX.hold / c.hold)})`; if (FX.hold < c.hold) return; } else { el.firstElementChild.style.transform = 'scaleX(0)'; if (!pressed || FX.used) { if (!pressed) FX.used = 0; return; } FX.used = 1; } FX.hold = 0;
  const k = +c.key.slice(1);
  if (c.key === 'out') { const h = HIDES[me.hide]; me.x = h.x + Math.sin(h.r * PI / 2) * .85; me.z = h.z + Math.cos(h.r * PI / 2) * .85; me.hide = -1; Snd.play('door', { g: .4, rate: 1.7 }); } else if (c.key === 'rv') { if (host) revive(1); else claim.rv = W.dc[0]; } else if (c.key === 'burn') { if (host) doBurn(); else claim.f = 1; }
  else if (c.key[0] === 'p') { W.mask |= 1 << k; claim.m |= 1 << k; } else if (c.key[0] === 'b') { W.bat |= 1 << k; claim.b |= 1 << k; } else if (c.key[0] === 'h') { const h = HIDES[k]; me.hide = k; me.x = h.x; me.z = h.z; me.yaw = h.r * PI / 2 + PI; me.pitch = 0; Snd.play('door', { g: .4, rate: 1.7 }); }
}
function bolt(k = rnd(.5, 1)) { FX.flashQ = [[0, k], [.07, .1], [.13, k * .8], [.2, .15], [.3, k * .5]].map(([t, v]) => [T + t, v]); Snd.play('thunder', { g: .5 + k * .7, delay: k > .9 ? .3 : rnd(.8, 2.4), wet: .5 }); if (mode === 'play' && k <= 1 && Math.random() < .3 && FX.gd > 9) apparition(); }
function apparition() { for (let q = 0; q < 12; q++) { const a = me.yaw + rnd(-.5, .5), d = rnd(4, 8), x = me.x - Math.sin(a) * d, z = me.z - Math.cos(a) * d, c = collide({ x, z }, .3); if (x > 0 && x < 23 && z > -3 && z < 30 && hyp(c.x - x, c.z - z) < .05 && sight(me.x, me.z, x, z, doorOpen)) { phantom.position.set(x, 0, z); phantom.rotation.y = Math.atan2(me.x - x, me.z - z); FX.ph = .42; return; } } }

// ================= 그리기 직전 연출
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), dirLag = new THREE.Vector3(0, 0, -1);
function aim(l, pos, dir, on, focus, bat, k) { l.position.copy(pos); l.target.position.copy(pos).add(dir); l.target.updateMatrixWorld(); const weak = bat <= 0 ? .1 : bat < 15 ? .55 : 1; l.intensity = on ? (focus ? 210 : 112) * weak * k : 0; const an = focus ? .27 : .47; if (l.angle !== an) l.angle += (an - l.angle) * .25; l.color.setHex(focus ? 0xf4f6ff : 0xffe2b4); }
function dress(dt) {
  const i = idx(), play_ = mode === 'play', down = play_ && W.dn[i] > 0 && FX.scare <= 0; hemi.intensity = .55; eye.intensity = play_ && me.hide >= 0 ? 3 : .6;
  if (T > FX.nextBolt) { bolt(); FX.nextBolt = T + rnd(16, 40); } let fl = 0; for (const [t, v] of FX.flashQ) if (T >= t) fl = v; if (FX.flashQ.length && T > FX.flashQ[4][0] + .12) { FX.flashQ = []; fl = 0; } FX.flash += (fl - FX.flash) * ease(dt, 40); shared.uFlash.value = FX.flash; hemi.intensity += FX.flash * 2.6; house.poolMat.color.setRGB(.13 + FX.flash * 2.6, .18 + FX.flash * 3, .22 + FX.flash * 3.6);
  // 카메라
  if (play_) {
    const run = me.sp > 2.3, amp = Math.min(1, me.sp / 1.8), st = FX.kt += me.sp * dt * 3.7; FX.roll += ((down ? 1.25 : 0) - FX.roll) * ease(dt, 5); FX.camY += ((down ? .28 : me.hide >= 0 ? 1.5 : 1.58) - FX.camY) * ease(dt, 6); const sh = FX.shake;
    cam.position.set(me.x + Math.cos(st) * .018 * amp + rnd(-1, 1) * sh * .03, FX.camY + Math.sin(st * 2) * (run ? .04 : .022) * amp + Math.sin(T * 1.6) * .006, me.z); cam.rotation.set(me.pitch + rnd(-1, 1) * sh * .03, me.yaw, FX.roll + Math.cos(st) * .006 * amp + Math.sin(T * .7) * .02 * FX.fear);
    if (me.hide >= 0) { const h = HIDES[me.hide]; cam.position.x += Math.sin(h.r * PI / 2) * .34; cam.position.z += Math.cos(h.r * PI / 2) * .34; }
  } else { const s = T * .05; cam.position.set(11.5 + Math.sin(s * 3) * .12, 1.5 + Math.sin(T * .9) * .02, 24.4 - (1 - Math.exp(-T * .04)) * 3); cam.rotation.set(.03 + Math.sin(T * .31) * .015, Math.sin(T * .23) * .07, Math.sin(T * .17) * .012); }
  cam.updateMatrixWorld(); eye.position.copy(cam.position);
  // 귀신
  const g = W.g, vis = play_ && g[3] >= 1 && g[3] <= 3 && W.ph === 'play', gu = ghost.userData; if (FX.scare > 0) { // 덮치는 순간
    FX.scare -= dt; const k = 1 - FX.scare / 1.55; v1.set(0, 0, -1).applyQuaternion(cam.quaternion); const d = .9 - Math.min(1, k * 5) * .48; ghost.visible = true; gu.fade.value = 0; ghost.position.set(cam.position.x + v1.x * d, cam.position.y - 1.6 + rnd(-.012, .012), cam.position.z + v1.z * d); ghost.rotation.y = Math.atan2(-v1.x, -v1.z) + rnd(-.03, .03); gu.pose(T, dt, true, 1.4); gu.body.rotation.x = 0; gu.body.position.y = 0; gu.head.rotation.set(-.06, -.3, Math.sin(T * 31) * .13); faceL.position.copy(cam.position).addScaledVector(v1, .12); faceL.position.y -= .16; faceL.intensity = .22 + rnd(0, .14); FX.shake = 1; FX.hurt = .25; me.pitch *= .8; if (FX.scare <= 0) { FX.fade = 1; ghost.visible = false; FX.shake = 0; }
  } else {
    faceL.intensity = 0; FX.shake = Math.max(0, FX.shake - dt * 3); gu.fade.value = clamp(gu.fade.value + (vis ? -dt * 1.4 : dt * 1.8), 0, 1); ghost.visible = play_ && gu.fade.value < .98; if (vis) { const s = hyp(ghost.position.x - g[0], ghost.position.z - g[1]) > 3 ? 1 : ease(dt, 12); if (s === 1) gu.fade.value = 1; ghost.position.x += (g[0] - ghost.position.x) * s; ghost.position.z += (g[1] - ghost.position.z) * s; ghost.rotation.y += wrap(g[2] - ghost.rotation.y) * ease(dt, 9); } ghost.position.y = 0; gu.pose(T, dt, g[3] === 3, A && host && A.stun > .1 ? 1.5 : 0);
  }
  if (!play_) { ghost.visible = FX.flash > .12; gu.fade.value = 0; ghost.position.set(11.5, 0, 12.5); ghost.rotation.y = 0; gu.pose(T, dt, false, 0); }
  FX.ph -= dt; phantom.visible = FX.ph > 0; if (phantom.visible) { phantom.userData.fade.value = .1; phantom.userData.pose(T, dt, false, 1); }
  // 손전등 깜빡임: 귀신이 가까우면
  FX.flickT -= dt; if (play_ && FX.gd < 6 && Math.random() < dt * (7 - FX.gd) * .35) { FX.flickT = rnd(.1, .5); if (hasTorch(i) && me.light) Snd.play('buzz', { g: .4 }); } FX.flick = FX.flickT > 0 ? (Math.random() < .5 ? .12 : .8) : 1;
  const fwd = v1.set(0, 0, -1).applyQuaternion(cam.quaternion); dirLag.lerp(fwd, ease(dt, 14)).normalize(); const mine = play_ && hasTorch(i) && me.light && me.hide < 0 && FX.scare <= 0; v2.set(.13, -.17, -.2).applyMatrix4(cam.matrixWorld);
  { let d = 7; if (play_) { const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw); for (let q = .4; q < 7; q += .4) if (!sight(me.x, me.z, me.x + fx * q, me.z + fz * q, doorOpen)) { d = q; break; } for (const o of [ghost, buddy]) if (o.visible) { const dx = o.position.x - me.x, dz = o.position.z - me.z, l = hyp(dx, dz); if (l < d && (dx * fx + dz * fz) / l > .85) d = l; } } FX.adapt += (clamp(d / 4, .24, 1) - FX.adapt) * ease(dt, 5); }
  if (play_) aim(mySpot, v2, dirLag, mine && !down, me.focus, me.bat, FX.flick * FX.adapt); else { v2.set(11.9, 1.3, cam.position.z + .4); aim(mySpot, v2, v3.set(-.07 + Math.sin(T * .37) * .09, -.03 + Math.sin(T * .5) * .02, -1).normalize(), true, 0, 100, Math.sin(T * 7) * Math.sin(T * 2.3) > .93 ? .25 : 1); }
  lensMat[0].color.setScalar(mySpot.intensity > 0 ? 5 * FX.flick : .05); const du = dust.material.uniforms; du.ad.value.copy(mySpot.target.position).sub(mySpot.position).normalize(); du.ai.value = Math.min(1.6, mySpot.intensity / 112); du.px.value = R3.domElement.height;
  // 동료
  const pal = play_ && !solo && ot.on; buddy.visible = pal && ot.hide < 0; const bu = buddy.userData; if (pal) {
    const od = W.dn[1 - i] > 0, tr = hasTorch(1 - i); buddy.position.set(ot.x, 0, ot.z); buddy.rotation.y = ot.yaw + PI; bu.pose(dt, ot.sp, od, ot.pitch); bu.see(od ? 1 : clamp((hyp(ot.x - me.x, ot.z - me.z) - .8) / .6, 0, 1)); bu.torch.visible = tr; bu.det.visible = !tr; const on = tr && ot.light && ot.hide < 0 && !od; buddy.updateMatrixWorld(true); v2.set(0, -.33, .5).applyMatrix4(bu.torch.parent.matrixWorld);
    v3.set(-Math.sin(ot.yaw) * Math.cos(ot.pitch), Math.sin(ot.pitch), -Math.cos(ot.yaw) * Math.cos(ot.pitch)); v2.x = ot.x - Math.sin(ot.yaw) * .5 + Math.cos(ot.yaw) * .2; v2.z = ot.z - Math.cos(ot.yaw) * .5 - Math.sin(ot.yaw) * .2; v2.y = 1.1; aim(otSpot, v2, v3, on, ot.focus, ot.bat, FX.flick); bu.beam.visible = on; bu.beam.material.uniforms.uI.value = ot.focus ? 2 : 1; lensMat[1].color.setScalar(on ? 7 : .05); du.bd.value.copy(v3); du.bi.value = Math.min(1.6, otSpot.intensity / 112); glow[1].intensity = tr || od ? 0 : .55; glow[1].position.set(ot.x - Math.sin(ot.yaw) * .4, 1.2, ot.z - Math.cos(ot.yaw) * .4);
    FX.otStep += ot.sp * dt; if (FX.otStep > (ot.sp > 2.4 ? 1.25 : .82)) { FX.otStep = 0; step(ot, ot.sp > 2.4 ? .9 : .45, true); }
  } else { otSpot.intensity = 0; du.bi.value = 0; glow[1].intensity = 0; }
  // 손에 든 것
  const hv = play_ && !down && FX.scare <= 0 && me.hide < 0, bob = Math.min(1, me.sp / 1.8), tall = cam.aspect < 1 ? 1 : 1.45; hands.t.visible = hv && hasTorch(i); hands.d.visible = hv && hasDet(i); const lagX = clamp((dirLag.x * fwd.z - dirLag.z * fwd.x) * .25, -.05, .05);
  hands.t.position.set(.095 * tall + Math.cos(FX.kt) * .006 * bob - lagX, -.17 + Math.sin(FX.kt * 2) * .006 * bob, -.33 + (me.focus ? .03 : 0)); hands.t.rotation.set(.1, .1, 0);
  const both = solo; hands.d.position.set((both ? -.07 : -.015) * tall + Math.cos(FX.kt + .5) * .006 * bob - lagX, (both ? -.17 : -.135) + Math.sin(FX.kt * 2 + .5) * .007 * bob, both ? -.5 : -.4); hands.d.rotation.set(-.32, both ? .2 : .04, both ? .06 : -.03);
  handKey.intensity = mine ? 2 * FX.flick : .25 + FX.flash; handHemi.intensity = .55 + FX.flash * 2 + hemi.intensity * .3; handGlow.intensity = hv && hasDet(i) ? .035 : 0; glow[0].intensity = hv && hasDet(i) ? (both ? .15 : .75) : 0; v2.set(-.02, -.02, -.5).applyMatrix4(cam.matrixWorld); glow[0].position.copy(v2);
  // 촛불: 귀신이 다가오면 사그라듦
  const gk = play_ ? clamp((FX.gd - 1.5) / 5, .12, 1) : 1; flameMesh.material.uniforms.uK.value += (gk - flameMesh.material.uniforms.uK.value) * ease(dt, 3); const near = house.lights.map((l) => [(l.p.x - cam.position.x + fwd.x * -1.5) ** 2 + (l.p.z - cam.position.z + fwd.z * -1.5) ** 2, l]).sort((a, b) => a[0] - b[0]);
  pool.forEach((p, k) => { const [d2, l] = near[k], f = .82 + .18 * Math.sin(T * 9.7 + l.k) * Math.sin(T * 6.1 + l.k * 3), fade = clamp((13 - Math.sqrt(d2)) / 4, 0, 1); p.position.copy(l.p); p.color.setHex(l.c); p.intensity = l.i * .62 * f * fade * flameMesh.material.uniforms.uK.value + (l.brazier && FX.fire > 0 ? FX.fire * 14 : 0); });
  if (FX.fire > 0) FX.fire = Math.max(W.burn ? .25 : 0, FX.fire - dt * .16); fireFx.visible = FX.fire > .02; fireFx.material.uniforms.k.value = Math.min(1, FX.fire * 1.5);
  // 부적: 빛을 받아야 드러남
  if (play_) papers.forEach((p, k) => { const u = p.userData, s = spots.papers[k]; if (!p.visible) return; let lit = 0; for (const [l, w] of [[mySpot, me], [otSpot, ot]]) if (l.intensity > 1) { v2.copy(p.position); v2.x -= w.x; v2.y -= 1.5; v2.z -= w.z; const d = v2.length(); v2.divideScalar(d); v3.set(-Math.sin(w.yaw) * Math.cos(w.pitch), Math.sin(w.pitch), -Math.cos(w.yaw) * Math.cos(w.pitch)); if (d < 7 && v2.dot(v3) > .88 && sight(w.x, w.z, s.x + Math.sin(s.r * PI / 2) * (s.flat ? 0 : .15), s.z + Math.cos(s.r * PI / 2) * (s.flat ? 0 : .15), doorOpen)) lit = 1; } if (lit && u.rev < .05) Snd.play('whisper', { pos: [s.x, s.y, s.z], g: .5 }); u.rev = clamp(u.rev + (lit ? dt * .8 : -dt * .3), 0, 1); u.m.opacity = u.rev; u.m.emissiveIntensity = u.rev * (.35 + .2 * Math.sin(T * 4)); });
  house.movers.rocker.rotation.x = Math.sin(T * 1.7) * .1 * (.35 + .65 * Math.max(0, Math.sin(T * .13))); house.movers.horse.rotation.x = Math.sin(T * 2.1) * .13 * Math.max(0, Math.sin(T * .19 + 2)); const e = house.exitK || 0, ek = e * e * (3 - 2 * e); house.exit[0].rotation.y = ek * 1.5; house.exit[1].rotation.y = -ek * 1.5; house.chain.visible = e < .05; dawnL.intensity = ek * 9; house.dawn.visible = e > .01;
  if (hands.d.visible && (FX.detT -= dt) <= 0) { FX.detT = .08; drawDet(); }
  // 화면 효과
  const u = post.u, fear = !play_ ? .12 : clamp((1 - me.san / 100) * .75 + (FX.gd < 5 ? (5 - FX.gd) * .12 : 0) + (down ? .4 : 0), 0, 1); FX.fear += (fear - FX.fear) * ease(dt, 2); FX.hurt += ((down ? .35 : 0) - FX.hurt) * ease(dt, 3); FX.fade = Math.max(0, FX.fade - dt * .7); FX.white += ((play_ && W.ph === 'win' ? 1 : 0) - FX.white) * ease(dt, 1.4); FX.slats += ((play_ && me.hide >= 0 ? 1 : 0) - FX.slats) * ease(dt, 9);
  u.uT.value = T % 100; u.exp.value = (1.75 + FX.slats * 1.6) * cfg.bright; u.fear.value = FX.fear; u.hurt.value = FX.hurt; u.fade.value = FX.fade; u.white.value = FX.white; u.slats.value = FX.slats; sounds(dt, down); hud();
}
function drawDet() { // 탐지기 화면
  const g = det.g, C = 128, S = 11.5, gst = W.g[3]; g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(3,14,7,.55)'; g.fillRect(0, 0, 256, 256); const cs = Math.cos(me.yaw), sn = Math.sin(me.yaw), to = (x, z) => { const dx = x - me.x, dz = z - me.z; return [(dx * cs - dz * sn) * S, (dx * sn + dz * cs) * S]; };
  g.save(); g.translate(C, C + 22); g.strokeStyle = '#1f6a38'; g.lineWidth = 1; for (const r of [35, 70, 105]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  g.strokeStyle = '#1f7a42'; g.lineWidth = 1.5; for (const b of BOXES) { if (b[4] || Math.abs(b[0] - me.x) > 9 || Math.abs(b[1] - me.z) > 9) continue; g.beginPath(); g.moveTo(...to(b[0], b[1])); g.lineTo(...to(b[2], b[1])); g.lineTo(...to(b[2], b[3])); g.lineTo(...to(b[0], b[3])); g.closePath(); g.stroke(); } g.fillStyle = '#37c7c0'; for (const h of HIDES) if (hyp(h.x - me.x, h.z - me.z) < 9) { const [x, y] = to(h.x, h.z); g.fillRect(x - 5, y - 5, 10, 10); }
  g.strokeStyle = '#3fae62'; g.lineWidth = 2; g.beginPath(); for (const b of BOXES) { if (!b[4] || Math.abs((b[0] + b[2]) / 2 - me.x) > 14 || Math.abs((b[1] + b[3]) / 2 - me.z) > 14) continue; const h = b[2] - b[0] > b[3] - b[1], p = to(h ? b[0] : (b[0] + b[2]) / 2, h ? (b[1] + b[3]) / 2 : b[1]), q = to(h ? b[2] : (b[0] + b[2]) / 2, h ? (b[1] + b[3]) / 2 : b[3]); g.moveTo(...p); g.lineTo(...q); } g.stroke();
  const sw_ = T * 2.6; g.strokeStyle = 'rgba(120,255,160,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(sw_) * 150, Math.sin(sw_) * 150); g.stroke();
  let nd = 99, np = null; spots.papers.forEach((s, k) => { if (W.mask >> k & 1) return; const d = hyp(s.x - me.x, s.z - me.z); if (d < nd) { nd = d; np = s; } if (d < 8) { const o = s.flat ? 0 : .45, [x, y] = to(s.x + Math.sin(s.r * PI / 2) * o, s.z + Math.cos(s.r * PI / 2) * o); g.fillStyle = Math.sin(T * 6) > -.3 ? '#ffd865' : '#7a6420'; g.fillRect(x - 5, y - 8, 10, 16); } }); if (W.mask === 31 && !W.burn) { np = BRAZIER; nd = hyp(np.x - me.x, np.z - me.z); } if (W.burn) { np = { x: EXIT.x, z: 29.3 }; nd = hyp(np.x - me.x, np.z - me.z); }
  if (np && nd > 8) { const [x, y] = to(np.x, np.z), a = Math.atan2(y, x); g.save(); g.rotate(a); g.fillStyle = '#ffd865'; g.beginPath(); g.moveTo(104, 0); g.lineTo(74, -9); g.lineTo(81, 0); g.lineTo(74, 9); g.fill(); g.restore(); } else if (np && W.mask === 31) { const [x, y] = to(np.x, np.z); g.strokeStyle = '#ffd865'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 8 + Math.sin(T * 6) * 2, 0, 7); g.stroke(); }
  if (!solo && ot.on) { const [x, y] = to(ot.x, ot.z); g.fillStyle = '#7fd8ff'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.strokeStyle = '#7fd8ff'; g.lineWidth = 2; const q = me.yaw - ot.yaw; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(q) * 14, y - Math.cos(q) * 14); g.stroke(); } if (roleOf(idx()) === 'det' && me.bait <= 0) { const [x, y] = to(...landing()); g.strokeStyle = '#d9d6cc'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 4, 0, 7); g.stroke(); }
  FX.blipT = (FX.blipT || 0) - .08; if (FX.blipT <= 0) { FX.blipT = 1; FX.blipD = FX.gd; FX.blip = gst >= 1 && gst <= 3 && FX.gd < 13 ? [W.g[0] + rnd(-.4, .4), W.g[1] + rnd(-.4, .4)] : null; } if (gst < 1 || gst > 3) FX.blip = null; if (FX.blip) { let [x, y] = to(...FX.blip); const k = clamp(FX.blipT, 0, 1), l = hyp(x, y); if (l > 86) { x *= 86 / l; y *= 86 / l; } g.fillStyle = `rgba(255,50,30,${.25 + k * .75})`; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.strokeStyle = `rgba(255,60,40,${k})`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9 + (1 - k) * 26, 0, 7); g.stroke(); }
  g.fillStyle = '#c8ffd4'; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(-6, 7); g.fill(); g.restore();
  g.fillStyle = 'rgba(2,12,6,.8)'; g.fillRect(0, 0, 256, 32); g.font = '700 21px sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#ffd865'; g.fillText(np ? `${W.burn ? '현관' : W.mask === 31 ? '화로' : '부적'} ${nd.toFixed(0)}m${np.flat === undefined && !np.room ? '' : np.flat ? (np.y < .1 ? ' 바닥' : ' 위') : ' 벽'}` : '', 10, 17); g.textAlign = 'right'; const gn = !!FX.blip; g.fillStyle = gn ? '#ff5a40' : '#4fae70'; g.fillText(gn ? `귀신 ${FX.blipD.toFixed(0)}m` : '이상 없음', 246, 17); g.textAlign = 'left';
  if (FX.gd < 7) for (let i = 0; i < (7 - FX.gd) * 9; i++) { g.fillStyle = `rgba(190,255,200,${Math.random() * .6})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 34, 1.5); } g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 256, 1.5); det.tex.needsUpdate = true;
}
function sounds(dt, down) {
  Snd.listen(cam.position.x, cam.position.y, cam.position.z, play() ? me.yaw : 0); const r = roomAt(cam.position.x, cam.position.z), win = r.id === 'hall' || r.id === 'altar' ? .1 : .2, on = play() && W.ph === 'play';
  Snd.loop('L_rain', { g: win + (house.exitK || 0) * .15 }); Snd.loop('L_drone', { g: on ? .3 + FX.fear * .25 : .3 }); Snd.loop('L_tick', { g: .9, pos: [15.6, 1.7, 28] }); Snd.loop('L_music', { g: on && W.t > 25 ? .16 + .1 * Math.sin(T * .1) : 0, pos: [22, .8, 1], wet: .6 }); Snd.loop('L_fire', { g: .5, pos: [18.3, .4, 21.4] });
  const st = W.g[3], act = on && st >= 1 && st <= 3, gp = [ghost.position.x, 1.5, ghost.position.z]; Snd.loop('L_cry', { g: act && st !== 3 ? 1.1 : 0, pos: gp, wet: .8 }); Snd.loop('L_drag', { g: act ? .8 : 0, pos: gp, rate: st === 3 ? 1.9 : 1 }); FX.ch = (FX.ch || 0) + ((act && st === 3 && FX.gd < 12 ? 1 : 0) - (FX.ch || 0)) * ease(dt, 2); Snd.loop('L_chase', { g: FX.ch < .02 ? 0 : FX.ch * .42 }); Snd.muffle(on && (me.hide >= 0 || down)); if (!on) return;
  const dread = Math.max(FX.gd < 9 ? 1 - FX.gd / 9 : 0, me.san < 40 ? .35 : 0); FX.heart -= dt; if (dread > .05 && FX.heart <= 0) { FX.heart = 1.05 - dread * .55; Snd.play('heart', { g: .35 + dread * .7, wet: 0 }); if (dread > .5) buzz(25); }
  if (hasDet(idx()) && !down && me.hide < 0) { FX.beep -= dt; if (FX.gd < 13 && FX.beep <= 0) { FX.beep = clamp(FX.gd / 7, .1, 1.6); Snd.play('beep', { g: .09, wet: .1, rate: st === 3 ? 1.35 : 1 }); if (FX.gd < 6 && Math.random() < .3) Snd.play('stat', { g: .25, wet: 0 }); } }
  if (T > FX.nextOdd) { FX.nextOdd = T + rnd(12, 30) * (.5 + me.san / 200); const a = rnd(0, 6.3), d = rnd(3, 8), pos = [me.x + Math.sin(a) * d, rnd(.2, 2.6), me.z + Math.cos(a) * d], bh = [me.x + Math.sin(me.yaw) * 1.4, 1.5, me.z + Math.cos(me.yaw) * 1.4], c = Math.random(); if (me.san < 55 && c < .5) Snd.play('whisper', { pos: bh, g: 1 }); else if (c < .25) Snd.play('knock', { pos, g: 1.1, wet: .7 }); else if (c < .5) Snd.play('creakstep', { pos: [pos[0], 3.2, pos[2]], g: .9 }); else if (c < .65) Snd.play('giggle', { pos: [20, 1, 3], g: 1.5, wet: 1.4 }); else if (c < .8) { Snd.play('thud', { pos, g: 1.1, wet: .9 }); } else { Snd.play('wood', { pos: bh, g: .7 }); Snd.play('wood', { pos: bh, g: .6, delay: .6 }); } }
}
const play = () => mode === 'play', buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

// ================= 글자·버튼
let last = {}; const put = (id, k, v) => { if (last[id + k] !== v) { last[id + k] = v; k === 'text' ? ($(id).textContent = v) : ($(id)[k] = v); } };
function toast(t, s = 2.6) { $('toast').textContent = t; $('toast').style.opacity = 1; FX.toastT = T + s; }
function hud() {
  if (!play()) return; const i = idx(), n = count(W.mask), dn = W.dn[i] > 0; if (FX.toastT && T > FX.toastT) { FX.toastT = 0; $('toast').style.opacity = 0; }
  put('gt', 'text', W.burn ? '현관으로 도망치기' : n === N ? '신당 화로에서 부적 태우기' : '부적 다섯 장 찾기'); if (last.n !== n) { last.n = n;[...$('slips').children].forEach((e, k) => (e.className = k < n ? 'on' : '')); }
  const r = roomAt(me.x, me.z).name; if (r !== FX.room) { FX.room = r; $('room').textContent = r; $('room').style.opacity = 1; clearTimeout(FX.rt); FX.rt = setTimeout(() => ($('room').style.opacity = 0), 1700); }
  const s = Math.round(me.san); if (last.s !== s) { last.s = s; $('san').className = s < 35 ? 'low' : ''; $('san').querySelector('b').style.width = s + '%'; } const b = Math.round(me.bat); if (last.b !== b) { last.b = b; $('batt').firstElementChild.style.strokeDashoffset = 213.6 * (1 - b / 100); $('batt').firstElementChild.setAttribute('stroke', b < 20 ? '#d2392c' : '#d9b65a'); }
  { const f = me.focus && W.ph === 'play'; $('ret').toggleAttribute('hidden', !f); if (f) { $('ret').lastElementChild.style.strokeDashoffset = 100 * (1 - W.k); $('ret').classList.toggle('hit', W.k > .02); if (W.k > .02 && T > (FX.bz || 0)) { FX.bz = T + .12; buzz(20); } } const c = W.g[3] === 3 && FX.gd < 11 && !dn && FX.scare <= 0 && me.hide < 0; const q0 = Math.abs(wrap(Math.atan2(-(W.g[0] - me.x), -(W.g[1] - me.z)) - me.yaw)); $('dir').style.opacity = c ? clamp(1.25 - FX.gd / 11, .3, 1) * (q0 < .4 ? .25 : 1) : 0; if (c) { const q = wrap(Math.atan2(-(W.g[0] - me.x), -(W.g[1] - me.z)) - me.yaw); $('dir').style.transform = `rotate(${-q}rad)`; } }
  $('skill').classList.toggle('on', !!me.focus); $('skill').classList.toggle('cool', roleOf(i) === 'det' && me.bait > 0); if (roleOf(i) === 'det') put('skill', 'title', ''), ($('skill').lastElementChild.textContent = me.bait > 0 ? `${Math.ceil(me.bait)}초` : '방울 던지기'); $('lamp').classList.toggle('on', !!me.light);
  let w = ''; if (W.ph === 'play') { if (!solo && !(net && net.alive)) w = '친구와 연결이 끊겼어요. 기다리는 중…'; else if (dn && FX.scare <= 0) w = solo ? '의식을 잃었다…' : `쓰러졌다. 친구가 일으켜야 한다 (${Math.max(0, BLEED - (W.t - W.dn[i]) | 0)}초)`; else if (W.burn && me.z > 28.7 && !solo) w = W.dn[1 - i] ? '친구를 두고 갈 수 없다' : '친구를 기다리는 중'; } put('wait', 'text', w); put('wait', 'hidden', !w);
}
function setRoleUi() { const t = hasTorch(idx()); $('lamp').hidden = !t; $('act').classList.toggle('up', hasDet(idx())); const s = $('skill'); s.firstElementChild.innerHTML = t ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>' : '<path d="M6 17c2-2 1-9 6-11 5 2 4 9 6 11zM10 20a2 2 0 0 0 4 0M12 6V3"/>'; s.lastElementChild.textContent = t ? '꾹 눌러 쫓기' : '방울 던지기'; last = {}; }
function card() {
  const r = roleOf(idx()), c = $('card'); c.querySelector('h2').textContent = r === 'torch' ? '당신은 손전등' : r === 'det' ? '당신은 탐지기' : '혼자 들어왔다'; const L = { torch: ['친구가 알려주는 곳을 비춰라. 부적은 1초 넘게 비춰야 봉인이 풀린다.', '귀신이 오면 <b>꾹 눌러 쫓기</b>. 가운데 원이 다 찰 때까지 귀신을 비춰라. 쓸수록 귀신이 더 오래 버틴다.', '친구와 떨어지면 정신력이 떨어진다.'], det: ['노란 표시는 부적, 붉은 점은 귀신. 친구 화면에는 안 보이니 말로 알려줘라. 부적이 모일수록 귀신은 당신을 노린다.', '<b>방울</b>을 던지면 귀신이 그쪽으로 간다. 약도의 하얀 원이 떨어질 자리, 하늘색 네모는 숨을 장롱.', '어두우니 친구 손전등을 따라다녀라.'], both: ['손전등과 탐지기를 둘 다 들었다. 노란 표시가 부적, 붉은 점이 귀신.', '부적은 빛을 비춰야 보인다. 귀신은 <b>꾹 눌러 쫓기</b>로 쫓아라.', '세 번 잡히면 끝.'] }[r]; L.push('달리면 귀신이 듣는다. 급하면 장롱에 숨어라.'); c.querySelector('ul').innerHTML = L.map((t) => `<li>${t}</li>`).join(''); c.hidden = false;
}
function show(id) { for (const s of ['title', 'lobby', 'end', 'set']) $(s).hidden = s !== id; if (id === 'title' || id === 'lobby') $('hud').hidden = true; }
function ending() {
  const win = W.ph === 'win', e = $('end'), m = W.t / 60 | 0, s = W.t % 60 | 0; Snd.quiet(); if (win) Snd.play('dawn', { g: .8 }); else Snd.play('bell', { g: .9, rate: .6 }); e.className = 'scr end ' + (win ? 'win' : 'lose'); e.querySelector('h2').textContent = win ? '비가 그쳤다' : '저택이 문을 닫았다'; const c = W.dc[0] + W.dc[1]; e.querySelector('p').textContent = win ? `${m}분 ${s}초 만에 ${solo ? '' : '둘이 함께 '}빠져나왔다.${c ? ` 귀신에게 ${c}번 잡혔다.` : ' 한 번도 잡히지 않았다.'}` : `부적 ${count(W.mask)}장을 모으고 ${m}분 ${s}초를 버텼다.`; $('ag').hidden = !host; if (!host) e.querySelector('p').textContent += ' 방장이 다시 시작하면 바로 이어져요.'; setTimeout(() => { if (W.ph !== 'play' && mode === 'play') { show('end'); $('hud').hidden = true; } }, win ? 1600 : 1800);
}
function lobbyUi() {
  if (mode !== 'lobby') return; const on = net && net.alive, i = idx(); put('lh', 'text', on ? '친구가 들어왔다' : host ? '친구를 기다리는 중' : lobbyMsg || '방을 찾는 중'); put('go', 'disabled', !host || !on); put('go', 'text', host ? '시작하기' : '방장이 시작하면 들어가요'); put('sw', 'disabled', !on);
  ['torch', 'det'].forEach((r, k) => { const w = W.roles.indexOf(r), el = $('r' + k); el.classList.toggle('me', w === i); el.lastElementChild.textContent = w === i ? '나' : on ? (ot.mic ? '친구 (마이크 켜짐)' : '친구') : ''; }); if (!host && on && W.ph !== 'lobby' && mode === 'lobby' && W.run && W.ph === 'play' && !claim) begin(W);
}
// 음성 대화
const MIC = { on: false, track: null, el: new Audio(), ok: !!(navigator.mediaDevices && window.RTCPeerConnection) && !(window.claude && !/github\.io$/.test(location.hostname)) }; MIC.el.autoplay = true; MIC.el.playsInline = true;
function micUi() { for (const id of ['mic', 'lmic']) { $(id).hidden = !MIC.ok || solo; $(id).classList.toggle('on', MIC.on); $(id).setAttribute('aria-pressed', MIC.on); } $('lmic').textContent = MIC.on ? '마이크 켜짐. 속삭여도 잘 들려요' : '마이크 켜고 말하기'; $('mic').querySelector('span').textContent = MIC.on ? '말하는 중' : '마이크'; }
async function micToggle() {
  if (!MIC.track) { try { Snd.talkMode(true); MIC.track = (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true } })).getAudioTracks()[0]; } catch (e) { Snd.talkMode(false); const t = '마이크를 쓸 수 없어요. 브라우저 설정에서 허용해 주세요'; mode === 'play' ? toast(t, 4) : ($('lmic').textContent = t); return; } }
  MIC.on = !MIC.on; MIC.track.enabled = MIC.on; if (net) net.setMic(MIC.track); MIC.el.play().catch(() => {}); micUi(); if (MIC.on && mode === 'play' && !(net && net.voice)) toast('폰끼리 직접 연결이 안 돼서 음성이 안 가요. 전화로 말해 주세요', 5);
}
function micOff() { if (MIC.track) { MIC.track.stop(); MIC.track = null; Snd.talkMode(false); } MIC.on = false; MIC.el.srcObject = null; try { Snd.friend(null); } catch (e) {} }
let lobbyMsg = '';
function openRoom(isHost, c) { host = isHost; solo = false; code = c; W = fresh(); claim = null; ot.on = false; lobbyMsg = ''; sw = 0; swSeen = 0; mode = 'lobby'; last = {}; $('code').textContent = c; show('lobby'); if (net) net.close(); micUi(); net = connect({ code: c, host, onMsg, onVoice: (s) => { MIC.el.srcObject = s; let ok = false; try { ok = Snd.friend(s); } catch (e) { console.warn(e); } MIC.el.muted = ok; MIC.el.play().catch(() => {}); }, onState: (s) => { lobbyMsg = s === 'full' ? '이미 둘이 하고 있는 방이에요' : s === 'fail' ? '연결 서버에 닿지 못했어요' : ''; } }); }
function leave() { if (net) { net.close(); net = null; } micOff(); mode = 'title'; W = fresh(); claim = null; ot.on = false; FX.fade = 1; FX.white = 0; Snd.quiet(); $('card').hidden = true; show('title'); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} $('tmsg').textContent = ''; }
async function wake(f) { const b = [$('mk'), $('jn'), $('solo')]; b.forEach((x) => (x.disabled = true)); $('tmsg').textContent = '소리를 준비하는 중…'; try { await Snd.initAudio(() => new Promise((r) => setTimeout(r))); Snd.volume(cfg.vol); Snd.friendVolume(cfg.fr); } catch (e) { console.warn(e); } b.forEach((x) => (x.disabled = false)); $('tmsg').textContent = ''; try { if (matchMedia('(pointer:coarse)').matches && document.documentElement.requestFullscreen && !window.claude) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch (e) {} try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {} f(); }

$('mk').onclick = () => wake(() => openRoom(true, newCode()));
$('jn').onclick = () => { const c = $('ci').value.trim().toUpperCase(); if (!okCode(c)) { $('tmsg').textContent = '여섯 글자 방 코드를 넣어 주세요'; return; } wake(() => openRoom(false, c)); };
$('ci').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') $('jn').click(); };
$('solo').onclick = () => wake(() => { host = true; solo = true; W = fresh(); start(); });
$('cp').onclick = async () => { const art = window.claude && !/github\.io$/.test(location.hostname), t = art ? code : location.origin + location.pathname + '#' + code; let ok = false; try { if (navigator.share && !art && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title: '심야 저택', text: '너랑 나랑, 심야 저택', url: t }); return; } } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(t); ok = true; } catch (e) {} $('cp').textContent = ok ? '복사했어요. 친구에게 보내세요' : `방 코드 ${code}를 알려주세요`; setTimeout(() => ($('cp').textContent = '초대 링크 복사'), 2500); };
$('go').onclick = start; $('ag').onclick = start; $('bk').onclick = $('qt').onclick = $('s_q').onclick = leave; $('sw').onclick = () => { if (host) W.roles.reverse(); else sw++; };
$('card').lastElementChild.onclick = () => { $('card').hidden = true; if (matchMedia('(pointer:fine)').matches && !TEST) try { canvas.requestPointerLock(); } catch (e) {} };
$('menu').onclick = () => { $('set').hidden = false; }; $('s_c').onclick = () => { $('set').hidden = true; }; for (const [id, k] of [['s_b', 'bright'], ['s_s', 'sens'], ['s_v', 'vol'], ['s_f', 'fr']]) { $(id).value = cfg[k]; $(id).oninput = (e) => { cfg[k] = +e.target.value; Snd.volume(cfg.vol); Snd.friendVolume(cfg.fr); try { localStorage.setItem('manor', JSON.stringify(cfg)); } catch (x) {} }; }
SIGS.forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { me.sg = [me.sg[0] + 1, i]; $('sigs').hidden = true; toast('나: ' + t, 1.4); }; $('sigs').append(b); }); $('sig').onclick = () => { $('sigs').hidden = !$('sigs').hidden; };
$('mic').onclick = $('lmic').onclick = micToggle; $('lamp').onclick = () => { me.light = me.light ? 0 : 1; Snd.play('click', { g: .6 }); };
const hold = (el, k) => { el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) {} input[k] = 1; if (k === 'skill') { if (roleOf(idx()) === 'det') throwBait(); else if (me.bat > 0) FX.fs = Snd.play('focus', { g: .22 }); } }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { input[k] = 0; if (k === 'skill' && FX.fs) { FX.fs.stop(); FX.fs = null; } }); }; hold($('act'), 'act'); hold($('skill'), 'skill');
// 끌기: 왼쪽 = 이동, 오른쪽 = 시선
let mv = null, lk = null; const look = (dx, dy) => { const k = .0052 * cfg.sens; me.yaw -= dx * k; me.pitch = clamp(me.pitch - dy * k, -1.25, 1.2); };
canvas.addEventListener('pointerdown', (e) => { if (!play()) return; e.preventDefault(); $('sigs').hidden = true; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} if (e.pointerType === 'mouse') { if (document.pointerLockElement !== canvas && !TEST) try { canvas.requestPointerLock(); } catch (x) {} else if (e.button === 0) { input.skill = 1; if (roleOf(idx()) === 'det') throwBait(); } return; } if (!mv && e.clientX < W0 * .46 && e.clientY > H0 * .4) { mv = { id: e.pointerId, x: e.clientX, y: e.clientY }; const s = $('stick'); s.hidden = false; s.style.left = mv.x + 'px'; s.style.top = mv.y + 'px'; $('hint').hidden = true; } else if (!lk) lk = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', (e) => { if (document.pointerLockElement === canvas) return look(e.movementX * .5, e.movementY * .5); if (mv && e.pointerId === mv.id) { let dx = e.clientX - mv.x, dy = e.clientY - mv.y; const d = hyp(dx, dy), m = 50; input.run = d > m * 1.15 ? 1 : 0; const k = d > m ? m / d : 1; dx *= k; dy *= k; const q = hyp(dx, dy) / m, z = q < .12 ? 0 : 1; input.mx = dx / m * z; input.mz = -dy / m * z; $('stick').firstElementChild.style.transform = `translate(${dx}px,${dy}px)`; $('stick').style.borderColor = input.run ? '#d9b65a' : ''; } else if (lk && e.pointerId === lk.id) { look(e.clientX - lk.x, e.clientY - lk.y); lk.x = e.clientX; lk.y = e.clientY; } });
const up = (e) => { if (mv && e.pointerId === mv.id) { mv = null; input.mx = input.mz = input.run = 0; $('stick').hidden = true; $('stick').firstElementChild.style.transform = ''; } if (lk && e.pointerId === lk.id) lk = null; if (e.pointerType === 'mouse') input.skill = 0; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
const keyOf = (e) => ({ KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyE: 'e', ShiftLeft: 'shift', ShiftRight: 'shift', ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd' })[e.code]; addEventListener('keydown', (e) => { const k = keyOf(e); if (k) input.keys[k] = 1; if (!e.repeat && play() && e.code === 'KeyF' && hasTorch(idx())) $('lamp').click(); if (!e.repeat && play() && /^Digit[1-4]$/.test(e.code) && !solo) $('sigs').children[e.code[5] - 1].click(); }); addEventListener('keyup', (e) => { const k = keyOf(e); if (k) input.keys[k] = 0; }); addEventListener('blur', () => { input.keys = {}; input.skill = 0; });
document.addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('visibilitychange', () => Snd.suspend(document.hidden));

// ================= 되풀이
let pt = 0, acc = 0, fr = 0, warm = 0; function draw(dt) { dress(dt); R3.info.reset(); post.render(scene, cam, handScene, handCam); }
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - pt) / 1000; pt = t; if (raw <= 0) return; let dt = Math.min(raw, .25); const total = dt; while (dt > 0) { const s = Math.min(dt, .034); tick(s); dt -= s; } draw(Math.min(total, .1)); lobbyUi();
  if (raw < .2) { acc += raw; if (++fr >= 70) { const a = acc / fr; if (++warm > 1 && a > .026 && quality > .7) { quality = Math.max(.7, quality * .84); resize(); warm = 0; } acc = fr = 0; } } // 느린 폰이면 해상도를 조금씩 낮춤
}
(async () => {
  let n = 0; const bar = $('load').querySelector('b'), stepP = () => { bar.style.width = Math.min(96, ++n * 7) + '%'; return new Promise((r) => setTimeout(r)); };
  try {
    resize(); await stepP(); const S = await makeSurfaces(R3.capabilities.getMaxAnisotropy(), stepP); house = buildHouse(S); scene.add(house.root); await stepP(); buildActors(); buddy = makeBuddy(house.M, 0x7c5c10, lensMat[1], det.tex); scene.add(buddy); await stepP();
    ghost.visible = phantom.visible = true; tick(.016); if (R3.compileAsync) await R3.compileAsync(scene, cam); draw(.016); bar.style.width = '100%';
  } catch (e) { console.error(e); $('lt').textContent = '이 기기에서는 3D 화면을 열 수 없어요. 다른 브라우저로 열어 주세요.'; return; }
  $('load').style.opacity = 0; setTimeout(() => ($('load').hidden = true), 800); show('title'); const h = location.hash.slice(1).toUpperCase(); if (okCode(h)) { $('ci').value = h; $('tmsg').textContent = '친구가 초대했어요. 들어가기를 누르세요'; }
  if (TEST) { setInterval(() => { if (net) net.send(packet()); lobbyUi(); }, 150); window.__m = { Snd, get W() { return W; }, get me() { return me; }, get ot() { return ot; }, get A() { return A; }, get net() { return net; }, get mode() { return mode; }, MIC, get spots() { return spots; }, flames: house.flames, FX, papers, input, cfg, tick, draw, dress, cam, scene, R3, post, Map: Map_, mySpot, setQ(q) { quality = q; resize(); }, begin: (o) => begin({ run: W.run + 1, ph: 'play', seed: 7, ...o }), setSolo(v) { solo = v; } }; draw(.016); } else requestAnimationFrame((t) => { pt = t; requestAnimationFrame(frame); });
})();
