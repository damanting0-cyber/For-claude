export const DAY = 86_400_000;
/** 'YYYY-MM-DD' ↔ 일(day) 번호. 시간대 영향을 받지 않도록 UTC로 계산한다. */
export const toDay = (date: string) => Date.parse(date + 'T00:00:00Z') / DAY;
export const fromDay = (day: number) => new Date(Math.round(day) * DAY).toISOString().slice(0, 10);

const seoul = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
/** 한국 시간 기준 오늘 */
export const today = (now = new Date()) => seoul.format(now);

/** 말일을 넘지 않게 달을 더한다. (1/31 + 1개월 = 2/28) */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

export const won = (n: number) => Math.round(n).toLocaleString('ko-KR') + '원';

/** 1억 2,345만원 — 만원 단위로 반올림해 읽기 쉽게 */
export function wonShort(n: number): string {
  const sign = n < 0 ? '-' : '';
  let man = Math.round(Math.abs(n) / 10_000);
  if (man === 0) return won(n);
  const jo = Math.floor(man / 100_000_000);
  man -= jo * 100_000_000;
  const eok = Math.floor(man / 10_000);
  man -= eok * 10_000;
  const parts = [];
  if (jo) parts.push(jo.toLocaleString('ko-KR') + '조');
  if (eok) parts.push(eok.toLocaleString('ko-KR') + '억');
  if (man) parts.push(man.toLocaleString('ko-KR') + '만');
  return sign + parts.join(' ') + '원';
}

/** 축 눈금용: 1.2억, 3,000만 */
export function axisWon(n: number): string {
  const a = Math.abs(n);
  const f = (v: number, u: string) => v.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + u;
  if (a >= 1e12) return f(n / 1e12, '조');
  if (a >= 1e8) return f(n / 1e8, '억');
  if (a >= 1e4) return f(n / 1e4, '만');
  return f(n, '');
}

export function dateLong(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}
export const monthLong = (date: string) => `${+date.slice(0, 4)}년 ${+date.slice(5, 7)}월`;

/** 14 → 1년 2개월 */
export function duration(months: number): string {
  const m = Math.max(1, Math.round(months));
  const y = Math.floor(m / 12);
  return [y && `${y}년`, m % 12 && `${m % 12}개월`].filter(Boolean).join(' ');
}

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
