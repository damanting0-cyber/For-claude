// 도형 도우미: 모서리를 깎은 상자, 회전체, 재질별로 한 덩어리로 합치기
import * as THREE from '../vendor/three.module.min.js';
const V = THREE.Vector3;

export function cbox(w, h, d, b = .012) { // 모서리가 빛을 받도록 살짝 깎은 상자
  const s = [w / 2, h / 2, d / 2]; b = Math.min(b, ...s.map((v) => v * .9));
  const pos = [], nor = [], idx = [], id = (sx, sy, sz, a) => ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + a;
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let a = 0; a < 3; a++) {
    const g = [x, y, z]; pos.push(...g.map((k, i) => k * (s[i] - (i === a ? 0 : b)))); nor.push(...g.map((k, i) => i === a ? k : 0));
  }
  const tri = (a, c, e) => {
    const p = (i) => new V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), A = p(a), C = p(c), E = p(e);
    const n = C.clone().sub(A).cross(E.clone().sub(A)), o = new V(); for (const i of [a, c, e]) o.add(new V(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]));
    n.dot(o) > 0 ? idx.push(a, c, e) : idx.push(a, e, c);
  };
  const quad = (a, c, e, f) => { tri(a, c, e); tri(a, e, f); }, S = [-1, 1];
  const at = (a, s1, s2, s3, f) => { const g = []; g[a] = s1; g[(a + 1) % 3] = s2; g[(a + 2) % 3] = s3; return id(...g, f); };
  for (let a = 0; a < 3; a++) for (const q of S) quad(at(a, q, -1, -1, a), at(a, q, 1, -1, a), at(a, q, 1, 1, a), at(a, q, -1, 1, a));
  for (let a = 0; a < 3; a++) for (const p of S) for (const q of S) { const f = (a + 1) % 3, h2 = (a + 2) % 3; quad(at(a, -1, p, q, f), at(a, 1, p, q, f), at(a, 1, p, q, h2), at(a, -1, p, q, h2)); }
  for (const x of S) for (const y of S) for (const z of S) tri(id(x, y, z, 0), id(x, y, z, 1), id(x, y, z, 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
export const cyl = (r1, r2, h, n = 14, open = false) => new THREE.CylinderGeometry(r1, r2, h, n, 1, open);
export const sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
export const lathe = (pts, n = 16) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
export const torus = (r, t, a = Math.PI * 2, n = 18) => new THREE.TorusGeometry(r, t, 7, n, a);
export const tube = (pts, r, n = 16, m = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new V(...p))), n, r, m);

const tmpM = new THREE.Matrix4(), q0 = new THREE.Quaternion(), e0 = new THREE.Euler();
export class Batch {
  constructor() { this.m = new Map(); this.base = new THREE.Matrix4(); }
  at(x, z, r = 0, y = 0) { this.base.makeRotationY(r * Math.PI / 2).setPosition(x, y, z); return this; }
  // o: {p:[x,y,z], r:[rx,ry,rz], c:색, uv:미터당 반복(0이면 원래 uv), s:[배율]}
  add(mat, geo, o = {}) {
    const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], s = o.s || [1, 1, 1];
    const g = geo.clone(), P = g.attributes.position, Nn = g.attributes.normal, n = P.count, k = o.uv ?? 1;
    if (k || !g.attributes.uv) {
      g.computeBoundingBox(); const b = g.boundingBox.getSize(new V()), ax = [b.x * s[0], b.y * s[1], b.z * s[2]], uv = new Float32Array(n * 2), ou = Math.random(), ov = Math.random(), long = ax.indexOf(Math.max(...ax));
      for (let i = 0; i < n; i++) {
        const nn = [Math.abs(Nn.getX(i)), Math.abs(Nn.getY(i)), Math.abs(Nn.getZ(i))], c = [P.getX(i) * s[0], P.getY(i) * s[1], P.getZ(i) * s[2]], a = nn.indexOf(Math.max(...nn));
        let u = (a + 1) % 3, v = (a + 2) % 3; if (u === long) [u, v] = [v, u]; // 나뭇결은 긴 쪽으로
        uv[i * 2] = c[u] * k + ou; uv[i * 2 + 1] = c[v] * k + ov;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    tmpM.compose(new V(...p), q0.setFromEuler(e0.set(...r)), new V(...s)).premultiply(this.base); g.applyMatrix4(tmpM);
    const c = new THREE.Color(o.c ?? 0xffffff), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(g); return this;
  }
  box(mat, w, h, d, x, y, z, c, o = {}) { return this.add(mat, cbox(w, h, d, o.b), { p: [x, y, z], c, ...o }); }
  build(parent, cast = true) {
    for (const [mat, list] of this.m) { const m = new THREE.Mesh(merge(list), mat); m.castShadow = cast && !mat.transparent; m.receiveShadow = true; m.matrixAutoUpdate = false; parent.add(m); }
    this.m.clear(); return parent;
  }
}
export function merge(list) {
  let n = 0, k = 0; for (const g of list) { n += g.attributes.position.count; k += g.index ? g.index.count : g.attributes.position.count; }
  const out = new THREE.BufferGeometry(), idx = new Uint32Array(k);
  for (const [name, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const a = new Float32Array(n * s); let o = 0; for (const g of list) { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; } out.setAttribute(name, new THREE.BufferAttribute(a, s)); }
  let o = 0, b = 0; for (const g of list) { const c = g.attributes.position.count; if (g.index) for (let i = 0; i < g.index.count; i++) idx[o++] = g.index.getX(i) + b; else for (let i = 0; i < c; i++) idx[o++] = i + b; b += c; g.dispose(); }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
