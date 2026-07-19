import { describe, expect, it } from 'vitest';
import {
  advanceCompactResonanceEnergy,
  createGridMotionSeed,
  isInsideImpactResonance,
  sampleBassDrumhead,
  sampleCompactResonanceWeight,
  sampleAccumulatedResonanceMultiplier,
  sampleImpactResonanceEnvelope,
  sampleLocalGridPulse,
  sampleResonanceDomeMultiplier,
  sampleResonanceIrregularMultiplier,
  sampleResonanceSparseWeight,
  scaleImpactLift,
  writeLocalPulseNeighborhood
} from '../src/visual/musicGridMotion';

describe('bass drumhead motion', () => {
  it('is strongest at the center, fades toward the edge, and stays bounded', () => {
    const center = sampleBassDrumhead(0, 0, 0.8);
    const middle = sampleBassDrumhead(0.55, 0.35, 0.8);
    const edge = sampleBassDrumhead(1, 1, 0.8);

    expect(center).toBeGreaterThan(middle);
    expect(middle).toBeGreaterThan(edge);
    expect(sampleBassDrumhead(0, 0, 0)).toBe(0);
    expect(sampleBassDrumhead(0, 0, 2)).toBeLessThanOrEqual(1);
  });

  it('sanitizes invalid drumhead inputs', () => {
    const values = [
      sampleBassDrumhead(Number.NaN, 0, 0.8),
      sampleBassDrumhead(0, Number.POSITIVE_INFINITY, 0.8),
      sampleBassDrumhead(0, 0, Number.NaN)
    ];

    expect(values.every(Number.isFinite)).toBe(true);
    expect(values.every((value) => value >= 0 && value <= 1)).toBe(true);
  });
});

describe('post-impact resonance focus', () => {
  it('limits enhanced music motion to the inner half of the impact ellipse', () => {
    expect(sampleCompactResonanceWeight(0)).toBe(1);
    expect(sampleCompactResonanceWeight(0.25)).toBeGreaterThan(0);
    expect(sampleCompactResonanceWeight(0.25)).toBeLessThan(1);
    expect(sampleCompactResonanceWeight(0.5)).toBe(0);
    expect(sampleCompactResonanceWeight(0.75)).toBe(0);
    expect(sampleCompactResonanceWeight(1)).toBe(0);

    const samples = Array.from({ length: 11 }, (_, index) =>
      sampleCompactResonanceWeight(index / 20)
    );
    expect(samples.every((value, index) => index === 0 || value <= samples[index - 1])).toBe(true);
  });

  it('accumulates unfinished core energy and releases it within two and a half beats', () => {
    const beatInterval = 0.5;
    let energy = 0;
    for (let frame = 0; frame < 30; frame += 1) {
      energy = advanceCompactResonanceEnergy(energy, 1, 0.9, 1 / 60, beatInterval);
    }
    expect(energy).toBeGreaterThan(0.5);
    const accumulated = energy;
    energy = advanceCompactResonanceEnergy(energy, 1, 0.9, 1 / 60, beatInterval);
    expect(energy).toBeGreaterThan(accumulated);
    expect(energy).toBeLessThanOrEqual(1);

    for (let frame = 0; frame < 75; frame += 1) {
      energy = advanceCompactResonanceEnergy(energy, 1, 0, 1 / 60, beatInterval);
    }
    expect(energy).toBeCloseTo(0, 5);
    expect(advanceCompactResonanceEnergy(0.8, 0, 1, 0.25, beatInterval)).toBeLessThan(0.8);
  });

  it('turns accumulated energy into irregular but bounded three-times height gain', () => {
    expect(sampleAccumulatedResonanceMultiplier(0, 0.5, 0.3, 2, 1)).toBe(1);
    const low = sampleAccumulatedResonanceMultiplier(0.25, 0.5, 0.3, 2, 1);
    const high = sampleAccumulatedResonanceMultiplier(0.75, 0.5, 0.3, 2, 1);
    expect(high).toBeGreaterThan(low);

    const varied = [0.1, 0.5, 0.9].map((seed) =>
      sampleAccumulatedResonanceMultiplier(1, seed, seed, 2, 0.8)
    );
    expect(new Set(varied).size).toBe(3);
    expect(varied.every((value) => value > 1 && value <= 3)).toBe(true);
    expect(sampleAccumulatedResonanceMultiplier(1, 1, 0.25, 0, 1)).toBeLessThanOrEqual(3);
  });

  it('sanitizes compact resonance accumulation inputs', () => {
    const values = [
      sampleCompactResonanceWeight(Number.NaN),
      advanceCompactResonanceEnergy(Infinity, Number.NaN, Infinity, -Infinity, Number.NaN),
      sampleAccumulatedResonanceMultiplier(Infinity, Infinity, Number.NaN, -Infinity, Infinity)
    ];
    expect(values.every(Number.isFinite)).toBe(true);
    expect(values[0]).toBe(0);
    expect(values[1]).toBeGreaterThanOrEqual(0);
    expect(values[1]).toBeLessThanOrEqual(1);
    expect(values[2]).toBeGreaterThanOrEqual(1);
    expect(values[2]).toBeLessThanOrEqual(3);
  });

  it('forms a smooth monotonic dome from center to ellipse edge', () => {
    expect(sampleResonanceDomeMultiplier(0)).toBeCloseTo(2);
    expect(sampleResonanceDomeMultiplier(0.5)).toBeGreaterThan(1.5);
    expect(sampleResonanceDomeMultiplier(0.5)).toBeLessThan(1.8);
    expect(sampleResonanceDomeMultiplier(1)).toBeCloseTo(1.25);
    expect(sampleResonanceDomeMultiplier(1.01)).toBe(1);

    const samples = Array.from({ length: 21 }, (_, index) =>
      sampleResonanceDomeMultiplier(index / 20)
    );
    expect(samples.every((value, index) => index === 0 || value <= samples[index - 1])).toBe(true);
  });

  it('creates deterministic same-distance height differences within safe ranges', () => {
    const centerLow = sampleResonanceIrregularMultiplier(2, 0, 0.75, 0, 1, 0);
    const centerHigh = sampleResonanceIrregularMultiplier(2, 1, 0.25, 0, 1, 1);
    const edgeLow = sampleResonanceIrregularMultiplier(1.25, 0, 0.75, 0, 1, 0);
    const edgeHigh = sampleResonanceIrregularMultiplier(1.25, 1, 0.25, 0, 1, 1);

    expect(centerLow).toBeGreaterThanOrEqual(1.65);
    expect(centerHigh).toBeLessThanOrEqual(2.15);
    expect(edgeLow).toBeGreaterThan(1);
    expect(edgeHigh).toBeLessThanOrEqual(1.3);

    const sameDistance = [0.1, 0.5, 0.9].map((seed, index) =>
      sampleResonanceIrregularMultiplier(1.65, seed, seed, index * 0.2, 1, 0.8)
    );
    expect(new Set(sameDistance).size).toBe(3);
    expect(sampleResonanceIrregularMultiplier(1.65, 0.5, 0.3, 2, 1, 0.8))
      .toBe(sampleResonanceIrregularMultiplier(1.65, 0.5, 0.3, 2, 1, 0.8));
  });

  it('fades radial variation back to normal and sanitizes invalid inputs', () => {
    expect(sampleResonanceIrregularMultiplier(2, 0.5, 0.3, 2, 0, 1)).toBe(1);
    expect(sampleResonanceIrregularMultiplier(1, 0.5, 0.3, 2, 1, 1)).toBe(1);
    const values = [
      sampleResonanceDomeMultiplier(Number.NaN),
      sampleResonanceDomeMultiplier(Number.POSITIVE_INFINITY),
      sampleResonanceIrregularMultiplier(
        Number.NaN, Number.POSITIVE_INFINITY, Number.NaN, -Infinity, Infinity, Number.NaN
      )
    ];
    expect(values.every(Number.isFinite)).toBe(true);
    expect(values.every((value) => value >= 1)).toBe(true);
  });

  it('holds for one beat and fades continuously to zero after four beats', () => {
    expect(sampleImpactResonanceEnvelope(0, 0.5)).toBe(1);
    expect(sampleImpactResonanceEnvelope(0.5, 0.5)).toBe(1);
    expect(sampleImpactResonanceEnvelope(1, 0.5)).toBeGreaterThan(0);
    expect(sampleImpactResonanceEnvelope(1.5, 0.5)).toBeGreaterThan(0);
    expect(sampleImpactResonanceEnvelope(2, 0.5)).toBe(0);
    expect(sampleImpactResonanceEnvelope(3, 0.5)).toBe(0);
  });

  it('concentrates approximately eighty percent of active cores inside the ellipse', () => {
    expect(measureInsideCoreShare(2_500, 10_000)).toBeGreaterThan(0.78);
    expect(measureInsideCoreShare(2_500, 10_000)).toBeLessThan(0.82);
    expect(measureInsideCoreShare(1_000, 10_000)).toBeGreaterThan(0.78);
    expect(measureInsideCoreShare(1_000, 10_000)).toBeLessThan(0.82);
  });

  it('lets the renderer override sparse activation and amplitude without changing defaults', () => {
    const seed = createGridMotionSeed(11);
    const baseline = sampleLocalGridPulse(seed, 0.72, 0.9, 2);
    const focused = sampleLocalGridPulse(seed, 0.72, 0.9, 2, 1, 2);
    const suppressed = sampleLocalGridPulse(seed, 0.72, 0.9, 2, 0.004, 1);
    expect(focused).toBeGreaterThan(baseline);
    expect(suppressed).toBeLessThan(focused);
    expect(sampleLocalGridPulse(seed, 0.72, 0.9, 2)).toBe(baseline);
  });

  it('doubles only the impact lift scale and bounds invalid inputs', () => {
    expect(scaleImpactLift(0.5, 1)).toBeCloseTo(5.8);
    expect(scaleImpactLift(1, 1)).toBeCloseTo(11.6);
    expect(scaleImpactLift(1.4, 1)).toBeCloseTo(16.24);
    expect(isInsideImpactResonance(9.9, 10)).toBe(true);
    expect(isInsideImpactResonance(10.1, 10)).toBe(false);
    const values = [
      sampleImpactResonanceEnvelope(Number.NaN, 0),
      sampleResonanceSparseWeight(Number.NaN, true, Infinity, Number.NaN),
      sampleResonanceIrregularMultiplier(2, Infinity, Number.NaN, Infinity, Infinity, Number.NaN),
      scaleImpactLift(Number.NaN, Infinity)
    ];
    expect(values.every(Number.isFinite)).toBe(true);
    expect(values.every((value) => value >= 0)).toBe(true);
  });
});

function measureInsideCoreShare(insideCount: number, count: number): number {
  let insideActive = 0;
  let outsideActive = 0;
  for (let index = 0; index < count; index += 1) {
    const inside = index < insideCount;
    const weight = sampleResonanceSparseWeight(
      createGridMotionSeed(index).weight,
      inside,
      insideCount / count,
      1
    );
    if (weight > 0.02) {
      if (inside) insideActive += 1;
      else outsideActive += 1;
    }
  }
  return insideActive / (insideActive + outsideActive);
}

describe('stable local grid motion', () => {
  it('propagates a sparse pulse into two decaying neighbor rings', () => {
    const source = new Float32Array(7 * 7);
    const target = new Float32Array(7 * 7);
    source[24] = 1;

    expect(writeLocalPulseNeighborhood(source, 7, 0, target)).toBe(target);
    expect(target[24]).toBeCloseTo(1);
    expect(target[25]).toBeGreaterThan(0.28);
    expect(target[25]).toBeLessThanOrEqual(0.35);
    expect(target[26]).toBeGreaterThan(0.08);
    expect(target[26]).toBeLessThan(target[25]);
    expect(target[0]).toBe(0);
  });

  it('clips neighborhood propagation safely at grid edges', () => {
    const source = new Float32Array(5 * 5);
    const target = new Float32Array(5 * 5);
    source[0] = 0.8;

    writeLocalPulseNeighborhood(source, 5, 1, target);

    expect(target.every((value) => Number.isFinite(value) && value >= 0 && value <= 1)).toBe(true);
    expect(target[0]).toBeGreaterThan(target[1]);
    expect(target[24]).toBe(0);
  });

  it('ignores inaudible baseline motion instead of spreading every cell', () => {
    const source = new Float32Array(9 * 9);
    const target = new Float32Array(9 * 9);
    source[40] = 0.005;

    writeLocalPulseNeighborhood(source, 9, 2, target);

    expect(target.every((value) => value === 0)).toBe(true);
  });

  it('is deterministic and varies across cells', () => {
    const a = createGridMotionSeed(4);
    const b = createGridMotionSeed(5);

    expect(a).toEqual(createGridMotionSeed(4));
    expect(sampleLocalGridPulse(a, 0.7, 0.8, 2))
      .not.toBe(sampleLocalGridPulse(b, 0.7, 0.8, 2));
  });

  it('stays silent without music and returns bounded motion with music', () => {
    const seed = createGridMotionSeed(11);
    expect(sampleLocalGridPulse(seed, 0, 0, 3)).toBe(0);

    const samples = Array.from({ length: 24 }, (_, index) =>
      sampleLocalGridPulse(seed, 0.72, 0.9, index * 0.13)
    );
    expect(samples.some((value) => value > 0)).toBe(true);
    expect(samples.every((value) => Number.isFinite(value) && value >= 0 && value <= 1)).toBe(true);
  });

  it('keeps active local jumps sparse across a dense grid', () => {
    const active = Array.from({ length: 1000 }, (_, index) =>
      sampleLocalGridPulse(createGridMotionSeed(index), 0.72, 0.9, 2)
    ).filter((value) => value > 0.02).length;

    expect(active).toBeGreaterThan(25);
    expect(active).toBeLessThan(180);
  });
});
