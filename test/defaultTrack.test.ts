import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEMO_TRACK_ID,
  createDefaultDemoTrack,
  hideDefaultDemoTrack,
  isDefaultDemoTrackHidden,
  mergeDefaultDemoTrack
} from '../src/playback/defaultTrack';
import type { Track } from '../src/types';

type TrackWithMedia = Track & { mediaUrl: string };

const localTrack: TrackWithMedia = {
  id: 'local-one',
  filePath: 'local-one.mp3',
  mediaUrl: 'blob:local-one',
  title: 'Local One',
  artist: 'Local Artist',
  album: '',
  duration: 120,
  metadataStatus: 'ready'
};

function storage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => Array.from(values.keys())[index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value)
  };
}

describe('default demo track', () => {
  it('creates stable metadata and resolves the configured MP3 against the page base URL', () => {
    expect(createDefaultDemoTrack('test.mp3', 'https://music.example.com/show/')).toEqual({
      id: DEFAULT_DEMO_TRACK_ID,
      filePath: 'test.mp3',
      mediaUrl: 'https://music.example.com/show/test.mp3',
      title: '体验音乐',
      artist: 'Music Show',
      album: '',
      duration: 288.692,
      metadataStatus: 'ready'
    });
  });

  it('resolves a configured private demo URL against the deployment base', () => {
    expect(createDefaultDemoTrack('./private-demo.mp3', 'https://music.example.com/show/').mediaUrl)
      .toBe('https://music.example.com/show/private-demo.mp3');
  });

  it('does not insert a demo when no private demo URL is configured', () => {
    expect(mergeDefaultDemoTrack([], null, false, null, 'https://music.example.com/')).toEqual({
      tracks: [],
      selectedId: null
    });
  });

  it('inserts and selects the demo on a first visit', () => {
    const result = mergeDefaultDemoTrack([], null, false, 'test.mp3', 'https://music.example.com/');

    expect(result.tracks.map((track) => track.id)).toEqual([DEFAULT_DEMO_TRACK_ID]);
    expect(result.selectedId).toBe(DEFAULT_DEMO_TRACK_ID);
  });

  it('prepends the demo while preserving a restored local selection', () => {
    const result = mergeDefaultDemoTrack(
      [localTrack],
      localTrack.id,
      false,
      'test.mp3',
      'https://music.example.com/'
    );

    expect(result.tracks.map((track) => track.id)).toEqual([DEFAULT_DEMO_TRACK_ID, localTrack.id]);
    expect(result.selectedId).toBe(localTrack.id);
  });

  it('does not insert the demo after this browser hides it', () => {
    const localStorage = storage();
    hideDefaultDemoTrack(localStorage);

    expect(isDefaultDemoTrackHidden(localStorage)).toBe(true);
    expect(mergeDefaultDemoTrack(
      [localTrack],
      localTrack.id,
      isDefaultDemoTrackHidden(localStorage),
      'test.mp3',
      'https://music.example.com/'
    )).toEqual({ tracks: [localTrack], selectedId: localTrack.id });
  });

  it('deduplicates an existing demo entry when merging', () => {
    const existingDemo = createDefaultDemoTrack('test.mp3', 'https://old.example.com/');
    const result = mergeDefaultDemoTrack(
      [existingDemo, localTrack],
      existingDemo.id,
      false,
      'test.mp3',
      'https://music.example.com/'
    );

    expect(result.tracks.filter((track) => track.id === DEFAULT_DEMO_TRACK_ID)).toHaveLength(1);
    expect(result.tracks[0].mediaUrl).toBe('https://music.example.com/test.mp3');
    expect(result.selectedId).toBe(DEFAULT_DEMO_TRACK_ID);
  });
});
