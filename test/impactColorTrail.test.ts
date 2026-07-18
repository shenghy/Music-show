import { describe, expect, it } from 'vitest';
import {
  advanceImpactTrailStrength,
  sampleImpactDisplacementStrength
} from '../src/visual/impactColorTrail';

describe('impact color trail', () => {
  it('captures the live wave glow immediately', () => {
    expect(advanceImpactTrailStrength(0, 0.82, 0, 1 / 60)).toBeCloseTo(0.82, 6);
  });

  it('keeps a strong tint after the wave has passed while the column is displaced', () => {
    const retained = advanceImpactTrailStrength(0.9, 0, 0.7, 1 / 60);

    expect(retained).toBeGreaterThan(0.8);
    expect(sampleImpactDisplacementStrength(0.7)).toBeGreaterThan(0.75);
  });

  it('fades smoothly as a column approaches its resting height', () => {
    const previous = 0.8;
    const next = advanceImpactTrailStrength(previous, 0, 0.03, 1 / 60);

    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(previous);
  });

  it('clears the tint after the settled column finishes releasing', () => {
    let strength = 0.8;
    for (let frame = 0; frame < 180; frame += 1) {
      strength = advanceImpactTrailStrength(strength, 0, 0, 1 / 60);
    }

    expect(strength).toBe(0);
  });

  it('keeps invalid inputs finite and bounded', () => {
    const values = [
      advanceImpactTrailStrength(Number.NaN, Number.POSITIVE_INFINITY, Number.NaN, -1),
      advanceImpactTrailStrength(4, -2, -5, Number.POSITIVE_INFINITY),
      sampleImpactDisplacementStrength(Number.NaN),
      sampleImpactDisplacementStrength(Number.POSITIVE_INFINITY)
    ];

    expect(values.every(Number.isFinite)).toBe(true);
    expect(values.every((value) => value >= 0 && value <= 1)).toBe(true);
  });
});
