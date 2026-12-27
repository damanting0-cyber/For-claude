// 이미지 파일 없이 재질을 전부 계산으로 만듦
import * as THREE from '../vendor/three.module.min.js';
import { rng, ROOMS, BOXES, ITEMS, SIZE } from './map.js';

const N = 512, M = N - 1;
function fbm(freq, oct, seed, sx = 1, sy = 1) { // 이어 붙여도 경계가 안 보이는 구름 무늬
  const out = new Float32Array(N * N); let amp = .5, tot = 0;
  for (let o = 0; o < oct; o++) {
    const fx = freq * sx << o, fy = freq * sy << o, r = rng(seed + o * 97), g = new Float32Array(fx * fy).map(() => r());
    for (let y = 0; y < N; y++) {
      const v = y / N * fy, y0 = v | 0, y1 = (y0 + 1) % fy; let ty = v - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < N; x++) {
        const u = x / N * fx, x0 = u | 0, x1 = (x0 + 1) % fx; let tx = u - x0; tx = tx * tx * (3 - 2 * tx);
        const a = g[y0 * fx + x0], b = g[y0 * fx + x1], c = g[y1 * fx + x0], d = g[y1 * fx + x1];
        out[y * N + x] += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
      }
    }
    tot += amp; amp *= .5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
const cl = (v) => v < 0 ? 0 : v > 1 ? 1 : v, sm = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); };
let cloud, fine, grain;

let aniso = 4;
function dt(data, w, h, srgb) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
// f(x, y, i, o): o = [r, g, b, 높이, 거칠기] 0..1
function surface(size, bump, f) {
  const n = size * size, col = new Uint8Array(n * 4), nor = new Uint8Array(n * 4), rou = new Uint8Array(n * 4), h = new Float32Array(n), o = [0, 0, 0, 0, 0];
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    f(x, y, i, o); const k = i * 4;
    col[k] = cl(o[0]) * 255; col[k + 1] = cl(o[1]) * 255; col[k + 2] = cl(o[2]) * 255; col[k + 3] = 255;
    h[i] = o[3]; rou[k] = 255; rou[k + 1] = cl(o[4]) * 255; rou[k + 3] = 255;
  }
  const m = size - 1;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const dx = (h[y * size + ((x - 1) & m)] - h[y * size + ((x + 1) & m)]) * bump, dy = (h[((y - 1) & m) * size + x] - h[((y + 1) & m) * size + x]) * bump;
    const l = 1 / Math.sqrt(dx * dx + dy * dy + 1), k = i * 4;
    nor[k] = (dx * l * .5 + .5) * 255; nor[k + 1] = (dy * l * .5 + .5) * 255; nor[k + 2] = (l * .5 + .5) * 255; nor[k + 3] = 255;
  }
  return { map: dt(col, size, size, true), normalMap: dt(nor, size, size), roughnessMap: dt(rou, size, size) };
}
export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
export function canvasTex(w, h, draw) { const t = new THREE.CanvasTexture(canvas(w, h, draw)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }

function damask() { // 벽지 무늬
  return canvas(512, 512, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
    const motif = (cx, cy) => { for (const s of [-1, 1]) {
      g.save(); g.translate(cx, cy); g.scale(s, 1);
      const leaf = (x, y, a, l, w) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w, -l * .3, w, -l * .7, 0, -l); g.bezierCurveTo(-w * .5, -l * .7, -w * .5, -l * .3, 0, 0); g.fill(); g.restore(); };
      leaf(0, -20, 0, 88, 26); leaf(4, 0, .7, 78, 24); leaf(8, 20, 1.35, 82, 20); leaf(4, 40, 2.1, 62, 18); leaf(0, 40, 2.9, 80, 16);
      g.lineWidth = 5; g.beginPath(); g.moveTo(0, 60); g.bezierCurveTo(70, 70, 110, 20, 84, -14); g.bezierCurveTo(70, -36, 44, -14, 62, 0); g.stroke();
      g.beginPath(); g.moveTo(0, -70); g.bezierCurveTo(40, -110, 90, -96, 76, -66); g.stroke();
      g.beginPath(); g.arc(98, 34, 7, 0, 7); g.arc(36, -118, 6, 0, 7); g.fill(); g.restore();
    } };
    for (const [x, y] of [[128, 128], [384, 384], [128, 640], [384, -128], [640, 128], [-128, 384]]) motif(x, y);
  }).getContext('2d').getImageData(0, 0, 512, 512).data;
}

export async function makeSurfaces(maxAniso, step) {
  aniso = Math.min(8, maxAniso);
  cloud = fbm(3, 6, 11); fine = fbm(16, 5, 23); await step();
  grain = fbm(4, 5, 41, 8, 1); await step();
  const at = (t, x, y) => t[((y & M) << 9) | (x & M)], S = {};
  // 마루: 가로로 널판 8줄, 이음매가 엇갈림
  const pr = rng(5), tone = Array.from({ length: 64 }, () => pr()), off = Array.from({ length: 8 }, () => pr() * 1024 | 0);
  S.floor = surface(1024, 5, (x, y, i, o) => {
    const r = x >> 7, u = (x & 127) / 128, yy = (y + off[r]) & 1023, k = r * 2 + (yy >> 9), v = (yy & 511) / 512, t = tone[k];
    const g = at(grain, x * 2 + k * 131, (yy >> 1) + k * 71), e = Math.min(u, 1 - u) * 128, e2 = Math.min(v, 1 - v) * 512, gap = sm(0, 3.5, Math.min(e, e2));
    const d = at(cloud, x >> 1, y >> 1), scr = sm(.62, .7, at(fine, x >> 2, y * 3)), l = (.30 + t * .22 + (g - .5) * .55) * (.25 + .75 * gap) * (.7 + d * .6);
    o[0] = l * 1.05; o[1] = l * .66; o[2] = l * .42; o[3] = gap * .8 + g * .25 + t * .1; o[4] = .32 + (1 - d) * .45 + scr * .15 + (1 - gap) * .3;
  }); await step();
  S.wood = surface(512, 2.5, (x, y, i, o) => {
    const g = grain[i], f = fine[i], ring = Math.sin((g * 22 + x * .02) * 3) * .06, l = .62 + (g - .5) * .8 + ring - (1 - sm(.3, .4, f)) * .15;
    o[0] = l; o[1] = l * .9; o[2] = l * .8; o[3] = g * .5 + f * .2; o[4] = .38 + (1 - g) * .3 + (cloud[i] - .5) * .4;
  });
  const dm = damask(); await step();
  S.paper = surface(512, 1.6, (x, y, i, o) => {
    const p = dm[i * 4] / 255, c = cloud[i], f = fine[i], l = (.62 + p * .3) * (.75 + c * .5) + (f - .5) * .12;
    o[0] = l; o[1] = l * .97; o[2] = l * .9; o[3] = p * .35 + f * .35; o[4] = .85 - p * .3;
  });
  S.plaster = surface(512, 3, (x, y, i, o) => {
    const c = cloud[i], f = fine[i], crack = 1 - sm(0, .012, Math.abs(at(cloud, x + 130, y + 77) - .5)), l = .62 + (c - .5) * .5 + (f - .5) * .15 - crack * .35;
    o[0] = l; o[1] = l * .96; o[2] = l * .88; o[3] = f * .4 + c * .4 - crack * .8; o[4] = .9;
  }); await step();
  S.tile = surface(512, 5, (x, y, i, o) => { // 한 장에 4x4 타일
    const u = (x & 127) / 128, v = (y & 127) / 128, e = Math.min(u, 1 - u, v, 1 - v) * 128, k = ((x >> 7) + (y >> 7)) & 1, g = sm(1, 5, e), c = cloud[i], dirt = sm(.45, .75, c), t = tone[(x >> 7) * 4 + (y >> 7)];
    const l = (.12 + g * (.52 - k * .12 + t * .08)) * (1 - dirt * .45);
    o[0] = l; o[1] = l * (1 - dirt * .08); o[2] = l * (.95 - dirt * .2); o[3] = g * .9 + (fine[i] - .5) * .05; o[4] = .85 - g * .65 + dirt * .4;
  });
  S.fabric = surface(512, 2.2, (x, y, i, o) => {
    const w = ((x >> 1) + (y >> 1)) & 1, l = .66 + w * .12 + (fine[i] - .5) * .3 + (cloud[i] - .5) * .35;
    o[0] = l; o[1] = l * .97; o[2] = l * .93; o[3] = w * .3 + cloud[i] * .6; o[4] = .95;
  }); await step();
  S.metal = surface(512, 1, (x, y, i, o) => {
    const r = sm(.48, .66, cloud[i]), l = .8 + (fine[i] - .5) * .3;
    o[0] = l * (1 - r * .45); o[1] = l * (1 - r * .62); o[2] = l * (1 - r * .75); o[3] = fine[i] * .3 + r * .4; o[4] = .28 + r * .6;
  });
  S.ceramic = surface(256, 1, (x, y, i, o) => {
    const c = at(cloud, x * 2, y * 2), d = sm(.55, .8, c), l = .86 - d * .35;
    o[0] = l; o[1] = l * (1 - d * .1); o[2] = l * (.95 - d * .3); o[3] = 0; o[4] = .14 + d * .6;
  });
  const gr = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { gr[i * 4] = cloud[i] * 255; gr[i * 4 + 1] = fine[i] * 255; gr[i * 4 + 2] = grain[i] * 255; gr[i * 4 + 3] = 255; }
  S.noise = dt(gr, N, N); await step();
  return S;
}

// 위에서 내려다본 구석 그늘(가구 밑·벽 모서리). 한 번만 계산해 바닥에 곱함
export function groundShade() {
  const K = 20, W = 24 * K, L = 34 * K, a = new Float32Array(W * L).fill(1), ox = -.5, oz = -3.5;
  const inRoom = new Uint8Array(W * L);
  for (const r of ROOMS) for (let y = (r.z0 - oz) * K | 0; y < (r.z1 - oz) * K; y++) for (let x = (r.x0 - ox) * K | 0; x < (r.x1 - ox) * K; x++) inRoom[y * W + x] = 1;
  for (let i = 0; i < a.length; i++) if (!inRoom[i]) a[i] = .1;
  const nW = BOXES.length - ITEMS.length;
  BOXES.forEach((b, n) => { const v = n < nW ? .1 : SIZE[ITEMS[n - nW].type][2] ? .05 : .22; for (let y = Math.max(0, (b[1] - oz) * K | 0); y < Math.min(L, (b[3] - oz) * K); y++) for (let x = Math.max(0, (b[0] - ox) * K | 0); x < Math.min(W, (b[2] - ox) * K); x++) a[y * W + x] = Math.min(a[y * W + x], v); });
  let s = a, d = new Float32Array(a.length);
  const blur = (R) => { for (const [n, m, st, sk] of [[L, W, 1, W], [W, L, W, 1]]) { for (let j = 0; j < n; j++) { let t = 0; const at = (i) => s[j * sk + Math.max(0, Math.min(m - 1, i)) * st]; for (let i = -R; i <= R; i++) t += at(i); for (let i = 0; i < m; i++) { d[j * sk + i * st] = t / (2 * R + 1); t += at(i + R + 1) - at(i - R); } } [s, d] = [d, s]; } };
  blur(3); blur(3); blur(2);
  const o = new Uint8Array(W * L * 4); for (let i = 0; i < s.length; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = Math.min(1, s[i]) * 255; o[i * 4 + 3] = 255; }
  const t = dt(o, W, L); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return { tex: t, off: new THREE.Vector4(ox, oz, 1 / 24, 1 / 34) };
}

export const talisman = () => canvasTex(128, 256, (g, w, h) => { // 부적
  g.fillStyle = '#d9b65a'; g.fillRect(0, 0, w, h);
  const r = rng(3); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${90 + r() * 60},${50 + r() * 40},10,${r() * .12})`; g.fillRect(r() * w, r() * h, r() * 26, r() * 5); }
  g.strokeStyle = '#a3150d'; g.lineCap = 'round'; g.lineJoin = 'round';
  const l = (lw, ...p) => { g.lineWidth = lw; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  l(4, 12, 12, 116, 12, 116, 244, 12, 244, 12, 12); l(9, 34, 40, 96, 36); l(9, 64, 26, 62, 92); l(8, 36, 62, 92, 60); l(8, 30, 92, 100, 88);
  l(7, 40, 104, 40, 150, 90, 150, 90, 104, 40, 104); l(6, 42, 127, 88, 127); l(8, 64, 150, 64, 172);
  g.lineWidth = 7; g.beginPath(); g.moveTo(64, 170); for (let i = 0; i < 60; i++) { const a = i * .32; g.lineTo(64 + Math.sin(a) * (8 + i * .45), 176 + i * .95); } g.stroke();
});
export const portrait = (n) => canvasTex(192, 256, (g, w, h) => { // 눈이 파인 초상화
  const r = rng(n * 31 + 7), b = g.createRadialGradient(96, 100, 10, 96, 120, 170); b.addColorStop(0, ['#4a3a24', '#2f3a2e', '#43291f', '#2b2c3a'][n % 4]); b.addColorStop(1, '#0c0806'); g.fillStyle = b; g.fillRect(0, 0, w, h);
  g.fillStyle = ['#15120f', '#231014', '#101820'][n % 3]; g.beginPath(); g.ellipse(96, 262, 82, 92, 0, 0, 7); g.fill();
  g.fillStyle = '#0a0706'; g.beginPath(); g.ellipse(96, 100, 45, 56, 0, 0, 7); g.fill(); if (n % 2) g.fillRect(50, 96, 92, 90);
  const f = g.createRadialGradient(88, 100, 6, 96, 112, 50); f.addColorStop(0, '#b9a88c'); f.addColorStop(1, '#5e4c3a'); g.fillStyle = f; g.fillRect(84, 140, 24, 40); g.beginPath(); g.ellipse(96, 112, 31, 42, 0, 0, 7); g.fill();
  g.fillStyle = '#e8e0cc'; g.beginPath(); g.moveTo(66, 184); g.lineTo(96, 214); g.lineTo(126, 184); g.lineTo(108, 172); g.lineTo(84, 172); g.fill();
  for (const x of [83, 109]) { const e = g.createRadialGradient(x, 106, 1, x, 107, 12); e.addColorStop(0, '#000'); e.addColorStop(.5, '#0a0504'); e.addColorStop(1, 'rgba(20,8,4,0)'); g.fillStyle = e; g.beginPath(); g.ellipse(x, 107, 12, 11, 0, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(30,8,6,.8)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(84, 136); g.quadraticCurveTo(96, 134 + (n % 3) * 4, 108, 136); g.stroke(); g.strokeStyle = 'rgba(40,20,10,.5)'; g.beginPath(); g.moveTo(96, 110); g.lineTo(93, 124); g.lineTo(98, 126); g.stroke();
  for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${r() < .5 ? '0,0,0' : '190,160,110'},${r() * .12})`; g.lineWidth = r() * 1.5; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 18 - 9, y + r() * 18 - 9); g.stroke(); }
});
export const rug = (n) => canvasTex(256, 384, (g, w, h) => {
  const c = [['#5a1518', '#c09a5a', '#1c1a2e'], ['#1d2c3e', '#b08a58', '#54201c'], ['#4a2a1a', '#a8986e', '#23301f']][n % 3];
  g.fillStyle = c[0]; g.fillRect(0, 0, w, h); g.strokeStyle = c[1]; g.lineWidth = 5; g.strokeRect(12, 12, w - 24, h - 24); g.fillStyle = c[2]; g.fillRect(22, 22, w - 44, h - 44); g.strokeRect(46, 46, w - 92, h - 92); g.fillStyle = c[0]; g.fillRect(50, 50, w - 100, h - 100);
  g.fillStyle = c[1]; for (let x = 34; x < w; x += 18) for (const y of [34, h - 34]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } for (let y = 34; y < h; y += 18) for (const x of [34, w - 34]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  g.save(); g.translate(w / 2, h / 2); for (let k = 5; k > 0; k--) { g.fillStyle = c[k % 3]; g.beginPath(); for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, q = k * 15 * (1 + .16 * Math.cos(a * 8)); g.lineTo(Math.cos(a) * q * .85, Math.sin(a) * q * 1.4); } g.fill(); } g.restore();
  const r = rng(n + 9); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(0,0,0,${r() * .3})`; g.fillRect(r() * w, r() * h, 3, 1); } for (let i = 0; i < 5; i++) { const x = r() * w, y = r() * h, q = 20 + r() * 50, b = g.createRadialGradient(x, y, 2, x, y, q); b.addColorStop(0, 'rgba(12,4,2,.6)'); b.addColorStop(1, 'rgba(12,4,2,0)'); g.fillStyle = b; g.fillRect(0, 0, w, h); }
});
export const sigil = () => canvasTex(512, 512, (g) => { // 신당 바닥의 주술 원
  g.translate(256, 256); g.strokeStyle = 'rgba(120,10,6,.85)'; g.lineWidth = 6; for (const q of [240, 205, 90]) { g.beginPath(); g.arc(0, 0, q, 0, 7); g.stroke(); }
  g.lineWidth = 4; for (let k = 0; k < 2; k++) { g.beginPath(); for (let i = 0; i < 4; i++) { const a = i / 3 * Math.PI * 2 + k * Math.PI; g.lineTo(Math.sin(a) * 205, Math.cos(a) * 205); } g.stroke(); }
  const r = rng(77); for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * Math.PI * 2); g.translate(0, -222); g.beginPath(); for (let k = 0; k < 4; k++) { g.moveTo(r() * 22 - 11, r() * 22 - 11); g.lineTo(r() * 22 - 11, r() * 22 - 11); } g.stroke(); g.restore(); }
  for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(90,6,4,.6)'; g.beginPath(); g.arc(r() * 460 - 230, r() * 460 - 230, r() * 5, 0, 7); g.fill(); }
});
export const web = () => canvasTex(256, 256, (g) => { // 거미줄
  g.strokeStyle = 'rgba(200,205,215,.5)'; g.lineWidth = 1; const A = [0, .22, .48, .8, 1.1, 1.36, 1.571];
  for (const a of A) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 240, Math.sin(a) * 240); g.stroke(); }
  for (let q = 25; q < 230; q += 17) for (let i = 0; i < 6; i++) { const p = A[i], n = A[i + 1], m = (p + n) / 2; g.beginPath(); g.moveTo(Math.cos(p) * q, Math.sin(p) * q); g.quadraticCurveTo(Math.cos(m) * q * .84, Math.sin(m) * q * .84, Math.cos(n) * q, Math.sin(n) * q); g.stroke(); }
});
export const ghostFace = () => canvasTex(256, 256, (g) => {
  const f = g.createRadialGradient(128, 120, 20, 128, 128, 130); f.addColorStop(0, '#d5d3cb'); f.addColorStop(.7, '#a5a8a6'); f.addColorStop(1, '#5a6064'); g.fillStyle = f; g.fillRect(0, 0, 256, 256);
  const r = rng(13); g.lineWidth = 1; for (let i = 0; i < 34; i++) { let x = r() * 256, y = r() * 256; g.strokeStyle = `rgba(50,45,80,${.12 + r() * .25})`; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) g.lineTo(x += r() * 22 - 11, y += r() * 22 - 9); g.stroke(); }
  for (const x of [98, 158]) { const e = g.createRadialGradient(x, 116, 3, x, 118, 30); e.addColorStop(0, '#000'); e.addColorStop(.45, '#080304'); e.addColorStop(.7, 'rgba(50,10,14,.75)'); e.addColorStop(1, 'rgba(60,30,40,0)'); g.fillStyle = e; g.beginPath(); g.ellipse(x, 118, 30, 27, 0, 0, 7); g.fill(); g.fillStyle = '#f4efe4'; g.beginPath(); g.arc(x, 114, 2.6, 0, 7); g.fill();
    g.strokeStyle = 'rgba(40,2,4,.75)'; for (let k = 0; k < 4; k++) { const q = x - 9 + k * 6; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(q, 130); g.lineTo(q + r() * 4 - 2, 160 + r() * 50); g.stroke(); } }
  const m = g.createRadialGradient(128, 196, 4, 128, 196, 34); m.addColorStop(0, '#000'); m.addColorStop(.75, '#0c0203'); m.addColorStop(1, 'rgba(40,5,8,0)'); g.fillStyle = m; g.beginPath(); g.ellipse(128, 198, 24, 34, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(60,40,40,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(124, 140); g.lineTo(119, 158); g.lineTo(134, 160); g.stroke();
});
