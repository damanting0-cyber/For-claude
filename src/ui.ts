/** 팝업(dialog)과 알림. 화면 내용과 무관한 공통 부분 */
export const sheet = document.querySelector<HTMLDialogElement>('#sheet')!;
const toastEl = document.querySelector<HTMLElement>('#toast')!;

export const icon = (d: string) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

let toastTimer = 0;
export function toast(msg: string, action?: { label: string; run: () => void }) {
  // 열린 dialog는 항상 맨 위에 그려지므로 알림도 그 안에 넣어야 보인다
  (sheet.open ? sheet : document.body).append(toastEl);
  toastEl.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = action.label;
    b.onclick = () => {
      toastEl.classList.remove('on');
      action.run();
    };
    toastEl.append(b);
  }
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('on'), action ? 8000 : 3200);
}

let closing = 0;
export function openSheet(html: string) {
  if (closing) finishClose();
  sheet.onclose = null;
  document.body.append(toastEl);
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}

function finishClose() {
  clearTimeout(closing);
  closing = 0;
  sheet.classList.remove('closing');
  if (sheet.open) sheet.close();
}

/** 흐려지지 않고 아래로 밀려 내려가며 닫힌다. */
export function closeSheet() {
  if (!sheet.open || closing) return;
  sheet.classList.add('closing');
  closing = window.setTimeout(finishClose, 230);
}
sheet.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeSheet();
});

export const sheetHead = (title: string) =>
  `<header><h2>${title}</h2><button type="button" class="close" data-act="close" aria-label="닫기">${icon('<path d="M6 6l12 12M18 6L6 18"/>')}</button></header>`;

// 키보드가 올라오면 팝업을 그 위로 올리고 입력칸이 보이게 한다.
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    const root = document.documentElement.style;
    root.setProperty('--vvh', `${vv.height}px`);
    root.setProperty('--kb', `${Math.max(0, innerHeight - vv.height - vv.offsetTop)}px`);
    const a = document.activeElement;
    if (sheet.open && a instanceof HTMLInputElement && sheet.contains(a)) a.scrollIntoView({ block: 'nearest' });
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  fit();
}
