import { describe, expect, it } from 'vitest';
import {
  createGridMotionSeed,
  sampleBassDrumhead,
  sampleLocalGridPulse,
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
