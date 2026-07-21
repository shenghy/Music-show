import { describe, expect, it } from 'vitest';
import { resolvePickedTracks } from '../src/playback/trackQueue';
import { createDefaultDemoTrack } from '../src/playback/defaultTrack';
import type { Track } from '../src/types';

type TrackWithMedia = Track & { mediaUrl: string };

const firstTrack: TrackWithMedia = {
  id: 'first',
  filePath: 'E:\\Music\\first.mp3',
  mediaUrl: 'musicshow-file:///first',
  title: 'First',
  artist: 'Artist',
  album: '',
  duration: 120,
  metadataStatus: 'ready'
};

const secondTrack: TrackWithMedia = {
  ...firstTrack,
  id: 'second',
  filePath: 'E:\\Music\\second.mp3',
  mediaUrl: 'musicshow-file:///second',
  title: 'Second'
};

describe('resolvePickedTracks', () => {
  it('selects and queues the first picked track for playback when the library was empty', () => {
    const result = resolvePickedTracks([], [firstTrack, secondTrack], null, true);

    expect(result.tracks).toEqual([firstTrack, secondTrack]);
    expect(result.selectedId).toBe(firstTrack.id);
    expect(result.trackToPlay).toBe(firstTrack);
  });

  it('deduplicates picked tracks without replacing the current selection', () => {
    const result = resolvePickedTracks([firstTrack], [firstTrack, secondTrack], firstTrack.id, false);

    expect(result.tracks).toEqual([firstTrack, secondTrack]);
    expect(result.selectedId).toBe(firstTrack.id);
    expect(result.trackToPlay).toBeNull();
  });

  it('allows a local file with the same filename as the built-in demo', () => {
    const demo = createDefaultDemoTrack('test.mp3', 'https://example.com/app/');
    const localTest = { ...firstTrack, id: 'local-test', filePath: 'test.mp3' };

    const result = resolvePickedTracks([demo], [localTest], demo.id, false);

    expect(result.tracks).toEqual([demo, localTest]);
  });
});
