import './style.css';
import { drawChart, type FuturePoint } from './chart';
import { MIN_SPAN, MONTH, monthsTo, trend } from './forecast';
import {
  addMonths, axisWon, dateLong, duration, esc, fromDay, monthLong, today, toDay, won, wonShort,
} from './format';
import {
  CATEGORIES, KINDS, KIND_LABEL, dropSnapshot, empty, findByName, fromTracker, latest, mergeData, netSeries, newId,
  parseBackup, putSnapshot, removeItem, sampleData, setValue, snapshotAt, totals, within,
  type Data, type Item, type Kind, type Point,
} from './model';
import { readAmount, showAmount, signButton, watchAmounts } from './amount';
import { openEditor, type Host } from './editor';
import { closeSheet, icon, openSheet, sheet, sheetHead, toast } from './ui';
import * as store from './store';
import { decodeBackup, encodeBackup } from './codec';

const $ = <T extends Element>(s: string, root: ParentNode = document) => root.querySelector<T>(s)!;
const view = $<HTMLElement>('#view');
const tabs = $<HTMLElement>('#tabs');

type Tab = 'home' | 'records' | 'forecast' | 'settings';
const loaded = store.load();
let data: Data = loaded.data;
/** range: -1 주, 1 월, 3 분기, 0 전체. sel·end가 undefined/''이면 가장 최근 기록 */
const ui = { tab: 'home' as Tab, range: 3, basis: 12, horizon: 60, month: '', sel: undefined as string | null | undefined, end: '', scope: '' };

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isApp = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/* ---------- 공통 ---------- */

function commit(next: Data): boolean {
  try {
    store.save(next);
  } catch {
    toast('저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.');
    return false;
  }
  data = next;
  render();
  return true;
}

const TABS: [Tab, string, string][] = [
  ['home', '홈', '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'],
  ['records', '기록', '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'],
  ['forecast', '예측', '<path d="M3 18l6-6 4 3"/><path d="M15.5 12.5l1-1M18.5 9.5l1-1M21 7l.01-.01"/>'],
  ['settings', '백업·설정', '<path d="M12 4v11M8 11l4 4 4-4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>'],
];

function delta(n: number, base?: number): string {
  const [cls, mark, word] = n > 0 ? ['up', '▲', '증가'] : n < 0 ? ['down', '▼', '감소'] : ['', '', '변동 없음'];
  if (!n) return `<span>${word}</span>`;
  const pct = base && base > 0 ? ` (${((Math.abs(n) / base) * 100).toFixed(1)}%)` : '';
  return `<span class="${cls}"><span aria-hidden="true">${mark}</span> ${wonShort(Math.abs(n))}${pct}<span class="sr"> ${word}</span></span>`;
}

function segment(name: string, options: [number, string][], value: number, label: string) {
  return `<div class="segment" role="group" aria-label="${label}">${options
    .map(([v, t]) => `<button data-act="${name}" data-v="${v}" aria-pressed="${v === value}">${t}</button>`)
    .join('')}</div>`;
}

const pointTip = (p: Point) => `<b>${wonShort(p.v)}</b><span>${dateLong(fromDay(p.d))}</span>`;

/* ---------- 홈 ---------- */

function installNote() {
  if (!isIOS || isApp) return '';
  return `<aside class="note"><b>먼저 홈 화면에 추가하세요</b>
    <p>공유 버튼에서 ‘홈 화면에 추가’를 누른 뒤, 홈 화면에서 열어 기록을 시작하세요. Safari에 적은 기록은 홈 화면 앱으로 옮겨지지 않아요.</p></aside>`;
}

const sampleNote = () =>
  data.sample
    ? `<aside class="note row"><p>예시 데이터를 보는 중이에요.</p><button class="link" data-act="clear-sample">비우고 시작</button></aside>`
    : '';

function banners() {
  let h = installNote() + sampleNote();
  if (!data.sample && data.items.length) {
    const at = store.backupAt();
    const days = at ? toDay(today()) - toDay(at) : null;
    const due = days === null ? data.snapshots.length >= 3 : days >= 14;
    if (due && !((store.snoozedUntil() ?? '') > today()))
      h += `<aside class="note row"><p>${days === null ? '아직 백업한 적이 없어요.' : `마지막 백업이 ${days}일 전이에요.`}</p>
        <span><button class="link sub" data-act="snooze">나중에</button><button class="link" data-act="copy">백업 코드 복사</button></span></aside>`;
  }
  return h;
}

const RANGES: [number, string][] = [[-1, '주'], [1, '월'], [3, '분기'], [0, '전체']];
/** 기간을 n번 옮긴 날짜 */
const shift = (date: string, n: number) => (ui.range < 0 ? fromDay(toDay(date) + 7 * n) : addMonths(date, ui.range * n));

function homeWindow() {
  const series = netSeries(data);
  const last = latest(data)?.date ?? today();
  if (!ui.range) return { series, points: series, domain: undefined, from: '', to: last };
  const to = ui.end && ui.end <= last ? ui.end : last;
  const from = shift(to, -1);
  const [a, b] = [toDay(from), toDay(to)];
  return { series, points: series.filter((p) => p.d >= a && p.d <= b), domain: [a, b] as [number, number], from, to };
}

/** 선택한 날짜. 누른 점을 다시 누르면 null */
const selected = () => (ui.sel === undefined ? latest(data)?.date ?? null : ui.sel && snapshotAt(data, ui.sel) ? ui.sel : null);

function homeView() {
  if (!data.items.length)
    return `${installNote()}<section class="empty">
      <h1>내 순자산을 한눈에</h1>
      <p>현재 있는 돈, 들어올 돈, 나갈 돈을 하나씩 추가하세요. 순자산은 자동으로 계산돼요.</p>
      <button class="primary" data-act="add">첫 항목 추가</button>
      <button class="secondary" data-act="sample">예시 데이터로 둘러보기</button>
      <button class="link" data-act="restore">백업에서 복원</button>
      <p class="fine">입력한 내용은 이 기기에만 저장되고 외부로 전송되지 않아요.</p>
    </section>`;

  const { series, points, from, to } = homeWindow();
  const date = selected();
  const snap = date ? snapshotAt(data, date) : undefined;
  const t = totals(data, snap);
  let change = '<p class="change">날짜를 선택해주세요</p>';
  if (date) {
    const day = toDay(date);
    let base = points[0] && points[0].d < day ? points[0] : undefined;
    base ??= series.filter((p) => p.d < day).pop();
    change = base
      ? `<p class="change">${dateLong(fromDay(base.d))}보다 ${delta(t.net - base.v, base.v)}</p>`
      : '<p class="change">첫 기록이에요.</p>';
  }
  const tr = trend(within(series, 12));
  const teaser = tr
    ? `<button class="teaser" data-act="tab" data-v="forecast"><span>이 추세라면 1년 뒤</span><b>${wonShort(series[series.length - 1].v + tr.mid * MONTH * 12)}</b></button>`
    : '';
  const period = ui.range ? `${from.slice(2).replace(/-/g, '.')} ~ ${to.slice(2).replace(/-/g, '.')}` : '전체 기간';

  return `${banners()}
    <header class="hero"><h1>${date ? `${dateLong(date)} 순자산` : '순자산'}</h1><p class="big">${date ? won(t.net) : '기록 없음'}</p>${change}</header>
    <dl class="split">${KINDS.map((k) => `<div><dt>${KIND_LABEL[k]}</dt><dd>${snap ? wonShort(k === 'debt' ? -t[k] || 0 : t[k]) : '−'}</dd></div>`).join('')}</dl>
    ${points.length ? '<div class="chart" id="chart"></div>' : '<div class="chart none" id="chart-empty">이 기간에는 기록이 없어요.</div>'}
    <div class="period"><button data-act="shift" data-v="-1" aria-label="이전 기간" ${ui.range && series[0] && toDay(from) > series[0].d ? '' : 'disabled'}>‹</button>
      <span>${period}</span><button data-act="shift" data-v="1" aria-label="다음 기간" ${ui.range && to < (latest(data)?.date ?? '') ? '' : 'disabled'}>›</button></div>
    ${segment('range', RANGES, ui.range, '그래프 기간')}
    <p class="fine center">점을 누르면 그날을 보고, 길게 누르면 고쳐요.</p>
    ${teaser}
    <button class="primary" data-act="edit-day" data-v="${date ?? today()}">${date && date !== today() ? '이 날짜 고치기' : '오늘 기록하기'}</button>
    <button class="secondary" data-act="add">항목 추가</button>`;
}

function setRange(v: string) {
  const end = homeWindow().to;
  ui.range = Number(v);
  ui.end = end;
  const points = homeWindow().points;
  ui.sel = points.length ? fromDay(points[points.length - 1].d) : null;
  render();
  $<HTMLElement>(`[data-act=range][data-v="${v}"]`).focus({ preventScroll: true });
}

/** 기간을 옮겨도 선택한 날짜는 그대로 둔다. */
function shiftWindow(dir: number) {
  if (!ui.range || !data.snapshots.length) return;
  ui.sel ??= ui.sel === null ? null : latest(data)!.date;
  const { from, to } = homeWindow();
  const last = latest(data)!.date;
  if (dir < 0 && from <= data.snapshots[0].date) return;
  let end = shift(to, dir);
  if (end > last) end = last;
  ui.end = end;
  render();
  document.querySelector<HTMLElement>('#chart')?.focus({ preventScroll: true });
}

/* ---------- 기록 ---------- */

function recordsView() {
  const series = netSeries(data);
  const head = `<header class="page"><h1>기록</h1></header>`;
  if (!data.items.length)
    return `${head}<p class="lead">아직 기록이 없어요. 홈에서 항목을 추가하면 첫 기록이 만들어져요.</p>
      <button class="primary" data-act="add">첫 항목 추가</button>`;

  const max = recordDate();
  const month = (ui.month ||= (latest(data)?.date ?? max).slice(0, 7));
  const byDate = new Map(series.map((p, i) => [data.snapshots[i].date, { v: p.v, diff: i ? p.v - series[i - 1].v : null }]));
  const first = `${month}-01`;
  const lead = new Date(first + 'T00:00:00Z').getUTCDay();
  const days = +fromDay(toDay(addMonths(first, 1)) - 1).slice(8);

  const cells = Array.from({ length: days }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`;
    const r = byDate.get(date);
    const cls = r ? (r.diff === null || !r.diff ? 'has' : r.diff > 0 ? 'has up' : 'has down') : '';
    const mark = !r ? '' : r.diff === null ? '시작' : r.diff ? (r.diff > 0 ? '+' : '−') + compact(Math.abs(r.diff)) : '0';
    const label = `${dateLong(date)}, ${r ? `순자산 ${won(r.v)}` + (r.diff ? `, ${won(Math.abs(r.diff))} ${r.diff > 0 ? '증가' : '감소'}` : '') : '기록 없음'}`;
    return `<button class="day ${cls}" data-act="day" data-v="${date}" aria-label="${label}" ${date === today() ? 'aria-current="date"' : ''} ${date > max && !r ? 'disabled' : ''}>
      <span>${i + 1}</span><small>${mark}</small></button>`;
  }).join('');

  const inMonth = series.filter((_, i) => data.snapshots[i].date.startsWith(month));
  const end = inMonth[inMonth.length - 1];
  const before = series.filter((_, i) => data.snapshots[i].date < first).pop() ?? inMonth[0];
  const summary = end
    ? `<dl class="split"><div><dt>월말 순자산</dt><dd>${won(end.v)}</dd></div><div><dt>이달 변화</dt><dd>${delta(end.v - before.v)}</dd></div><div><dt>기록한 날</dt><dd>${inMonth.length}일</dd></div></dl>`
    : '<p class="lead">이 달에는 기록이 없어요.</p>';

  const oldest = data.snapshots[0]?.date.slice(0, 7) ?? month;
  const arrow = (step: number, label: string, path: string, off: boolean) =>
    `<button data-act="month" data-v="${step}" aria-label="${label}" ${off ? 'disabled' : ''}>${icon(path)}</button>`;

  return `${head}
    <div class="month">${arrow(-1, '이전 달', '<path d="M15 5l-7 7 7 7"/>', false)}
      <h2 aria-live="polite">${monthLong(first)}</h2>
      ${arrow(1, '다음 달', '<path d="M9 5l7 7-7 7"/>', month >= max.slice(0, 7))}</div>
    <div class="calendar">${['일', '월', '화', '수', '목', '금', '토'].map((w) => `<span aria-hidden="true">${w}</span>`).join('')}${'<i></i>'.repeat(lead)}${cells}</div>
    ${month !== oldest && oldest < month ? `<button class="link jump" data-act="month-to" data-v="${oldest}">첫 기록이 있는 달로</button>` : ''}
    ${summary}
    <p class="fine">날짜를 누르면 그날의 잔액을 보고 고치거나 새로 기록할 수 있어요.</p>
    <button class="primary" data-act="edit-day" data-v="${today()}">오늘 기록하기</button>`;
}

/** 달력 칸에 넣는 짧은 금액: 850, 1.2만, 123만, 1.5억 */
function compact(n: number): string {
  const f = (v: number, digits: number) => v.toLocaleString('ko-KR', { maximumFractionDigits: digits });
  if (n >= 1e8) return f(n / 1e8, 1) + '억';
  if (n >= 1e4) return f(n / 1e4, n < 1e6 ? 1 : 0) + '만';
  return f(n, 0);
}

/* ---------- 예측 ---------- */

function forecastData() {
  const past = within(netSeries(data), ui.basis || null);
  const tr = trend(past);
  if (!tr) return null;
  const last = past[past.length - 1];
  const start = fromDay(last.d);
  const step = Math.max(1, Math.round(ui.horizon / 60));
  const at = (m: number): FuturePoint => {
    const d = toDay(addMonths(start, m));
    const dt = d - last.d;
    return { d, v: last.v + tr.mid * dt, lo: last.v + tr.low * dt, hi: last.v + tr.high * dt };
  };
  const future = [];
  for (let m = 0; m < ui.horizon; m += step) future.push(at(m));
  future.push(at(ui.horizon));
  return { past, tr, last, start, future, at };
}

function forecastView() {
  const f = forecastData();
  const head = `<header class="page"><h1>예측</h1></header>${sampleNote()}`;
  if (!f) {
    return `${head}<p class="lead">${MIN_SPAN}일 이상 간격을 둔 기록이 두 개 필요해요. 지난달 잔액을 추가하면 지금 바로 예측할 수 있어요.</p>
      ${data.items.length ? '<button class="primary" data-act="record-past">지난달 잔액 추가</button>' : '<button class="primary" data-act="add">첫 항목 추가</button>'}`;
  }
  const { tr, last, at } = f;
  const end = at(ui.horizon);
  const monthly = tr.mid * MONTH;
  const spanText = duration(tr.span / MONTH);
  const marks = { 12: [3, 6, 9, 12], 36: [12, 24, 36], 60: [12, 24, 36, 48, 60], 120: [12, 36, 60, 84, 120] }[ui.horizon]!;
  const short = tr.span * 2 < ui.horizon * MONTH;

  let goal = `<p>목표 금액을 정하면 도달 시점을 알려드려요.</p>`;
  if (data.goal) {
    const m = monthsTo(data.goal, last.v, tr.mid);
    const fast = monthsTo(data.goal, last.v, tr.high);
    const slow = monthsTo(data.goal, last.v, tr.low);
    const when = (x: number) => monthLong(addMonths(f.start, Math.round(x)));
    const far = (x: number | null) => x === null || x > 600;
    if (m === 0) goal = `<p class="answer">목표를 이미 달성했어요.</p>`;
    else if (m === null) goal = `<p class="answer">지금 추세로는 목표에 닿지 않아요.</p><p>목표까지 ${wonShort(data.goal - last.v)} 남았어요.</p>`;
    else
      goal = `<p class="answer">${far(m) ? '도달까지 50년 넘게 걸려요' : `${when(m)}에 도달해요`}</p>
        <p>${far(m) ? '' : `앞으로 ${duration(m)} 걸리고, `}${wonShort(data.goal - last.v)} 남았어요.${
          tr.hasRange && !far(m) && !far(fast) ? ` 빠르면 ${when(fast!)}, ${far(slow) ? '느리면 50년 넘게 걸리거나 닿지 않을 수 있어요.' : `느리면 ${when(slow!)}이에요.`}` : ''
        }</p>`;
  }

  return `${head}
    <div class="hero forecast"><p class="sub">${monthLong(fromDay(end.d))} 예상 순자산</p><p class="big">${wonShort(end.v)}</p>
      <p class="change">매달 평균 ${delta(monthly)}</p></div>
    ${segment('horizon', [[12, '1년 뒤'], [36, '3년 뒤'], [60, '5년 뒤'], [120, '10년 뒤']], ui.horizon, '예측 시점')}
    <div class="chart" id="chart"></div>
    <p class="legend"><span><i class="k-line"></i>실제</span><span><i class="k-dash"></i>예측</span>${tr.hasRange ? '<span><i class="k-band"></i>예상 범위</span>' : ''}</p>
    ${short ? `<p class="caution">기록이 ${spanText}치라서 먼 미래일수록 실제와 많이 다를 수 있어요.</p>` : ''}
    <section class="group"><h2><span>목표</span><button class="link" data-act="goal">${data.goal ? wonShort(data.goal) + ' 변경' : '목표 정하기'}</button></h2>
      <div class="goal-text">${goal}</div></section>
    <section class="group"><h2><span>시점별 예상</span></h2>
      <table><thead><tr><th>시점</th><th>예상</th><th>범위</th></tr></thead><tbody>${marks
        .map((m) => {
          const p = at(m);
          return `<tr><th scope="row">${m % 12 ? m + '개월' : m / 12 + '년'} 뒤</th><td><b>${axisShort(p.v)}</b></td><td>${tr.hasRange ? `${axisShort(p.lo)} ~ ${axisShort(p.hi)}` : '–'}</td></tr>`;
        })
        .join('')}</tbody></table></section>
    <section class="group"><h2><span>추세 계산 기준</span></h2>
      ${segment('basis', [[3, '최근 3개월'], [6, '6개월'], [12, '1년'], [0, '전체']], ui.basis, '추세 계산 기준 기간')}
      <p class="fine">기록 ${f.past.length}개(${spanText})의 변화 속도 중 중간값이 앞으로도 이어진다고 가정해요. 갑자기 튄 기록의 영향은 줄여요. ${tr.hasRange ? '예상 범위는 한 달 단위로 봤을 때 느렸던 때(하위 25%)와 빨랐던 때(상위 25%)의 속도가 계속될 경우예요.' : '석 달 이상 기록이 쌓이면 예상 범위도 보여드려요.'} 투자 수익률이나 물가는 따로 반영하지 않아요.</p></section>`;
}

const axisShort = (n: number) => axisWon(Math.round(n / 10_000) * 10_000) + (Math.abs(n) < 5000 ? '원' : '');

/* ---------- 백업·설정 ---------- */

function settingsView() {
  const at = store.backupAt();
  return `<header class="page"><h1>백업·설정</h1></header>
    <section class="group"><h2><span>백업</span></h2>
      <p>${at ? `마지막 백업: ${dateLong(at)}` : '아직 백업한 적이 없어요.'}</p>
      <p>기록은 이 기기에만 있어요. 백업 코드를 복사해 메모 앱 등에 붙여넣어 보관하세요. 코드는 암호가 아니라서 가진 사람은 누구나 복원할 수 있어요.</p>
      <label class="field"><span>복사할 범위</span><select id="scope"><option value="">전체</option>${[...new Set(data.snapshots.map((x) => x.date.slice(0, 7)))]
        .reverse()
        .map((m) => `<option value="${m}" ${ui.scope === m ? 'selected' : ''}>${monthLong(m + '-01')}</option>`)
        .join('')}</select></label>
      <button class="primary" data-act="copy" ${data.items.length ? '' : 'disabled'}>백업 코드 복사${data.items.length ? ` (${encodeBackup(scoped()).length.toLocaleString('ko-KR')}자)` : ''}</button>
      <button class="secondary" data-act="restore">백업에서 복원</button>
      <button class="link" data-act="export" ${data.items.length ? '' : 'disabled'}>파일로 저장</button>
      ${store.readUndo() ? '<button class="link" data-act="undo">복원·삭제하기 전으로 되돌리기</button>' : ''}</section>
    ${
      isApp
        ? ''
        : `<section class="group"><h2><span>아이폰 홈 화면에 추가</span></h2>
      <ol><li>Safari에서 이 페이지를 여세요.</li><li>공유 버튼을 누르세요.</li><li>‘홈 화면에 추가’를 선택하세요.</li></ol></section>`
    }
    <section class="group"><h2><span>데이터</span></h2>
      <p>항목 ${data.items.length}개, 기록 ${data.snapshots.length}개가 저장돼 있어요.</p>
      <button class="link danger" data-act="wipe" ${data.items.length ? '' : 'disabled'}>모든 데이터 삭제</button></section>`;
}

/* ---------- 렌더 ---------- */

function render() {
  view.innerHTML = { home: homeView, records: recordsView, forecast: forecastView, settings: settingsView }[ui.tab]();
  if (BUILD) view.insertAdjacentHTML('beforeend', `<p class="version">버전 ${BUILD}</p>`);
  tabs.innerHTML = TABS.map(
    ([id, label, d]) =>
      `<button data-act="tab" data-v="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>${icon(d)}<span>${label}</span></button>`,
  ).join('');
  paintChart();
}

function paintChart() {
  const el = document.querySelector<HTMLElement>('#chart');
  if (!el) return;
  if (ui.tab === 'home') {
    const { points, domain } = homeWindow();
    const date = selected();
    const l = points[points.length - 1];
    drawChart(el, {
      past: points,
      label: `순자산 추세 그래프. 마지막 값 ${wonShort(l.v)}. 좌우 화살표로 날짜 선택, Enter로 편집`,
      tooltip: pointTip,
      select: {
        domain,
        selected: date ? toDay(date) : null,
        onTap: (day) => {
          const next = fromDay(day);
          ui.sel = next === selected() ? null : next;
          render();
          $<HTMLElement>('#chart').focus({ preventScroll: true });
        },
        onHold: (day) => {
          ui.sel = fromDay(day);
          render();
          editDay(ui.sel);
        },
        onSwipe: shiftWindow,
      },
    });
  } else {
    const f = forecastData()!;
    const end = f.future[f.future.length - 1];
    drawChart(el, {
      past: f.past,
      future: f.future,
      goal: data.goal,
      label: `순자산 예측 그래프. ${monthLong(fromDay(end.d))} 예상 ${wonShort(end.v)}`,
      tooltip: (p) =>
        'lo' in p
          ? `<b>예상 ${wonShort(p.v)}</b><span>${monthLong(fromDay(p.d))}${f.tr.hasRange ? `, ${axisShort(p.lo)} ~ ${axisShort(p.hi)}` : ''}</span>`
          : pointTip(p),
    });
  }
}

/* ---------- 시트 ---------- */

const amountField = (name: string, label: string, value: number | null, signed = true) => `<label class="field amount">
  <span>${label}</span><span class="signed"><input name="${name}" data-amount inputmode="numeric" autocomplete="off" placeholder="${name === 'amount' ? '기록 없음' : '0'}" value="${showAmount(value)}"/>${signed ? signButton(label) : ''}</span>
  <small>${value ? wonShort(value) : ''}</small></label>`;

function confirmSheet(title: string, body: string, action: string, danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    openSheet(`<form>${sheetHead(esc(title))}<p>${esc(body)}</p>
      <button class="primary ${danger ? 'danger' : ''}">${esc(action)}</button><button type="button" class="secondary" data-act="close">취소</button></form>`);
    let ok = false;
    sheet.onclose = () => resolve(ok);
    $<HTMLFormElement>('form', sheet).onsubmit = (e) => {
      e.preventDefault();
      ok = true;
      closeSheet();
    };
  });
}

const host: Host = { data: () => data, commit: (d) => commit(d), itemSheet: (date, item) => itemSheet(item, date) };
const editDay = (date: string) => (data.items.length ? openEditor(host, date) : itemSheet());

const NAME_HINT: Record<Kind, string> = { asset: '예: 월급 통장', income: '예: 이번 달 급여', debt: '예: 카드 결제 예정' };

/** from이 있으면 그 날짜 팝업에서 연 것이라, 끝나면 팝업으로 돌아간다. */
function itemSheet(item?: Item, from?: string) {
  const date = from ?? recordDate();
  const kind = item?.kind ?? 'asset';
  const value = item ? (snapshotAt(data, date)?.values[item.id] ?? null) : null;
  const options = (k: Kind, sel?: string) => {
    const list = sel && !CATEGORIES[k].includes(sel) ? [sel, ...CATEGORIES[k]] : CATEGORIES[k];
    return list.map((c) => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');
  };
  openSheet(`<form>${sheetHead(item ? '항목 수정' : '항목 추가')}
    <div class="segment" role="radiogroup" aria-label="종류">${KINDS.map(
      (k) => `<label><input type="radio" name="kind" value="${k}" ${kind === k ? 'checked' : ''}/><span>${KIND_LABEL[k]}</span></label>`,
    ).join('')}</div>
    <label class="field"><span>분류</span><select name="category">${options(kind, item?.category)}</select></label>
    <label class="field"><span>이름</span><input name="name" maxlength="30" autocomplete="off" placeholder="${NAME_HINT[kind]}" value="${esc(item?.name ?? '')}"/></label>
    ${amountField('amount', `${+date.slice(5, 7)}월 ${+date.slice(8)}일 금액`, value)}
    ${
      !item && data.snapshots.some((s) => s.date < date)
        ? `<label class="check"><input type="checkbox" name="backfill"/><span>지난 기록에도 같은 금액 넣기<small>전부터 있던 항목이면 켜세요.</small></span></label>`
        : ''
    }
    <button class="primary">${item ? '저장' : '추가'}</button>
    ${item ? '<button type="button" class="link danger" data-act="delete-item">항목 삭제</button>' : ''}</form>`);
  const form = $<HTMLFormElement>('form', sheet);
  const el = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
  const getKind = () => $<HTMLInputElement>('[name=kind]:checked', form).value as Kind;
  const done = () => (from ? openEditor(host, from) : closeSheet());
  form.onchange = (e) => {
    if ((e.target as HTMLInputElement).name !== 'kind') return;
    el('category').innerHTML = options(getKind());
    el('name').placeholder = NAME_HINT[getKind()];
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const category = el('category').value;
    const name = el('name').value.trim() || category;
    if (name !== item?.name && findByName(data, name, item?.id)) return toast(`‘${name}’ 항목이 이미 있어요.`);
    const next: Item = { id: item?.id ?? newId(), name, kind: getKind(), category };
    let amount = readAmount(el('amount'));
    if (!item) amount ??= 0;
    let d: Data = { ...data, items: item ? data.items.map((i) => (i.id === item.id ? next : i)) : [...data.items, next] };
    if (!item && el('backfill')?.checked)
      d = { ...d, snapshots: d.snapshots.map((s) => ({ ...s, values: { ...s.values, [next.id]: amount! } })) };
    // 금액을 바꾸지 않았다면 기록은 건드리지 않는다
    if (!item || amount !== value) d = setValue(d, date, next.id, amount);
    if (commit(d)) {
      done();
      toast(item ? '저장했어요.' : `${next.name} 항목을 추가했어요.`);
      askPersist();
    }
  };
  const del = form.querySelector<HTMLElement>('[data-act=delete-item]');
  if (del && item)
    del.onclick = async () => {
      if (
        (await confirmSheet(`‘${item.name}’ 항목을 삭제할까요?`, '모든 날짜의 기록에서 빠져요.', '항목 삭제', true)) &&
        commit(removeItem(data, item.id))
      )
        toast('항목을 삭제했어요.');
    };
}

/** 시간대가 바뀌어도 가장 최근 기록보다 이전 날짜에 저장되지 않게 한다. */
function recordDate() {
  const t = today();
  const l = latest(data)?.date;
  return l && l > t ? l : t;
}

function goalSheet() {
  openSheet(`<form>${sheetHead('목표 순자산')}${amountField('goal', '목표 금액', data.goal, false)}
    <button class="primary">저장</button>${data.goal ? '<button type="button" class="link danger" data-act="delete-goal">목표 삭제</button>' : ''}</form>`);
  const form = $<HTMLFormElement>('form', sheet);
  form.onsubmit = (e) => {
    e.preventDefault();
    const goal = readAmount(form.elements.namedItem('goal') as HTMLInputElement);
    if (commit({ ...data, goal: goal && goal > 0 ? goal : null })) closeSheet();
  };
  const del = form.querySelector<HTMLElement>('[data-act=delete-goal]');
  if (del) del.onclick = () => commit({ ...data, goal: null }) && closeSheet();
}

/* ---------- 백업 ---------- */

function markBackup(msg: string) {
  if (!data.sample) store.setBackupAt(today());
  render();
  toast(msg);
}

function codeSheet(code: string) {
  openSheet(`<form>${sheetHead('백업 코드')}<p>아래 글자를 모두 선택해 복사하세요.</p>
    <textarea readonly rows="8" aria-label="백업 코드">${esc(code)}</textarea></form>`);
  $<HTMLTextAreaElement>('textarea', sheet).select();
}

/** iOS는 누른 직후에만 복사를 허용하므로 코드를 바로 만들어 넣는다. */
/** 고른 달의 기록만 담은 데이터 */
function scoped(): Data {
  if (!ui.scope) return data;
  const snapshots = data.snapshots.filter((x) => x.date.startsWith(ui.scope));
  if (!snapshots.length) return data;
  const items = data.items.filter((i) => snapshots.some((x) => i.id in x.values));
  return { ...data, items, snapshots };
}

function copyBackup() {
  if (ui.tab !== 'settings') ui.scope = '';
  const code = encodeBackup(scoped());
  const failed = () => codeSheet(code);
  if (!navigator.clipboard) return failed();
  navigator.clipboard
    .writeText(code)
    .then(() => markBackup(`백업 코드 ${code.length.toLocaleString('ko-KR')}자를 복사했어요. 메모에 붙여넣어 보관하세요.`), failed);
}

async function exportBackup() {
  const name = `순자산-백업-${today()}.txt`;
  const file = new File([encodeBackup(data)], name, { type: 'text/plain' });
  // 홈 화면 앱에서는 다운로드가 안 될 수 있어 iOS는 공유 시트(‘파일에 저장’)를 쓴다.
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('백업 파일을 내보내지 못했어요. 다시 시도해 주세요.');
      return;
    }
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }
  markBackup('백업 파일을 내보냈어요.');
}

/** 백업 코드, 이전 JSON 백업, '내 재산 변화' v2·v3 백업을 모두 읽는다. */
function readBackup(text: string): Data {
  const t = text.trim().replace(/^document:\s*/, '');
  if (!t.startsWith('{')) return decodeBackup(t);
  let raw: unknown;
  try {
    raw = JSON.parse(t);
  } catch {
    throw new Error('백업이 잘렸거나 손상됐어요. 처음부터 끝까지 다시 복사해 주세요.');
  }
  return (raw as { v?: unknown }).v === undefined ? parseBackup(t) : fromTracker(raw);
}

function restoreSheet(text = '') {
  openSheet(`<form>${sheetHead('백업에서 복원')}
    <label class="field"><span>백업 코드 붙여넣기</span><textarea name="code" rows="5" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="N2·N1 코드 또는 {&quot;v&quot;:3 …"></textarea></label>
    <p class="preview" role="status"></p>
    <button class="primary" name="replace" disabled>${data.items.length && !data.sample ? '전체 교체' : '복원'}</button>
    ${data.items.length && !data.sample ? '<button type="button" class="secondary" name="merge" disabled>지금 기록에 합치기</button>' : ''}
    <button type="button" class="link" data-act="import">파일에서 선택</button></form>`);
  const form = $<HTMLFormElement>('form', sheet);
  const area = $<HTMLTextAreaElement>('textarea', form);
  const buttons = [...form.querySelectorAll<HTMLButtonElement>('[name=replace], [name=merge]')];
  let next: Data | null = null;
  const check = () => {
    let message = '';
    next = null;
    if (area.value.trim())
      try {
        next = readBackup(area.value);
        const l = latest(next);
        message = `${next.snapshots.length}일치 기록, 항목 ${next.items.length}개${l ? `. ${dateLong(next.snapshots[0].date)} ~ ${dateLong(l.date)}, 마지막 순자산 ${wonShort(totals(next, l).net)}` : ''}`;
      } catch (e) {
        message = (e as Error).message;
      }
    $('.preview', form).textContent = message;
    buttons.forEach((b) => (b.disabled = !next));
  };
  area.oninput = check;
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!next) return;
    closeSheet();
    replaceAll(next, '백업을 복원했어요.');
  };
  const merge = form.querySelector<HTMLButtonElement>('[name=merge]');
  if (merge)
    merge.onclick = () => {
      if (!next) return;
      closeSheet();
      replaceAll(mergeData(data, next), '백업을 합쳤어요.');
    };
  area.value = text;
  check();
}

function importBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.txt,.json,text/plain,application/json';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (file) restoreSheet(await file.text());
  };
  input.click();
}

/** 전체를 바꾸기 전에 되돌릴 수 있도록 현재 데이터를 남긴다. */
function replaceAll(next: Data, msg: string) {
  try {
    if (data.items.length && !data.sample) store.keepUndo(data);
  } catch {
    toast('저장 공간이 부족해 중단했어요. 지금 기록은 그대로예요.');
    return;
  }
  if (commit(next)) toast(msg);
}

let asked = false;
function askPersist() {
  if (asked || !navigator.storage?.persist) return;
  asked = true;
  navigator.storage.persist().catch(() => {});
}

/* ---------- 이벤트 ---------- */

const actions: Record<string, (v: string) => void> = {
  tab: (v) => {
    ui.tab = v as Tab;
    render();
    scrollTo(0, 0);
  },
  range: setRange,
  shift: (v) => shiftWindow(Number(v)),
  basis: (v) => setUi('basis', v),
  horizon: (v) => setUi('horizon', v),
  add: () => itemSheet(),
  'edit-day': editDay,
  day: editDay,
  month: (v) => {
    showMonth(addMonths(`${ui.month}-01`, Number(v)).slice(0, 7));
    view.querySelector<HTMLElement>(`[data-act=month][data-v="${v}"]:enabled`)?.focus({ preventScroll: true });
  },
  'month-to': (v) => showMonth(v),
  'record-past': () => editDay(addMonths(today(), -1)),
  snooze: () => {
    store.snooze(fromDay(toDay(today()) + 3));
    render();
  },
  goal: goalSheet,
  close: closeSheet,
  sample: () => commit(sampleData(today())),
  'clear-sample': () => {
    commit(empty());
    actions.tab('home');
  },
  copy: copyBackup,
  restore: () => restoreSheet(),
  export: () => void exportBackup(),
  import: importBackup,
  undo: async () => {
    const prev = store.readUndo();
    if (prev && (await confirmSheet('이전 데이터로 되돌릴까요?', `항목 ${prev.items.length}개, 기록 ${prev.snapshots.length}개로 돌아가요. 지금 기록은 바뀌어요.`, '되돌리기')) && commit(prev)) {
      store.clearUndo();
      render();
      toast('되돌렸어요.');
    }
  },
  wipe: async () => {
    if (await confirmSheet('모든 데이터를 삭제할까요?', '항목과 기록, 목표가 모두 지워져요. 먼저 백업 파일을 저장해 두는 걸 권해요.', '모두 삭제', true))
      replaceAll(empty(), '모든 데이터를 삭제했어요.');
  },
};

function showMonth(month: string) {
  ui.month = month;
  render();
}

function setUi(key: 'basis' | 'horizon', v: string) {
  ui[key] = Number(v);
  render();
  $<HTMLElement>(`[data-act=${key}][data-v="${v}"]`).focus({ preventScroll: true });
}

document.addEventListener('click', (e) => {
  // 바깥쪽을 누르면 닫되, 입력 중인 팝업은 실수로 닫히지 않게 한다
  if (e.target === sheet) {
    if (!sheet.querySelector('.editor, textarea')) closeSheet();
    return;
  }
  const b = (e.target as Element).closest<HTMLElement>('[data-act]');
  if (b) actions[b.dataset.act!]?.(b.dataset.v ?? '');
});
view.addEventListener('change', (e) => {
  const t = e.target as HTMLSelectElement;
  if (t.id !== 'scope') return;
  ui.scope = t.value;
  render();
});
watchAmounts(sheet);

/* ---------- 자동 이어받기와 날짜 갱신 ---------- */

/** 오늘 기록이 없으면 직전 기록을 오늘로 복사한다. 있는 기록은 덮어쓰지 않는다. */
function autoCarry() {
  const t = today();
  const l = latest(data);
  if (data.sample || !l || l.date >= t || store.carrySkip() === t || !Object.keys(l.values).length) return;
  if (!commit(putSnapshot(data, t, { ...l.values }))) return;
  toast(`${+l.date.slice(5, 7)}월 ${+l.date.slice(8)}일 기록을 오늘로 이어받았어요.`, {
    label: '되돌리기',
    run: () => {
      store.setCarrySkip(t);
      commit(dropSnapshot(data, t));
    },
  });
}

let seenDay = today();
/** 앱을 켜 둔 채 날짜가 바뀌면 오늘을 갱신한다. 팝업에 입력 중이면 닫힌 뒤에 한다. */
function refreshDay() {
  if (today() === seenDay || sheet.open) return;
  seenDay = today();
  ui.sel = undefined;
  ui.end = '';
  ui.month = '';
  autoCarry();
  render();
}

const BUILD = document.querySelector<HTMLMetaElement>('meta[name=build]')?.content ?? '';
/** 새 버전이 배포됐으면 새로 불러온다. */
async function checkUpdate() {
  if (!BUILD || sheet.open) return;
  try {
    const html = await (await fetch(`./index.html?t=${Date.now()}`, { cache: 'no-store' })).text();
    const next = /<meta name="build" content="([^"]+)"/.exec(html)?.[1];
    // 같은 버전으로 계속 새로고침하지 않게 한 번만 시도한다
    if (next && next !== BUILD && !sheet.open && sessionStorage.getItem('networth.reloaded') !== next) {
      sessionStorage.setItem('networth.reloaded', next);
      location.reload();
    }
  } catch {
    /* 연결이 없으면 다음에 확인한다 */
  }
}

// 다른 탭에서 바꾼 내용을 반영한다
addEventListener('storage', (e) => {
  if (!store.isDataKey(e.key)) return;
  data = store.load().data;
  if (sheet.open) closeSheet();
  render();
});
let width = innerWidth;
addEventListener('resize', () => {
  if (innerWidth !== width) paintChart();
  width = innerWidth;
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  refreshDay();
  void checkUpdate();
});
setInterval(refreshDay, 30_000);
sheet.addEventListener('close', () => refreshDay());

render();
indexedDB.deleteDatabase('networth-font'); // 없앤 글꼴 기능이 저장한 파일 정리
if (loaded.damaged) toast('저장된 데이터를 읽지 못했어요. 백업에서 복원해 주세요.');
else autoCarry();
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
void checkUpdate();
