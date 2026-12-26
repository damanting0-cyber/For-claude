/** 금액 입력칸: 숫자만, 쉼표 자동, 마이너스 전환, 커서는 같은 숫자 뒤에 유지 */
import { wonShort } from './format';
import { MAX_AMOUNT } from './model';

/** 빈칸은 null(기록 없음), '0'은 0원 */
export function readAmount(i: HTMLInputElement): number | null {
  const digits = i.value.replace(/\D/g, '');
  if (!digits) return null;
  const n = Math.min(Number(digits), MAX_AMOUNT);
  return /^\s*[-−]/.test(i.value) && n ? -n : n;
}
export const showAmount = (v: number | null) => (v === null ? '' : v.toLocaleString('ko-KR'));

/** 아이폰 숫자 자판에는 마이너스가 없어서 전환 버튼을 함께 둔다. */
export const signButton = (label: string) =>
  `<button type="button" class="sign" data-sign aria-label="${label} 마이너스 전환">−</button>`;

export function watchAmounts(root: HTMLElement) {
  root.addEventListener(
    'input',
    (e) => {
      const i = e.target as HTMLInputElement;
      if (!i.matches('input[data-amount]')) return;
      const minus = /[-−]/.test(i.value);
      const left = i.value.slice(0, i.selectionStart ?? i.value.length).replace(/\D/g, '').length;
      const digits = i.value.replace(/\D/g, '');
      const n = Math.min(Number(digits), MAX_AMOUNT);
      i.value = (minus ? '-' : '') + (digits ? n.toLocaleString('ko-KR') : '');
      // 커서는 같은 숫자 바로 뒤에 둔다
      let pos = minus ? 1 : 0;
      for (let c = 0; pos < i.value.length && c < left; pos++) if (/\d/.test(i.value[pos])) c++;
      i.setSelectionRange(pos, pos);
      const hint = i.closest('.amount')?.querySelector('small');
      if (hint) hint.textContent = digits && n ? wonShort(minus ? -n : n) : '';
    },
    true,
  );
  // 버튼을 눌러도 키보드가 닫히지 않게 포커스를 뺏지 않는다.
  root.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('[data-sign]')) e.preventDefault();
  });
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('[data-sign]');
    const i = b?.parentElement?.querySelector<HTMLInputElement>('input[data-amount]');
    if (!i) return;
    i.value = i.value.startsWith('-') ? i.value.slice(1) : '-' + i.value;
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // 0은 바로 새 금액을 칠 수 있게 전체 선택한다 (지우면 '기록 없음'이 되므로 비우지 않는다)
  root.addEventListener('focusin', (e) => {
    const i = e.target as HTMLInputElement;
    if (i.matches('input[data-amount]') && i.value === '0') requestAnimationFrame(() => i.select());
  });
}
