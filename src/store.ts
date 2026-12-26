import { empty, parseBackup, serialize, type Data } from './model';

// 같은 도메인(예: 사용자명.github.io)의 다른 앱과 겹치지 않게 접두어를 붙인다.
const KEY = 'networth.data';
const UNDO = 'networth.undo';
const BACKUP_AT = 'networth.backupAt';

export function load(): { data: Data; damaged: boolean } {
  const text = localStorage.getItem(KEY);
  if (!text) return { data: empty(), damaged: false };
  try {
    return { data: parseBackup(text), damaged: false };
  } catch {
    localStorage.setItem('networth.damaged', text); // 덮어쓰기 전에 원본을 남긴다
    return { data: empty(), damaged: true };
  }
}

/** 저장 공간 부족 등으로 실패하면 예외가 그대로 전달된다. */
export const save = (d: Data) => localStorage.setItem(KEY, serialize(d));

export const keepUndo = (d: Data) => localStorage.setItem(UNDO, serialize(d));
export function readUndo(): Data | null {
  const t = localStorage.getItem(UNDO);
  try {
    return t ? parseBackup(t) : null;
  } catch {
    return null;
  }
}
export const clearUndo = () => localStorage.removeItem(UNDO);

export const backupAt = () => localStorage.getItem(BACKUP_AT);
export const setBackupAt = (date: string) => localStorage.setItem(BACKUP_AT, date);
export const isDataKey = (k: string | null) => k === KEY || k === null;
