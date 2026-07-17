import { describe, expect, it, vi } from 'vitest';
import { createBrowserTracks, isSupportedAudioFile } from '../src/playback/browserFiles';

describe('browser audio files', () => {
  it('accepts browser audio MIME types and supported filename extensions', () => {
    expect(isSupportedAudioFile({ name: 'demo.mp3', type: '' })).toBe(true);
    expect(isSupportedAudioFile({ name: 'demo.bin', type: 'audio/flac' })).toBe(true);
    expect(isSupportedAudioFile({ name: 'notes.txt', type: 'text/plain' })).toBe(false);
  });

  it('creates playable tracks from browser files without exposing a disk path', () => {
    const createObjectUrl = vi.fn((file: File) => `blob:music-show/${file.name}`);
    const file = new File(['audio'], '深海回声.mp3', {
      type: 'audio/mpeg',
      lastModified: 1234
    });

    const tracks = createBrowserTracks([file], createObjectUrl);

    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({
      title: '深海回声',
      artist: '本地文件',
      filePath: '深海回声.mp3',
      mediaUrl: 'blob:music-show/深海回声.mp3',
      metadataStatus: 'fallback'
    });
    expect(tracks[0].id).toContain('1234');
  });

  it('ignores unsupported files', () => {
    const file = new File(['text'], 'readme.txt', { type: 'text/plain' });
    expect(createBrowserTracks([file], () => 'blob:unused')).toEqual([]);
  });
});
