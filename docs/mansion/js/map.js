// 저택 도면: 방, 문, 가구 배치 + 충돌·시야·길찾기 (화면과 무관한 순수 계산)
export const H = 3.1, DOOR_H = 2.2, T = 0.1; // 천장 높이, 문 높이, 벽 두께의 절반

export const ROOMS = [
  { id: 'foyer', name: '현관홀', x0: 7, z0: 22, x1: 16, z1: 30, floor: 'wood', wall: 0x6e3a35 },
  { id: 'hall', name: '복도', x0: 10, z0: 6, x1: 13, z1: 22, floor: 'wood', wall: 0x5d5a44 },
  { id: 'library', name: '서재', x0: 0, z0: 14, x1: 10, z1: 22, floor: 'wood', wall: 0x3d5446 },
  { id: 'dining', name: '식당', x0: 13, z0: 14, x1: 23, z1: 22, floor: 'wood', wall: 0x6b4a34 },
  { id: 'bed', name: '안방', x0: 0, z0: 6, x1: 10, z1: 14, floor: 'wood', wall: 0x5a4a66 },
  { id: 'kitchen', name: '부엌', x0: 13, z0: 6, x1: 23, z1: 14, floor: 'tile', wall: 0x7a7866, plain: 1 },
  { id: 'bath', name: '욕실', x0: 0, z0: 0, x1: 7, z1: 6, floor: 'tile', wall: 0x8a9a96, tiled: 1 },
  { id: 'altar', name: '신당', x0: 7, z0: -3, x1: 16, z1: 6, floor: 'wood', wall: 0x5c2420, plain: 1 },
  { id: 'nursery', name: '아이방', x0: 16, z0: 0, x1: 23, z1: 6, floor: 'wood', wall: 0x4e6a78 },
];

// axis 'x' = 벽이 x 방향으로 뻗음(z 고정)
export const DOORS = [
  { x: 11.5, z: 22, axis: 'x', w: 2, arch: 1 },
  { x: 11.5, z: 6, axis: 'x', w: 1.3 },
  { x: 10, z: 19, axis: 'z', w: 1.2 },
  { x: 13, z: 17, axis: 'z', w: 1.2 },
  { x: 10, z: 9, axis: 'z', w: 1.2 },
  { x: 13, z: 11, axis: 'z', w: 1.2 },
  { x: 8.5, z: 22, axis: 'x', w: 1.2 },
  { x: 14.6, z: 22, axis: 'x', w: 1.2 },
  { x: 3, z: 14, axis: 'x', w: 1.2 },
  { x: 19, z: 14, axis: 'x', w: 1.2 },
  { x: 3.5, z: 6, axis: 'x', w: 1.2 },
  { x: 7, z: 3, axis: 'z', w: 1.2 },
  { x: 16, z: 3, axis: 'z', w: 1.2 },
  { x: 20, z: 6, axis: 'x', w: 1.2 },
];
export const EXIT = { x: 11.5, z: 30, axis: 'x', w: 1.8, exit: 1 };
export const BRAZIER = { x: 11.5, z: 0.8 };
export const SPAWN = [{ x: 10.9, z: 27.6 }, { x: 12.1, z: 27.6 }];

// 가로(w)·깊이(d)·tall(시야를 막는가). 앞면이 +z, r = 90도 회전 수
export const SIZE = {
  shelf: [1.8, .42, 1], desk: [1.7, .8], chair: [.46, .46], armchair: [.85, .85], table: [4, 1.15], sideboard: [1.7, .48],
  fireplace: [1.8, .5, 1], bed: [1.8, 2.2], nightstand: [.5, .45], wardrobe: [1.3, .62, 1], vanity: [1.15, .48],
  rocker: [.65, .8], counter: [1, .62], stove: [.9, .62], island: [2, .9], cupboard: [1.1, .45, 1], barrel: [.6, .6],
  tub: [1.7, .8], basin: [.6, .45], toilet: [.42, .65], altar: [2.8, .8], brazier: [.8, .8], jar: [.6, .6], screen: [1.8, .2, 1],
  crib: [1.25, .72], horse: [.35, .95], toybox: [.9, .5], kidbed: [.95, 1.8], console: [1.2, .36], clock: [.5, .35, 1],
  plant: [.5, .5], bench: [1.4, .5],
};
export const ITEMS = [
  // 현관홀
  ['console', 7.32, 27, 1], ['clock', 15.68, 28, 3], ['bench', 15.6, 25.2, 3], ['plant', 7.55, 29.45, 0], ['plant', 15.4, 29.45, 0],
  // 복도
  ['console', 10.32, 14.4, 1], ['chair', 12.6, 20.6, 3], ['jar', 12.55, 7, 0],
  // 서재
  ['shelf', .34, 16.2, 1], ['shelf', .34, 18.05, 1], ['shelf', .34, 19.9, 1], ['shelf', 5.4, 16, 1], ['shelf', 5.4, 17.85, 1],
  ['shelf', 7.4, 16, 3], ['shelf', 7.4, 17.85, 3], ['desk', 3, 19.3, 0], ['chair', 3, 18.5, 0], ['armchair', 6.3, 20.9, 2],
  // 식당
  ['table', 18.3, 18, 0], ['chair', 17, 17, 0], ['chair', 18.3, 17.05, 0], ['chair', 19.6, 17, 0], ['chair', 17, 19, 2],
  ['chair', 18.5, 19.25, 2], ['chair', 19.6, 19, 2], ['chair', 15.85, 18, 1], ['sideboard', 22.6, 17.2, 3], ['fireplace', 18.3, 21.6, 2],
  // 안방
  ['bed', 1.3, 11.2, 1], ['nightstand', .4, 12.7, 1], ['nightstand', .4, 9.7, 1], ['wardrobe', 6.4, 13.55, 2], ['vanity', 7.6, 6.4, 0],
  ['chair', 7.6, 7, 2], ['rocker', 5.2, 9.2, 3],
  // 부엌
  ['counter', 22.55, 7.2, 3], ['basin', 22.6, 8.05, 3], ['counter', 22.55, 8.9, 3], ['stove', 22.55, 9.85, 3], ['counter', 22.55, 10.8, 3],
  ['island', 17.6, 9.9, 0], ['cupboard', 15.3, 6.38, 0], ['cupboard', 16.45, 6.38, 0], ['barrel', 22.5, 13.4, 0], ['barrel', 21.8, 13.5, 0], ['jar', 13.5, 13.5, 0],
  // 욕실
  ['tub', .6, 2.2, 1], ['basin', .36, 4.7, 1], ['toilet', 4.3, .48, 0], ['wardrobe', 6.15, .45, 0],
  // 신당
  ['altar', 11.5, -2.4, 0], ['brazier', 11.5, .8, 0], ['screen', 8.6, -2.3, 0], ['screen', 14.4, -2.3, 0], ['jar', 7.6, 5.4, 0], ['jar', 8.3, 5.5, 0], ['jar', 15.4, 5.4, 0],
  // 아이방
  ['crib', 21.9, .62, 0], ['wardrobe', 17.3, .45, 0], ['horse', 18.4, 4.2, 1], ['toybox', 22.6, 5.2, 3], ['kidbed', 22.35, 3, 0],
].map(([type, x, z, r]) => ({ type, x, z, r }));

export const HIDES = ITEMS.filter((i) => i.type === 'wardrobe');

export const WINDOWS = [[2.4, 22, 2], [23, 15.4, 3], [23, 19.2, 3], [0, 8, 1], [23, 8, 3, 1], [0, 2.2, 1, 1], [23, 3, 3], [8.6, 30, 2], [14.4, 30, 2]]
  .map(([x, z, r, high]) => ({ x, z, r, high }));

// 부적이 나올 수 있는 자리 (flat: 가구 위에 눕혀 둠)
export const PAPER_SPOTS = [
  ['foyer', 7.13, 1.5, 24.6, 1], ['foyer', 15.87, 1.5, 23.4, 3],
  ['library', 3.3, .8, 19.3, 0, 1], ['library', 5.6, 1.45, 21.87, 2],
  ['dining', 20.02, .79, 18.1, 0, 1], ['dining', 22.87, 1.5, 21, 3],
  ['bed', 8.6, 1.5, 13.87, 2], ['bed', 1.6, .69, 11.1, 0, 1],
  ['kitchen', 17.9, .95, 9.9, 0, 1], ['kitchen', 13.13, 1.5, 7.8, 1],
  ['bath', 2.7, 1.5, .13, 0], ['bath', 5.6, .02, 5.2, 0, 1],
  ['nursery', 19.6, 1.45, .13, 0], ['nursery', 22.3, .6, 3.2, 0, 1],
  ['hall', 12.87, 1.55, 13.6, 3], ['hall', 10.13, 1.55, 11.4, 1],
].map(([room, x, y, z, r, flat]) => ({ room, x, y, z, r, flat }));
export const BATTERY_SPOTS = [[7.32, .82, 26.7], [2.6, .79, 19.4], [22.55, .92, 17.4], [.4, .57, 9.7], [17, .94, 9.8], [4.4, .03, 3], [22.6, .53, 5.2], [10.32, .82, 14.6]]
  .map(([x, y, z]) => ({ x, y, z }));

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// 같은 씨앗이면 두 폰에서 똑같이 배치됨. 부적은 방마다 한 장까지만
export function layout(seed) {
  const r = rng(seed), used = new Set(), papers = [];
  for (const s of shuffle(PAPER_SPOTS, r)) if (papers.length < 5 && !used.has(s.room)) { used.add(s.room); papers.push(s); }
  return { papers, batteries: shuffle(BATTERY_SPOTS, r).slice(0, 5) };
}

export function edges(room) { // 방의 네 변: r = 안쪽을 향하는 방향
  return [
    { axis: 'x', c: room.z0, a: room.x0, b: room.x1, r: 0 }, { axis: 'x', c: room.z1, a: room.x0, b: room.x1, r: 2 },
    { axis: 'z', c: room.x0, a: room.z0, b: room.z1, r: 1 }, { axis: 'z', c: room.x1, a: room.z0, b: room.z1, r: 3 },
  ];
}
export function doorsOn(e) {
  return [...DOORS, EXIT].filter((d) => d.axis === e.axis && (e.axis === 'x' ? d.z === e.c && d.x > e.a && d.x < e.b : d.x === e.c && d.z > e.a && d.z < e.b))
    .map((d) => { const m = e.axis === 'x' ? d.x : d.z; return { d, a: m - d.w / 2, b: m + d.w / 2 }; }).sort((p, q) => p.a - q.a);
}

export const BOXES = []; // [x0,z0,x1,z1,시야막음]
const seen = new Set();
for (const room of ROOMS) for (const e of edges(room)) {
  let s = e.a - T;
  const push = (a, b) => {
    if (b - a < .01) return;
    const bx = e.axis === 'x' ? [a, e.c - T, b, e.c + T, 1] : [e.c - T, a, e.c + T, b, 1], k = bx.join();
    if (!seen.has(k)) { seen.add(k); BOXES.push(bx); }
  };
  for (const o of doorsOn(e)) if (!o.d.exit) { push(s, o.a); s = o.b; }
  push(s, e.b + T);
}
for (const i of ITEMS) {
  const [w, d, tall] = SIZE[i.type], q = i.r % 2, hx = (q ? d : w) / 2, hz = (q ? w : d) / 2;
  BOXES.push([i.x - hx, i.z - hz, i.x + hx, i.z + hz, tall ? 1 : 0]);
}

export function collide(p, rad) { // p를 벽·가구 밖으로 밀어냄
  for (let k = 0; k < 3; k++) for (const b of BOXES) {
    const cx = Math.max(b[0], Math.min(p.x, b[2])), cz = Math.max(b[1], Math.min(p.z, b[3]));
    let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
    if (d2 >= rad * rad) continue;
    if (d2 > 1e-9) { const d = Math.sqrt(d2), f = (rad - d) / d; p.x += dx * f; p.z += dz * f; } else {
      const o = [p.x - b[0], b[2] - p.x, p.z - b[1], b[3] - p.z], m = o.indexOf(Math.min(...o));
      if (m === 0) p.x = b[0] - rad; else if (m === 1) p.x = b[2] + rad; else if (m === 2) p.z = b[1] - rad; else p.z = b[3] + rad;
    }
  }
  return p;
}
function hit(b, ax, az, bx, bz, pad = 0) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
  for (const [o, d, lo, hi] of [[ax, dx, b[0] - pad, b[2] + pad], [az, dz, b[1] - pad, b[3] + pad]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return false; continue; }
    let u = (lo - o) / d, v = (hi - o) / d; if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false;
  }
  return true;
}
// doorOpen: 문 번호별 열린 정도 (닫힌 문은 시야를 막음)
export function sight(ax, az, bx, bz, doorOpen) {
  for (const b of BOXES) if (b[4] && hit(b, ax, az, bx, bz)) return false;
  if (doorOpen) for (let i = 0; i < DOORS.length; i++) {
    const d = DOORS[i]; if (d.arch || doorOpen[i] > .35) continue;
    const w = d.w / 2, b = d.axis === 'x' ? [d.x - w, d.z - .03, d.x + w, d.z + .03] : [d.x - .03, d.z - w, d.x + .03, d.z + w];
    if (hit(b, ax, az, bx, bz)) return false;
  }
  return true;
}
const clearWalk = (ax, az, bx, bz) => { for (const b of BOXES) if (hit(b, ax, az, bx, bz, .27)) return false; return true; };
export const roomAt = (x, z) => ROOMS.find((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) || ROOMS[0];

// ---- 길찾기: 0.5m 격자 A*
const G = .5, GX = 46, GZ = 66, OZ = -3, free = new Uint8Array(GX * GZ);
const px = (i) => (i % GX + .5) * G, pz = (i) => ((i / GX | 0) + .5) * G + OZ;
for (let i = 0; i < free.length; i++) {
  const x = px(i), z = pz(i);
  free[i] = ROOMS.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) && !BOXES.some((b) => { const dx = x - Math.max(b[0], Math.min(x, b[2])), dz = z - Math.max(b[1], Math.min(z, b[3])); return dx * dx + dz * dz < .28 * .28; }) ? 1 : 0;
}
export function nearestFree(x, z) {
  let best = -1, bd = 1e9;
  for (let i = 0; i < free.length; i++) if (free[i]) { const d = (px(i) - x) ** 2 + (pz(i) - z) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
export function findPath(ax, az, bx, bz) {
  const s = nearestFree(ax, az), g = nearestFree(bx, bz);
  const cost = new Float32Array(free.length).fill(1e9), from = new Int32Array(free.length).fill(-1), done = new Uint8Array(free.length);
  const h = (i) => Math.hypot(px(i) - px(g), pz(i) - pz(g)), open = [s]; cost[s] = 0;
  while (open.length) {
    let k = 0; for (let j = 1; j < open.length; j++) if (cost[open[j]] + h(open[j]) < cost[open[k]] + h(open[k])) k = j;
    const c = open[k]; open[k] = open[open.length - 1]; open.pop();
    if (c === g) break; if (done[c]) continue; done[c] = 1;
    const cx = c % GX, cz = c / GX | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= GX || nz >= GZ) continue;
      const n = nz * GX + nx; if (!free[n] || done[n]) continue;
      if (dx && dz && !(free[cz * GX + nx] && free[nz * GX + cx])) continue;
      const v = cost[c] + (dx && dz ? .7071 : .5); if (v < cost[n] - 1e-6) { cost[n] = v; from[n] = c; open.push(n); }
    }
  }
  if (from[g] < 0 && g !== s) return null;
  const cells = []; for (let c = g; c >= 0; c = from[c]) cells.push({ x: px(c), z: pz(c) });
  cells.reverse();
  const out = []; let i = 0; // 곧장 갈 수 있는 구간은 펴기
  while (i < cells.length - 1) { let j = cells.length - 1; while (j > i + 1 && !clearWalk(cells[i].x, cells[i].z, cells[j].x, cells[j].z)) j--; out.push(cells[j]); i = j; }
  return out.length ? out : [{ x: px(g), z: pz(g) }];
}
