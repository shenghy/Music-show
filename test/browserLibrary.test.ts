import { describe, expect, it, vi } from 'vitest';
import {
  createBrowserLibrarySnapshot,
  materializePickedFileHandles,
  materializeBrowserLibrary,
  normalizeBrowserLibrarySnapshot,
  type PersistedFileHandle
} from '../src/playback/browserLibrary';

function fileHandle(
  name: string,
  permission: PermissionState,
  requestResult: PermissionState = permission
): PersistedFileHandle {
  return {
    kind: 'file',
    name,
    getFile: vi.fn(async () => new File(['audio'], name, {
      type: 'audio/mpeg',
      lastModified: 1234
    })),
    queryPermission: vi.fn(async () => permission),
    requestPermission: vi.fn(async () => requestResult)
  };
}

describe('browser music library persistence', () => {
  it('creates a stable snapshot containing file handles and the current selection', () => {
    const handle = fileHandle('first.mp3', 'granted');

    expect(createBrowserLibrarySnapshot([
      { id: 'track-first', handle }
    ], 'track-first')).toEqual({
      version: 1,
      tracks: [{ id: 'track-first', handle }],
      selectedId: 'track-first'
    });
  });

  it('falls back to an empty snapshot when persisted data is malformed', () => {
    expect(normalizeBrowserLibrarySnapshot({ version: 99, tracks: 'broken' })).toEqual({
      version: 1,
      tracks: [],
      selectedId: null
    });
  });

  it('restores granted files without requesting permission again', async () => {
    const handle = fileHandle('first.mp3', 'granted');
    const createObjectUrl = vi.fn(() => 'blob:restored-first');

    const result = await materializeBrowserLibrary({
      version: 1,
      tracks: [{ id: 'track-first', handle }],
      selectedId: 'track-first'
    }, false, createObjectUrl);

    expect(result.tracks).toMatchObject([
      { id: 'track-first', title: 'first', mediaUrl: 'blob:restored-first' }
    ]);
    expect(result.selectedId).toBe('track-first');
    expect(result.pendingPermissionIds).toEqual([]);
    expect(handle.requestPermission).not.toHaveBeenCalled();
  });

  it('keeps prompt-state files pending until restoration is triggered by the user', async () => {
    const handle = fileHandle('first.mp3', 'prompt', 'granted');

    const result = await materializeBrowserLibrary({
      version: 1,
      tracks: [{ id: 'track-first', handle }],
      selectedId: 'track-first'
    }, false, () => 'blob:unused');

    expect(result.tracks).toEqual([]);
    expect(result.pendingPermissionIds).toEqual(['track-first']);
    expect(handle.getFile).not.toHaveBeenCalled();
    expect(handle.requestPermission).not.toHaveBeenCalled();
  });

  it('requests permission and restores pending files after a user action', async () => {
    const handle = fileHandle('first.mp3', 'prompt', 'granted');

    const result = await materializeBrowserLibrary({
      version: 1,
      tracks: [{ id: 'track-first', handle }],
      selectedId: 'track-first'
    }, true, () => 'blob:restored-first');

    expect(result.tracks).toHaveLength(1);
    expect(result.pendingPermissionIds).toEqual([]);
    expect(handle.requestPermission).toHaveBeenCalledWith({ mode: 'read' });
  });

  it('turns newly picked file handles into playable and persistable tracks', async () => {
    const handle = fileHandle('new-song.mp3', 'granted');

    const result = await materializePickedFileHandles([handle], () => 'blob:new-song');

    expect(result.tracks).toMatchObject([
      { title: 'new-song', mediaUrl: 'blob:new-song' }
    ]);
    expect(result.persistedTracks).toEqual([
      { id: result.tracks[0].id, handle }
    ]);
  });
});
