import { describe, expect, it } from 'vitest';
import { decodeBackup, encodeBackup } from '../src/codec';
import { today } from '../src/format';
import {
  carry, empty, fromTracker, mergeData, removeFromDate, renameItem, reorder, setValue, totals, type Data,
} from '../src/model';

const base: Data = {
  items: [
    { id: 'a', name: '통장', kind: 'asset', category: '예금·현금' },
    { id: 'b', name: '빚', kind: 'asset', category: '기타 자산' },
    { id: 'z', name: '빈칸', kind: 'asset', category: '기타 자산' },
  ],
  snapshots: [
    { date: '2026-01-01', values: { a: 100, b: -500, z: 0 } },
    { date: '2026-01-03', values: { a: 0 } },
  ],
  goal: null,
};
const rows = (d: Data) => d.snapshots.map((s) => [s.date, ...d.items.map((i) => s.values[i.id] ?? null)]);

describe('0원·기록 없음·마이너스', () => {
  it('백업 코드가 그대로 보존한다', () => {
    expect(rows(decodeBackup(encodeBackup(base)))).toEqual(rows(base));
  });
  it('이전 N1 코드를 계속 읽는다', () => {
    // 이전 버전이 빈 데이터에 만들던 코드
    expect(decodeBackup('N1' + encodeBackup(empty()).slice(2)).items).toEqual([]);
  });
  it('총액이 음수여도 된다', () => expect(totals(base, base.snapshots[0]).net).toBe(-400));
});

describe('편집', () => {
  it('값을 지우면 기록 없음, 0은 0원', () => {
    expect(setValue(base, '2026-01-03', 'a', null).snapshots).toHaveLength(1);
    expect(setValue(base, '2026-01-03', 'b', 0).snapshots[1].values).toEqual({ a: 0, b: 0 });
  });
  it('밀어서 삭제하면 그 날짜에서만 빠지고, 마지막이면 항목도 지운다', () => {
    expect(removeFromDate(base, '2026-01-03', 'a').items).toHaveLength(3);
    expect(removeFromDate(base, '2026-01-01', 'b').items.map((i) => i.id)).toEqual(['a', 'z']);
  });
  it('선택한 날부터만 이름 바꾸기', () => {
    const d = renameItem(base, 'a', '새 통장', '2026-01-03');
    expect(d.items.map((i) => i.name)).toEqual(['통장', '새 통장', '빚', '빈칸']);
    expect(d.snapshots[0].values.a).toBe(100);
    expect(d.snapshots[1].values.a).toBeUndefined();
    expect(d.snapshots[1].values[d.items[1].id]).toBe(0);
    expect(renameItem(base, 'a', '새 통장').items).toHaveLength(3);
  });
  it('순서 바꾸기', () => expect(reorder(base, ['z', 'a', 'b']).items.map((i) => i.id)).toEqual(['z', 'a', 'b']));
  it('이어받기는 덮어쓰지 않는다', () => {
    expect(carry(base, '2026-01-03')!.snapshots[1].values).toEqual({ a: 0, b: -500, z: 0 });
    expect(carry(base, '2026-01-01')).toBeNull();
    expect(carry(carry(base, '2026-01-05')!, '2026-01-05')).toBeNull();
  });
  it('합치기', () => {
    const inc: Data = { items: [{ id: 'x', name: '통장', kind: 'asset', category: '예금·현금' }], snapshots: [{ date: '2026-01-02', values: { x: 7 } }], goal: null };
    const m = mergeData(base, inc);
    expect(m.items).toHaveLength(3);
    expect(m.snapshots.map((s) => s.values.a)).toEqual([100, 7, 0]);
  });
});

describe('예전 v2·v3 백업', () => {
  const src = { c: ['가', '나'], s: { '261226': [0, -3000], '261225': [5] } };
  it('v3: 0은 0원, null과 생략은 기록 없음', () => {
    expect(rows(fromTracker({ v: 3, ...src }))).toEqual([['2026-12-25', 5, null], ['2026-12-26', 0, -3000]]);
  });
  it('v2: 0은 기록 없음', () => expect(rows(fromTracker({ v: 2, ...src }))[1]).toEqual(['2026-12-26', null, -3000]));
  it('이상하면 거부', () => {
    expect(() => fromTracker({ v: 3, c: ['가'], s: { '261332': [1] } })).toThrow();
    expect(() => fromTracker({ v: 3, c: ['가'], s: { '261201': [1, 2] } })).toThrow();
  });
});

it('오늘은 한국 시간 기준', () => expect(today(new Date('2026-12-25T15:30:00Z'))).toBe('2026-12-26'));
