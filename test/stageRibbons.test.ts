import { describe, expect, it } from 'vitest';
import {
  STAGE_RIBBON_COUNT,
  STAGE_RIBBON_SEGMENTS,
  createStageRibbonSeed,
  sampleStageRibbonResponse
} from '../src/visual/stageRibbons';

describe('stage ribbons', () => {
  it('uses seven deterministic reusable ribbon instances', () => {
    expect(STAGE_RIBBON_COUNT).toBe(7);
    expect(STAGE_RIBBON_SEGMENTS).toBeGreaterThanOrEqual(20);
    expect(createStageRibbonSeed(3)).toEqual(createStageRibbonSeed(3));
    expect(createStageRibbonSeed(3)).not.toEqual(createStageRibbonSeed(4));
  });

  it('maps separate bands to width, speed, and shimmer', () => {
    const idle = sampleStageRibbonResponse(0, 0, 0, 0);
    const bass = sampleStageRibbonResponse(1, 0, 0, 0);
    const mid = sampleStageRibbonResponse(0, 1, 0, 0);
    const treble = sampleStageRibbonResponse(0, 0, 1, 0);
    expect(bass.width).toBeGreaterThan(idle.width);
    expect(mid.speed).toBeGreaterThan(idle.speed);
    expect(treble.shimmer).toBeGreaterThan(idle.shimmer);
  });

  it('keeps all responses finite and restrained', () => {
    const response = sampleStageRibbonResponse(9, 9, 9, 9);
    expect(Object.values(response).every(Number.isFinite)).toBe(true);
    expect(response.width).toBeLessThanOrEqual(1.28);
    expect(response.speed).toBeLessThanOrEqual(0.72);
    expect(response.opacity).toBeLessThanOrEqual(0.42);
    expect(sampleStageRibbonResponse(NaN, Infinity, -Infinity, NaN).opacity)
      .toBeGreaterThanOrEqual(0.12);
  });

  it('reuses a supplied response target', () => {
    const target = { width: 0, speed: 0, bend: 0, shimmer: 0, opacity: 0 };
    expect(sampleStageRibbonResponse(0.4, 0.5, 0.6, 0.7, target)).toBe(target);
  });
});
