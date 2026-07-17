import { describe, expect, it } from 'vitest';
import { createRenderInsight } from '../src/visual/renderInsight';
import type { SongInsight } from '../src/types';

const semanticInsight: SongInsight = {
  title: 'Listen to the Sea',
  artist: 'Demo Artist',
  lyrics: 'ocean waves',
  summary: 'The song was classified as a sea scene.',
  theme: 'sea',
  confidence: 0.84,
  source: 'online'
};

describe('render insight', () => {
  it('uses the selected visual theme without changing the song insight details', () => {
    const renderInsight = createRenderInsight(semanticInsight, 'city');

    expect(renderInsight.theme).toBe('city');
    expect(renderInsight.title).toBe(semanticInsight.title);
    expect(renderInsight.summary).toBe(semanticInsight.summary);
    expect(renderInsight.source).toBe(semanticInsight.source);
  });
});
