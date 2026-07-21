import { describe, expect, it } from 'vitest';
import {
  IMPACT_SKY_LIGHT,
  combineImpactSkyStrength,
  sampleImpactSkyEnvelope,
  sampleImpactSkyRadius,
  sampleImpactSkySpatialFalloff,
  sampleImpactSkyVerticalTravel
} from '../src/visual/impactSkyIllumination';

describe('impact sky illumination', () => {
  it('attacks quickly, follows the rising plume and fades after it reaches the top', () => {
    expect(sampleImpactSkyEnvelope(0)).toBe(0);
    expect(sampleImpactSkyEnvelope(0.08)).toBeGreaterThan(0.7);
    expect(IMPACT_SKY_LIGHT.plumeEnd).toBeGreaterThanOrEqual(1.9);
    expect(IMPACT_SKY_LIGHT.duration - IMPACT_SKY_LIGHT.plumeEnd).toBeCloseTo(0.4);
    expect(sampleImpactSkyEnvelope(1.7)).toBeGreaterThanOrEqual(
      sampleImpactSkyEnvelope(0.45)
    );
    expect(sampleImpactSkyEnvelope(2.12)).toBeLessThan(sampleImpactSkyEnvelope(1.9));
    expect(sampleImpactSkyEnvelope(IMPACT_SKY_LIGHT.duration)).toBe(0);
    expect(sampleImpactSkyEnvelope(Number.NaN)).toBe(0);
  });

  it('moves the local glow from the impact toward the screen top', () => {
    expect(sampleImpactSkyVerticalTravel(0)).toBe(0);
    expect(sampleImpactSkyVerticalTravel(0.2)).toBeGreaterThan(0);
    expect(sampleImpactSkyVerticalTravel(1.5)).toBeGreaterThan(
      sampleImpactSkyVerticalTravel(0.2)
    );
    expect(sampleImpactSkyVerticalTravel(3)).toBeLessThanOrEqual(0.62);
    expect(Number.isFinite(sampleImpactSkyVerticalTravel(Number.NaN))).toBe(true);
  });

  it('expands a local glow without becoming a full-screen flash', () => {
    const early = sampleImpactSkyRadius(0.08);
    const late = sampleImpactSkyRadius(0.5);

    expect(early).toBeGreaterThanOrEqual(IMPACT_SKY_LIGHT.startRadius);
    expect(late).toBeGreaterThan(early);
    expect(late).toBeLessThanOrEqual(IMPACT_SKY_LIGHT.endRadius);
    expect(IMPACT_SKY_LIGHT.maximumStrength).toBeLessThanOrEqual(0.32);
  });

  it('uses a smooth finite spatial falloff', () => {
    expect(sampleImpactSkySpatialFalloff(0)).toBe(1);
    expect(sampleImpactSkySpatialFalloff(0.5)).toBeGreaterThan(0);
    expect(sampleImpactSkySpatialFalloff(0.5)).toBeLessThan(1);
    expect(sampleImpactSkySpatialFalloff(1)).toBe(0);
    expect(sampleImpactSkySpatialFalloff(1.1)).toBe(0);
    expect(sampleImpactSkySpatialFalloff(Number.NaN)).toBe(1);
  });

  it('bounds overlapping local lights', () => {
    expect(combineImpactSkyStrength([])).toBe(0);
    expect(combineImpactSkyStrength([0.4])).toBeCloseTo(0.4);
    expect(combineImpactSkyStrength([1, 1, 1])).toBeLessThanOrEqual(1);
    expect(combineImpactSkyStrength([Number.NaN, 0.5])).toBeCloseTo(0.5);
  });
});
