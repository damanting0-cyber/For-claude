import './style.css';
import { drawChart, type FuturePoint } from './chart';
import { MIN_SPAN, MONTH, monthsTo, trend } from './forecast';
import {
  addMonths, axisWon, dateLong, duration, esc, fromDay, monthLong, today, toDay, won, wonShort,
} from './format';
import {
  CATEGORIES, MAX_AMOUNT, empty, latest, netSeries, parseBackup, putSnapshot, removeItem, sampleData,
  totals, valuesFor, within, KINDS, KIND_LABEL, type Data, type Item, type Kind, type Point,
} from './model';
import * as store from './store';
import { decodeBackup, encodeBackup } from './codec';

const $ = <T extends Element>(s: string, root: ParentNode = document) => root.querySelector<T>(s)!;
const view = $<HTMLElement>('#view');
const tabs = $<HTMLElement>('#tabs');
const sheet = $<HTMLDialogElement>('#sheet');
const toastEl = $<HTMLElement>('#toast');

type Tab = 'home' | 'records' | 'forecast' | 'settings';
const loaded = store.load();
let data: Data = loaded.data;
const ui = { tab: 'home' as Tab, range: 6, basis: 12, horizon: 60, month: '', zeroOpen: false, detail: '', detailRange: 0 };

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isApp = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/* ---------- 공통 ---------- */

let toastTimer = 0;
function toast(msg: string) {
  // 열린 dialog는 항상 맨 위에 그려지므로 알림도 그 안에 넣어야 보인다
  (sheet.open ? sheet : document.body).append(toastEl);
  toastEl.textContent = msg;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('on'), 3200);
}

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

const icon = (d: string) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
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
  if (!data.sample && data.snapshots.length >= 3) {
    const at = store.backupAt();
    const days = at ? toDay(today()) - toDay(at) : null;
    if (days === null || days > 30)
      h += `<aside class="note row"><p>${days === null ? '아직 백업한 적이 없어요.' : `마지막 백업이 ${days}일 전이에요.`}</p><button class="link" data-act="copy">백업 코드 복사</button></aside>`;
  }
  return h;
}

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

  const last = latest(data);
  const t = totals(data, last);
  const pts = within(netSeries(data), ui.range || null);
  const first = pts[0];
  const change =
    pts.length > 1
      ? `<p class="change">${dateLong(fromDay(first.d))}보다 ${delta(t.net - first.v, first.v)}</p>`
      : '<p class="change">한 번 더 기록하면 변화를 볼 수 있어요.</p>';
  const tr = trend(within(netSeries(data), 12));
  const teaser = tr
    ? `<button class="teaser" data-act="tab" data-v="forecast"><span>이 추세라면 1년 뒤</span><b>${wonShort(t.net + tr.mid * MONTH * 12)}</b></button>`
    : '';

  return `${banners()}
    <header class="hero"><h1>순자산</h1><p class="big">${won(t.net)}</p>${change}</header>
    <dl class="split">${KINDS.map((k) => `<div><dt>${KIND_LABEL[k]}</dt><dd>${k === 'debt' && t[k] ? '−' : ''}${wonShort(t[k])}</dd></div>`).join('')}</dl>
    <div class="chart" id="chart"></div>
    ${segment('range', [[3, '3개월'], [6, '6개월'], [12, '1년'], [0, '전체']], ui.range, '그래프 기간')}
    ${teaser}
    <button class="primary" data-act="record">잔액 기록하기</button>
    ${KINDS.map((k) => group(k, KIND_LABEL[k], t[k])).join('')}
    ${zeroItems()}
    <button class="secondary" data-act="add">항목 추가</button>`;
}

function group(kind: Kind, title: string, total: number) {
  const values = latest(data)?.values ?? {};
  const items = data.items.filter((i) => i.kind === kind && values[i.id]);
  if (!items.length) return '';
  const cats = [...new Set(items.map((i) => i.category))]
    .map((c) => {
      const list = items.filter((i) => i.category === c).sort((a, b) => (values[b.id] ?? 0) - (values[a.id] ?? 0));
      return { c, list, sum: list.reduce((s, i) => s + (values[i.id] ?? 0), 0) };
    })
    .sort((a, b) => b.sum - a.sum);
  return `<section class="group ${kind}"><h2><span>${title}</span><span>${wonShort(total)}</span></h2>${cats
    .map(({ c, list, sum }) => {
      const pct = total ? (sum / total) * 100 : 0;
      return `<div class="cat"><div class="cat-head"><h3>${esc(c)}</h3><span>${pct > 0 && pct < 1 ? '1% 미만' : Math.round(pct) + '%'}</span></div>
        <div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div>
        ${list.map((i) => `<button class="item" data-act="detail" data-v="${i.id}"><span>${esc(i.name)}</span><b>${won(values[i.id] ?? 0)}</b></button>`).join('')}</div>`;
    })
    .join('')}</section>`;
}

/** 지금 0원인 항목은 접어 두고, 여기서 바로 지울 수 있게 한다. */
function zeroItems() {
  const values = latest(data)?.values ?? {};
  const items = data.items.filter((i) => !values[i.id]);
  if (!items.length) return '';
  return `<details class="zero" ${ui.zeroOpen ? 'open' : ''}><summary>0원 항목 ${items.length}개</summary>${items
    .map(
      (i) => `<div class="zero-row"><button class="item" data-act="detail" data-v="${i.id}"><span>${esc(i.name)}</span></button>
      <button class="link danger" data-act="delete" data-v="${i.id}" aria-label="${esc(i.name)} 삭제">삭제</button></div>`,
    )
    .join('')}</details>`;
}

async function deleteItem(item: Item) {
  const days = data.snapshots.filter((s) => s.values[item.id]).length;
  const body = days
    ? `금액이 있던 지난 기록 ${days}일에서도 빠져서 과거 순자산이 달라져요. 설정에서 되돌릴 수 있어요.`
    : '금액이 있던 기록은 없어요.';
  if (!(await confirmSheet(`‘${item.name}’ 항목을 삭제할까요?`, body, '항목 삭제', true))) return;
  try {
    store.keepUndo(data);
  } catch {
    toast('저장 공간이 부족해 삭제하지 않았어요.');
    return;
  }
  if (commit(removeItem(data, item.id))) toast('항목을 삭제했어요.');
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
    <button class="primary" data-act="record">잔액 기록하기</button>`;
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
      <button class="primary" data-act="copy" ${data.items.length ? '' : 'disabled'}>백업 코드 복사${data.items.length ? ` (${encodeBackup(data).length.toLocaleString('ko-KR')}자)` : ''}</button>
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
    const past = within(netSeries(data), ui.range || null);
    const l = past[past.length - 1];
    drawChart(el, { past, label: `순자산 추세 그래프. 최근 값 ${wonShort(l.v)}`, tooltip: pointTip });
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

function openSheet(html: string) {
  sheet.onclose = null;
  document.body.append(toastEl);
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}

const amountField = (name: string, label: string, value: number | null, extra = '') => `<label class="field amount">
  <span>${label}</span><input name="${name}" inputmode="numeric" autocomplete="off" placeholder="0" value="${value === null ? '' : value.toLocaleString('ko-KR')}" ${extra}/>
  <small>${value ? wonShort(value) : ''}</small></label>`;
const readAmount = (i: HTMLInputElement) => (i.value.startsWith('-') ? -1 : 1) * Number(i.value.replace(/\D/g, '')) || 0;

const sheetHead = (title: string) =>
  `<header><h2>${title}</h2><button type="button" class="close" data-act="close" aria-label="닫기">${icon('<path d="M6 6l12 12M18 6L6 18"/>')}</button></header>`;

function confirmSheet(title: string, body: string, action: string, danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    openSheet(`<form>${sheetHead(esc(title))}<p>${esc(body)}</p>
      <button class="primary ${danger ? 'danger' : ''}">${esc(action)}</button><button type="button" class="secondary" data-act="close">취소</button></form>`);
    let ok = false;
    sheet.onclose = () => resolve(ok);
    $<HTMLFormElement>('form', sheet).onsubmit = (e) => {
      e.preventDefault();
      ok = true;
      sheet.close();
    };
  });
}

const NAME_HINT: Record<Kind, string> = { asset: '예: 월급 통장', income: '예: 이번 달 급여', debt: '예: 카드 결제 예정' };

/** 항목 하나의 금액 변화 */
function itemDetail(item: Item) {
  ui.detail = item.id;
  const series = data.snapshots.flatMap((s) => (item.id in s.values ? [{ d: toDay(s.date), v: s.values[item.id] }] : []));
  const points = within(series, ui.detailRange || null);
  const first = points[0];
  const last = points[points.length - 1];
  openSheet(`<div class="detail">${sheetHead(esc(item.name))}
    <p class="kind">${KIND_LABEL[item.kind]} · ${esc(item.category)}</p>
    <p class="big">${last ? won(last.v) : '기록 없음'}</p>
    ${points.length > 1 ? `<p class="change">${dateLong(fromDay(first.d))}보다 ${delta(last.v - first.v, first.v)}</p>` : ''}
    ${last ? '<div class="chart" id="item-chart"></div>' : ''}
    ${segment('detail-range', [[3, '3개월'], [6, '6개월'], [12, '1년'], [0, '전체']], ui.detailRange, '그래프 기간')}
    <button type="button" class="primary" data-act="edit" data-v="${item.id}">항목 수정</button></div>`);
  if (last)
    drawChart($<HTMLElement>('#item-chart', sheet), {
      past: points,
      label: `${esc(item.name)} 금액 그래프. 최근 값 ${wonShort(last.v)}`,
      tooltip: pointTip,
    });
}

function itemSheet(item?: Item) {
  const kind = item?.kind ?? 'asset';
  const value = item ? (latest(data)?.values[item.id] ?? 0) : null;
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
    ${amountField('amount', '금액', value)}
    ${
      !item && data.snapshots.length
        ? `<label class="check"><input type="checkbox" name="backfill"/><span>지난 기록에도 같은 금액 넣기<small>전부터 있던 항목이면 켜세요. 끄면 오늘 순자산이 갑자기 변한 것처럼 보여요.</small></span></label>`
        : ''
    }
    <button class="primary">${item ? '저장' : '추가'}</button>
    ${item ? '<button type="button" class="link danger" data-act="delete-item">항목 삭제</button>' : ''}</form>`);
  const form = $<HTMLFormElement>('form', sheet);
  const el = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
  const getKind = () => $<HTMLInputElement>('[name=kind]:checked', form).value as Kind;
  form.onchange = (e) => {
    if ((e.target as HTMLInputElement).name !== 'kind') return;
    el('category').innerHTML = options(getKind());
    el('name').placeholder = NAME_HINT[getKind()];
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const category = el('category').value;
    const next: Item = {
      id: item?.id ?? newId(),
      name: el('name').value.trim() || category,
      kind: getKind(),
      category,
    };
    const amount = readAmount(el('amount'));
    let d: Data = {
      ...data,
      items: item ? data.items.map((i) => (i.id === item.id ? next : i)) : [...data.items, next],
    };
    if (!item && el('backfill')?.checked)
      d = { ...d, snapshots: d.snapshots.map((s) => ({ ...s, values: { ...s.values, [next.id]: amount } })) };
    // 이름만 고쳤다면 새 기록을 만들지 않는다
    if (!item || amount !== value) d = putSnapshot(d, recordDate(), { ...latest(d)?.values, [next.id]: amount });
    if (commit(d)) {
      sheet.close();
      toast(item ? '저장했어요.' : `${next.name} 항목을 추가했어요.`);
      askPersist();
    }
  };
  const del = form.querySelector<HTMLElement>('[data-act=delete-item]');
  if (del && item) del.onclick = () => void deleteItem(item);
}

/** 시간대가 바뀌어도 가장 최근 기록보다 이전 날짜에 저장되지 않게 한다. */
function recordDate() {
  const t = today();
  const l = latest(data)?.date;
  return l && l > t ? l : t;
}
const newId = () => Date.now().toString(36) + '-' + crypto.getRandomValues(new Uint32Array(2)).join('-');

function recordSheet(editDate?: string, startDate = recordDate()) {
  const fields = (date: string) => {
    const v = valuesFor(data, date);
    return KINDS
      .map((k) => {
        const items = data.items.filter((i) => i.kind === k && v[i.id]);
        return items.length
          ? `<fieldset><legend>${KIND_LABEL[k]}</legend>${items.map((i) => amountField(i.id, esc(i.name), v[i.id])).join('')}</fieldset>`
          : '';
      })
      .join('') + zeroFields(data.items.filter((i) => !v[i.id]));
  };
  const zeroFields = (items: Item[]) =>
    items.length
      ? `<details><summary>0원 항목 ${items.length}개</summary><fieldset>${items.map((i) => amountField(i.id, esc(i.name), 0)).join('')}</fieldset></details>`
      : '';
  let date = editDate ?? startDate;
  let month = date.slice(0, 7);
  const max = recordDate();
  const exists = () => data.snapshots.some((s) => s.date === date);
  openSheet(`<form class="record-form">${sheetHead(exists() ? '기록 수정' : '잔액 기록')}
    <div class="field"><span>날짜</span><button type="button" class="date-btn" aria-expanded="false" aria-controls="picker"><span></span>${icon('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>')}</button></div>
    <div id="picker" hidden></div>
    <p class="fine" id="hint"></p>
    <div id="fields">${fields(date)}</div>
    <div class="save"><p>순자산 <b id="net"></b></p><button class="primary">저장</button></div>
    <button type="button" class="link danger" data-del>이 기록 삭제</button></form>`);
  const form = $<HTMLFormElement>('form', sheet);
  const dateBtn = $<HTMLButtonElement>('.date-btn', form);
  const picker = $<HTMLElement>('#picker', form);
  const del = $<HTMLElement>('[data-del]', form);
  const values = () =>
    Object.fromEntries([...form.querySelectorAll<HTMLInputElement>('#fields input')].map((i) => [i.name, readAmount(i)]));
  const refresh = () => {
    $('#net', form).textContent = won(totals(data, { date: '', values: values() }).net);
    $('.date-btn span', form).textContent = `${dateLong(date)} (${'일월화수목금토'[new Date(date + 'T00:00:00Z').getUTCDay()]})`;
    $('h2', form).textContent = exists() ? '기록 수정' : '잔액 기록';
    del.hidden = !exists();
    $('#hint', form).textContent = exists()
      ? '이 날짜의 기록을 고치고 있어요.'
      : '바뀐 금액만 고치세요. 나머지는 가까운 기록에서 가져왔어요.';
  };
  const drawPicker = () => {
    const first = `${month}-01`;
    const lead = new Date(first + 'T00:00:00Z').getUTCDay();
    const days = +fromDay(toDay(addMonths(first, 1)) - 1).slice(8);
    const recorded = new Set(data.snapshots.map((s) => s.date));
    picker.innerHTML = `<div class="month">
        <button type="button" data-pm="-1" aria-label="이전 달">${icon('<path d="M15 5l-7 7 7 7"/>')}</button><h3 aria-live="polite">${monthLong(first)}</h3>
        <button type="button" data-pm="1" aria-label="다음 달" ${month >= max.slice(0, 7) ? 'disabled' : ''}>${icon('<path d="M9 5l7 7-7 7"/>')}</button></div>
      <div class="calendar">${['일', '월', '화', '수', '목', '금', '토'].map((w) => `<span aria-hidden="true">${w}</span>`).join('')}${'<i></i>'.repeat(lead)}${Array.from(
        { length: days },
        (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}`;
          return `<button type="button" class="day ${recorded.has(d) ? 'has' : ''}" data-pick="${d}" aria-pressed="${d === date}" aria-label="${dateLong(d)}${recorded.has(d) ? ', 기록 있음' : ''}" ${d > max ? 'disabled' : ''}><span>${i + 1}</span></button>`;
        },
      ).join('')}</div>`;
  };
  const showPicker = (open: boolean) => {
    picker.hidden = !open;
    dateBtn.setAttribute('aria-expanded', String(open));
  };
  let dirty = false;
  form.oninput = () => {
    dirty = true;
    refresh();
  };
  dateBtn.onclick = () => {
    month = date.slice(0, 7);
    drawPicker();
    showPicker(picker.hidden === true);
  };
  picker.onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.pm) {
      month = addMonths(`${month}-01`, Number(b.dataset.pm)).slice(0, 7);
      drawPicker();
      return;
    }
    date = b.dataset.pick!;
    // 금액을 고치던 중이면 적은 값을 그대로 두고 날짜만 바꾼다
    if (!dirty) $('#fields', form).innerHTML = fields(date);
    showPicker(false);
    refresh();
    dateBtn.focus();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (commit(putSnapshot(data, date, values()))) {
      sheet.close();
      toast(`${dateLong(date)} 잔액을 저장했어요.`);
      askPersist();
    }
  };
  del.onclick = async () => {
    const target = date;
    if (
      (await confirmSheet('이 기록을 삭제할까요?', `${dateLong(target)}의 잔액이 모두 지워져요.`, '기록 삭제', true)) &&
      commit({ ...data, snapshots: data.snapshots.filter((s) => s.date !== target) })
    )
      toast('기록을 삭제했어요.');
  };
  refresh();
}

function goalSheet() {
  openSheet(`<form>${sheetHead('목표 순자산')}${amountField('goal', '목표 금액', data.goal)}
    <button class="primary">저장</button>${data.goal ? '<button type="button" class="link danger" data-act="delete-goal">목표 삭제</button>' : ''}</form>`);
  const form = $<HTMLFormElement>('form', sheet);
  form.onsubmit = (e) => {
    e.preventDefault();
    if (commit({ ...data, goal: readAmount(form.elements.namedItem('goal') as HTMLInputElement) || null })) sheet.close();
  };
  const del = form.querySelector<HTMLElement>('[data-act=delete-goal]');
  if (del) del.onclick = () => commit({ ...data, goal: null }) && sheet.close();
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
function copyBackup() {
  const code = encodeBackup(data);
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

/** 백업 코드와 이전 버전의 JSON 백업을 모두 읽는다. */
const readBackup = (t: string) => (t.trim().startsWith('{') ? parseBackup(t.trim()) : decodeBackup(t));

async function restoreFrom(text: string) {
  let next: Data;
  try {
    next = readBackup(text);
  } catch (e) {
    toast((e as Error).message);
    return;
  }
  const l = latest(next);
  const summary = `항목 ${next.items.length}개, 기록 ${next.snapshots.length}개${l ? `, 마지막 기록 ${dateLong(l.date)} 순자산 ${wonShort(totals(next, l).net)}` : ''}.`;
  const warn = data.items.length ? ' 지금 기록은 이 백업으로 바뀌어요.' : '';
  if (await confirmSheet('이 백업을 복원할까요?', summary + warn, '복원')) replaceAll(next, '백업을 복원했어요.');
}

function restoreSheet() {
  openSheet(`<form>${sheetHead('백업에서 복원')}
    <label class="field"><span>백업 코드 붙여넣기</span><textarea name="code" rows="6" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="N2 또는 N1로 시작하는 글자"></textarea></label>
    <button class="primary">복원</button><button type="button" class="link" data-act="import">파일에서 선택</button></form>`);
  const form = $<HTMLFormElement>('form', sheet);
  form.onsubmit = (e) => {
    e.preventDefault();
    void restoreFrom($<HTMLTextAreaElement>('textarea', form).value);
  };
}

function importBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.txt,.json,text/plain,application/json';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (file) void restoreFrom(await file.text());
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
  range: (v) => setUi('range', v),
  basis: (v) => setUi('basis', v),
  horizon: (v) => setUi('horizon', v),
  add: () => itemSheet(),
  edit: (v) => itemSheet(data.items.find((i) => i.id === v)),
  detail: (v) => itemDetail(data.items.find((i) => i.id === v)!),
  'detail-range': (v) => {
    ui.detailRange = Number(v);
    itemDetail(data.items.find((i) => i.id === ui.detail)!);
    sheet.querySelector<HTMLElement>(`[data-act=detail-range][data-v="${v}"]`)?.focus({ preventScroll: true });
  },
  delete: (v) => void deleteItem(data.items.find((i) => i.id === v)!),
  record: (v) => (data.items.length ? recordSheet(v || undefined) : itemSheet()),
  day: (v) => (data.snapshots.some((s) => s.date === v) ? recordSheet(v) : recordSheet(undefined, v)),
  month: (v) => {
    showMonth(addMonths(`${ui.month}-01`, Number(v)).slice(0, 7));
    view.querySelector<HTMLElement>(`[data-act=month][data-v="${v}"]:enabled`)?.focus({ preventScroll: true });
  },
  'month-to': (v) => showMonth(v),
  'record-past': () => recordSheet(undefined, addMonths(today(), -1)),
  goal: goalSheet,
  close: () => sheet.close(),
  sample: () => commit(sampleData(today())),
  'clear-sample': () => {
    commit(empty());
    actions.tab('home');
  },
  copy: copyBackup,
  restore: restoreSheet,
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

function setUi(key: 'range' | 'basis' | 'horizon', v: string) {
  ui[key] = Number(v);
  render();
  $<HTMLElement>(`[data-act=${key}][data-v="${v}"]`).focus({ preventScroll: true });
}

view.addEventListener(
  'toggle',
  (e) => {
    const d = e.target as HTMLDetailsElement;
    if (d.matches('.zero')) ui.zeroOpen = d.open;
  },
  true,
);

// 아이폰 Safari는 viewport 설정만으로는 확대가 막히지 않는다
for (const type of ['gesturestart', 'gesturechange', 'dblclick'])
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => {
  if (!(e.target as Element).closest('input, textarea')) e.preventDefault();
});

document.addEventListener('click', (e) => {
  // 바깥쪽을 누르면 닫되, 여러 값을 입력하는 기록 시트는 실수로 닫히지 않게 한다
  if (e.target === sheet) {
    if (!sheet.querySelector('.record-form, textarea')) sheet.close();
    return;
  }
  const b = (e.target as Element).closest<HTMLElement>('[data-act]');
  if (b) actions[b.dataset.act!]?.(b.dataset.v ?? '');
});

// 금액 입력: 쉼표를 넣고 커서 위치를 유지한다
sheet.addEventListener(
  'input',
  (e) => {
    const i = e.target as HTMLInputElement;
    if (!i.matches('.amount input')) return;
    const right = i.value.slice(i.selectionStart ?? i.value.length).replace(/\D/g, '').length;
    const n = Math.max(-MAX_AMOUNT, Math.min(readAmount(i), MAX_AMOUNT));
    i.value = /\d/.test(i.value) ? n.toLocaleString('ko-KR') : '';
    let pos = i.value.length;
    for (let c = 0; pos > 0 && c < right; pos--) if (/\d/.test(i.value[pos - 1])) c++;
    i.setSelectionRange(pos, pos);
    i.nextElementSibling!.textContent = n ? wonShort(n) : '';
  },
  true,
);
// 0원은 바로 새 금액을 칠 수 있게 비운다
sheet.addEventListener('focusin', (e) => {
  const i = e.target as HTMLInputElement;
  if (i.matches('.amount input') && i.value === '0') i.value = '';
});

// 다른 탭에서 바꾼 내용을 반영한다
addEventListener('storage', (e) => {
  if (!store.isDataKey(e.key)) return;
  data = store.load().data;
  if (sheet.open) sheet.close();
  render();
});
let width = innerWidth;
addEventListener('resize', () => {
  if (innerWidth !== width) paintChart();
  width = innerWidth;
});

render();
indexedDB.deleteDatabase('networth-font'); // 없앤 글꼴 기능이 저장한 파일 정리
if (loaded.damaged) toast('저장된 데이터를 읽지 못했어요. 백업에서 복원해 주세요.');
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
