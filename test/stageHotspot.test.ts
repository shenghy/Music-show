import { describe, expect, it } from 'vitest';
import {
  samplePillarHeightHighlight,
  STAGE_HOTSPOT,
  resolveStageHotspotUv
} from '../src/visual/stageHotspot';

const DISC_RADIUS = 20;

describe('fixed stage hotspot', () => {
  it.each([
    [0, 0.5, 0.175],
    [Math.PI / 2, 0.825, 0.5],
    [Math.PI, 0.5, 0.825]
  ])('maps rotation %s to the expected disc UV', (rotation, expectedU, expectedV) => {
    const uv = resolveStageHotspotUv(rotation, DISC_RADIUS);

    expect(uv.u).toBeCloseTo(expectedU);
    expect(uv.v).toBeCloseTo(expectedV);
  });

  it('reconstructs the same world hotspot after a positive Y rotation', () => {
    const rotation = Math.PI * 0.37;
    const uv = resolveStageHotspotUv(rotation, DISC_RADIUS);
    const localX = (uv.u - 0.5) * DISC_RADIUS * 2;
    const localZ = (uv.v - 0.5) * DISC_RADIUS * 2;
    const worldX = Math.cos(rotation) * localX + Math.sin(rotation) * localZ;
    const worldZ = -Math.sin(rotation) * localX + Math.cos(rotation) * localZ;

    expect(worldX).toBeCloseTo(STAGE_HOTSPOT.worldX);
    expect(worldZ).toBeCloseTo(STAGE_HOTSPOT.worldZ);
  });

  it('returns finite bounded UVs for invalid rotations and radii', () => {
    const samples = [
      resolveStageHotspotUv(Number.NaN, DISC_RADIUS),
      resolveStageHotspotUv(Infinity, DISC_RADIUS),
      resolveStageHotspotUv(0, 0),
      resolveStageHotspotUv(0, -DISC_RADIUS),
      resolveStageHotspotUv(0, Number.NaN),
      resolveStageHotspotUv(0, Infinity)
    ];

    for (const uv of samples) {
      expect(Number.isFinite(uv.u)).toBe(true);
      expect(Number.isFinite(uv.v)).toBe(true);
      expect(uv.u).toBeGreaterThanOrEqual(0);
      expect(uv.u).toBeLessThanOrEqual(1);
      expect(uv.v).toBeGreaterThanOrEqual(0);
      expect(uv.v).toBeLessThanOrEqual(1);
    }
  });

  it('exposes the frozen stage hotspot configuration', () => {
    expect(STAGE_HOTSPOT).toEqual({
      worldX: 0,
      worldZ: -13,
      focusRadius: 0.46,
      highlightReferenceHeight: 40
    });
    expect(Object.isFrozen(STAGE_HOTSPOT)).toBe(true);
  });

  it('reuses the supplied target object', () => {
    const target = { u: -1, v: -1 };
    const result = resolveStageHotspotUv(Math.PI / 2, DISC_RADIUS, target);

    expect(result).toBe(target);
    expect(target.u).toBeCloseTo(0.825);
    expect(target.v).toBeCloseTo(0.5);
  });
});

describe('pillar height highlight sampling', () => {
  it('keeps pillars below thirty units dark for the height highlight threshold', () => {
    expect(samplePillarHeightHighlight(0, 0.75)).toBe(0);
    expect(samplePillarHeightHighlight(29.99, 0.75)).toBe(0);
    expect(samplePillarHeightHighlight(30, 0.75)).toBe(0);
  });

  it('smoothly brightens pillars from thirty to forty units', () => {
    const low = samplePillarHeightHighlight(32, 0.75);
    const middle = samplePillarHeightHighlight(35, 0.75);
    const high = samplePillarHeightHighlight(38, 0.75);

    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(middle);
    expect(middle).toBeLessThan(high);
    expect(high).toBeLessThan(1);
  });

  it('strictly brightens thirty-two, thirty-six, and forty unit pillars and reaches one at forty', () => {
    const samples = [32, 36, 40].map((height) => samplePillarHeightHighlight(height, 0.75));

    expect(samples[0]).toBeLessThan(samples[1]);
    expect(samples[1]).toBeLessThan(samples[2]);
    expect(samples[2]).toBe(1);
  });

  it('uses a threshold of 0.75 when threshold is omitted', () => {
    const sample = samplePillarHeightHighlight(35);

    expect(Number.isFinite(sample)).toBe(true);
    expect(sample).toBeCloseTo(samplePillarHeightHighlight(35, 0.75));
  });

  it('does not allow a legacy hotspot weight to suppress a tall pillar', () => {
    const callFromLegacyJavaScript = samplePillarHeightHighlight as (...args: number[]) => number;

    expect(callFromLegacyJavaScript(35, 0.75, 0)).toBeCloseTo(samplePillarHeightHighlight(35, 0.75));
    expect(callFromLegacyJavaScript(40, 0.75, 0)).toBe(1);
  });

  it('returns finite bounded values for invalid inputs', () => {
    const samples = [
      samplePillarHeightHighlight(Number.NaN, 0.7),
      samplePillarHeightHighlight(Infinity, 0.7),
      samplePillarHeightHighlight(50, Number.NaN),
      samplePillarHeightHighlight(50, Infinity),
      samplePillarHeightHighlight(50, -Infinity),
      samplePillarHeightHighlight(50, -10),
      samplePillarHeightHighlight(50, 10)
    ];

    for (const sample of samples) {
      expect(Number.isFinite(sample)).toBe(true);
      expect(sample).toBeGreaterThanOrEqual(0);
      expect(sample).toBeLessThanOrEqual(1);
    }
  });
});
