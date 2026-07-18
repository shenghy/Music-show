import { describe, expect, it } from 'vitest';
import {
  GRID_BASE_HEIGHT,
  GRID_COLUMN_WIDTH_SCALE,
  GRID_MAX_HEIGHT,
  GLASS_APPEARANCE,
  VISUAL_RESPONSE,
  sampleInteriorTransmission,
  sampleGridGradientPhase
} from '../src/visual/gridAppearance';

describe('grid appearance', () => {
  it('uses tall thin bounded columns', () => {
    expect(GRID_COLUMN_WIDTH_SCALE).toBe(0.9);
    expect(GRID_BASE_HEIGHT).toBeGreaterThanOrEqual(1);
    expect(GRID_MAX_HEIGHT).toBeGreaterThanOrEqual(12);
  });

  it('provides bounded pseudo-glass and iridescence settings', () => {
    expect(GLASS_APPEARANCE.opacity).toBeGreaterThan(0.75);
    expect(GLASS_APPEARANCE.opacity).toBeLessThanOrEqual(1);
    expect(GLASS_APPEARANCE.fresnelStrength).toBeGreaterThan(0);
    expect(GLASS_APPEARANCE.iridescenceStrength).toBeGreaterThan(0);
    expect(GLASS_APPEARANCE.iridescenceStrength).toBeLessThanOrEqual(1);
    expect(Object.values(GLASS_APPEARANCE).every(Number.isFinite)).toBe(true);
  });

  it('uses softer impact glow and a longer local music stretch', () => {
    expect(VISUAL_RESPONSE.impactEmissive).toBeCloseTo(1.3);
    expect(VISUAL_RESPONSE.impactBloom).toBeCloseTo(0.28);
    expect(VISUAL_RESPONSE.localStretch).toBeCloseTo(4.5);
  });

  it('bounds interior light while increasing it with bass and volume', () => {
    expect(sampleInteriorTransmission(0.8, 0.7))
      .toBeGreaterThan(sampleInteriorTransmission(0.1, 0.1));
    expect(sampleInteriorTransmission(4, Number.POSITIVE_INFINITY)).toBeLessThanOrEqual(1);
    expect(sampleInteriorTransmission(Number.NaN, Number.NaN)).toBeGreaterThanOrEqual(0);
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
