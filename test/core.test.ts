import { describe, expect, it } from 'vitest';
import { MONTH, monthsTo, trend } from '../src/forecast';
import { addMonths, duration, toDay, wonShort } from '../src/format';
import {
  empty, netSeries, parseBackup, putSnapshot, removeItem, sampleData, serialize, totals, valuesFor, within,
} from '../src/model';
import { decodeBackup, encodeBackup } from '../src/codec';

describe('기록', () => {
  const d = sampleData('2026-12-26');
  it('순자산은 자산에서 부채를 뺀다', () => {
    const t = totals(d, d.snapshots[0]);
    expect(t.net).toBe(t.asset + t.income - t.debt);
    expect(t.income).toBe(3_200_000);
    expect(t.debt).toBe(120_900_000);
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
    const x = removeItem(removeItem(d, 's6'), 's8');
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
    ['소수 금액', mutate((x) => (x.data.snapshots[0].values.s1 = 1.5))],
    ['문자 금액', mutate((x) => (x.data.snapshots[0].values.s1 = '1'))],
    ['없는 날짜', mutate((x) => (x.data.snapshots[0].date = '2026-02-30'))],
    ['중복 날짜', mutate((x) => (x.data.snapshots[0].date = x.data.snapshots[1].date))],
    ['위험한 id', mutate((x) => (x.data.items[0].id = '"><img>'))],
    ['없는 항목 참조', mutate((x) => (x.data.items.pop()))],
  ])('거부: %s', (_n, text) => expect(() => parseBackup(text)).toThrow());
});

describe('백업 코드', () => {
  const d = sampleData('2026-12-26');
  // id는 저장하지 않으므로 위치 기준으로 비교한다
  const view = (x: typeof d) => ({
    goal: x.goal,
    sample: !!x.sample,
    items: x.items.map(({ id: _, ...i }) => i),
    rows: x.snapshots.map((s) => [s.date, ...x.items.map((i) => s.values[i.id] ?? null)]),
  });
  const round = (x: typeof d) => expect(view(decodeBackup(encodeBackup(x)))).toEqual(view(x));

  it('복원하면 같다', () => {
    round(d);
    round(empty());
    round({
      items: [
        { id: 'a', name: '우리 집 🏠 "청약"', kind: 'income', category: '직접 만든 분류' },
        { id: 'b', name: '기타 부채', kind: 'debt', category: '기타 부채' },
      ],
      snapshots: [
        { date: '1999-12-31', values: { a: 1e14, b: 7 } },
        { date: '2026-01-01', values: { a: 0 } },
        { date: '2026-01-02', values: { a: 99_999_999_999_999, b: 13 } },
      ],
      goal: 1e14,
    });
  });
  it('무작위 데이터도 복원한다', () => {
    let seed = 1;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let t = 0; t < 300; t++) {
      const items = Array.from({ length: rand(6) }, (_, i) => ({
        id: 'i' + i, name: '항목' + rand(1000), kind: (['asset', 'income', 'debt'] as const)[rand(3)], category: '예금·현금',
      }));
      const snapshots = Array.from({ length: rand(20) }, (_, k) => ({
        date: addMonths('2020-01-15', k),
        values: Object.fromEntries(items.map((i) => [i.id, rand(3) ? rand(2147483646) * [1, 10000, 7][rand(3)] : 0])),
      }));
      round({ items, snapshots, goal: rand(2) ? rand(1e9) + 1 : null });
    }
  });
  it('줄바꿈이 섞여도 읽는다', () => {
    const code = encodeBackup(d).replace(/(.{20})/g, '$1\n  ');
    expect(view(decodeBackup(code))).toEqual(view(d));
  });
  it('잘리거나 바뀐 코드는 거부한다', () => {
    const code = encodeBackup(d);
    expect(() => decodeBackup(code.slice(0, -3))).toThrow();
    for (let i = 2; i < code.length; i += 7)
      expect(() => decodeBackup(code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1))).toThrow();
    expect(() => decodeBackup('안녕하세요')).toThrow();
  });
  it('JSON보다 훨씬 짧다', () => expect(encodeBackup(d).length).toBeLessThan(serialize(d).length / 10));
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
