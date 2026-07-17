import type { SongInsight, Track, VisualTheme } from '../types.js';
import { classifyTheme } from './themeClassifier.js';

type SearchResult = {
  lyrics: string;
  summary: string;
};

type ResolveOptions = {
  onlineSearch: boolean;
  defaultTheme: VisualTheme;
  provider?: (track: Track) => Promise<SearchResult>;
};

export function createFallbackInsight(track: Track, defaultTheme: VisualTheme): SongInsight {
  const text = [track.title, track.artist, track.album, track.filePath].join(' ');
  const classified = classifyTheme(text);
  const theme = classified.theme === 'abstract' ? defaultTheme : classified.theme;

  return {
    title: track.title,
    artist: track.artist,
    lyrics: '',
    summary: '使用本地文件名和标签生成的视觉主题。',
    theme,
    confidence: classified.theme === 'abstract' ? 0.35 : classified.confidence,
    source: 'fallback'
  };
}

export async function resolveSongInsight(track: Track, options: ResolveOptions): Promise<SongInsight> {
  if (!options.onlineSearch) {
    const disabled = createFallbackInsight(track, options.defaultTheme);
    return { ...disabled, source: 'disabled' };
  }

  try {
    const provider = options.provider ?? searchLrcLib;
    const result = await provider(track);
    const text = [track.title, track.artist, track.album, result.summary, result.lyrics].join(' ');
    const classified = classifyTheme(text);

    return {
      title: track.title,
      artist: track.artist,
      lyrics: result.lyrics,
      summary: result.summary,
      theme: classified.theme,
      confidence: classified.confidence,
      source: 'online'
    };
  } catch {
    return createFallbackInsight(track, options.defaultTheme);
  }
}

async function searchLrcLib(track: Track): Promise<SearchResult> {
  const query = new URLSearchParams({
    track_name: track.title,
    artist_name: track.artist
  });
  const response = await fetch(`https://lrclib.net/api/search?${query.toString()}`, {
    headers: { accept: 'application/json' }
  });

  if (!response.ok) {
    throw new Error(`Lyrics search failed: ${response.status}`);
  }

  const data = await response.json() as Array<{ plainLyrics?: string; name?: string; artistName?: string; albumName?: string }>;
  const first = data.find((item) => item.plainLyrics);

  if (!first?.plainLyrics) {
    throw new Error('No lyrics found');
  }

  return {
    lyrics: first.plainLyrics,
    summary: [first.name, first.artistName, first.albumName].filter(Boolean).join(' · ')
  };
}
