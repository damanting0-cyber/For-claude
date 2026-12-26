import type { Point } from './model';

export const MONTH = 365.25 / 12; // 평균 한 달(일)
export const MIN_SPAN = 14; // 예측에 필요한 최소 기록 기간(일)

/** 하루당 변화량. mid는 전체 추세, low/high는 한 달 단위 변화 속도의 25%/75% 지점 */
export interface Trend {
  mid: number;
  low: number;
  high: number;
  span: number;
  /** 한 달 단위 변화가 3개 미만이면 범위를 말할 수 없다 (low = high = mid) */
  hasRange: boolean;
}

/**
 * 가중 Theil–Sen 추정. 모든 두 기록 사이의 기울기를 구해 간격이 긴 쌍일수록 크게 반영하고
 * 중앙값을 추세로 쓴다. 보너스나 급락 같은 튀는 값 하나에 예측이 끌려가지 않는다.
 */
export function trend(points: Point[]): Trend | null {
  if (points.length < 2) return null;
  const span = points[points.length - 1].d - points[0].d;
  if (span < MIN_SPAN) return null;

  // 매일 기록해도 계산량이 폭증하지 않도록 최대 200개로 솎는다.
  const step = (points.length - 1) / Math.min(points.length - 1, 199);
  const pts = Array.from({ length: Math.min(points.length, 200) }, (_, i) => points[Math.round(i * step)]);

  const slopes: { s: number; w: number }[] = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const w = pts[j].d - pts[i].d;
      slopes.push({ s: (pts[j].v - pts[i].v) / w, w });
      total += w;
    }
  slopes.sort((a, b) => a.s - b.s);
  let acc = 0;
  const mid = slopes.find(({ w }) => (acc += w) >= total / 2)!.s;

  // 예상 범위: 긴 구간의 기울기는 서로 비슷해 범위가 지나치게 좁아지므로 한 달 안팎의 변화만 본다.
  const monthly: number[] = [];
  for (let i = 0, j = 0; i < pts.length; i++) {
    while (j < pts.length && pts[j].d - pts[i].d < 28) j++;
    if (j === pts.length) break;
    monthly.push((pts[j].v - pts[i].v) / (pts[j].d - pts[i].d));
  }
  const hasRange = monthly.length >= 3 && span >= 84;
  if (!hasRange) return { mid, low: mid, high: mid, span, hasRange };
  monthly.sort((a, b) => a - b);
  const q = (p: number) => {
    const k = (monthly.length - 1) * p;
    const lo = Math.floor(k);
    return monthly[lo] + (monthly[Math.ceil(k)] - monthly[lo]) * (k - lo);
  };
  return { mid, low: Math.min(mid, q(0.25)), high: Math.max(mid, q(0.75)), span, hasRange };
}

/** 목표까지 걸리는 개월 수. 이미 넘었으면 0, 추세로 닿지 않으면 null */
export function monthsTo(goal: number, current: number, perDay: number): number | null {
  if (current >= goal) return 0;
  if (perDay <= 0) return null;
  return (goal - current) / perDay / MONTH;
}
