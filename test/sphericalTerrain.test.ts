import { describe, expect, it } from 'vitest';
import { createSphereFrames } from '../src/visual/sphericalTerrain';

const dot = (left: readonly number[], right: readonly number[]) =>
  left.reduce((sum, value, index) => sum + value * right[index], 0);

const length = (vector: readonly number[]) => Math.hypot(...vector);

const cross = (left: readonly number[], right: readonly number[]) => [
  left[1] * right[2] - left[2] * right[1],
  left[2] * right[0] - left[0] * right[2],
  left[0] * right[1] - left[1] * right[0]
];

describe('spherical terrain sampling', () => {
  it('creates a stable staggered grid at different densities', () => {
    const sparse = createSphereFrames(3, 8);
    const dense = createSphereFrames(7, 8);

    expect(sparse).toHaveLength(9);
    expect(dense).toHaveLength(49);
    expect(createSphereFrames(3, 8)).toEqual(sparse);
    expect(sparse[3].u - sparse[0].u).toBeCloseTo(1 / 6, 10);
  });

  it('places every frame on the requested sphere with an outward unit normal', () => {
    const frames = createSphereFrames(6, 12.5);

    for (const frame of frames) {
      expect(length(frame.position)).toBeCloseTo(12.5, 10);
      expect(length(frame.normal)).toBeCloseTo(1, 10);
      expect(dot(frame.position, frame.normal)).toBeCloseTo(12.5, 10);
      expect(frame.u).toBeGreaterThanOrEqual(0);
      expect(frame.u).toBeLessThan(1);
      expect(frame.v).toBeGreaterThan(0);
      expect(frame.v).toBeLessThan(1);
    }
  });

  it('provides an orthonormal tangent frame at every sample', () => {
    const frames = [...createSphereFrames(1, 4), ...createSphereFrames(5, 4)];

    for (const frame of frames) {
      expect(length(frame.tangent)).toBeCloseTo(1, 10);
      expect(length(frame.bitangent)).toBeCloseTo(1, 10);
      expect(dot(frame.normal, frame.tangent)).toBeCloseTo(0, 10);
      expect(dot(frame.normal, frame.bitangent)).toBeCloseTo(0, 10);
      expect(dot(frame.tangent, frame.bitangent)).toBeCloseTo(0, 10);
      expect(dot(cross(frame.tangent, frame.bitangent), frame.normal)).toBeCloseTo(1, 10);
    }
  });

  it('rejects invalid grid sizes before sampling', () => {
    expect(() => createSphereFrames(0, 4)).toThrow(RangeError);
    expect(() => createSphereFrames(-2, 4)).toThrow(RangeError);
    expect(() => createSphereFrames(2.5, 4)).toThrow(RangeError);
    expect(() => createSphereFrames(Number.POSITIVE_INFINITY, 4)).toThrow(RangeError);
    expect(() => createSphereFrames(Number.NaN, 4)).toThrow(RangeError);
  });

  it('rejects invalid radii before sampling', () => {
    expect(() => createSphereFrames(3, 0)).toThrow(RangeError);
    expect(() => createSphereFrames(3, -4)).toThrow(RangeError);
    expect(() => createSphereFrames(3, Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => createSphereFrames(3, Number.NaN)).toThrow(RangeError);
  });
});
