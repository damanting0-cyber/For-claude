import { empty, parseBackup, serialize, type Data } from './model';

// 같은 도메인(예: 사용자명.github.io)의 다른 앱과 겹치지 않게 접두어를 붙인다.
const KEY = 'networth.data';
const UNDO = 'networth.undo';
const BACKUP_AT = 'networth.backupAt';
const SNOOZE = 'networth.backupSnooze';
const SKIP = 'networth.carrySkip';

/** 사생활 보호 모드처럼 저장소를 못 쓰는 환경에서도 앱이 죽지 않게 한다. */
const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* 부가 정보라서 저장하지 못해도 계속 쓴다 */
  }
};

export function load(): { data: Data; damaged: boolean } {
  const text = get(KEY);
  if (!text) return { data: empty(), damaged: false };
  // 이번 업데이트 전의 원본을 한 번 남긴다.
  if (!get('networth.before-v2')) set('networth.before-v2', text);
  try {
    return { data: parseBackup(text), damaged: false };
  } catch {
    set('networth.damaged', text); // 덮어쓰기 전에 원본을 남긴다
    return { data: empty(), damaged: true };
  }
}

/** 저장 공간 부족 등으로 실패하면 예외가 그대로 전달된다. */
export const save = (d: Data) => localStorage.setItem(KEY, serialize(d));
export const keepUndo = (d: Data) => localStorage.setItem(UNDO, serialize(d));
export function readUndo(): Data | null {
  const t = get(UNDO);
  try {
    return t ? parseBackup(t) : null;
  } catch {
    return null;
  }
}
export const clearUndo = () => localStorage.removeItem(UNDO);

export const backupAt = () => get(BACKUP_AT);
export const setBackupAt = (date: string) => set(BACKUP_AT, date);
export const snoozedUntil = () => get(SNOOZE);
export const snooze = (until: string) => set(SNOOZE, until);
/** '되돌리기'를 누른 날은 다시 자동으로 이어받지 않는다. */
export const carrySkip = () => get(SKIP);
export const setCarrySkip = (date: string) => set(SKIP, date);
export const isDataKey = (k: string | null) => k === KEY || k === null;
