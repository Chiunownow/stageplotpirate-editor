import type { SavedPreset, UploadedAsset } from '../types';

const DB_NAME = 'stageplotpirate:library';
const DB_VERSION = 1;
const ASSET_STORE = 'assets';
const PRESET_STORE = 'presets';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前浏览器不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ASSET_STORE)) db.createObjectStore(ASSET_STORE, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(PRESET_STORE)) db.createObjectStore(PRESET_STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error || new Error('无法打开本地素材库'));
    req.onblocked = () => reject(new Error('本地素材库被其他页面占用'));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function requestResult<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('本地数据库操作失败'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('本地数据库写入失败'));
    tx.onabort = () => reject(tx.error || new Error('本地数据库写入已取消'));
  });
}

async function all<T>(store: string): Promise<T[]> {
  const db = await openDatabase();
  const tx = db.transaction(store, 'readonly');
  return requestResult(tx.objectStore(store).getAll() as IDBRequest<T[]>);
}

async function put(store: string, value: unknown): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  await transactionDone(tx);
}

async function remove(store: string, key: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  await transactionDone(tx);
}

export async function loadLibrary(): Promise<{ assets: UploadedAsset[]; presets: SavedPreset[] }> {
  const [assets, presets] = await Promise.all([
    all<UploadedAsset>(ASSET_STORE),
    all<SavedPreset>(PRESET_STORE),
  ]);
  return {
    assets: assets.filter((a) => a && typeof a.key === 'string' && typeof a.src === 'string'),
    presets: presets
      .filter((p) => p && typeof p.id === 'string' && Array.isArray(p.items))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
  };
}

export function putCustomAsset(asset: UploadedAsset): Promise<void> {
  return put(ASSET_STORE, asset);
}

export function removeCustomAsset(key: string): Promise<void> {
  return remove(ASSET_STORE, key);
}

export function putCustomPreset(preset: SavedPreset): Promise<void> {
  return put(PRESET_STORE, preset);
}

export function removeCustomPreset(id: string): Promise<void> {
  return remove(PRESET_STORE, id);
}
