import { describe, expect, it } from 'vitest';
import {
  IMPACT_TINT_RESPONSE,
  sampleImpactTintMix,
  selectImpactTintColor
} from '../src/visual/impactTint';

describe('impact tint response', () => {
  it('selects the exact palette color from the stronger wave', () => {
    expect(selectImpactTintColor(0x24105e, 0.72, 0x6329b8, 0.28)).toBe(0x24105e);
    expect(selectImpactTintColor(0x24105e, 0.18, 0x6329b8, 0.64)).toBe(0x6329b8);
  });

  it('returns no tint when neither wave affects the column', () => {
    expect(selectImpactTintColor(0x24105e, 0, 0x6329b8, 0)).toBe(0);
    expect(selectImpactTintColor(0x24105e, Number.NaN, 0x6329b8, -1)).toBe(0);
  });

  it('makes ordinary impact strength visibly dominant while staying bounded', () => {
    expect(sampleImpactTintMix(0)).toBe(0);
    expect(sampleImpactTintMix(0.34)).toBeCloseTo(IMPACT_TINT_RESPONSE.surfaceMix);
    expect(sampleImpactTintMix(0.2)).toBeGreaterThan(0.6);
    expect(sampleImpactTintMix(10)).toBeLessThanOrEqual(1);
    expect(sampleImpactTintMix(Number.NaN)).toBe(0);
  });

  it('uses a softer but still visible mix for the inner glass pass', () => {
    expect(sampleImpactTintMix(0.34, 'inner')).toBeCloseTo(IMPACT_TINT_RESPONSE.innerMix);
    expect(IMPACT_TINT_RESPONSE.innerMix).toBeGreaterThan(0.7);
    expect(IMPACT_TINT_RESPONSE.innerMix).toBeLessThan(IMPACT_TINT_RESPONSE.surfaceMix);
  });
});
