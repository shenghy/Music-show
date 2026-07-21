import { describe, expect, expectTypeOf, it } from 'vitest';
import { GRID_COLUMN_WIDTH_SCALE } from '../src/visual/gridAppearance';
import {
  createFlatDiscFrames,
  createHorizonPatchFrames,
  createSphereFrames,
  getFlatDiscCellDimensions,
  getFlatDiscGeometry,
  getCircularSag,
  getHorizonPatchGeometry,
  getHorizonPatchCellDimensions,
  getSphereCellDimensions,
  greatCircleDistance,
  mapSphericalTerrainSample,
  mapHorizonCoordinatesToNormal,
  mapSquareToCircularDisk,
  sampleProceduralEarth,
  type SphereFrame,
  type SphericalTerrainInput
} from '../src/visual/sphericalTerrain';

const dot = (left: readonly number[], right: readonly number[]) =>
  left.reduce((sum, value, index) => sum + value * right[index], 0);

const length = (vector: readonly number[]) => Math.hypot(...vector);

const cross = (left: readonly number[], right: readonly number[]) => [
  left[1] * right[2] - left[2] * right[1],
  left[2] * right[0] - left[0] * right[2],
  left[0] * right[1] - left[1] * right[0]
];

const terrainInput = (
  overrides: Partial<SphericalTerrainInput> = {}
): SphericalTerrainInput => ({
  u: 0.25,
  v: 0.5,
  normal: [1, 0, 0],
  hotspotNormal: [1, 0, 0],
  elapsed: 0,
  bass: 0,
  mid: 0,
  treble: 0,
  spectrum: [],
  sensitivity: 1,
  responseRadius: 0.85,
  motionSpeed: 1,
  ripplesEnabled: true,
  ...overrides
});

describe('flat disc terrain frames', () => {
  it('creates a deterministic circular mask on one flat upward-facing plane', () => {
    const frames = createFlatDiscFrames(40, 126);
    const active = frames.filter((frame) => frame.surfaceMask === 1);

    expect(frames).toHaveLength(1_600);
    expect(createFlatDiscFrames(40, 126)).toEqual(frames);
    expect(frames[0].surfaceMask).toBe(0);
    expect(active.length).toBeGreaterThan(1_200);
    expect(active.length).toBeLessThan(1_300);
    for (const frame of active) {
      expect(frame.position[1]).toBe(0);
      expect(frame.normal).toEqual([0, 1, 0]);
      expect(frame.tangent).toEqual([1, 0, 0]);
      expect(frame.bitangent).toEqual([0, 0, -1]);
      expect(Math.hypot(frame.position[0], frame.position[2])).toBeLessThanOrEqual(126);
    }
  });

  it('describes an oversized turntable disc and uniformly dense cells', () => {
    const geometry = getFlatDiscGeometry(126);
    expect(geometry.radius).toBe(126);
    expect(geometry.diameter).toBe(252);
    expect(geometry.horizontalOverscan).toBeGreaterThanOrEqual(1.35);
    expect(geometry.skyFraction).toBeCloseTo(0.3);

    const frames = createFlatDiscFrames(40, 126);
    const first = getFlatDiscCellDimensions(frames[0], 40, 126);
    const center = getFlatDiscCellDimensions(frames[820], 40, 126);
    const dense = getFlatDiscCellDimensions(createFlatDiscFrames(80, 126)[3240], 80, 126);
    expect(first).toEqual(center);
    expect(dense.x).toBeCloseTo(first.x / 2, 12);
    expect(dense.z).toBeCloseTo(first.z / 2, 12);
  });

  it('rejects invalid flat disc arguments', () => {
    expect(() => createFlatDiscFrames(0, 126)).toThrow(RangeError);
    expect(() => createFlatDiscFrames(20.5, 126)).toThrow(RangeError);
    expect(() => createFlatDiscFrames(20, 0)).toThrow(RangeError);
    expect(() => getFlatDiscGeometry(Number.NaN)).toThrow(RangeError);
  });
});

describe('spherical terrain sampling', () => {
  it('maps the simulation square onto a finite symmetric unit disk', () => {
    expect(mapSquareToCircularDisk(0, 0)).toEqual([0, 0]);
    expect(mapSquareToCircularDisk(1, 0)).toEqual([1, 0]);
    const vertical = mapSquareToCircularDisk(0, 1);
    expect(vertical[0]).toBeCloseTo(0, 12);
    expect(vertical[1]).toBeCloseTo(1, 12);

    const corner = mapSquareToCircularDisk(1, 1);
    expect(Math.hypot(...corner)).toBeCloseTo(1, 12);
    expect(corner[0]).toBeCloseTo(Math.SQRT1_2, 12);
    expect(corner[1]).toBeCloseTo(Math.SQRT1_2, 12);

    for (const [x, y] of [[0.8, 0.3], [-0.8, 0.3], [0.8, -0.3], [-0.8, -0.3]]) {
      const mapped = mapSquareToCircularDisk(x, y);
      expect(mapped.every(Number.isFinite)).toBe(true);
      expect(Math.hypot(...mapped)).toBeLessThanOrEqual(1);
    }
    const positive = mapSquareToCircularDisk(0.8, 0.3);
    const negative = mapSquareToCircularDisk(-0.8, -0.3);
    expect(negative[0]).toBeCloseTo(-positive[0], 12);
    expect(negative[1]).toBeCloseTo(-positive[1], 12);
    expect(mapSquareToCircularDisk(Number.NaN, Number.POSITIVE_INFINITY)).toEqual([0, 0]);
  });

  it('keeps local derivatives continuous across the disk diagonals', () => {
    const epsilon = 1e-4;
    const derivative = (x: number, y: number) => {
      const left = mapSquareToCircularDisk(x - epsilon, y);
      const right = mapSquareToCircularDisk(x + epsilon, y);
      return [(right[0] - left[0]) / (epsilon * 2), (right[1] - left[1]) / (epsilon * 2)];
    };
    const before = derivative(0.5 - epsilon * 2, 0.5);
    const after = derivative(0.5 + epsilon * 2, 0.5);
    expect(Math.hypot(before[0] - after[0], before[1] - after[1])).toBeLessThan(0.01);
  });

  it('limits the approved horizon sag to about 3.5 percent of its width', () => {
    const geometry = getHorizonPatchGeometry(430);
    const sag = getCircularSag(geometry.radius, geometry.surfaceWidth);

    expect(sag / geometry.surfaceWidth).toBeCloseTo(0.035, 2);
    expect(geometry.azimuthSpan).toBeLessThan(0.3);
    expect(geometry.polarSpan).toBeLessThan(0.25);
  });

  it('overscans the former rectangle with a circular projected cap', () => {
    const geometry = getHorizonPatchGeometry(430);
    const formerCornerRadius = Math.hypot(
      geometry.surfaceWidth / 2,
      geometry.surfaceDepth / 2
    );
    expect(geometry.projectedRadius).toBe(84);
    expect(geometry.projectedRadius).toBeGreaterThan(formerCornerRadius);

    const frames = createHorizonPatchFrames(48, 430);
    const projectedRadii = frames.map((frame) => Math.hypot(frame.position[0], frame.position[2]));
    expect(Math.max(...projectedRadii)).toBeGreaterThan(geometry.projectedRadius * 0.97);
    expect(Math.max(...projectedRadii)).toBeLessThanOrEqual(geometry.projectedRadius);
    expect(Math.max(...frames.map((frame) => Math.abs(frame.position[0]))))
      .toBeGreaterThan(geometry.projectedRadius * 0.95);
    expect(Math.max(...frames.map((frame) => Math.abs(frame.position[2]))))
      .toBeGreaterThan(geometry.projectedRadius * 0.95);
  });

  it('keeps render angles shallow while preserving full map coordinates', () => {
    const frames = createHorizonPatchFrames(48, 430);

    expect(Math.max(...frames.map((frame) => frame.u))).toBeGreaterThan(0.98);
    expect(Math.max(...frames.map((frame) => frame.v))).toBeGreaterThan(0.98);
    expect(Math.min(...frames.map((frame) => frame.normal[1]))).toBeGreaterThan(0.97);
    const mapNormals = frames.map((frame) => mapHorizonCoordinatesToNormal(frame.u, frame.v));
    expect(mapNormals.some((normal) => normal[1] < 0.1)).toBe(true);
  });

  it('creates only a deterministic upper horizon patch', () => {
    const frames = createHorizonPatchFrames(12, 430);

    expect(frames).toHaveLength(144);
    expect(createHorizonPatchFrames(12, 430)).toEqual(frames);
    for (const frame of frames) {
      expect(length(frame.position)).toBeCloseTo(430, 10);
      expect(frame.normal[1]).toBeGreaterThan(0);
      expect(frame.u).toBeGreaterThan(0);
      expect(frame.u).toBeLessThan(1);
      expect(frame.v).toBeGreaterThan(0);
      expect(frame.v).toBeLessThan(1);
    }
  });

  it('generates deterministic land, ocean, and bright coastline regions', () => {
    const biomes = createHorizonPatchFrames(48, 430).map((frame) =>
      sampleProceduralEarth(mapHorizonCoordinatesToNormal(frame.u, frame.v))
    );

    expect(sampleProceduralEarth([0.25, 0.9, 0.35]))
      .toEqual(sampleProceduralEarth([0.25, 0.9, 0.35]));
    expect(biomes.some((biome) => biome.land < 0.15)).toBe(true);
    expect(biomes.some((biome) => biome.land > 0.85)).toBe(true);
    expect(biomes.some((biome) => biome.coast > 0.7)).toBe(true);
    for (const biome of biomes) {
      expect(Object.values(biome).every(Number.isFinite)).toBe(true);
      expect(Object.values(biome).every((value) => value >= 0 && value <= 1)).toBe(true);
    }
  });

  it('keeps shallow horizon cells positive and uniformly dense', () => {
    const frames = createHorizonPatchFrames(48, 430);
    const polar = getHorizonPatchCellDimensions(frames[0], 48, 430);
    const lowerLatitude = getHorizonPatchCellDimensions(frames.at(-1)!, 48, 430);

    expect(polar.x).toBeGreaterThan(0);
    expect(polar.z).toBeGreaterThan(0);
    expect(lowerLatitude.x).toBeCloseTo(polar.x, 12);
    expect(lowerLatitude.z).toBeCloseTo(polar.z, 12);
    const denseFrames = createHorizonPatchFrames(96, 430);
    const denser = getHorizonPatchCellDimensions(denseFrames[0], 96, 430);
    expect(denser.x).toBeLessThan(polar.x);
    expect(denser.z).toBeLessThan(polar.z);
  });

  it('keeps a regular projected lattice and masks cells outside the circular cap', () => {
    const gridSize = 40;
    const frames = createHorizonPatchFrames(gridSize, 430);
    const centerRow = 20;
    const left = frames[centerRow * gridSize + 18];
    const center = frames[centerRow * gridSize + 19];
    const right = frames[centerRow * gridSize + 20];

    expect(frames).toHaveLength(gridSize * gridSize);
    expect(frames[0].surfaceMask).toBe(0);
    expect(center.surfaceMask).toBe(1);
    expect(right.position[0] - center.position[0])
      .toBeCloseTo(center.position[0] - left.position[0], 10);
    expect(right.position[2]).toBeCloseTo(center.position[2], 10);
    expect(right.cellWidth).toBeCloseTo(center.cellWidth!, 10);
    expect(right.cellDepth).toBeCloseTo(center.cellDepth!, 10);
  });

  it('makes triple-density cap columns approximately one over square-root-three as wide', () => {
    const previousFrames = createHorizonPatchFrames(92, 430);
    const denseFrames = createHorizonPatchFrames(160, 430);
    const previousCenter = 46 * 92 + 46;
    const denseCenter = 80 * 160 + 80;
    const previous = getHorizonPatchCellDimensions(previousFrames[previousCenter], 92, 430);
    const dense = getHorizonPatchCellDimensions(denseFrames[denseCenter], 160, 430);
    const expectedScale = 1 / Math.sqrt(3);

    expect(dense.x / previous.x).toBeCloseTo(expectedScale, 2);
    expect(dense.z / previous.z).toBeCloseTo(expectedScale, 2);
  });

  it('keeps a visible gap between adjacent active circular-cap cells', () => {
    const gridSize = 24;
    const frames = createHorizonPatchFrames(gridSize, 430);
    const horizontalRatios: number[] = [];
    const verticalRatios: number[] = [];
    const projectedDistance = (
      left: SphereFrame,
      right: SphereFrame,
      axis: 'tangent' | 'bitangent'
    ) => {
      const delta = [
        right.position[0] - left.position[0],
        right.position[1] - left.position[1],
        right.position[2] - left.position[2]
      ];
      const leftProjection = Math.abs(dot(delta, left[axis]));
      const rightProjection = Math.abs(dot(delta, right[axis]));
      return (leftProjection + rightProjection) * 0.5;
    };

    for (let row = 0; row < gridSize; row += 1) {
      for (let column = 0; column < gridSize; column += 1) {
        const index = row * gridSize + column;
        const dimensions = getHorizonPatchCellDimensions(frames[index], gridSize, 430);
        if (column + 1 < gridSize && frames[index].surfaceMask === 1 && frames[index + 1].surfaceMask === 1) {
          const next = index + 1;
          const nextDimensions = getHorizonPatchCellDimensions(frames[next], gridSize, 430);
          horizontalRatios.push(projectedDistance(frames[index], frames[next], 'tangent')
            / ((dimensions.x + nextDimensions.x) * 0.5 * GRID_COLUMN_WIDTH_SCALE));
        }
        if (row + 1 < gridSize && frames[index].surfaceMask === 1 && frames[index + gridSize].surfaceMask === 1) {
          const next = index + gridSize;
          const nextDimensions = getHorizonPatchCellDimensions(frames[next], gridSize, 430);
          verticalRatios.push(projectedDistance(frames[index], frames[next], 'bitangent')
            / ((dimensions.z + nextDimensions.z) * 0.5 * GRID_COLUMN_WIDTH_SCALE));
        }
      }
    }

    for (const ratio of [...horizontalRatios, ...verticalRatios]) {
      expect(ratio).toBeGreaterThan(1.18);
      expect(ratio).toBeLessThan(1.3);
    }
  });

  it('requires every spherical terrain control except the hotspot normal', () => {
    expectTypeOf<Pick<
      SphericalTerrainInput,
      'sensitivity' | 'responseRadius' | 'motionSpeed' | 'ripplesEnabled'
    >>().toEqualTypeOf<{
      readonly sensitivity: number;
      readonly responseRadius: number;
      readonly motionSpeed: number;
      readonly ripplesEnabled: boolean;
    }>();
    expectTypeOf<SphericalTerrainInput['hotspotNormal']>().toEqualTypeOf<
      readonly [number, number, number] | undefined
    >();
  });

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
      expect(frame.hotspotDistance).toBeCloseTo(frame.v * Math.PI, 12);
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

  it('narrows longitude cells near the poles while keeping both dimensions positive', () => {
    const gridSize = 56;
    const frames = createSphereFrames(gridSize, 30);
    const polar = getSphereCellDimensions(frames[0], gridSize, 30);
    const equatorial = getSphereCellDimensions(frames[Math.floor(gridSize / 2) * gridSize], gridSize, 30);

    expect(polar.x).toBeGreaterThan(0);
    expect(polar.z).toBeGreaterThan(0);
    expect(equatorial.x).toBeGreaterThan(0);
    expect(equatorial.z).toBeGreaterThan(0);
    expect(polar.x).toBeLessThan(equatorial.x * 0.1);
    expect(polar.z).toBeCloseTo(equatorial.z, 12);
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

  it('measures coincident and antipodal great-circle endpoints', () => {
    expect(greatCircleDistance([1, 0, 0], [1, 0, 0])).toBeCloseTo(0, 12);
    expect(greatCircleDistance([1, 0, 0], [-1, 0, 0])).toBeCloseTo(Math.PI, 12);
    expect(greatCircleDistance([2, 0, 0], [0, 3, 0])).toBeCloseTo(Math.PI / 2, 12);
  });

  it('keeps great-circle distances stable for extreme and degenerate vectors', () => {
    expect(greatCircleDistance(
      [Number.MAX_VALUE, 0, 0],
      [0, Number.MAX_VALUE, 0]
    )).toBeCloseTo(Math.PI / 2, 12);
    expect(greatCircleDistance(
      [Number.MIN_VALUE, 0, 0],
      [0, Number.MIN_VALUE, 0]
    )).toBeCloseTo(Math.PI / 2, 12);
    expect(greatCircleDistance([0, 0, 0], [1, 0, 0])).toBe(Math.PI);
    expect(greatCircleDistance([Number.NaN, 0, 0], [1, 0, 0])).toBe(Math.PI);
  });

  it('lifts the bass hotspot more than the far hemisphere', () => {
    const hotspot = mapSphericalTerrainSample(terrainInput({ bass: 1 }));
    const farSide = mapSphericalTerrainSample(terrainInput({
      normal: [-1, 0, 0],
      bass: 1
    }));

    expect(hotspot.bassLift).toBeGreaterThan(farSide.bassLift);
    expect(hotspot.height).toBeGreaterThan(farSide.height);
  });

  it('writes into and returns a caller-provided sample target', () => {
    const target = { height: -1, bassLift: -1, midLift: -1, sparkle: -1 };
    const result = mapSphericalTerrainSample(terrainInput({ bass: 0.8, treble: 0.5 }), target);

    expect(result).toBe(target);
    expect(target.height).toBeGreaterThan(0);
    expect(target.bassLift).toBeGreaterThan(0);
    expect(target.sparkle).toBeGreaterThan(0);
  });

  it('matches geometric sampling when using a precomputed north-pole hotspot distance', () => {
    const frame = createSphereFrames(12, 30)[49];
    const input = terrainInput({
      u: frame.u,
      v: frame.v,
      normal: frame.normal,
      hotspotNormal: undefined,
      elapsed: 0.8,
      bass: 0.9,
      mid: 0.6,
      treble: 0.7,
      spectrum: [0.1, 0.4, 0.8, 0.2, 0.9]
    });
    const geometric = mapSphericalTerrainSample(input);
    const target = { height: 0, bassLift: 0, midLift: 0, sparkle: 0 };
    const precomputed = mapSphericalTerrainSample({
      ...input,
      normal: [Number.NaN, Number.NaN, Number.NaN],
      precomputedHotspotDistance: frame.hotspotDistance
    }, target);

    expect(precomputed).toBe(target);
    expect(precomputed.height).toBeCloseTo(geometric.height, 12);
    expect(precomputed.bassLift).toBeCloseTo(geometric.bassLift, 12);
    expect(precomputed.midLift).toBeCloseTo(geometric.midLift, 12);
    expect(precomputed.sparkle).toBeCloseTo(geometric.sparkle, 12);
  });

  it('keeps precomputed periodic coordinates continuous across the longitude seam', () => {
    const spectrum = Array.from({ length: 64 }, (_, index) => index / 63);
    const seamStart = mapSphericalTerrainSample(terrainInput({
      u: 0,
      v: 0.5,
      normal: [1, 0, 0],
      hotspotNormal: undefined,
      precomputedHotspotDistance: Math.PI / 2,
      mid: 1,
      treble: 1,
      spectrum
    }));
    const seamEnd = mapSphericalTerrainSample(terrainInput({
      u: 1,
      v: 0.5,
      normal: [1, 0, 0],
      hotspotNormal: undefined,
      precomputedHotspotDistance: Math.PI / 2,
      mid: 1,
      treble: 1,
      spectrum
    }));

    expect(seamStart.midLift).toBeCloseTo(seamEnd.midLift, 12);
    expect(seamStart.sparkle).toBeCloseTo(seamEnd.sparkle, 12);
    expect(seamStart.height).toBeCloseTo(seamEnd.height, 12);
  });

  it('can disable bass ripples without removing the hotspot lift', () => {
    const input = terrainInput({
      normal: [Math.SQRT1_2, Math.SQRT1_2, 0],
      elapsed: 0.35,
      bass: 1,
      ripplesEnabled: true
    });
    const enabled = mapSphericalTerrainSample(input);
    const disabled = mapSphericalTerrainSample({ ...input, ripplesEnabled: false });

    expect(enabled.height).toBeGreaterThan(disabled.height);
    expect(enabled.bassLift).toBeCloseTo(disabled.bassLift, 12);
  });

  it('uses the full response-radius control range', () => {
    const input = terrainInput({
      normal: [0, 1, 0],
      bass: 1,
      ripplesEnabled: false
    });
    const radiusOne = mapSphericalTerrainSample({ ...input, responseRadius: 1 });
    const radiusOneAndHalf = mapSphericalTerrainSample({ ...input, responseRadius: 1.5 });

    expect(radiusOneAndHalf.bassLift).toBeGreaterThan(radiusOne.bassLift);
  });

  it('forms different mid ridges along different spherical directions', () => {
    const spectrum = Array.from({ length: 32 }, (_, index) =>
      index >= 9 && index <= 17 ? 1 : 0
    );
    const first = mapSphericalTerrainSample(terrainInput({
      u: 0.1,
      v: 0.3,
      elapsed: 0.7,
      mid: 1,
      spectrum
    }));
    const second = mapSphericalTerrainSample(terrainInput({
      u: 0.65,
      v: 0.72,
      normal: [0, 1, 0],
      elapsed: 0.7,
      mid: 1,
      spectrum
    }));

    expect(Math.abs(first.midLift - second.midLift)).toBeGreaterThan(0.02);
  });

  it('derives mid direction from the normal across seams and at poles', () => {
    const spectrum = Array.from({ length: 32 }, (_, index) => index / 31);
    const seamStart = mapSphericalTerrainSample(terrainInput({
      u: 0,
      normal: [1, 0, 0],
      mid: 1,
      spectrum
    }));
    const seamEnd = mapSphericalTerrainSample(terrainInput({
      u: 1,
      normal: [1, 0, 0],
      mid: 1,
      spectrum
    }));
    const poleA = mapSphericalTerrainSample(terrainInput({
      u: 0.1,
      normal: [0, 1, 0],
      mid: 1,
      spectrum
    }));
    const poleB = mapSphericalTerrainSample(terrainInput({
      u: 0.8,
      normal: [0, 1, 0],
      mid: 1,
      spectrum
    }));

    expect(seamStart.midLift).toBeCloseTo(seamEnd.midLift, 12);
    expect(poleA.midLift).toBeCloseTo(poleB.midLift, 12);
  });

  it('keeps mid lift continuous on adjacent normals across the longitude seam', () => {
    const epsilon = 1e-6;
    const spectrum = Array.from({ length: 64 }, (_, index) => index / 63);
    const positiveSide = mapSphericalTerrainSample(terrainInput({
      normal: [1, 0, epsilon],
      mid: 1,
      spectrum
    }));
    const negativeSide = mapSphericalTerrainSample(terrainInput({
      normal: [1, 0, -epsilon],
      mid: 1,
      spectrum
    }));

    expect(Math.abs(positiveSide.midLift - negativeSide.midLift)).toBeLessThan(1e-4);
  });

  it('uses the spectrum local to the surface direction for sparkle', () => {
    const localSpectrum = Array.from({ length: 32 }, (_, index) =>
      index >= 23 && index <= 25 ? 1 : 0
    );
    const remoteSpectrum = Array.from({ length: 32 }, (_, index) =>
      index >= 2 && index <= 4 ? 1 : 0
    );
    const input = terrainInput({ u: 0.75, v: 0.5, normal: [0, 0, -1], treble: 2 });
    const local = mapSphericalTerrainSample({ ...input, spectrum: localSpectrum });
    const remote = mapSphericalTerrainSample({ ...input, spectrum: remoteSpectrum });

    expect(local.sparkle).toBeGreaterThan(remote.sparkle);
    expect(local.sparkle).toBeGreaterThanOrEqual(0);
    expect(local.sparkle).toBeLessThanOrEqual(1);
  });

  it('wraps the local sparkle band evenly across the spectrum seam', () => {
    const seamEnergy = Array.from({ length: 32 }, (_, index) => index === 31 ? 1 : 0);
    const remoteEnergy = Array.from({ length: 32 }, (_, index) => index === 16 ? 1 : 0);
    const input = terrainInput({ u: 0, normal: [1, 0, 0], treble: 1 });
    const wrapped = mapSphericalTerrainSample({ ...input, spectrum: seamEnergy });
    const remote = mapSphericalTerrainSample({ ...input, spectrum: remoteEnergy });

    expect(wrapped.sparkle).toBeGreaterThan(remote.sparkle);
  });

  it('keeps a finite subtle breathing height without music', () => {
    for (const elapsed of [0, 2.5, 11]) {
      const sample = mapSphericalTerrainSample(terrainInput({
        u: 0.82,
        v: 0.18,
        normal: [0, 0, 1],
        elapsed
      }));

      expect(sample.height).toBeGreaterThanOrEqual(0);
      expect(sample.height).toBeLessThanOrEqual(0.2);
      for (const value of Object.values(sample)) {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('clamps extreme audio and controls to finite meaningful output bounds', () => {
    const sample = mapSphericalTerrainSample(terrainInput({
      bass: Number.MAX_VALUE,
      mid: Number.MAX_VALUE,
      treble: Number.MAX_VALUE,
      sensitivity: Number.MAX_VALUE,
      spectrum: [Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_VALUE]
    }));

    for (const value of Object.values(sample)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(3);
    }
    expect(sample.height).toBeLessThanOrEqual(3);
  });

  it('preserves the combined sensitivity range below 0.4', () => {
    const input = terrainInput({ bass: 1, ripplesEnabled: false });
    const minimum = mapSphericalTerrainSample({ ...input, sensitivity: 0.08 });
    const previousFloor = mapSphericalTerrainSample({ ...input, sensitivity: 0.4 });

    expect(previousFloor.height).toBeGreaterThan(minimum.height);
  });
});
