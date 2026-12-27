// 규칙만 (화면·통신 없음). 사람은 'h'(방장) 또는 'g'(손님)
export const MAX = 12, LIMIT = 20;
export const clean = (s) => String(s || '').normalize('NFC').replace(/\s+/g, '').slice(0, MAX);
const JY = [2, 3, 6, 7, 12, 17, 20]; // ㅑㅒㅕㅖㅛㅠㅣ
export function heads(c) { // 두음법칙: 력 → 력·역, 락 → 락·낙, 녀 → 녀·여
  const k = c.charCodeAt(0) - 44032; if (k < 0 || k > 11171) return [c]; const a = k / 588 | 0, v = (k % 588) / 28 | 0, y = JY.includes(v), to = a === 5 ? (y ? 11 : 2) : a === 2 && y ? 11 : -1;
  return to < 0 ? [c] : [c, String.fromCharCode(44032 + to * 588 + k % 588)];
}
export const other = (p) => (p === 'h' ? 'g' : 'h');
// g 몇 번째 판, f 먼저 하는 사람, ch 이어진 단어들, ov 끝난 까닭 {k: 그때 단어 수, lo: 진 사람, why}, pd 봐준 차례, sc 이긴 수
export const fresh = (g = 1, f = 'h', sc = [0, 0]) => ({ g, f, ch: [], ov: null, pd: 0, sc });
export const by = (s, i) => (i % 2 ? other(s.f) : s.f);
export const turn = (s) => by(s, s.ch.length);
export function check(w, s) {
  if (!w) return '단어를 써 주세요'; if (!/^[가-힣]+$/.test(w)) return '완성된 한글만 돼요'; if (w.length < 2) return '두 글자부터예요';
  const l = s.ch[s.ch.length - 1]; if (l && !heads(l[l.length - 1]).includes(w[0])) return `${heads(l[l.length - 1]).map((c) => `‘${c}’`).join('이나 ')}${ro(w0(l))} 시작해야 해요`;
  return s.ch.includes(w) ? '이미 나온 단어예요' : '';
}
const w0 = (l) => { const h = heads(l[l.length - 1]); return h[h.length - 1]; };
export const ro = (c) => { const t = (c.charCodeAt(0) - 44032) % 28; return t && t !== 8 ? '으로' : '로'; };
// 두 폰의 상태 합치기. 차례인 사람만 바꿀 수 있어서 긴 쪽이 언제나 최신
export function merge(s, p) {
  if (p.g > s.g) return p; if (p.g < s.g) return s; const o = { ...s }; if (p.ch.length > s.ch.length) { o.ch = p.ch; o.f = p.f; } o.pd = Math.max(s.pd, p.pd);
  o.ov = [s.ov, p.ov].find((v) => v && v.k === o.ch.length && v.k > o.pd - 1 && !(o.pd === v.k + 1)) || null; return o;
}
export const end = (s, lo, why) => ({ ...s, ov: { k: s.ch.length, lo, why } });
export const pardon = (s) => ({ ...s, ov: null, pd: s.ch.length + 1 });
export const next = (s) => fresh(s.g + 1, s.ov ? s.ov.lo : s.f, s.ov ? [s.sc[0] + (s.ov.lo === 'g'), s.sc[1] + (s.ov.lo === 'h')] : s.sc);
export function parse(d) { // 받은 값 검사
  const int = (v) => (Number.isInteger(v) && v >= 0 && v < 1e6 ? v : 0), s = d.s || {}, o = s.ov, pl = (v) => (v === 'g' ? 'g' : 'h');
  return { s: { g: int(s.g), f: pl(s.f), ch: (Array.isArray(s.ch) ? s.ch.slice(0, 2000) : []).map(clean), ov: o && ['weird', 'real', 'time', 'quit'].includes(o.why) ? { k: int(o.k), lo: pl(o.lo), why: o.why } : null, pd: int(s.pd), sc: Array.isArray(s.sc) ? [int(s.sc[0]), int(s.sc[1])] : [0, 0] }, ty: !!d.ty, md: d.md === 1 ? 1 : 0, re: Array.isArray(d.re) ? [int(d.re[0]), int(d.re[1])] : [0, 0] };
}
