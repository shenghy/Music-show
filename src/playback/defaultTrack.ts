import type { Track } from '../types';

export type TrackWithMedia = Track & { mediaUrl: string };

export const DEFAULT_DEMO_TRACK_ID = 'music-show-default-demo';
export const DEFAULT_DEMO_TRACK_HIDDEN_KEY = 'music-show:default-track-hidden:v1';

export function createDefaultDemoTrack(demoTrackUrl: string, baseUrl: string): TrackWithMedia {
  return {
    id: DEFAULT_DEMO_TRACK_ID,
    filePath: 'test.mp3',
    mediaUrl: new URL(demoTrackUrl, baseUrl).href,
    title: '体验音乐',
    artist: 'Music Show',
    album: '',
    duration: 288.692,
    metadataStatus: 'ready'
  };
}

export function mergeDefaultDemoTrack(
  tracks: readonly TrackWithMedia[],
  selectedId: string | null,
  hidden: boolean,
  demoTrackUrl: string | null,
  baseUrl: string
): { tracks: TrackWithMedia[]; selectedId: string | null } {
  const localTracks = tracks.filter((track) => track.id !== DEFAULT_DEMO_TRACK_ID);
  const merged = hidden || !demoTrackUrl
    ? localTracks
    : [createDefaultDemoTrack(demoTrackUrl, baseUrl), ...localTracks];
  const resolvedSelection = selectedId && merged.some((track) => track.id === selectedId)
    ? selectedId
    : merged[0]?.id ?? null;

  return { tracks: merged, selectedId: resolvedSelection };
}

export function isDefaultDemoTrackHidden(storage: Pick<Storage, 'getItem'>): boolean {
  try {
    return storage.getItem(DEFAULT_DEMO_TRACK_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function hideDefaultDemoTrack(storage: Pick<Storage, 'setItem'>): void {
  storage.setItem(DEFAULT_DEMO_TRACK_HIDDEN_KEY, '1');
}
