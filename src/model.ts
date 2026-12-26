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
/** 특정 날짜의 항목별 금액. 0은 '0원 기록', 키가 없으면 '기록 없음'이다. 마이너스도 허용한다. */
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

/* ---------- 편집 ---------- */

let seq = 0;
export const newId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const norm = (s: string) => s.trim().toLowerCase();
export const findByName = (d: Data, name: string, except?: string) =>
  d.items.find((i) => i.id !== except && norm(i.name) === norm(name));

export const snapshotAt = (d: Data, date: string) => d.snapshots.find((s) => s.date === date);
export const dropSnapshot = (d: Data, date: string): Data => ({ ...d, snapshots: d.snapshots.filter((s) => s.date !== date) });

/** value가 null이면 그 날짜의 기록에서 뺀다. 기록이 비면 날짜도 없앤다. */
export function setValue(d: Data, date: string, id: string, value: number | null): Data {
  const values = { ...snapshotAt(d, date)?.values };
  if (value === null) delete values[id];
  else values[id] = value;
  return Object.keys(values).length ? putSnapshot(d, date, values) : dropSnapshot(d, date);
}

/** 그 날짜에서 항목을 뺀다. 어느 날짜에도 남지 않으면 항목 자체를 지운다. */
export function removeFromDate(d: Data, date: string, id: string): Data {
  const next = setValue(d, date, id, null);
  return next.snapshots.some((s) => id in s.values) ? next : removeItem(next, id);
}

/** fromDate를 주면 그 날짜부터만 새 이름을 쓴다. (이전 기록은 옛 이름의 항목으로 남는다) */
export function renameItem(d: Data, id: string, name: string, fromDate?: string): Data {
  const item = d.items.find((i) => i.id === id);
  if (!item) return d;
  if (!fromDate || !d.snapshots.some((s) => s.date < fromDate && id in s.values))
    return { ...d, items: d.items.map((i) => (i.id === id ? { ...i, name } : i)) };
  const copy: Item = { ...item, id: newId(), name };
  return {
    ...d,
    items: d.items.flatMap((i) => (i.id === id ? [i, copy] : [i])),
    snapshots: d.snapshots.map((s) => {
      if (s.date < fromDate || !(id in s.values)) return s;
      const { [id]: v, ...rest } = s.values;
      return { ...s, values: { ...rest, [copy.id]: v } };
    }),
  };
}

/** 주어진 id들이 차지하던 자리에 새 순서대로 다시 놓는다. */
export function reorder(d: Data, ids: string[]): Data {
  const moving = new Set(ids);
  const byId = new Map(d.items.map((i) => [i.id, i]));
  let k = 0;
  return { ...d, items: d.items.map((i) => (moving.has(i.id) ? byId.get(ids[k++])! : i)) };
}

/** 가장 가까운 이전 기록에서 이 날짜에 없는 항목만 가져온다. 이미 적은 금액은 덮어쓰지 않는다. */
export function carry(d: Data, date: string): Data | null {
  const prev = d.snapshots.filter((s) => s.date < date).pop();
  if (!prev) return null;
  const cur = snapshotAt(d, date)?.values ?? {};
  if (Object.keys(prev.values).every((k) => k in cur)) return null;
  return putSnapshot(d, date, { ...prev.values, ...cur });
}

/** 백업을 지금 기록에 겹친다. 같은 이름·유형의 항목은 합치고, 겹치는 칸은 백업 값을 쓴다. */
export function mergeData(cur: Data, inc: Data): Data {
  const items = [...cur.items];
  const used = new Set<string>();
  const ids = new Map<string, string>();
  for (const it of inc.items) {
    let to = items.find((i) => !used.has(i.id) && i.kind === it.kind && norm(i.name) === norm(it.name));
    if (!to) items.push((to = { ...it, id: newId() }));
    used.add(to.id);
    ids.set(it.id, to.id);
  }
  let out: Data = { items, snapshots: cur.snapshots, goal: cur.goal ?? inc.goal };
  for (const s of inc.snapshots) {
    const mapped = Object.fromEntries(Object.entries(s.values).map(([k, v]) => [ids.get(k)!, v]));
    out = putSnapshot(out, s.date, { ...snapshotAt(out, s.date)?.values, ...mapped });
  }
  return out;
}

/* ---------- 예전 '내 재산 변화' 백업 (v2, v3) ---------- */

/** {"v":3,"c":[이름…],"s":{"YYMMDD":[금액|null…]}}. v2는 0이 '기록 없음'이다. */
export function fromTracker(raw: unknown): Data {
  const bad = () => new Error('백업이 잘렸거나 손상됐어요. 처음부터 끝까지 다시 복사해 주세요.');
  if (!isObj(raw) || (raw.v !== 2 && raw.v !== 3) || !Array.isArray(raw.c) || !isObj(raw.s)) throw bad();
  if (raw.c.length > 500 || !raw.c.every((n) => typeof n === 'string')) throw bad();
  const items: Item[] = (raw.c as string[]).map((name, i) => ({ id: 't' + i, name, kind: 'asset', category: '기타 자산' }));
  const snapshots = Object.entries(raw.s).map(([key, row]) => {
    if (!/^\d{6}$/.test(key) || !Array.isArray(row) || row.length > items.length) throw bad();
    const values: Record<string, number> = {};
    row.forEach((v, i) => {
      if (v === null || (raw.v === 2 && v === 0)) return;
      values['t' + i] = v as number;
    });
    return { date: `20${key.slice(0, 2)}-${key.slice(2, 4)}-${key.slice(4)}`, values };
  });
  return checkData({ items, snapshots, goal: null });
}
