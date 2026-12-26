/** 한 날짜의 기록을 고치는 팝업. 바꾸는 즉시 저장한다. */
import { readAmount, showAmount, signButton } from './amount';
import { dateLong, esc, fromDay, toDay, today, won } from './format';
import {
  KINDS, KIND_LABEL, carry, dropSnapshot, findByName, removeFromDate, renameItem, reorder, setValue, snapshotAt,
  totals, type Data, type Item,
} from './model';
import { icon, openSheet, sheet, sheetHead, toast } from './ui';

export interface Host {
  data: () => Data;
  commit: (d: Data) => boolean;
  /** 항목 유형·분류 수정(item) 또는 새 항목 추가. 끝나면 이 날짜 팝업으로 돌아온다. */
  itemSheet: (date: string, item?: Item) => void;
}

export function openEditor(host: Host, date: string) {
  const added = new Set<string>(); // '기록 없음'이었다가 지금 적으려고 꺼낸 항목

  /** 알림의 '되돌리기'가 다른 날짜 팝업을 덮지 않게, 열려 있는 팝업이 이 날짜일 때만 다시 그린다. */
  const redrawIfOpen = () => {
    if (sheet.open && sheet.querySelector(`[data-date="${date}"]`)) draw();
  };
  const undoable = (next: Data, message: string) => {
    const before = host.data();
    if (!host.commit(next)) return;
    draw();
    toast(message, { label: '되돌리기', run: () => host.commit(before) && redrawIfOpen() });
  };

  const row = (i: Item, v: number | undefined) => `<li class="row" data-id="${i.id}">
    <button type="button" class="grip" aria-label="${esc(i.name)} 순서 바꾸기 (위아래 화살표)">${icon('<path d="M5 9h14M5 15h14"/>')}</button>
    <input class="name" value="${esc(i.name)}" aria-label="항목 이름" maxlength="30" autocomplete="off" enterkeyhint="done"/>
    <input class="value" data-amount value="${showAmount(v ?? null)}" placeholder="기록 없음" inputmode="numeric" autocomplete="off" aria-label="${esc(i.name)} 금액"/>
    ${signButton(esc(i.name))}
    <button type="button" class="more" aria-label="${esc(i.name)} 유형·삭제">⋯</button></li>`;

  function draw() {
    const data = host.data();
    const values = snapshotAt(data, date)?.values ?? {};
    const scroll = sheet.scrollTop;
    const shown = (i: Item) => i.id in values || added.has(i.id);
    const groups = KINDS.map((k) => {
      const items = data.items.filter((i) => i.kind === k && shown(i));
      return items.length ? `<h3>${KIND_LABEL[k]}</h3><ul data-kind="${k}">${items.map((i) => row(i, values[i.id])).join('')}</ul>` : '';
    }).join('');
    const rest = data.items.filter((i) => !shown(i));
    const step = (n: number) => fromDay(toDay(date) + n);
    openSheet(`<div class="editor" data-date="${date}">${sheetHead(dateLong(date))}
      <div class="day-nav"><button type="button" data-go="${step(-1)}">‹ 전날</button>
        <p>순자산 <b id="net"></b></p>
        <button type="button" data-go="${step(1)}" ${step(1) > lastDate() ? 'disabled' : ''}>다음날 ›</button></div>
      ${groups || '<p class="lead">이 날짜에는 기록이 없어요.</p>'}
      ${carry(data, date) ? '<button type="button" class="secondary" data-carry>이전 기록에서 이어받기</button>' : ''}
      <button type="button" class="secondary" data-new>항목 추가</button>
      ${rest.length ? `<details><summary>기록 없는 항목 ${rest.length}개</summary>${rest.map((i) => `<button type="button" class="chip" data-add="${i.id}">${esc(i.name)}</button>`).join('')}</details>` : ''}
      <p class="fine">왼쪽으로 밀면 이 날짜에서 삭제해요.</p>
      ${snapshotAt(data, date) ? '<button type="button" class="link danger" data-drop>이 날짜 기록 삭제</button>' : ''}</div>`);
    sheet.scrollTop = scroll;
    showNet();
    bind();
  }

  const lastDate = () => {
    const l = host.data().snapshots.at(-1)?.date;
    return l && l > today() ? l : today();
  };
  const showNet = () => {
    const s = snapshotAt(host.data(), date);
    sheet.querySelector('#net')!.textContent = s ? won(totals(host.data(), s).net) : '기록 없음';
  };

  /** 이름을 바꿀 때 이전 기록까지 바꿀지 묻는다. */
  function rename(input: HTMLInputElement, id: string) {
    const data = host.data();
    const old = data.items.find((i) => i.id === id)!.name;
    const name = input.value.trim();
    const li = input.closest('li')!;
    li.querySelector('.ask')?.remove();
    if (!name || name === old) {
      input.value = old;
      return;
    }
    if (findByName(data, name, id)) {
      input.value = old;
      toast(`‘${name}’ 항목이 이미 있어요.`);
      return;
    }
    const apply = (from?: string) => {
      if (!host.commit(renameItem(host.data(), id, name, from))) return;
      added.delete(id); // 날짜부터 바꾸면 옛 이름의 빈 줄이 남지 않게
      draw();
    };
    if (!data.snapshots.some((s) => s.date < date && id in s.values)) return void apply();
    const ask = document.createElement('div');
    ask.className = 'ask';
    ask.innerHTML = `<p>이전 기록의 이름도 바꿀까요?</p>
      <button type="button">전부 바꾸기</button><button type="button">${+date.slice(5, 7)}월 ${+date.slice(8)}일부터만</button><button type="button">취소</button>`;
    const [all, from, cancel] = ask.querySelectorAll('button');
    all.onclick = () => apply();
    from.onclick = () => apply(date);
    cancel.onclick = () => {
      input.value = old;
      ask.remove();
    };
    li.append(ask);
    ask.scrollIntoView({ block: 'nearest' });
  }

  function bind() {
    const root = sheet.querySelector<HTMLElement>('.editor')!;
    root.oninput = (e) => {
      const i = e.target as HTMLInputElement;
      if (!i.matches('.value')) return;
      const id = i.closest('li')!.dataset.id!;
      added.add(id); // 지우는 중에도 줄이 사라지지 않게
      if (host.commit(setValue(host.data(), date, id, readAmount(i)))) showNet();
    };
    root.onchange = (e) => {
      const i = e.target as HTMLInputElement;
      if (i.matches('.name')) rename(i, i.closest('li')!.dataset.id!);
    };
    root.onkeydown = (e) => {
      const t = e.target as HTMLElement;
      if (e.key === 'Enter' && t.tagName === 'INPUT') t.blur();
      if (t.matches('.grip') && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const li = t.closest('li')!;
        const other = e.key === 'ArrowUp' ? li.previousElementSibling : li.nextElementSibling;
        if (!other) return;
        if (e.key === 'ArrowUp') other.before(li);
        else other.after(li);
        saveOrder(li.parentElement!);
        t.focus();
      }
    };
    root.onclick = (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button');
      if (!b) return;
      const data = host.data();
      if (b.dataset.go) openEditor(host, b.dataset.go);
      else if (b.dataset.add) {
        added.add(b.dataset.add);
        draw();
        sheet.querySelector<HTMLInputElement>(`li[data-id="${b.dataset.add}"] .value`)?.focus();
      } else if ('carry' in b.dataset) undoable(carry(data, date)!, '이전 기록을 이어받았어요.');
      else if ('new' in b.dataset) host.itemSheet(date);
      else if (b.matches('.more')) host.itemSheet(date, data.items.find((i) => i.id === b.closest('li')!.dataset.id));
      else if ('drop' in b.dataset) {
        added.clear();
        undoable(dropSnapshot(data, date), '이 날짜의 기록을 삭제했어요.');
      }
    };
    root.querySelectorAll<HTMLElement>('li.row').forEach(gestures);
  }

  const saveOrder = (ul: Element) =>
    host.commit(reorder(host.data(), [...ul.querySelectorAll<HTMLElement>(':scope > li')].map((li) => li.dataset.id!)));

  /** 손잡이를 끌면 순서 바꾸기, 줄을 왼쪽으로 밀면 삭제. 세로 움직임은 스크롤에 맡긴다. */
  function gestures(li: HTMLElement) {
    const grip = li.querySelector<HTMLElement>('.grip')!;
    grip.onpointerdown = (e) => {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      li.classList.add('dragging');
      // 줄 자체를 옮기면 포인터 캡처가 풀리므로 다른 줄을 반대쪽으로 옮긴다.
      grip.onpointermove = (m) => {
        const mid = (el: Element) => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
        let prev = li.previousElementSibling;
        while (prev && m.clientY < mid(prev)) {
          li.after(prev);
          prev = li.previousElementSibling;
        }
        let next = li.nextElementSibling;
        while (next && m.clientY > mid(next)) {
          li.before(next);
          next = li.nextElementSibling;
        }
      };
      grip.onpointerup = grip.onpointercancel = () => {
        grip.onpointermove = null;
        li.classList.remove('dragging');
        saveOrder(li.parentElement!);
      };
    };

    li.onpointerdown = (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.grip, .ask') || t === document.activeElement) return;
      const x0 = e.clientX;
      const y0 = e.clientY;
      let swiping = false;
      let dx = 0;
      const move = (m: PointerEvent) => {
        dx = Math.min(0, m.clientX - x0);
        const dy = Math.abs(m.clientY - y0);
        if (!swiping) {
          if (dy > 10 && dy > -dx) return end();
          if (dx > -10) return;
          swiping = true;
          li.setPointerCapture(m.pointerId);
        }
        li.style.transform = `translateX(${dx}px)`;
        li.classList.toggle('danger', dx < -90);
      };
      const end = () => {
        li.removeEventListener('pointermove', move);
        li.removeEventListener('pointerup', up);
        li.removeEventListener('pointercancel', cancel);
      };
      const cancel = () => {
        end();
        li.style.transform = '';
        li.classList.remove('danger');
      };
      const up = () => {
        cancel();
        if (!swiping || dx >= -90) return;
        const id = li.dataset.id!;
        const name = host.data().items.find((i) => i.id === id)!.name;
        added.delete(id);
        undoable(removeFromDate(host.data(), date, id), `‘${name}’ 삭제`);
      };
      li.addEventListener('pointermove', move);
      li.addEventListener('pointerup', up);
      li.addEventListener('pointercancel', cancel);
    };
  }

  draw();
}

