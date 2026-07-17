import { describe, expect, it } from 'vitest';
import {
  GRID_BASE_HEIGHT,
  GRID_COLUMN_WIDTH_SCALE,
  GRID_MAX_HEIGHT,
  sampleGridGradientPhase
} from '../src/visual/gridAppearance';

describe('grid appearance', () => {
  it('uses tall thin bounded columns', () => {
    expect(GRID_COLUMN_WIDTH_SCALE).toBeLessThan(0.7);
    expect(GRID_BASE_HEIGHT).toBeGreaterThanOrEqual(1);
    expect(GRID_MAX_HEIGHT).toBeGreaterThanOrEqual(12);
  });

  it('produces a bounded moving spatial gradient', () => {
    const first = sampleGridGradientPhase(0.2, 0.7, 1, 0.3);
    const moved = sampleGridGradientPhase(0.2, 0.7, 3, 0.8);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThanOrEqual(1);
    expect(moved).not.toBe(first);
    expect(sampleGridGradientPhase(Number.NaN, Infinity, -1, NaN)).toBeGreaterThanOrEqual(0);
  });
});
