import type { QueuedSyncAction, RescueDashboardState } from '../types/rescue';

const DB_NAME = 'jeevsetu_rescue_portal_idb_v1';
const DB_VERSION = 1;
const STORE_SNAPSHOT = 'rescue_snapshots';
const STORE_QUEUE = 'rescue_offline_queue';

export interface CachedRescueSnapshot {
  key: string;
  officerId: string;
  dashboard: RescueDashboardState;
  lastSyncedAt: string;
}

interface StoredQueueRecord extends QueuedSyncAction {
  officerId: string;
}

function hasIndexedDB(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOT)) {
        db.createObjectStore(STORE_SNAPSHOT, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadCachedRescueSnapshot(
  officerId: string
): Promise<CachedRescueSnapshot | null> {
  if (!hasIndexedDB() || !officerId) return null;

  try {
    const db = await openDatabase();
    return await new Promise<CachedRescueSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOT, 'readonly');
      const req = tx.objectStore(STORE_SNAPSHOT).get(`officer_${officerId}`);
      req.onsuccess = () => {
        resolve((req.result as CachedRescueSnapshot | undefined) ?? null);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveCachedRescueSnapshot(
  officerId: string,
  dashboard: RescueDashboardState,
  lastSyncedAt: string
): Promise<void> {
  if (!hasIndexedDB() || !officerId) return;

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOT, 'readwrite');
      tx.objectStore(STORE_SNAPSHOT).put({
        key: `officer_${officerId}`,
        officerId,
        dashboard,
        lastSyncedAt,
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Graceful no-op in restricted/private mode
  }
}

export async function loadRescueOfflineQueue(
  officerId: string
): Promise<QueuedSyncAction[]> {
  if (!hasIndexedDB() || !officerId) return [];

  try {
    const db = await openDatabase();
    return await new Promise<QueuedSyncAction[]>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const items = ((req.result as StoredQueueRecord[]) ?? []).filter(
          (item) => item.officerId === officerId
        );
        items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function enqueueRescueOfflineAction(
  action: QueuedSyncAction
): Promise<void> {
  if (!hasIndexedDB()) return;

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(action);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Graceful no-op fallback
  }
}

export async function clearRescueOfflineQueue(officerId: string): Promise<void> {
  if (!hasIndexedDB() || !officerId) return;

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_QUEUE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as StoredQueueRecord[]) ?? [];
        for (const item of items) {
          if (item.officerId === officerId) {
            store.delete(item.id);
          }
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Graceful no-op fallback
  }
}

export async function clearAllOfficerOfflineData(
  officerId: string
): Promise<void> {
  if (!hasIndexedDB() || !officerId) return;
  await clearRescueOfflineQueue(officerId);
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOT, 'readwrite');
      tx.objectStore(STORE_SNAPSHOT).delete(`officer_${officerId}`);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Graceful no-op fallback
  }
}
