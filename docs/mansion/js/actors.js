// 귀신, 우비 입은 동료, 손에 든 손전등·탐지기
import * as THREE from '../vendor/three.module.min.js';
import { Batch, cyl, sph, lathe, tube, merge, cbox, torus } from './geo.js';
import { ghostFace } from './textures.js';
import { shared } from './house.js';
import { rng } from './map.js';
const PI = Math.PI;

function spooky(mat, tatter, sway) { // 천·머리카락 흔들림 + 어둠 속 희미한 윤곽
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.uTime; s.uniforms.uNoise = shared.uNoise; s.uniforms.uFade = mat.userData.fade;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vL;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvL=position; { float k=${sway}; transformed.x+=sin(uTime*1.7+position.y*4.+position.z*3.)*k; transformed.z+=cos(uTime*1.3+position.y*5.+position.x*3.)*k; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; uniform float uTime,uFade; uniform sampler2D uNoise;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n{ vec4 n=texture2D(uNoise,vec2(atan(vL.x,vL.z)*.5,vL.y*.4)); ${tatter ? 'if(vL.y<.05+n.b*.55-.12) discard; diffuseColor.rgb*=mix(.35,1.,smoothstep(.1,.9,vL.y))*(.6+n.r*.7);' : ''} if(texture2D(uNoise,vL.xy*.9+vL.z).g*.9+.05<uFade) discard; }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float f=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.5); totalEmissiveRadiance+=vec3(.05,.075,.095)*f*.55; }');
  };
  mat.customProgramCacheKey = () => 'sp' + tatter + sway; return mat;
}

export function makeGhost() {
  const g = new THREE.Group(), body = new THREE.Group(), fade = { value: 0 }, r = rng(66); g.add(body);
  const mk = (o, t, s) => { const m = new THREE.MeshStandardMaterial({ roughness: .85, ...o }); m.userData.fade = fade; return spooky(m, t, s); };
  const cloth = mk({ color: 0x99958a, side: THREE.DoubleSide }, 1, '.05*(1.-smoothstep(0.,1.2,position.y))'), skin = mk({ color: 0xaeb0ae, roughness: .55 }, 0, '0.'), hairM = mk({ color: 0x0a090b, roughness: .38, side: THREE.DoubleSide }, 0, '.012*(1.8-min(position.y+1.5,1.8))'), face = mk({ map: ghostFace(), roughness: .5 }, 0, '0.');
  // 소복
  const U = 64, Vn = 30, pos = [], idx = [], prof = [[0, .5], [.2, .44], [.5, .34], [.8, .25], [1.02, .175], [1.2, .185], [1.36, .2], [1.44, .16], [1.5, .06]];
  for (let j = 0; j <= Vn; j++) { const y = j / Vn * 1.5; let k = 0; while (k < prof.length - 2 && prof[k + 1][0] < y) k++; const t = (y - prof[k][0]) / (prof[k + 1][0] - prof[k][0]), q = prof[k][1] + (prof[k + 1][1] - prof[k][1]) * t, f = Math.max(0, 1 - y / 1.1); for (let i = 0; i <= U; i++) { const a = i / U * PI * 2, w = q * (1 + f * (.13 * Math.sin(a * 11) + .08 * Math.sin(a * 5 + 1))); pos.push(Math.sin(a) * w, y, Math.cos(a) * w * .78); } }
  for (let j = 0; j < Vn; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i; idx.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dg.setIndex(idx); dg.computeVertexNormals(); const dress = new THREE.Mesh(dg, cloth); dress.castShadow = true; body.add(dress);
  // 머리
  const head = new THREE.Group(); head.position.set(0, 1.62, .02); body.add(head);
  const hg = sph(.112, 28, 22), hp = hg.attributes.position; for (let i = 0; i < hp.count; i++) { const y = hp.getY(i), z = hp.getZ(i); hp.setY(i, y * 1.28); hp.setX(i, hp.getX(i) * (y < 0 ? 1 + y * 2.2 : 1)); if (z > 0) hp.setZ(i, z * (y < 0 ? .95 : .9)); } hg.computeVertexNormals();
  { const uv = hg.attributes.uv; for (let i = 0; i < uv.count; i++) { const z = hp.getZ(i); if (z > -.02) uv.setXY(i, .5 + hp.getX(i) * 3.7, .5 + hp.getY(i) * 3.3); else uv.setXY(i, .02, .5); } }
  const fm = new THREE.Mesh(hg, face); fm.castShadow = true; head.add(fm); const neck = new THREE.Mesh(cyl(.045, .055, .16, 12), skin); neck.position.y = -.15; head.add(neck);
  // 긴 머리카락: 두피에서 흘러내리는 띠. 얼굴 앞쪽은 한쪽 눈만 드러나게 비움
  const hp2 = [], hi = [], strand = (a, len, w, out, lift) => {
    const n = 11, b = hp2.length / 3; for (let i = 0; i <= n; i++) { const t = i / n; let y, q; const arc = .3; if (t < arc) { const k = t / arc * PI * .5; q = Math.sin(k) * .128 * lift; y = Math.cos(k) * .155 + .01; } else { const k = (t - arc) / (1 - arc); q = .128 * lift + out * Math.sin(k * 2.2) * .06 + (r() - .5) * .006; y = .01 - k * len; } const wv = w * (t < .08 ? .5 : 1) * (1 - .75 * Math.max(0, t - .7) / .3), a2 = a + Math.sin(t * 6 + a * 7) * .06; for (const s of [-1, 1]) hp2.push(Math.sin(a2 + s * wv / .13) * q + s * Math.cos(a2) * w * .15, y, Math.cos(a2 + s * wv / .13) * q * (Math.cos(a2) > 0 ? 1.0 : 1)); }
    for (let i = 0; i < n; i++) { const c = b + i * 2; hi.push(c, c + 2, c + 1, c + 1, c + 2, c + 3); } };
  for (let i = 0; i < 210; i++) { const a = r() * PI * 2 - PI, front = Math.abs(a); if (a > -.02 && a < .66) continue; strand(a, front < 1 ? .45 + r() * .3 : .6 + r() * .35, .008 + r() * .012, r() * 1.1, front < 1 ? 1.0 + r() * .07 : 1 + r() * .14); }
  const hgeo = new THREE.BufferGeometry(); hgeo.setAttribute('position', new THREE.Float32BufferAttribute(hp2, 3)); hgeo.setIndex(hi); hgeo.computeVertexNormals(); const hair = new THREE.Mesh(hgeo, hairM); hair.castShadow = true; head.add(hair);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.124, 20, 12, 0, PI * 2, 0, 1.25), hairM); cap.scale.set(1.05, 1.32, 1.08); cap.rotation.x = -.35; cap.position.z = -.012; head.add(cap);
  // 팔
  const arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * .185, 1.36, .02); const sl = lathe([[.05, 0], [.062, -.2], [.085, -.4], [.12, -.52], [.11, -.5]], 14), m = new THREE.Mesh(sl, mk({ color: 0x918d82, side: THREE.DoubleSide }, 0, '0.')); m.castShadow = true; a.add(m);
    const parts = []; const f = (geo, x, y, z, rx = 0, rz = 0) => { geo.rotateX(rx); geo.rotateZ(rz); geo.translate(x, y, z); geo.deleteAttribute('uv'); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3)); parts.push(geo); };
    f(cyl(.028, .022, .2, 8), 0, -.52, 0); f(cbox(.07, .09, .028, .012), 0, -.655, 0); for (let i = 0; i < 4; i++) { f(cyl(.0085, .008, .075, 6), -.027 + i * .018, -.735, .006, -.18, (i - 1.5) * .07); f(cyl(.008, .003, .085, 6), -.03 + i * .02, -.805, .03, -.55, (i - 1.5) * .09); } f(cyl(.009, .005, .08, 6), s * -.045, -.68, .015, -.3, s * -.6);
    const h = new THREE.Mesh(merge(parts), skin); h.castShadow = true; a.add(h); body.add(a); return a; });
  g.visible = false;
  let reach = 0;
  g.userData = { fade, head, arms, body, pose(t, dt, chase, scream) { // 자세
    reach += ((chase ? 1 : 0) - reach) * Math.min(1, dt * 5); const j = Math.sin(t * 23) * Math.sin(t * 7.3) * .5;
    body.position.y = .04 + Math.sin(t * 1.4) * .03; body.rotation.x = reach * .22; body.rotation.z = Math.sin(t * .9) * .03;
    head.rotation.z = .3 + Math.sin(t * .6) * .18 + (Math.sin(t * 2.1) > .93 ? j * .8 : 0) + scream * j; head.rotation.x = .3 * (1 - reach) - .12 * reach; head.rotation.y = Math.sin(t * .7) * .12 * (1 - reach);
    arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.x = -.12 - reach * 1.35 + Math.sin(t * 3 + i * 2) * .07; a.rotation.z = s * (.1 + reach * .06) + j * .04; a.rotation.y = s * -.15 * reach; });
  } };
  return g;
}

const plain = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, ...o });
export function torchModel(M, lensMat) {
  const b = new Batch(); b.add(M.iron, cyl(.019, .019, .15, 18), { r: [PI / 2, 0, 0], p: [0, 0, .02], c: 0x9a9aa0 }); for (let i = 0; i < 7; i++) b.add(M.iron, torus(.0195, .0016, PI * 2, 20), { p: [0, 0, .075 - i * .012], c: 0x606064 });
  b.add(M.metal, cyl(.034, .02, .05, 20), { r: [-PI / 2, 0, 0], p: [0, 0, -.075], c: 0xb0a890 }); b.add(M.metal, torus(.034, .004, PI * 2, 24), { p: [0, 0, -.1], c: 0xc0b8a0 }); b.box(M.black, .012, .008, .025, 0, .02, -.01, 0x801010, { b: .003 });
  const g = b.build(new THREE.Group(), false), l = new THREE.Mesh(new THREE.CircleGeometry(.031, 24), lensMat); l.rotation.y = PI; l.position.z = -.1005; g.add(l); return g;
}
export function handModel(color, side = 1) { // 우비 소매와 쥔 손
  const b = new Batch(), sk = plain({ roughness: .7 }), coat = plain({ roughness: .32 }); b.add(sk, sph(.036, 14, 10), { p: [0, -.012, .035], s: [1, .8, 1.25], c: 0x9a6a50 });
  for (let i = 0; i < 4; i++) b.add(sk, torus(.024, .0095, PI * 1.25, 12), { p: [0, 0, .065 - i * .02], r: [0, 0, side > 0 ? 1.9 : 0], c: 0xa87458 }); b.add(sk, tube([[side * -.022, -.01, .06], [side * -.027, .012, .035], [side * -.018, .024, .01]], .0095, 8, 8), { c: 0xa87458 });
  b.add(coat, cyl(.043, .06, .3, 16), { p: [side * .03, -.055, .22], r: [PI / 2 - .3, 0, side * -.15], c: color }); b.add(coat, torus(.043, .006, PI * 2, 20), { p: [side * .008, -.015, .085], r: [-.3, side * .15, 0], c: color }); return b.build(new THREE.Group(), false);
}
export function detectorModel(M, screenTex) { // 화면이 +z(보는 사람 쪽)를 향함
  const b = new Batch(), body = plain({ roughness: .5 }); b.box(body, .15, .2, .035, 0, 0, 0, 0x4e5340, { b: .008 }); b.box(body, .134, .134, .01, 0, .023, .016, 0x15160f, { b: .003 });
  for (let i = 0; i < 3; i++) b.add(M.metal, cyl(.009, .01, .012, 14), { p: [-.045 + i * .045, -.07, .023], r: [PI / 2, 0, 0], c: [0xa03020, 0x909080, 0x909080][i] }); for (const s of [-1, 1]) for (const y of [-.09, .09]) b.add(M.metal, cyl(.003, .003, .003, 8), { p: [s * .068, y, .018], r: [PI / 2, 0, 0], c: 0xb0b0a0 });
  b.add(M.metal, cyl(.003, .005, .16, 8), { p: [.055, .17, -.005], r: [0, 0, -.12], c: 0xb0b0a8 }); b.add(body, sph(.007, 8, 6), { p: [.064, .25, -.005], c: 0xa02010 }); b.box(M.metal, .11, .003, .02, 0, -.096, .012, 0x888070);
  const g = b.build(new THREE.Group(), false), s = new THREE.Mesh(new THREE.PlaneGeometry(.12, .12), new THREE.MeshBasicMaterial({ map: screenTex, fog: false, color: new THREE.Color(1.5, 1.5, 1.5) })); s.position.set(0, .023, .0215); g.add(s); return g;
}
export function makeBuddy(M, color, lensMat, screenTex) { // 우비 입은 동료
  const g = new THREE.Group(), body = new THREE.Group(), coat = plain({ roughness: .42, side: THREE.DoubleSide }), dark = plain({ roughness: .8 }), b = new Batch(); g.add(body);
  b.add(coat, lathe([[.27, .5], [.25, .7], [.21, 1], [.22, 1.25], [.19, 1.4], [.09, 1.47]], 24), { s: [1, 1, .72], c: color }); b.add(coat, torus(.27, .012, PI * 2, 28), { p: [0, .5, 0], r: [PI / 2, 0, 0], s: [1, .72, 1], c: color }); b.box(dark, .012, .85, .01, 0, .97, .17, 0x201a10, { r: [.06, 0, 0] });
  for (let i = 0; i < 5; i++) b.add(M.metal, cyl(.011, .011, .008, 10), { p: [.03, .62 + i * .16, .193 - i * .009], r: [PI / 2, 0, 0], c: 0xc0b8a0 });
  b.add(coat, new THREE.LatheGeometry([[.235, 1.33], [.2, 1.4], [.15, 1.47], [.145, 1.53], [.16, 1.61], [.155, 1.69], [.12, 1.765], [.06, 1.81], [0, 1.835]].map((p) => new THREE.Vector2(...p)), 26, .72, PI * 2 - 1.44), { s: [.95, 1, 1.02], c: color }); b.add(dark, sph(.125, 16, 12), { p: [0, 1.58, .0], s: [.85, 1.1, .95], c: 0x3a261c }); b.add(M.black, sph(.13, 16, 12), { p: [0, 1.63, -.015], s: [.95, 1.05, 1] });
  b.build(body); const limbs = {};
  const limb = (k, x, y, f) => { const q = new THREE.Group(); q.position.set(x, y, 0); const c = new Batch(); f(c); c.build(q); body.add(q); limbs[k] = q; };
  for (const [k, x] of [['l0', -.1], ['l1', .1]]) limb(k, x, .72, (c) => { c.add(dark, cyl(.075, .055, .5, 12), { p: [0, -.25, 0], c: 0x1c222c }); c.add(dark, cyl(.062, .07, .22, 12), { p: [0, -.56, 0], c: 0x241812 }); c.box(dark, .11, .09, .25, 0, -.675, .05, 0x241812, { b: .03 }); });
  for (const [k, x] of [['a0', .21], ['a1', -.21]]) limb(k, x, 1.36, (c) => { c.add(coat, cyl(.055, .06, .3, 12), { p: [0, -.13, 0], c: color }); c.add(coat, cyl(.056, .068, .3, 12), { p: [0, -.29, .12], r: [-1.25, 0, 0], c: color }); c.add(dark, sph(.045, 10, 8), { p: [0, -.335, .28], c: 0x9a6a50 }); });
  const torch = torchModel(M, lensMat); torch.position.set(0, -.335, .33); torch.rotation.y = PI; torch.scale.setScalar(1.2); limbs.a1.add(torch);
  const det = detectorModel(M, screenTex); det.position.set(-.1, -.27, .33); det.rotation.set(-.5, PI, 0); limbs.a0.add(det);
  // 손전등 빛줄기
  const cg = new THREE.CylinderGeometry(.04, 1.7, 6, 28, 1, true); cg.translate(0, -3, 0); cg.rotateX(-PI / 2);
  const beam = new THREE.Mesh(cg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uI: { value: 1 }, uTime: shared.uTime, uNoise: shared.uNoise },
    vertexShader: 'varying vec3 vN,vV,vW; varying float d; void main(){ d=position.z/6.; vec4 m=modelViewMatrix*vec4(position,1.); vV=-m.xyz; vN=normalMatrix*normal; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*m; }',
    fragmentShader: 'varying vec3 vN,vV,vW; varying float d; uniform float uI,uTime; uniform sampler2D uNoise; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),2.); float n=texture2D(uNoise,vW.xz*.25+vec2(uTime*.02,vW.y*.4)).r; gl_FragColor=vec4(vec3(1.,.86,.62)*f*n*uI*.16*pow(1.-d,2.2),1.); }' }));
  beam.position.set(0, -.335, .45); beam.renderOrder = 6; limbs.a1.add(beam);
  let ph = 0, down = 0, op = 1; for (const m of [coat, dark]) m.alphaHash = true;
  g.userData = { see(v) { if (Math.abs(v - op) < .01) return; op = v; coat.opacity = dark.opacity = v; const c = v > .97; if (c !== g.userData.cast) { g.userData.cast = c; g.traverse((o) => { if (o.isMesh && o !== beam) o.castShadow = c; }); } }, torch, det, beam, body, pose(dt, speed, isDown, pitch) {
    ph += speed * dt * 4.2; const k = Math.min(1, speed / 1.8), s = Math.sin(ph); limbs.l0.rotation.x = s * .55 * k; limbs.l1.rotation.x = -s * .55 * k; limbs.a0.rotation.x = -s * .15 * k - .1; limbs.a1.rotation.x = s * .08 * k - pitch * .7;
    down += ((isDown ? 1 : 0) - down) * Math.min(1, dt * 5); body.rotation.x = -down * PI / 2; body.position.y = Math.abs(Math.cos(ph)) * .035 * k + down * .2; body.position.z = down * .8;
  } };
  return g;
}
