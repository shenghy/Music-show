import { createBrowserTracks } from './browserFiles';
import type { TrackWithMedia } from './trackQueue';

export interface PersistedFileHandle {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<File>;
  queryPermission?(options?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>;
  requestPermission?(options?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>;
}

export interface PersistedBrowserTrack {
  id: string;
  handle: PersistedFileHandle;
}

export interface BrowserLibrarySnapshot {
  version: 1;
  tracks: PersistedBrowserTrack[];
  selectedId: string | null;
}

export interface MaterializedBrowserLibrary {
  tracks: TrackWithMedia[];
  selectedId: string | null;
  pendingPermissionIds: string[];
  unavailableIds: string[];
}

export interface MaterializedPickedFiles {
  tracks: TrackWithMedia[];
  persistedTracks: PersistedBrowserTrack[];
}

const DATABASE_NAME = 'music-show-library';
const DATABASE_VERSION = 1;
const STORE_NAME = 'snapshots';
const SNAPSHOT_KEY = 'current';

const emptySnapshot = (): BrowserLibrarySnapshot => ({
  version: 1,
  tracks: [],
  selectedId: null
});

export function createBrowserLibrarySnapshot(
  tracks: PersistedBrowserTrack[],
  selectedId: string | null
): BrowserLibrarySnapshot {
  return {
    version: 1,
    tracks: [...tracks],
    selectedId
  };
}

export function normalizeBrowserLibrarySnapshot(value: unknown): BrowserLibrarySnapshot {
  if (!value || typeof value !== 'object') {
    return emptySnapshot();
  }

  const candidate = value as Partial<BrowserLibrarySnapshot>;
  if (candidate.version !== 1 || !Array.isArray(candidate.tracks)) {
    return emptySnapshot();
  }

  const tracks = candidate.tracks.filter((entry): entry is PersistedBrowserTrack => (
    Boolean(entry)
    && typeof entry.id === 'string'
    && entry.id.length > 0
    && Boolean(entry.handle)
    && entry.handle.kind === 'file'
    && typeof entry.handle.getFile === 'function'
  ));
  const selectedId = typeof candidate.selectedId === 'string'
    && tracks.some((entry) => entry.id === candidate.selectedId)
    ? candidate.selectedId
    : null;

  return createBrowserLibrarySnapshot(tracks, selectedId);
}

export async function materializeBrowserLibrary(
  snapshot: BrowserLibrarySnapshot,
  requestPermission: boolean,
  createObjectUrl: (file: File) => string = URL.createObjectURL
): Promise<MaterializedBrowserLibrary> {
  const tracks: TrackWithMedia[] = [];
  const pendingPermissionIds: string[] = [];
  const unavailableIds: string[] = [];

  for (const entry of snapshot.tracks) {
    let permission: PermissionState = 'prompt';
    try {
      permission = entry.handle.queryPermission
        ? await entry.handle.queryPermission({ mode: 'read' })
        : 'prompt';
      if (permission !== 'granted' && requestPermission && entry.handle.requestPermission) {
        permission = await entry.handle.requestPermission({ mode: 'read' });
      }
    } catch {
      permission = 'denied';
    }

    if (permission !== 'granted') {
      pendingPermissionIds.push(entry.id);
      continue;
    }

    try {
      const file = await entry.handle.getFile();
      const [track] = createBrowserTracks([file], createObjectUrl);
      if (track) {
        tracks.push({ ...track, id: entry.id });
      } else {
        unavailableIds.push(entry.id);
      }
    } catch {
      unavailableIds.push(entry.id);
    }
  }

  const selectedId = snapshot.selectedId && tracks.some((track) => track.id === snapshot.selectedId)
    ? snapshot.selectedId
    : tracks[0]?.id ?? null;

  return {
    tracks,
    selectedId,
    pendingPermissionIds,
    unavailableIds
  };
}

export async function materializePickedFileHandles(
  handles: readonly PersistedFileHandle[],
  createObjectUrl: (file: File) => string = URL.createObjectURL
): Promise<MaterializedPickedFiles> {
  const tracks: TrackWithMedia[] = [];
  const persistedTracks: PersistedBrowserTrack[] = [];

  for (const handle of handles) {
    try {
      const file = await handle.getFile();
      const [track] = createBrowserTracks([file], createObjectUrl);
      if (track) {
        tracks.push(track);
        persistedTracks.push({ id: track.id, handle });
      }
    } catch {
      // A file can disappear between the picker closing and the first read.
    }
  }

  return { tracks, persistedTracks };
}

export async function loadBrowserLibrarySnapshot(): Promise<BrowserLibrarySnapshot> {
  if (!globalThis.indexedDB) {
    return emptySnapshot();
  }

  try {
    const database = await openDatabase();
    const value = await new Promise<unknown>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(SNAPSHOT_KEY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return normalizeBrowserLibrarySnapshot(value);
  } catch {
    return emptySnapshot();
  }
}

export async function saveBrowserLibrarySnapshot(snapshot: BrowserLibrarySnapshot): Promise<void> {
  if (!globalThis.indexedDB) {
    return;
  }

  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(snapshot, SNAPSHOT_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  database.close();
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
