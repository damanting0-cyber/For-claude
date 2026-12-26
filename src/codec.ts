/**
 * 백업 코드: 복사해 붙여넣는 글자 수를 최소로 만드는 전용 압축.
 *
 * 1. 구조를 버린다. 키 이름, 항목 id는 저장하지 않고 분류는 번호로 적는다.
 * 2. 날짜는 간격만, 금액은 항목별 공약수로 나눈 뒤 직전 기록과의 차이만 적는다.
 * 3. 그 결과를 적응형 산술 부호화(range coding)로 압축한다. 변동 없는 금액은 1비트 미만이 된다.
 * 4. 인쇄 가능한 91개 문자(basE91)로 옮긴다. base64보다 약 8% 짧다.
 * 맨 뒤 CRC-32로 일부만 복사된 코드를 걸러낸다.
 */
import { CATEGORIES, KINDS, checkData, type Data, type Item } from './model';
import { fromDay, toDay } from './format';

export const PREFIX = 'N2';
// N1은 '0원'과 '기록 없음'을 구분하지 않던 이전 형식. 계속 읽을 수 있어야 한다.
const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,./:;<=>?@[]^_`{|}~"';

const damaged = () => new Error('백업 코드가 잘렸거나 손상됐어요. 처음부터 끝까지 다시 복사해 주세요.');

/* ---------- basE91 ---------- */
function toText(bytes: Uint8Array): string {
  let b = 0, n = 0, out = '';
  for (const byte of bytes) {
    b |= byte << n;
    n += 8;
    if (n > 13) {
      let v = b & 8191;
      if (v > 88) { b >>>= 13; n -= 13; }
      else { v = b & 16383; b >>>= 14; n -= 14; }
      out += ALPHABET[v % 91] + ALPHABET[Math.floor(v / 91)];
    }
  }
  if (n) {
    out += ALPHABET[b % 91];
    if (n > 7 || b > 90) out += ALPHABET[Math.floor(b / 91)];
  }
  return out;
}

function fromText(text: string): Uint8Array {
  let b = 0, n = 0, v = -1;
  const out: number[] = [];
  for (const ch of text) {
    const c = ALPHABET.indexOf(ch);
    if (c < 0) throw damaged();
    if (v < 0) { v = c; continue; }
    v += c * 91;
    b |= v << n;
    n += (v & 8191) > 88 ? 13 : 14;
    do { out.push(b & 255); b >>>= 8; n -= 8; } while (n > 7);
    v = -1;
  }
  if (v >= 0) out.push((b | (v << n)) & 255);
  return Uint8Array.from(out);
}

function crc32(bytes: Uint8Array): number {
  let c = ~0;
  for (const byte of bytes) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

/* ---------- 적응형 산술 부호화 (LZMA 방식) ---------- */
type Probs = Map<number, number>;
const HALF = 1024;

class Encoder {
  private low = 0;
  private range = 0xffffffff;
  private cache = 0;
  private pending = 1;
  private out: number[] = [];
  private p: Probs = new Map();

  bit(ctx: number, bit: number) {
    const p = this.p.get(ctx) ?? HALF;
    const bound = (this.range >>> 11) * p;
    if (bit) { this.low += bound; this.range -= bound; this.p.set(ctx, p - (p >>> 4)); }
    else { this.range = bound; this.p.set(ctx, p + ((2048 - p) >>> 4)); }
    while (this.range < 0x1000000) { this.range = (this.range * 256) >>> 0; this.shift(); }
  }
  private shift() {
    if (this.low < 0xff000000 || this.low > 0xffffffff) {
      const carry = this.low > 0xffffffff ? 1 : 0;
      let byte = this.cache;
      do { this.out.push((byte + carry) & 255); byte = 255; } while (--this.pending);
      this.cache = Math.floor(this.low / 0x1000000) & 255;
    }
    this.pending++;
    this.low = (this.low % 0x1000000) * 256;
  }
  finish(): Uint8Array {
    for (let i = 0; i < 5; i++) this.shift();
    // 첫 바이트는 항상 0이고, 끝의 0은 복원할 때 채워지므로 뺀다.
    let end = this.out.length;
    while (end > 1 && this.out[end - 1] === 0) end--;
    return Uint8Array.from(this.out.slice(1, end));
  }
}

class Decoder {
  private range = 0xffffffff;
  private code = 0;
  private pos = 0;
  private p: Probs = new Map();
  constructor(private buf: Uint8Array) {
    for (let i = 0; i < 4; i++) this.code = this.code * 256 + this.next();
  }
  private next() { return this.buf[this.pos++] ?? 0; }
  bit(ctx: number): number {
    const p = this.p.get(ctx) ?? HALF;
    const bound = (this.range >>> 11) * p;
    let bit: number;
    if (this.code < bound) { this.range = bound; this.p.set(ctx, p + ((2048 - p) >>> 4)); bit = 0; }
    else { this.code -= bound; this.range -= bound; this.p.set(ctx, p - (p >>> 4)); bit = 1; }
    while (this.range < 0x1000000) {
      this.range = (this.range * 256) >>> 0;
      this.code = (this.code * 256 + this.next()) >>> 0;
    }
    return bit;
  }
}

/* 부호화와 복원이 같은 코드를 쓰도록, bit()는 쓸 때는 값을 넣고 읽을 때는 값을 돌려준다. */
type Bit = (ctx: number, bit?: number) => number;

/** 0 이상의 정수. 비트 길이를 먼저, 그다음 아래 비트를 적는다. kind마다 확률을 따로 배운다. */
function uint(bit: Bit, kind: number, value = 0): number {
  const base = kind * 10000;
  let len = 0;
  while (value >= 2 ** len) len++;
  let node = 1;
  for (let i = 5; i >= 0; i--) node = node * 2 + bit(base + node, (len >> i) & 1);
  len = node - 64;
  if (len > 53) throw damaged();
  let v = len ? 1 : 0;
  for (let i = len - 2; i >= 0; i--) v = v * 2 + bit(base + 100 + len * 60 + i, Math.floor(value / 2 ** i) % 2);
  return v;
}

function text(bit: Bit, value = ''): string {
  const bytes = new TextEncoder().encode(value);
  const len = uint(bit, 20, bytes.length);
  if (len > 1000) throw damaged();
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    let node = 1;
    for (let k = 7; k >= 0; k--) node = node * 2 + bit(300000 + node, ((bytes[i] ?? 0) >> k) & 1);
    out[i] = node - 256;
  }
  return new TextDecoder().decode(out);
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/** 데이터를 쓰거나(input 있음) 읽는다(input 없음). */
function walk(bit: Bit, v2: boolean, input?: Data): Data {
  const goal = uint(bit, 1, input?.goal ?? 0);
  const sample = bit(2, input?.sample ? 1 : 0);

  const count = uint(bit, 3, input?.items.length);
  if (count > 500) throw damaged();
  const items: Item[] = [];
  for (let i = 0; i < count; i++) {
    const it = input?.items[i];
    const kind = KINDS[uint(bit, 4, it && KINDS.indexOf(it.kind))];
    if (!kind) throw damaged();
    const known = it ? CATEGORIES[kind].indexOf(it.category) + 1 : 0;
    const index = uint(bit, 5, known);
    const category = index ? CATEGORIES[kind][index - 1] : text(bit, it?.category);
    if (category === undefined) throw damaged();
    const same = bit(6, it && it.name === it.category ? 1 : 0);
    const name = same ? category : text(bit, it?.name);
    items.push({ id: 'r' + i, name, kind, category });
  }

  const n = uint(bit, 7, input?.snapshots.length);
  if (n > 10000 || n * count > 500000) throw damaged();
  const days: number[] = [];
  for (let i = 0; i < n; i++) {
    const day = input ? toDay(input.snapshots[i].date) : 0;
    if (i === 0) days.push(uint(bit, 8, day));
    else days.push(days[i - 1] + 1 + uint(bit, 9, input ? day - toDay(input.snapshots[i - 1].date) - 1 : 0));
    if (days[i] > 100000) throw damaged();
  }

  const values: Record<string, number>[] = days.map(() => ({}));
  items.forEach((item, i) => {
    const column = input?.snapshots.map((s) => s.values[input.items[i].id]);
    let unit = column?.reduce<number>((u, v) => gcd(u, v ?? 0), 0) ?? 0;
    let zeros = 0;
    while (unit && unit % 10 === 0) { unit /= 10; zeros++; }
    zeros = uint(bit, 10, zeros);
    unit = uint(bit, 11, unit) * 10 ** zeros;
    if (!unit && !v2) return;
    let prev = 0;
    let wasSame = 0;
    let had = 0;
    for (let k = 0; k < n; k++) {
      if (v2) {
        // 기록이 있는 칸인지 먼저 적는다
        const has = bit(17 + had, column && column[k] !== undefined ? 1 : 0);
        had = has;
        if (!has) continue;
        if (!unit) { values[k][item.id] = 0; continue; }
      }
      const delta = column && column[k] !== undefined ? column[k]! / unit - prev : column ? -prev : 0;
      const same = bit(12 + wasSame, delta === 0 ? 1 : 0);
      if (!same) {
        const down = bit(14, delta < 0 ? 1 : 0);
        const size = uint(bit, k ? 15 : 16, Math.abs(delta) - 1) + 1;
        prev += down ? -size : size;
      }
      wasSame = same;
      if (v2 || prev) values[k][item.id] = prev * unit;
    }
  });

  return {
    items,
    snapshots: days.map((d, i) => ({ date: fromDay(d), values: values[i] })),
    goal: goal || null,
    ...(sample ? { sample: true } : {}),
  };
}

export function encodeBackup(data: Data): string {
  const enc = new Encoder();
  walk((ctx, b = 0) => (enc.bit(ctx, b), b), true, data);
  const body = enc.finish();
  const out = new Uint8Array(body.length + 4);
  out.set(body);
  new DataView(out.buffer).setUint32(body.length, crc32(body));
  return PREFIX + toText(out);
}

export function decodeBackup(code: string): Data {
  const clean = code.replace(/[\s\u200B-\u200D\uFEFF]/g, ''); // 줄바꿈과 보이지 않는 문자는 무시
  const v2 = clean.startsWith(PREFIX);
  if (!v2 && !clean.startsWith('N1')) throw new Error('순자산 백업 코드가 아니에요. ‘N2’ 또는 ‘N1’로 시작하는 전체 글자를 붙여넣어 주세요.');
  const bytes = fromText(clean.slice(PREFIX.length));
  if (bytes.length < 4) throw damaged(); // 내용이 모두 0이면 CRC만 남는다
  const body = bytes.subarray(0, -4);
  if (new DataView(bytes.buffer, bytes.length - 4).getUint32(0) !== crc32(body)) throw damaged();
  const dec = new Decoder(body);
  return checkData(walk((ctx) => dec.bit(ctx), v2));
}
