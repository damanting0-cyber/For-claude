import { addMonths, axisWon, fromDay, toDay } from './format';
import type { Point } from './model';

export interface FuturePoint extends Point {
  lo: number;
  hi: number;
}
export interface ChartOptions {
  past: Point[];
  future?: FuturePoint[];
  goal?: number | null;
  label: string;
  tooltip: (p: Point | FuturePoint) => string;
}

function niceTicks(min: number, max: number): number[] {
  const raw = (max - min) / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  const out = [];
  for (let t = Math.floor(min / step) * step; t < max + step; t += step) out.push(t);
  return out;
}

function timeTicks(a: number, b: number, max: number): { d: number; text: string }[] {
  const months = (b - a) / 30.44;
  if (months < 2) {
    const f = (d: number) => `${+fromDay(d).slice(5, 7)}/${+fromDay(d).slice(8)}`;
    return [a, b].map((d) => ({ d, text: f(d) }));
  }
  const step = [1, 2, 3, 6, 12, 24, 36, 60, 120, 240].find((s) => months / s <= max) ?? 480;
  const out = [];
  const y0 = +fromDay(a).slice(0, 4);
  let cur = `${step > 12 ? Math.ceil(y0 / (step / 12)) * (step / 12) : y0}-01-01`;
  for (; toDay(cur) <= b; cur = addMonths(cur, step)) {
    if (toDay(cur) < a) continue;
    const m = +cur.slice(5, 7);
    out.push({ d: toDay(cur), text: m === 1 ? `${cur.slice(0, 4)}년` : `${m}월` });
  }
  return out;
}

/** el 안에 추세 차트를 그리고, 손가락·마우스·방향키로 값을 읽을 수 있게 한다. */
export function drawChart(el: HTMLElement, o: ChartOptions) {
  const W = el.clientWidth || 360;
  const H = el.clientHeight || 240;
  // 눈금 글자 폭은 글꼴에 따라 달라지므로 실제로 재서 오른쪽 여백을 정한다.
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = `12px ${getComputedStyle(el).fontFamily}`;
  const pad = { l: 20, r: 60, t: 44, b: 26 };
  const future = o.future ?? [];
  const all: (Point | FuturePoint)[] = [...o.past, ...future.slice(1)];
  const last = o.past[o.past.length - 1];

  const vals = [...o.past.map((p) => p.v), ...future.flatMap((p) => [p.lo, p.hi])];
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  const showGoal = !!o.goal && o.goal > min && o.goal <= max;
  if (max === min) {
    const m = Math.max(Math.abs(max) * 0.05, 10_000);
    min -= m;
    max += m;
  }
  const ticks = niceTicks(min, max);
  pad.r = Math.max(60, ...ticks.map((t) => Math.ceil(ctx.measureText(axisWon(Number(t.toPrecision(12)))).width) + 17));
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];
  const d0 = all[0].d;
  const d1 = Math.max(all[all.length - 1].d, d0 + 1);
  const x = (d: number) => pad.l + ((d - d0) / (d1 - d0)) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - ((v - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const path = (ps: { d: number; v: number }[]) =>
    ps.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');

  const grid = ticks
    .map(
      (t) =>
        `<line class="grid" x1="0" x2="${W - pad.r + 8}" y1="${y(t)}" y2="${y(t)}"/>` +
        `<text class="tick" x="${W - pad.r + 13}" y="${y(t) + 4}">${axisWon(Number(t.toPrecision(12)))}</text>`,
    )
    .join('');
  const xt = timeTicks(d0, d1, Math.max(3, Math.floor((W - pad.l - pad.r) / 62)))
    .filter((t) => x(t.d) < W - 24)
    .map((t) => {
      const px = x(t.d);
      return `<text class="tick" x="${px < 24 ? 4 : px}" y="${H - 6}" text-anchor="${px < 24 ? 'start' : 'middle'}">${t.text}</text>`;
    })
    .join('');

  let body = '';
  if (future.length) {
    const band = path(future.map((p) => ({ d: p.d, v: p.hi }))) +
      [...future].reverse().map((p) => `L${x(p.d).toFixed(1)} ${y(p.lo).toFixed(1)}`).join('') + 'Z';
    body += `<path class="band" d="${band}"/><path class="line future" d="${path(future)}"/>`;
  }
  if (showGoal)
    body +=
      `<line class="goal" x1="0" x2="${W - pad.r + 8}" y1="${y(o.goal!)}" y2="${y(o.goal!)}"/>` +
      `<text class="goal-label" x="${pad.l}" y="${y(o.goal!) - 6}">목표 ${axisWon(o.goal!)}</text>`;
  if (o.past.length > 1) body += `<path class="line" d="${path(o.past)}"/>`;
  body += `<circle class="dot" r="4.5" cx="${x(last.d)}" cy="${y(last.v)}"/>`;

  el.innerHTML =
    `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.label}">${grid}${xt}${body}` +
    `<g class="cursor" hidden><line y1="${pad.t - 6}" y2="${H - pad.b}"/><circle class="dot" r="5"/></g></svg>` +
    `<div class="tip" hidden></div>`;
  el.tabIndex = 0;

  const cursor = el.querySelector<SVGGElement>('.cursor')!;
  const line = cursor.querySelector('line')!;
  const dot = cursor.querySelector('circle')!;
  const tip = el.querySelector<HTMLElement>('.tip')!;
  let idx = -1;

  const show = (i: number) => {
    idx = Math.max(0, Math.min(all.length - 1, i));
    const p = all[idx];
    const px = x(p.d);
    cursor.removeAttribute('hidden');
    line.setAttribute('x1', String(px));
    line.setAttribute('x2', String(px));
    dot.setAttribute('cx', String(px));
    dot.setAttribute('cy', String(y(p.v)));
    tip.hidden = false;
    tip.innerHTML = o.tooltip(p);
    const w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(W - w - 8, px - w / 2)) + 'px';
  };
  const hide = () => {
    idx = -1;
    cursor.setAttribute('hidden', '');
    tip.hidden = true;
  };
  const at = (e: PointerEvent) => {
    const px = e.clientX - el.getBoundingClientRect().left;
    let best = 0;
    all.forEach((p, i) => {
      if (Math.abs(x(p.d) - px) < Math.abs(x(all[best].d) - px)) best = i;
    });
    show(best);
  };
  // 다시 그릴 때 리스너가 쌓이지 않도록 on* 속성을 쓴다.
  el.onpointerdown = at;
  el.onpointermove = at;
  el.onpointerleave = hide;
  el.onpointercancel = hide;
  el.onblur = hide;
  el.onkeydown = (e) => {
    if (e.key === 'ArrowLeft') show(idx < 0 ? all.length - 1 : idx - 1);
    else if (e.key === 'ArrowRight') show(idx < 0 ? 0 : idx + 1);
    else if (e.key === 'Escape') hide();
    else return;
    e.preventDefault();
  };
}
