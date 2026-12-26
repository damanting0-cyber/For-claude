import { addMonths, toDay } from './format';

/** asset: 현재 있는 돈, income: 들어올 돈, debt: 나갈 돈 (저장 호환을 위해 기존 이름 유지) */
export const KINDS = ['asset', 'income', 'debt'] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABEL: Record<Kind, string> = { asset: '현재 있는 돈', income: '들어올 돈', debt: '나갈 돈' };
export interface Item {
  id: string;
  name: string;
  kind: Kind;
  category: string;
}
/** 특정 날짜의 전체 항목 잔액. 부채도 양수로 저장한다. */
export interface Snapshot {
  date: string;
  values: Record<string, number>;
}
export interface Data {
  items: Item[];
  snapshots: Snapshot[]; // 날짜 오름차순, 날짜당 하나
  goal: number | null;
  sample?: boolean;
}

// 백업 코드가 분류를 번호로 저장하므로 순서를 바꾸지 말고 끝에만 추가한다.
export const CATEGORIES: Record<Kind, string[]> = {
  asset: ['예금·현금', '주식·펀드', '부동산', '전세·보증금', '연금', '코인', '기타 자산'],
  income: ['급여·상여', '빌려준 돈', '환급금', '받을 보증금', '기타 수입'],
  debt: ['주택담보대출', '전세대출', '신용대출', '카드', '기타 부채', '고정지출', '세금', '빌린 돈'],
};
export const MAX_AMOUNT = 1e14;

export const empty = (): Data => ({ items: [], snapshots: [], goal: null });
export const latest = (d: Data): Snapshot | undefined => d.snapshots[d.snapshots.length - 1];

export function totals(d: Data, s: Snapshot | undefined) {
  const sum: Record<Kind, number> = { asset: 0, income: 0, debt: 0 };
  for (const it of d.items) sum[it.kind] += s?.values[it.id] ?? 0;
  return { ...sum, net: sum.asset + sum.income - sum.debt };
}

export interface Point {
  d: number;
  v: number;
}
export const netSeries = (d: Data): Point[] =>
  d.snapshots.map((s) => ({ d: toDay(s.date), v: totals(d, s).net }));

/** 해당 날짜에 이어 쓸 잔액: 그날 → 직전 → 직후 기록 순 */
export function valuesFor(d: Data, date: string): Record<string, number> {
  const before = d.snapshots.filter((s) => s.date <= date).pop();
  const s = before ?? d.snapshots[0];
  return s ? { ...s.values } : {};
}

export function putSnapshot(d: Data, date: string, values: Record<string, number>): Data {
  const snapshots = d.snapshots.filter((s) => s.date !== date);
  snapshots.push({ date, values });
  snapshots.sort((a, b) => (a.date < b.date ? -1 : 1));
  return { ...d, snapshots };
}

export function removeItem(d: Data, id: string): Data {
  return {
    ...d,
    items: d.items.filter((i) => i.id !== id),
    snapshots: d.snapshots.map((s) => {
      const values = { ...s.values };
      delete values[id];
      return { ...s, values };
    }),
  };
}

/** 마지막 기록에서 n개월 안의 기록. 하나뿐이면 비교할 수 있게 직전 기록도 넣는다. */
export function within(points: Point[], months: number | null): Point[] {
  if (!months || points.length < 2) return points;
  const end = new Date(points[points.length - 1].d * 86_400_000).toISOString().slice(0, 10);
  const start = toDay(addMonths(end, -months));
  const i = points.findIndex((p) => p.d >= start);
  return points.slice(Math.min(i, points.length - 2));
}

/* ---------- 백업 ---------- */

const APP = 'networth-backup';

export const serialize = (d: Data, exportedAt = new Date().toISOString()) =>
  JSON.stringify({ app: APP, version: 1, exportedAt, data: d }, null, 2);

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isAmount = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && Math.abs(x) <= MAX_AMOUNT;
const isDate = (x: unknown): x is string => {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const t = Date.parse(x + 'T00:00:00Z');
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === x;
};

/** 백업 파일을 검사해 읽는다. 하나라도 이상하면 기존 데이터를 지키기 위해 전체를 거부한다. */
export function parseBackup(text: string): Data {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('파일을 읽을 수 없어요. 순자산 백업 파일(.json)인지 확인해 주세요.');
  }
  if (!isObj(raw) || raw.app !== APP || !isObj(raw.data)) throw new Error('순자산 백업 파일이 아니에요.');
  if (raw.version !== 1) throw new Error('더 새로운 버전에서 만든 백업이에요. 앱을 새로고침한 뒤 다시 시도해 주세요.');
  return checkData(raw.data);
}

/** 읽어온 데이터의 모양과 값을 검사한다. */
export function checkData(input: object): Data {

  const bad = () => new Error('백업 파일이 손상됐어요. 다른 백업 파일을 선택해 주세요.');
  const { items, snapshots, goal, sample } = input as Record<string, unknown>;
  if (!Array.isArray(items) || !Array.isArray(snapshots)) throw bad();

  const ids = new Set<string>();
  const outItems = items.map((i: unknown): Item => {
    if (!isObj(i) || typeof i.id !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(i.id) || ids.has(i.id)) throw bad();
    if (typeof i.name !== 'string' || typeof i.category !== 'string') throw bad();
    if (!KINDS.includes(i.kind as Kind)) throw bad();
    ids.add(i.id);
    return { id: i.id, name: i.name, kind: i.kind as Kind, category: i.category };
  });
  const dates = new Set<string>();
  const outSnaps = snapshots.map((s: unknown): Snapshot => {
    if (!isObj(s) || !isDate(s.date) || dates.has(s.date) || !isObj(s.values)) throw bad();
    dates.add(s.date);
    const values: Record<string, number> = {};
    for (const [k, v] of Object.entries(s.values)) {
      if (!ids.has(k) || !isAmount(v)) throw bad();
      values[k] = v;
    }
    return { date: s.date, values };
  });
  outSnaps.sort((a, b) => (a.date < b.date ? -1 : 1));
  if (goal != null && !(isAmount(goal) && goal >= 0)) throw bad();
  return { items: outItems, snapshots: outSnaps, goal: goal || null, ...(sample === true && { sample: true }) };
}

/* ---------- 예시 데이터 ---------- */

export function sampleData(now: string): Data {
  const items: Item[] = [
    { id: 's1', name: '생활비 통장', kind: 'asset', category: '예금·현금' },
    { id: 's2', name: '비상금 적금', kind: 'asset', category: '예금·현금' },
    { id: 's3', name: '증권 계좌', kind: 'asset', category: '주식·펀드' },
    { id: 's4', name: '퇴직연금', kind: 'asset', category: '연금' },
    { id: 's5', name: '전세 보증금', kind: 'asset', category: '전세·보증금' },
    { id: 's6', name: '전세자금대출', kind: 'debt', category: '전세대출' },
    { id: 's7', name: '이번 달 급여', kind: 'income', category: '급여·상여' },
    { id: 's8', name: '카드 결제 예정', kind: 'debt', category: '카드' },
  ];
  const stock = [2150, 2230, 2090, 2310, 2480, 2390, 2620, 2790, 2700, 2540, 2860, 3010, 3180, 3120, 3390];
  const cash = [310, 280, 340, 260, 390, 300, 350, 270, 420, 330, 290, 380, 310, 360, 340];
  const n = stock.length;
  const snapshots = stock.map((s, i) => ({
    date: addMonths(now, i - n + 1),
    values: {
      s1: cash[i] * 10_000,
      s2: (600 + i * 60) * 10_000,
      s3: s * 10_000,
      s4: (1450 + i * 38) * 10_000,
      s5: 200_000_000,
      s6: (12_000 - i * 45) * 10_000,
      s7: 3_200_000,
      s8: (90 + (i % 4) * 15) * 10_000,
    },
  }));
  return { items, snapshots, goal: 300_000_000, sample: true };
}
