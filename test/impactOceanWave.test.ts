import { describe, expect, it } from 'vitest';
import {
  IMPACT_OCEAN_WAVE,
  sampleImpactOceanWave
} from '../src/visual/impactOceanWave';

describe('impact ocean wave', () => {
  const sample = (
    signedDistance: number,
    strength = 0.8,
    heightNoise = 0.5
  ) => sampleImpactOceanWave({
    signedDistance,
    band: 0.02,
    strength,
    gapMask: 0.9,
    heightNoise
  });

  it('raises a leading swell ahead of the crest without a rebound', () => {
    const ahead = sample(0.05);

    expect(ahead.leadingSwell).toBeGreaterThan(0);
    expect(ahead.rebound).toBe(0);
    expect(ahead.lift).toBeGreaterThan(0);
  });

  it('makes the main crest the dominant 1.8x phase', () => {
    const crest = sample(0);
    const leading = sample(0.05);
    const rebound = sample(-0.072);

    expect(IMPACT_OCEAN_WAVE.crestGain).toBe(1.8);
    expect(crest.mainCrest).toBeGreaterThan(0.7);
    expect(crest.lift).toBeGreaterThan(leading.lift);
    expect(crest.lift).toBeGreaterThan(rebound.lift);
  });

  it('drives a strong crest by a perceptible world-space pillar height', () => {
    const lowVariation = sampleImpactOceanWave({
      signedDistance: 0,
      band: 0.02,
      strength: 1,
      gapMask: 1,
      heightNoise: 0
    });
    const highVariation = sampleImpactOceanWave({
      signedDistance: 0,
      band: 0.02,
      strength: 1,
      gapMask: 1,
      heightNoise: 1
    });

    expect(lowVariation.heightLift).toBeGreaterThanOrEqual(8);
    expect(highVariation.heightLift).toBeGreaterThanOrEqual(13.5);
    expect(highVariation.heightLift).toBeLessThanOrEqual(14);
  });

  it('keeps a height-only wake behind the passing light crest', () => {
    const trailing = sample(-0.08, 1, 1);

    expect(trailing.mainCrest).toBe(0);
    expect(trailing.heightLift).toBeGreaterThan(4);
  });

  it('adds a trailing rebound near thirty-five percent of the crest gain', () => {
    const crest = sample(0);
    const rebound = sample(-0.072);

    expect(IMPACT_OCEAN_WAVE.reboundGain).toBe(0.35);
    expect(rebound.rebound).toBeGreaterThan(0);
    expect(rebound.leadingSwell).toBe(0);
    expect(rebound.lift / crest.lift).toBeGreaterThan(0.15);
    expect(rebound.lift / crest.lift).toBeLessThan(0.4);
  });

  it('decays all phases outside the authored wave bands', () => {
    const farAhead = sample(0.2);
    const farBehind = sample(-0.2);

    expect(farAhead.lift).toBe(0);
    expect(farBehind.lift).toBe(0);
    expect(farAhead.motion).toBe(0);
    expect(farBehind.motion).toBe(0);
  });

  it('scales raw phases linearly with bass strength', () => {
    const soft = sample(0, 0.35);
    const strong = sample(0, 0.7);

    expect(strong.mainCrest).toBeCloseTo(soft.mainCrest * 2, 5);
  });

  it('keeps stable per-cell height variation between seventy and one hundred percent', () => {
    expect(sample(0, 0.8, 0).heightVariation).toBeCloseTo(0.7);
    expect(sample(0, 0.8, 1).heightVariation).toBeCloseTo(1);
  });

  it('returns finite non-negative output for invalid inputs', () => {
    const result = sampleImpactOceanWave({
      signedDistance: Number.NaN,
      band: Number.POSITIVE_INFINITY,
      strength: Number.NaN,
      gapMask: Number.NEGATIVE_INFINITY,
      heightNoise: Number.NaN
    });

    expect(Object.values(result).every(Number.isFinite)).toBe(true);
    expect(Object.values(result).every((value) => value >= 0)).toBe(true);
  });
});
