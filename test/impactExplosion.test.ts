import { describe, expect, it } from 'vitest';
import {
  IMPACT_EXPLOSION,
  sampleImpactExplosionField,
  stableImpactNoise
} from '../src/visual/impactExplosion';

const base = {
  centerU: 0.5,
  centerV: 0.5,
  progress: 0.55,
  strength: 0.82,
  heatStrength: 0.75,
  radiusScale: 0.32,
  bandScale: 1,
  seed: 41,
  mid: 0.62,
  treble: 0.46,
  elapsed: 1.2,
  motionSpeed: 1
};

describe('irregular impact explosion field', () => {
  it('is deterministic while changing shape for a new explosion seed', () => {
    const input = { ...base, gridU: 0.57, gridV: 0.64 };
    const first = sampleImpactExplosionField(input);
    expect(sampleImpactExplosionField(input)).toEqual(first);
    expect(sampleImpactExplosionField({ ...input, seed: 82 })).not.toEqual(first);
    expect(stableImpactNoise(3.2, 1.7, 41)).toBe(stableImpactNoise(3.2, 1.7, 41));
  });

  it('creates varied pillar heights and broken crest clusters', () => {
    const samples = Array.from({ length: 256 }, (_, index) => {
      const angle = index / 256 * Math.PI * 2;
      return sampleImpactExplosionField({
        ...base,
        gridU: 0.5 + Math.cos(angle) * 0.18,
        gridV: 0.5 + Math.sin(angle) * 0.18
      });
    });

    expect(new Set(samples.map((sample) => sample.heightFactor.toFixed(3))).size).toBeGreaterThan(24);
    expect(samples.some((sample) => sample.heightFactor >= 1.4)).toBe(true);
    expect(samples.some((sample) => sample.heightFactor <= 0.45)).toBe(true);
    expect(samples.some((sample) => sample.gapMask < 0.35)).toBe(true);
    expect(samples.some((sample) => sample.gapMask > 0.8)).toBe(true);
    expect(samples.some((sample) => sample.splash > 0.15)).toBe(true);
    expect(samples.filter((sample) => sample.splash > 0.05).length).toBeLessThan(samples.length * 0.45);
  });

  it('exposes a leading swell, dominant ocean crest, and trailing rebound', () => {
    const samples = Array.from({ length: 41 * 41 }, (_, index) => sampleImpactExplosionField({
      ...base,
      gridU: 0.3 + (index % 41) / 40 * 0.4,
      gridV: 0.3 + Math.floor(index / 41) / 40 * 0.4
    }));
    const maximumLeading = Math.max(...samples.map((sample) => sample.leadingSwell));
    const maximumCrest = Math.max(...samples.map((sample) => sample.mainCrest));
    const maximumRebound = Math.max(...samples.map((sample) => sample.rebound));

    expect(maximumLeading).toBeGreaterThan(0.1);
    expect(maximumCrest).toBeGreaterThan(maximumLeading);
    expect(maximumCrest).toBeGreaterThan(maximumRebound);
    expect(maximumRebound).toBeGreaterThan(0.1);
    expect(samples.some((sample) => sample.oceanMotion > 0.4)).toBe(true);
  });

  it('keeps brightness random independent from height and below the glow cap', () => {
    const samples = Array.from({ length: 196 }, (_, index) => sampleImpactExplosionField({
      ...base,
      gridU: (index % 14 + 0.5) / 14,
      gridV: (Math.floor(index / 14) + 0.5) / 14
    }));
    const height = samples.map((sample) => sample.heightFactor);
    const brightness = samples.map((sample) => sample.brightnessFactor);

    expect(Math.abs(correlation(height, brightness))).toBeLessThan(0.9);
    expect(samples.every((sample) => sample.glow >= 0 && sample.glow <= IMPACT_EXPLOSION.crestGlowLimit)).toBe(true);
  });

  it('limits soft white heat to the early compact core and sparse hot tips', () => {
    const early = sampleImpactExplosionField({ ...base, progress: 0.04, gridU: 0.5, gridV: 0.5 });
    const late = sampleImpactExplosionField({ ...base, progress: 0.32, gridU: 0.5, gridV: 0.5 });
    const cold = sampleImpactExplosionField({ ...base, heatStrength: 0, progress: 0.04, gridU: 0.5, gridV: 0.5 });

    expect(early.heat).toBeGreaterThan(0);
    expect(early.heat).toBeLessThanOrEqual(1);
    expect(late.heat).toBe(0);
    expect(cold.heat).toBe(0);
  });

  it('leaves a short varied wake after the front and eventually decays', () => {
    const currentFront = sampleImpactExplosionField({ ...base, progress: 0.5, gridU: 0.62, gridV: 0.5 });
    const farBehind = sampleImpactExplosionField({ ...base, progress: 0.95, gridU: 0.52, gridV: 0.5 });

    expect(currentFront.wake).toBeGreaterThan(farBehind.wake);
    expect(farBehind.wake).toBeLessThan(0.08);
  });

  it('releases raised columns continuously behind the moving crest', () => {
    const near = sampleImpactExplosionField({ ...base, progress: 0.72, gridU: 0.69, gridV: 0.5 });
    const middle = sampleImpactExplosionField({ ...base, progress: 0.72, gridU: 0.64, gridV: 0.5 });
    const settled = sampleImpactExplosionField({ ...base, progress: 0.72, gridU: 0.5, gridV: 0.5 });
    expect(near.release).toBeGreaterThan(middle.release);
    expect(middle.release).toBeGreaterThan(settled.release);
    expect(settled.release).toBeLessThan(0.05);
  });

  it('exposes a bounded interior focus that follows the expanding blast', () => {
    const center = sampleImpactExplosionField({ ...base, gridU: 0.5, gridV: 0.5 });
    const inside = sampleImpactExplosionField({ ...base, gridU: 0.58, gridV: 0.5 });
    const outside = sampleImpactExplosionField({ ...base, gridU: 0.9, gridV: 0.9 });
    expect(center.interiorFocus).toBeGreaterThan(0.95);
    expect(inside.interiorFocus).toBeGreaterThan(outside.interiorFocus);
    expect([center, inside, outside].every((sample) => sample.interiorFocus >= 0 && sample.interiorFocus <= 1)).toBe(true);
  });

  it('sanitizes non-finite inputs and reuses an optional target', () => {
    const target = {
      lift: 99,
      crest: 99,
      wake: 99,
      glow: 99,
      heat: 99,
      gapMask: 99,
      heightFactor: 99,
      brightnessFactor: 99,
      interiorFocus: 99,
      splash: 99,
      release: 99,
      interiorArea: 99,
      leadingSwell: 99,
      mainCrest: 99,
      rebound: 99,
      oceanHeight: 99,
      oceanMotion: 99
    };
    const result = sampleImpactExplosionField({
      ...base,
      gridU: Number.NaN,
      gridV: Number.POSITIVE_INFINITY,
      strength: Number.NaN
    }, target);

    expect(result).toBe(target);
    expect(Object.values(result).every(Number.isFinite)).toBe(true);
    expect(result.lift).toBeGreaterThanOrEqual(0);
  });
});

function correlation(left: number[], right: number[]): number {
  const leftMean = left.reduce((sum, value) => sum + value, 0) / left.length;
  const rightMean = right.reduce((sum, value) => sum + value, 0) / right.length;
  let numerator = 0;
  let leftVariance = 0;
  let rightVariance = 0;
  for (let index = 0; index < left.length; index += 1) {
    const leftDelta = left[index] - leftMean;
    const rightDelta = right[index] - rightMean;
    numerator += leftDelta * rightDelta;
    leftVariance += leftDelta * leftDelta;
    rightVariance += rightDelta * rightDelta;
  }
  return numerator / Math.sqrt(leftVariance * rightVariance);
}
