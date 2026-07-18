import { describe, expect, it } from 'vitest';
import {
  GRID_BASE_HEIGHT,
  GRID_COLUMN_WIDTH_SCALE,
  GRID_MAX_HEIGHT,
  GLASS_LAYERS,
  GLASS_APPEARANCE,
  IMPACT_EMISSIVE_COLOR_SOURCE,
  PULSE_LIGHT_RESPONSE,
  VISUAL_RESPONSE,
  sampleGlassOpacity,
  sampleInteriorTransmission,
  sampleGridGradientPhase,
  samplePulseLight,
  writePulseGradientAttributes
} from '../src/visual/gridAppearance';

describe('grid appearance', () => {
  it('uses a dedicated three-component impact tint instead of the theme highlight', () => {
    expect(IMPACT_EMISSIVE_COLOR_SOURCE).toEqual({
      source: 'impactTint',
      usesThemeHighlight: false,
      extraGpuAttributes: 3
    });
  });

  it('uses tall thin bounded columns', () => {
    expect(GRID_COLUMN_WIDTH_SCALE).toBe(0.9);
    expect(GRID_BASE_HEIGHT).toBeGreaterThanOrEqual(1);
    expect(GRID_MAX_HEIGHT).toBeGreaterThanOrEqual(12);
  });

  it('provides bounded frosted-glass and iridescence settings', () => {
    expect(GLASS_APPEARANCE.opacity).toBeCloseTo(0.4);
    expect(GLASS_APPEARANCE.fresnelStrength).toBeGreaterThan(0);
    expect(GLASS_APPEARANCE.iridescenceStrength).toBeGreaterThan(0);
    expect(GLASS_APPEARANCE.iridescenceStrength).toBeLessThanOrEqual(1);
    expect(Object.values(GLASS_APPEARANCE).every(Number.isFinite)).toBe(true);
  });

  it('keeps local pulse lighting concentrated and bounded', () => {
    expect(samplePulseLight(1)).toEqual({ center: 1, neighbor: 0.3, outer: 0.1 });
    expect(samplePulseLight(9).center).toBeLessThanOrEqual(1);
    expect(samplePulseLight(Number.NaN)).toEqual({ center: 0, neighbor: 0, outer: 0 });
    expect(PULSE_LIGHT_RESPONSE.topGlowMax).toBeCloseTo(0.98);
    expect(PULSE_LIGHT_RESPONSE.bloomContribution).toBeCloseTo(0.18);
    expect(VISUAL_RESPONSE.pulseEmissive).toBeCloseTo(0.92);
  });

  it('writes one allocation-free RGB pulse gradient for every instance', () => {
    const starts = new Float32Array(6);
    const ends = new Float32Array(6);
    writePulseGradientAttributes(0x4f7dff, 0x9b5cff, starts, ends);
    expect(Array.from(starts)).toEqual([
      Math.fround(0.0781874218051863), Math.fround(0.205078736390317), 1,
      Math.fround(0.0781874218051863), Math.fround(0.205078736390317), 1
    ]);
    expect(Array.from(ends)).toEqual([
      Math.fround(0.327778098056542), Math.fround(0.107023102978268), 1,
      Math.fround(0.327778098056542), Math.fround(0.107023102978268), 1
    ]);
  });

  it('increases frosted-glass alpha only at viewing edges', () => {
    expect(sampleGlassOpacity(0)).toBeCloseTo(0.4);
    expect(sampleGlassOpacity(1)).toBeCloseTo(0.65);
    expect(sampleGlassOpacity(Number.NaN)).toBeCloseTo(0.4);
    expect(GLASS_LAYERS.innerGlowMax).toBeLessThan(0.8);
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
