import { describe, expect, it } from 'vitest';
import {
  IMPACT_FOCUS,
  selectBoundedImpactFrameIndex,
  sampleImpactHotspotDistance,
  sampleImpactPlacementUv,
  sampleImpactRadialProbability,
  sampleImpactRadialResponse
} from '../src/visual/impactFocus';
import { resolveGpuImpactActivityProbabilities } from '../src/visual/gpuTerrain';

describe('screen-fixed impact focus', () => {
  it('selects a valid separated frame inside the current hotspot', () => {
    const gridSize = 41;
    const frames = Array.from({ length: gridSize * gridSize }, (_, index) => ({
      u: (index % gridSize + 0.5) / gridSize,
      v: (Math.floor(index / gridSize) + 0.5) / gridSize,
      surfaceMask: 1
    }));
    const hotspot = { u: 0.68, v: 0.37 };
    const selected = selectBoundedImpactFrameIndex(
      frames,
      gridSize,
      new Int32Array([-1, -1, -1]),
      91,
      hotspot,
      0.85
    );

    expect(selected).toBeGreaterThanOrEqual(0);
    expect(sampleImpactHotspotDistance(frames[selected], hotspot, 0.85))
      .toBeLessThanOrEqual(1.08);
  });

  it('places deterministic varied candidates inside the hotspot ellipse', () => {
    const hotspots = [
      { u: 0.5, v: 0.45 },
      { u: 0.66, v: 0.34 },
      { u: 0.34, v: 0.62 }
    ];

    for (const hotspot of hotspots) {
      const candidates = Array.from({ length: 256 }, (_, index) =>
        sampleImpactPlacementUv(index, 91, hotspot, 0.85)
      );
      expect(candidates).toEqual(
        Array.from({ length: 256 }, (_, index) =>
          sampleImpactPlacementUv(index, 91, hotspot, 0.85)
        )
      );
      expect(new Set(candidates.map(({ u, v }) => `${u.toFixed(5)}:${v.toFixed(5)}`)).size)
        .toBeGreaterThan(240);
      expect(candidates.every(({ u, v }) => u >= 0 && u <= 1 && v >= 0 && v <= 1))
        .toBe(true);
      expect(candidates.every((candidate) =>
        sampleImpactHotspotDistance(candidate, hotspot, 0.85) <= 1 + 1e-9
      )).toBe(true);
    }
  });

  it('orders activity and average height from impact center to edge', () => {
    const distances = [0, 0.5, 1];
    const responses = distances.map((distance) =>
      Array.from({ length: 400 }, (_, seed) => sampleImpactRadialResponse(distance, seed))
    );
    const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const heightMeans = responses.map((ring) => average(ring.map(({ heightFactor }) => heightFactor)));
    const activityMeans = responses.map((ring) => average(ring.map(({ activityFactor }) => activityFactor)));

    expect(heightMeans[0]).toBeGreaterThan(heightMeans[1]);
    expect(heightMeans[1]).toBeGreaterThan(heightMeans[2]);
    expect(activityMeans[0]).toBeGreaterThan(activityMeans[1]);
    expect(activityMeans[1]).toBeGreaterThan(activityMeans[2]);
  });

  it('keeps deterministic per-pillar height variation within twenty percent', () => {
    const samples = Array.from({ length: 512 }, (_, seed) =>
      sampleImpactRadialResponse(0.45, seed)
    );
    expect(new Set(samples.map(({ heightFactor }) => heightFactor.toFixed(4))).size)
      .toBeGreaterThan(100);
    expect(samples.every(({ randomFactor }) =>
      randomFactor >= IMPACT_FOCUS.randomHeightMin
        && randomFactor <= IMPACT_FOCUS.randomHeightMax
    )).toBe(true);
  });

  it('keeps the radial activity redistribution near the existing eighty-twenty split', () => {
    for (const area of [0.08, 0.25, 0.55]) {
      const base = resolveGpuImpactActivityProbabilities(area);
      const samples = Array.from({ length: 20_000 }, (_, index) => {
        const distance = Math.sqrt((index + 0.5) / 20_000);
        return sampleImpactRadialProbability(base.inside, base.outside, distance);
      });
      const insideMean = samples.reduce((sum, sample) => sum + sample.inside, 0) / samples.length;
      const outsideMean = samples.reduce((sum, sample) => sum + sample.outside, 0) / samples.length;
      const insideActive = area * insideMean;
      const outsideActive = (1 - area) * outsideMean;
      const share = insideActive / (insideActive + outsideActive);

      expect(share).toBeGreaterThan(0.77);
      expect(share).toBeLessThan(0.83);
      expect(samples[0].inside).toBeGreaterThan(samples[samples.length - 1].inside);
    }
  });

  it('sanitizes invalid placement and radial inputs', () => {
    const placement = sampleImpactPlacementUv(
      Number.NaN,
      Infinity,
      { u: Number.NaN, v: Infinity },
      Number.NaN
    );
    const response = sampleImpactRadialResponse(Number.NaN, Infinity);

    expect(Object.values(placement).every(Number.isFinite)).toBe(true);
    expect(Object.values(response).every(Number.isFinite)).toBe(true);
    expect(sampleImpactHotspotDistance(placement, { u: 0.5, v: 0.5 }, 0.85))
      .toBeGreaterThanOrEqual(0);
  });
});
