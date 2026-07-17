import { describe, expect, it } from 'vitest';
import { classifyTheme } from '../src/insight/themeClassifier';

describe('classifyTheme', () => {
  it('detects sea songs from ocean and wave language', () => {
    const result = classifyTheme('听海 浪花一朵朵 ocean waves blue tide');
    expect(result.theme).toBe('sea');
    expect(result.confidence).toBeGreaterThan(0.6);
  });

  it('detects duet love songs when romance and duet signals coexist', () => {
    const result = classifyTheme('男女对唱 情歌 duet love kiss heart');
    expect(result.theme).toBe('love_duet');
    expect(result.confidence).toBeGreaterThan(0.6);
  });

  it('falls back to abstract with low confidence when no theme wins', () => {
    const result = classifyTheme('track 01 instrumental mix');
    expect(result.theme).toBe('abstract');
    expect(result.confidence).toBeLessThan(0.6);
  });
});
