import { describe, expect, it } from 'vitest';
import { MONTH, monthsTo, trend } from '../src/forecast';
import { addMonths, duration, toDay, wonShort } from '../src/format';
import {
  empty, netSeries, parseBackup, putSnapshot, removeItem, sampleData, serialize, totals, valuesFor, within,
} from '../src/model';

describe('기록', () => {
  const d = sampleData('2026-12-26');
  it('순자산은 자산에서 부채를 뺀다', () => {
    const t = totals(d, d.snapshots[0]);
    expect(t.net).toBe(t.asset - t.debt);
    expect(t.debt).toBe(120_000_000);
  });
  it('같은 날짜는 덮어쓰고 순서를 유지한다', () => {
    let x = putSnapshot(empty(), '2026-03-01', { a: 1 });
    x = putSnapshot(x, '2026-01-01', { a: 2 });
    x = putSnapshot(x, '2026-03-01', { a: 3 });
    expect(x.snapshots.map((s) => [s.date, s.values.a])).toEqual([['2026-01-01', 2], ['2026-03-01', 3]]);
    expect(valuesFor(x, '2026-02-01').a).toBe(2);
    expect(valuesFor(x, '2025-02-01').a).toBe(2);
    expect(valuesFor(x, '2026-04-01').a).toBe(3);
  });
  it('항목 삭제는 과거 기록에서도 빠진다', () => {
    const x = removeItem(d, 's6');
    expect(totals(x, x.snapshots[0]).debt).toBe(0);
    expect(() => parseBackup(serialize(x))).not.toThrow();
  });
  it('기간 필터는 최소 두 점을 남긴다', () => {
    expect(within(netSeries(d), 6)).toHaveLength(7);
    expect(within([{ d: 0, v: 1 }, { d: 900, v: 2 }], 3)).toHaveLength(2);
  });
});

describe('예측', () => {
  const linear = Array.from({ length: 12 }, (_, i) => ({ d: i * 30, v: 1000 + i * 300 }));
  it('일정하게 늘면 그 기울기를 찾는다', () => {
    const t = trend(linear)!;
    expect(t.mid).toBeCloseTo(10);
    expect(t.low).toBeCloseTo(10);
    expect(t.high).toBeCloseTo(10);
  });
  it('튀는 값 하나에 흔들리지 않는다', () => {
    const pts = linear.map((p, i) => (i === 5 ? { ...p, v: 50_000 } : p));
    expect(trend(pts)!.mid).toBeCloseTo(10);
  });
  it('범위는 월별 변화의 편차를 반영하고, 기록이 적으면 내지 않는다', () => {
    let v = 0;
    const zigzag = Array.from({ length: 13 }, (_, i) => ({ d: i * 30, v: (v += i % 2 ? 600 : 0) }));
    const t = trend(zigzag)!;
    expect(t.hasRange).toBe(true);
    expect(t.mid).toBeCloseTo(10, 0);
    expect(t.low).toBeCloseTo(0);
    expect(t.high).toBeCloseTo(20);
    expect(trend(zigzag.slice(0, 3))).toMatchObject({ hasRange: false });
  });
  it('기록이 부족하면 예측하지 않는다', () => {
    expect(trend([])).toBeNull();
    expect(trend([{ d: 0, v: 1 }, { d: 13, v: 2 }])).toBeNull();
    expect(trend([{ d: 0, v: 1 }, { d: 14, v: 15 }])!.mid).toBe(1);
  });
  it('기록이 아주 많아도 동작한다', () => {
    expect(trend(Array.from({ length: 3000 }, (_, i) => ({ d: i, v: i * 5 })))!.mid).toBeCloseTo(5);
  });
  it('목표 도달 시점', () => {
    expect(monthsTo(100, 100, 1)).toBe(0);
    expect(monthsTo(100, 0, 0)).toBeNull();
    expect(monthsTo(MONTH * 10, 0, 1)).toBeCloseTo(10);
  });
});

describe('백업', () => {
  const d = sampleData('2026-12-26');
  it('내보낸 뒤 복원하면 같다', () => expect(parseBackup(serialize(d))).toEqual(d));
  const mutate = (f: (x: any) => void) => {
    const x = JSON.parse(serialize(d));
    f(x);
    return JSON.stringify(x);
  };
  it.each([
    ['JSON 아님', 'hello'],
    ['다른 앱 파일', '{"app":"x","data":{}}'],
    ['새 버전', mutate((x) => (x.version = 2))],
    ['음수 금액', mutate((x) => (x.data.snapshots[0].values.s1 = -1))],
    ['문자 금액', mutate((x) => (x.data.snapshots[0].values.s1 = '1'))],
    ['없는 날짜', mutate((x) => (x.data.snapshots[0].date = '2026-02-30'))],
    ['중복 날짜', mutate((x) => (x.data.snapshots[0].date = x.data.snapshots[1].date))],
    ['위험한 id', mutate((x) => (x.data.items[0].id = '"><img>'))],
    ['없는 항목 참조', mutate((x) => (x.data.items.pop()))],
  ])('거부: %s', (_n, text) => expect(() => parseBackup(text)).toThrow());
});

describe('표시', () => {
  it('금액', () => {
    expect(wonShort(123_450_000)).toBe('1억 2,345만원');
    expect(wonShort(99_999_999)).toBe('1억원');
    expect(wonShort(-50_000)).toBe('-5만원');
    expect(wonShort(3000)).toBe('3,000원');
    expect(wonShort(0)).toBe('0원');
  });
  it('날짜', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-26', -14)).toBe('2025-10-26');
    expect(toDay('1970-01-02')).toBe(1);
    expect(duration(14)).toBe('1년 2개월');
    expect(duration(24)).toBe('2년');
  });
});
