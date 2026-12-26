/**
 * 숫자 글꼴(리틱체 등)을 사용자의 파일에서 불러온다.
 * 라이선스가 재배포를 금지하므로 앱에 넣지 않고, 고른 파일을 이 기기(IndexedDB)에만 저장한다.
 * 파일은 고치지 않고, unicode-range로 숫자에만 적용한다.
 */
export const DIGITS = 'UserDigits';

interface Saved { name: string; bold: boolean; bytes: ArrayBuffer }

let faces: FontFace[] = [];
export const fontNames: string[] = [];

function db<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('networth-font', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('font');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('font', mode);
      const req = run(tx.objectStore('font'));
      tx.oncomplete = () => { open.result.close(); resolve(req.result); };
      tx.onabort = tx.onerror = () => { open.result.close(); reject(tx.error); };
    };
  });
}

async function apply(list: Saved[]) {
  // 모두 읽힌 뒤에 바꿔서, 잘못된 파일이 있으면 기존 글꼴을 유지한다.
  const next = await Promise.all(
    list.map((f) =>
      new FontFace(DIGITS, f.bytes.slice(0), {
        unicodeRange: 'U+30-39',
        weight: list.length === 1 ? '100 900' : f.bold ? '600 900' : '100 500',
      }).load(),
    ),
  );
  faces.forEach((f) => document.fonts.delete(f));
  faces = next;
  faces.forEach((f) => document.fonts.add(f));
  fontNames.splice(0, fontNames.length, ...list.map((f) => f.name));
}

export async function loadSavedFont(): Promise<boolean> {
  const list = await db<Saved[] | undefined>('readonly', (s) => s.get('digits'));
  if (!list?.length) return false;
  await apply(list);
  return true;
}

/** 파일 하나(모든 굵기) 또는 두 개(보통 + 이름에 Bold가 든 파일) */
export async function useFontFiles(files: File[]) {
  if (files.length > 2) throw new Error('보통 굵기와 굵은 굵기, 두 개까지만 골라 주세요.');
  const list = await Promise.all(
    files.map(async (f) => ({ name: f.name, bold: /bold/i.test(f.name), bytes: await f.arrayBuffer() })),
  );
  if (list.length === 2 && list[0].bold === list[1].bold)
    throw new Error('파일 두 개를 쓰려면 하나만 이름에 Bold가 있어야 해요.');
  try {
    await apply(list);
  } catch {
    throw new Error('글꼴 파일을 읽지 못했어요. TTF, OTF, WOFF2 파일인지 확인해 주세요.');
  }
  await db('readwrite', (s) => s.put(list, 'digits'));
}

export async function removeFont() {
  await db('readwrite', (s) => s.delete('digits'));
  faces.forEach((f) => document.fonts.delete(f));
  faces = [];
  fontNames.length = 0;
}
