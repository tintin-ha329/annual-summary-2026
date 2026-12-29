const DB_NAME = 'annual-2026-local';
const DB_VERSION = 1;
const STORE = 'photos';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前浏览器不支持本地照片存储'));
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error instanceof Error ? error : new Error('无法打开本地数据库'));
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('无法打开本地数据库'));
    request.onblocked = () => reject(new Error('本地数据库被其他页面占用'));
  });
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('本地存储操作失败'));
  });
}

export async function putPhotoBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('本地照片保存失败'));
    tx.onabort = () => reject(tx.error ?? new Error('本地照片保存被中断'));
    try {
      tx.objectStore(STORE).put(blob, id);
    } catch (error) {
      reject(error instanceof Error ? error : new Error('本地照片保存失败'));
    }
  });
}

export async function getAllPhotoBlobs(): Promise<Map<string, Blob>> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readonly');
  const store = tx.objectStore(STORE);
  const keysRequest = store.getAllKeys();
  const valuesRequest = store.getAll();
  const [rawKeys, rawValues] = await Promise.all([
    requestToPromise<IDBValidKey[]>(keysRequest),
    requestToPromise<unknown[]>(valuesRequest),
  ]);
  const result = new Map<string, Blob>();
  rawKeys.forEach((key, index) => {
    const value = rawValues[index];
    if (typeof key === 'string' && value instanceof Blob) result.set(key, value);
  });
  return result;
}

export async function getAllPhotoIds(): Promise<string[]> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readonly');
  const rawKeys = await requestToPromise<IDBValidKey[]>(tx.objectStore(STORE).getAllKeys());
  return rawKeys.filter((key): key is string => typeof key === 'string');
}

export async function deletePhotoBlob(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('本地照片删除失败'));
    tx.onabort = () => reject(tx.error ?? new Error('本地照片删除被中断'));
    tx.objectStore(STORE).delete(id);
  });
}

export async function clearPhotoBlobs(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('本地照片清理失败'));
    tx.onabort = () => reject(tx.error ?? new Error('本地照片清理被中断'));
    tx.objectStore(STORE).clear();
  });
}
