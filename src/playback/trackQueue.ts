import type { Track } from '../types';
import { DEFAULT_DEMO_TRACK_ID } from './defaultTrack';

export type TrackWithMedia = Track & { mediaUrl: string };

type PickedTracksResult = {
  tracks: TrackWithMedia[];
  selectedId: string | null;
  trackToPlay: TrackWithMedia | null;
};

export function resolvePickedTracks(
  existing: TrackWithMedia[],
  picked: TrackWithMedia[],
  currentId: string | null,
  playAfterPick: boolean
): PickedTracksResult {
  if (picked.length === 0) {
    return {
      tracks: existing,
      selectedId: currentId,
      trackToPlay: null
    };
  }

  const seen = new Set(
    existing
      .filter((track) => track.id !== DEFAULT_DEMO_TRACK_ID)
      .map((track) => track.filePath)
  );
  const tracks = [...existing, ...picked.filter((track) => !seen.has(track.filePath))];
  const selectedId = currentId ?? tracks[0]?.id ?? null;
  const trackToPlay = playAfterPick ? tracks.find((track) => track.id === selectedId) ?? null : null;

  return {
    tracks,
    selectedId,
    trackToPlay
  };
}
