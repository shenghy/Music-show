import { describe, expect, it } from 'vitest';
import { contentTypeForFile, parseRangeHeader } from '../electron/mediaServer';

describe('media server helpers', () => {
  it('returns browser-friendly audio content types', () => {
    expect(contentTypeForFile('song.mp3')).toBe('audio/mpeg');
    expect(contentTypeForFile('song.wav')).toBe('audio/wav');
    expect(contentTypeForFile('song.flac')).toBe('audio/flac');
  });

  it('parses byte range requests for seeking', () => {
    expect(parseRangeHeader('bytes=10-19', 100)).toEqual({ start: 10, end: 19 });
    expect(parseRangeHeader('bytes=90-', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRangeHeader('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
  });
});
