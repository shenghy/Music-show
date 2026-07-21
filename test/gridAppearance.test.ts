import { describe, expect, it } from 'vitest';
import * as gridAppearanceModule from '../src/visual/gridAppearance';
import {
  CRYSTAL_PILLAR_APPEARANCE,
  HEIGHT_HIGHLIGHT_APPEARANCE,
  GRID_BASE_HEIGHT,
  GRID_COLUMN_WIDTH_SCALE,
  GRID_MAX_HEIGHT,
  GLASS_LAYERS,
  GLASS_APPEARANCE,
  IMPACT_EMISSIVE_COLOR_SOURCE,
  PULSE_LIGHT_RESPONSE,
  VISUAL_RESPONSE,
  sampleGlassOpacity,
  compressHighlightRadiance,
  sampleCrystalPillarLight,
  sampleInteriorTransmission,
  sampleGridGradientPhase,
  samplePulseLight,
  writePulseGradientAttributes
} from '../src/visual/gridAppearance';

describe('grid appearance', () => {
  it('dims a latched meteor highlight with height and clears only at rest', () => {
    const sample = (gridAppearanceModule as unknown as {
      sampleLatchedImpactHighlight?: (height: number, latched: boolean) => number;
    }).sampleLatchedImpactHighlight;

    expect(sample).toBeTypeOf('function');
    if (!sample) return;
    const low = sample(GRID_BASE_HEIGHT + 0.05, true);
    const middle = sample(18, true);
    const high = sample(34, true);

    expect(sample(GRID_BASE_HEIGHT, true)).toBe(0);
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(middle);
    expect(middle).toBeLessThan(high);
    expect(high).toBe(1);
    expect(sample(34, false)).toBe(0);
  });
  it('soft-caps highlight radiance while preserving hue ratios', () => {
    expect(compressHighlightRadiance([4, 2, 1])).toEqual([1.2, 0.6, 0.3]);
    expect(compressHighlightRadiance([0.8, 0.4, 0.2])).toEqual([0.8, 0.4, 0.2]);
    expect(Object.values(HEIGHT_HIGHLIGHT_APPEARANCE).every(Number.isFinite)).toBe(true);
    expect(HEIGHT_HIGHLIGHT_APPEARANCE.bodyMax).toBeLessThan(
      HEIGHT_HIGHLIGHT_APPEARANCE.topMax
    );
    expect(compressHighlightRadiance([Number.NaN, Infinity, -1])
      .every(Number.isFinite)).toBe(true);
  });
  it('keeps solid crystal pillars dim but readable at idle', () => {
    const idle = sampleCrystalPillarLight(0, 0);

    expect(CRYSTAL_PILLAR_APPEARANCE.transparent).toBe(false);
    expect(CRYSTAL_PILLAR_APPEARANCE.depthWrite).toBe(true);
    expect(idle.body).toBeGreaterThan(0);
    expect(idle.body).toBeLessThan(0.25);
    expect(idle.top).toBeGreaterThan(idle.body);
    expect(idle.inner).toBeGreaterThan(0);
  });

  it('brightens the crystal body and cap monotonically with local music energy', () => {
    const idle = sampleCrystalPillarLight(0, 0);
    const medium = sampleCrystalPillarLight(0.5, 0);
    const peak = sampleCrystalPillarLight(1, 0);

    expect(medium.body).toBeGreaterThan(idle.body);
    expect(peak.body).toBeGreaterThan(medium.body);
    expect(medium.top).toBeGreaterThan(idle.top);
    expect(peak.top).toBeGreaterThan(medium.top);
    expect(peak.inner).toBeGreaterThan(medium.inner);
  });

  it('focuses beat flashes on locally active caps instead of the whole body', () => {
    const withoutBeat = sampleCrystalPillarLight(0.8, 0);
    const withBeat = sampleCrystalPillarLight(0.8, 1);
    const inactiveBeat = sampleCrystalPillarLight(0, 1);

    expect(withBeat.body).toBeCloseTo(withoutBeat.body);
    expect(withBeat.top - withoutBeat.top).toBeGreaterThan(0.15);
    expect(inactiveBeat.top).toBeLessThan(withBeat.top);
  });

  it('clamps invalid crystal light inputs to finite safe outputs', () => {
    for (const value of Object.values(sampleCrystalPillarLight(Number.NaN, Infinity))) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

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
    expect(GRID_MAX_HEIGHT).toBe(20);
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

  it('uses softer impact glow and doubles the local music stretch', () => {
    expect(VISUAL_RESPONSE.impactEmissive).toBeCloseTo(1.3);
    expect(VISUAL_RESPONSE.impactBloom).toBeCloseTo(0.28);
    expect(VISUAL_RESPONSE.localStretch).toBe(9);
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
