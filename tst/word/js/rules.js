// 규칙만 (화면·통신 없음)
export const MAX = 12;
export const clean = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, MAX);
export const norm = (s) => clean(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export const POOL = '바다 우주 김치 고양이 지하철 겨울 피아노 병원 축구 라면 공룡 결혼 비행기 도서관 귀신 커피 사막 군대 생일 냉장고 거울 마법 농장 시계 치과 영화 화산 로봇 할머니 수영장 편지 감옥 풍선 달 호랑이 시험 캠핑 왕 버섯 택시 눈물 해적 초콜릿 엘리베이터 태풍 인형 다이어트 은행 무지개 뱀 소방관 떡볶이 북극 유튜브 낚시 신발 이사 꿈 벚꽃 자전거'.split(' ');
export function startPair(code, g) { // 두 폰이 같은 시작 단어를 얻음
  let h = 2166136261; for (const c of code + ':' + g) h = Math.imul(h ^ c.charCodeAt(0), 16777619); const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ (h >>> 13); return (h >>> 0) / 4294967296; };
  const a = r() * POOL.length | 0, b = (a + 1 + (r() * (POOL.length - 1) | 0)) % POOL.length; return [POOL[a], POOL[b]];
}
// 한 사람의 상태: g 몇 번째 판, w 낸 단어들, n 낸 개수, ag "같은 걸로 치자"를 누른 차례(1부터), o 내가 아는 상대 단어들
export const fresh = (g = 1) => ({ g, w: [], ag: 0 });
// 보낼 내용. 상대가 아직 안 냈으면 내 단어는 빼고 "냈다"는 것만 알림
export const pack = (s, p, extra) => ({ g: s.g, n: s.w.length, w: s.w.slice(0, p.g === s.g ? p.n : 0), ag: s.ag, o: p.g === s.g ? p.w : [], ...extra });
export const rounds = (s, p) => (p.g === s.g ? Math.min(s.w.length, p.w.length) : 0);
export function matched(s, p) { const r = rounds(s, p); return r > 0 && (norm(s.w[r - 1]) === norm(p.w[r - 1]) || (s.ag === r && p.ag === r)); }
export function check(word, s, p, start) { // 낼 수 없으면 이유
  const k = norm(word); if (!k) return '단어를 써 주세요'; const r = rounds(s, p);
  if ([...s.w, ...p.w.slice(0, r), ...(start || [])].some((x) => norm(x) === k)) return '이미 나온 단어예요'; return '';
}
export function parse(d) { // 받은 값 검사
  const list = (a) => (Array.isArray(a) ? a.slice(0, 200).map(clean) : []), int = (v) => (Number.isInteger(v) && v >= 0 && v < 1e6 ? v : 0), w = list(d.w);
  return { g: int(d.g), n: Math.max(int(d.n), w.length), w, ag: int(d.ag), o: list(d.o), ty: !!d.ty, md: d.md === 1 ? 1 : 0, re: Array.isArray(d.re) ? [int(d.re[0]), int(d.re[1])] : [0, 0] };
}
