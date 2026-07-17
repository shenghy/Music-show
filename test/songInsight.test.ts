import { describe, expect, it } from 'vitest';
import { createFallbackInsight, resolveSongInsight } from '../src/insight/songInsight';
import type { Track } from '../src/types';

const track: Track = {
  id: '1',
  filePath: 'E:/Music/听海.mp3',
  title: '听海',
  artist: '张惠妹',
  album: '',
  duration: 0,
  metadataStatus: 'ready'
};

describe('song insight', () => {
  it('creates fallback insight without blocking playback', () => {
    const insight = createFallbackInsight(track, 'abstract');
    expect(insight.title).toBe('听海');
    expect(insight.theme).toBe('sea');
    expect(insight.source).toBe('fallback');
  });

  it('uses online text when provider succeeds', async () => {
    const insight = await resolveSongInsight(track, {
      onlineSearch: true,
      defaultTheme: 'abstract',
      provider: async () => ({
        lyrics: '听 海哭的声音 浪花 ocean waves',
        summary: 'A song about the sea.'
      })
    });
    expect(insight.theme).toBe('sea');
    expect(insight.source).toBe('online');
  });

  it('falls back when online provider fails', async () => {
    const insight = await resolveSongInsight(track, {
      onlineSearch: true,
      defaultTheme: 'abstract',
      provider: async () => {
        throw new Error('network down');
      }
    });
    expect(insight.theme).toBe('sea');
    expect(insight.source).toBe('fallback');
  });
});
