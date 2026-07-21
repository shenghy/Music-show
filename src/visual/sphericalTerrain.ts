import {
  sampleFrequencyRange,
  type TerrainSample
} from './reactorTerrain';
import { GPU_TERRAIN_APPEARANCE } from './gpuTerrain';

export type Vec3Tuple = readonly [number, number, number];
export type Vec2Tuple = readonly [number, number];

export type SphericalTerrainInput = {
  readonly u: number;
  readonly v: number;
  readonly normal: Vec3Tuple;
  readonly elapsed: number;
  readonly bass: number;
  readonly mid: number;
  readonly treble: number;
  readonly spectrum: readonly number[];
  readonly sensitivity: number;
  readonly responseRadius: number;
  readonly motionSpeed: number;
  readonly ripplesEnabled: boolean;
  readonly hotspotNormal?: Vec3Tuple;
  readonly precomputedHotspotDistance?: number;
};

export type SphereFrame = {
  readonly position: Vec3Tuple;
  readonly normal: Vec3Tuple;
  readonly tangent: Vec3Tuple;
  readonly bitangent: Vec3Tuple;
  readonly u: number;
  readonly v: number;
  readonly hotspotDistance: number;
  readonly surfaceMask: 0 | 1;
  readonly cellWidth?: number;
  readonly cellDepth?: number;
};

export type SphereCellDimensions = {
  readonly x: number;
  readonly z: number;
};

export type PlanetBiome = {
  readonly land: number;
  readonly coast: number;
  readonly oceanDepth: number;
};

const SPHERE_CELL_GAP = 0.7;
const NORTH_POLE: Vec3Tuple = [0, 1, 0];

export type HorizonPatchGeometry = {
  readonly radius: number;
  readonly surfaceWidth: number;
  readonly surfaceDepth: number;
  readonly projectedRadius: number;
  readonly capPolarAngle: number;
  readonly azimuthStart: number;
  readonly azimuthSpan: number;
  readonly polarSpan: number;
};

export type FlatDiscGeometry = {
  readonly radius: number;
  readonly diameter: number;
  readonly horizontalOverscan: number;
  readonly skyFraction: number;
};

export function getFlatDiscGeometry(radius: number): FlatDiscGeometry {
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new RangeError('radius must be a positive finite number');
  }
  return {
    radius,
    diameter: radius * 2,
    horizontalOverscan: 1.4,
    skyFraction: 0.3
  };
}

/** Creates a regular square lattice masked to a truly flat circular turntable. */
export function createFlatDiscFrames(gridSize: number, radius: number): SphereFrame[] {
  validateSphereArguments(gridSize, radius);
  const step = radius * 2 / gridSize;
  const cellSize = step * GPU_TERRAIN_APPEARANCE.frameCellCoverage;
  const frames: SphereFrame[] = [];

  for (let depthIndex = 0; depthIndex < gridSize; depthIndex += 1) {
    const v = (depthIndex + 0.5) / gridSize;
    const z = (v - 0.5) * radius * 2;
    for (let widthIndex = 0; widthIndex < gridSize; widthIndex += 1) {
      const u = (widthIndex + 0.5) / gridSize;
      const x = (u - 0.5) * radius * 2;
      const radialDistance = Math.hypot(x, z);
      frames.push({
        position: [x, 0, z],
        normal: [0, 1, 0],
        tangent: [1, 0, 0],
        bitangent: [0, 0, -1],
        u,
        v,
        hotspotDistance: Math.min(1, radialDistance / radius) * Math.PI / 2,
        surfaceMask: radialDistance <= radius ? 1 : 0,
        cellWidth: cellSize,
        cellDepth: cellSize
      });
    }
  }
  return frames;
}

export function getFlatDiscCellDimensions(
  frame: SphereFrame,
  gridSize: number,
  radius: number
): SphereCellDimensions {
  validateSphereArguments(gridSize, radius);
  const side = radius * 2 / gridSize * GPU_TERRAIN_APPEARANCE.frameCellCoverage;
  return {
    x: frame.cellWidth ?? side,
    z: frame.cellDepth ?? side
  };
}

export function getCircularSag(radius: number, chordWidth: number): number {
  if (!Number.isFinite(radius) || radius <= 0 || !Number.isFinite(chordWidth)
    || chordWidth <= 0 || chordWidth >= radius * 2) {
    throw new RangeError('radius and chordWidth must define a finite circle chord');
  }
  return radius - Math.sqrt(radius * radius - chordWidth * chordWidth / 4);
}

export function mapSquareToCircularDisk(x: number, y: number): Vec2Tuple {
  const a = clamp(finiteOr(x, 0), -1, 1);
  const b = clamp(finiteOr(y, 0), -1, 1);
  return [
    a * Math.sqrt(Math.max(0, 1 - b * b / 2)),
    b * Math.sqrt(Math.max(0, 1 - a * a / 2))
  ];
}

export function getHorizonPatchGeometry(radius: number): HorizonPatchGeometry {
  if (!Number.isFinite(radius) || radius <= 60) {
    throw new RangeError('radius must be a finite number greater than 60');
  }
  const surfaceWidth = 120;
  const surfaceDepth = 96;
  const projectedRadius = 84;
  const azimuthSpan = surfaceWidth / radius;
  return {
    radius,
    surfaceWidth,
    surfaceDepth,
    projectedRadius,
    capPolarAngle: Math.asin(projectedRadius / radius),
    azimuthStart: Math.PI / 2 - azimuthSpan / 2,
    azimuthSpan,
    polarSpan: surfaceDepth / radius
  };
}

export function createSphereFrames(gridSize: number, radius: number): SphereFrame[] {
  if (!Number.isFinite(gridSize) || !Number.isInteger(gridSize) || gridSize <= 0) {
    throw new RangeError('gridSize must be a positive finite integer');
  }
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new RangeError('radius must be a positive finite number');
  }

  const frames: SphereFrame[] = [];

  for (let latitudeIndex = 0; latitudeIndex < gridSize; latitudeIndex += 1) {
    const v = (latitudeIndex + 0.5) / gridSize;
    const polarAngle = v * Math.PI;
    const sinPolar = Math.sin(polarAngle);
    const cosPolar = Math.cos(polarAngle);
    const longitudeOffset = latitudeIndex % 2 === 0 ? 0 : 0.5;

    for (let longitudeIndex = 0; longitudeIndex < gridSize; longitudeIndex += 1) {
      const u = (longitudeIndex + longitudeOffset) / gridSize;
      const azimuth = u * Math.PI * 2;
      const sinAzimuth = Math.sin(azimuth);
      const cosAzimuth = Math.cos(azimuth);
      const normal: Vec3Tuple = [
        sinPolar * cosAzimuth,
        cosPolar,
        sinPolar * sinAzimuth
      ];
      const tangent: Vec3Tuple = [-sinAzimuth, 0, cosAzimuth];
      const bitangent: Vec3Tuple = [
        cosPolar * cosAzimuth,
        -sinPolar,
        cosPolar * sinAzimuth
      ];

      frames.push({
        position: [normal[0] * radius, normal[1] * radius, normal[2] * radius],
        normal,
        tangent,
        bitangent,
        u,
        v,
        hotspotDistance: polarAngle,
        surfaceMask: 1
      });
    }
  }

  return frames;
}

/** Samples an upper spherical patch whose visible crop reads as one globe arc. */
export function createHorizonPatchFrames(gridSize: number, radius: number): SphereFrame[] {
  validateSphereArguments(gridSize, radius);
  const geometry = getHorizonPatchGeometry(radius);
  const frames: SphereFrame[] = [];
  const projectedStep = geometry.projectedRadius * 2 / gridSize;
  const cellSize = projectedStep * GPU_TERRAIN_APPEARANCE.frameCellCoverage;

  for (let depthIndex = 0; depthIndex < gridSize; depthIndex += 1) {
    const v = (depthIndex + 0.5) / gridSize;

    for (let widthIndex = 0; widthIndex < gridSize; widthIndex += 1) {
      const u = (widthIndex + 0.5) / gridSize;
      const rawX = (u - 0.5) * geometry.projectedRadius * 2;
      const rawZ = (v - 0.5) * geometry.projectedRadius * 2;
      const projectedDistance = Math.hypot(rawX, rawZ);
      const surfaceMask: 0 | 1 = projectedDistance <= geometry.projectedRadius ? 1 : 0;
      const boundaryScale = projectedDistance > geometry.projectedRadius
        ? (geometry.projectedRadius - Number.EPSILON * geometry.projectedRadius) / projectedDistance
        : 1;
      const x = rawX * boundaryScale;
      const z = rawZ * boundaryScale;
      const y = Math.sqrt(Math.max(0, radius * radius - x * x - z * z));
      const position: Vec3Tuple = [x, y, z];
      const normal: Vec3Tuple = [x / radius, y / radius, z / radius];
      const tangentLength = Math.hypot(normal[0], normal[1]) || 1;
      const tangent: Vec3Tuple = [normal[1] / tangentLength, -normal[0] / tangentLength, 0];
      const bitangent: Vec3Tuple = [
        normal[1] * tangent[2] - normal[2] * tangent[1],
        normal[2] * tangent[0] - normal[0] * tangent[2],
        normal[0] * tangent[1] - normal[1] * tangent[0]
      ];
      frames.push({
        position: [x, y, z],
        normal,
        tangent,
        bitangent,
        u,
        v,
        hotspotDistance: v * Math.PI / 2,
        surfaceMask,
        cellWidth: cellSize,
        cellDepth: cellSize
      });
    }
  }
  return frames;
}

export function getHorizonPatchCellDimensions(
  frame: SphereFrame,
  gridSize: number,
  radius: number
): SphereCellDimensions {
  validateSphereArguments(gridSize, radius);
  const geometry = getHorizonPatchGeometry(radius);
  const cellSide = Math.sqrt(Math.PI * geometry.projectedRadius ** 2) / gridSize;
  const gap = 0.9;
  return {
    x: frame.cellWidth ?? cellSide * gap,
    z: frame.cellDepth ?? cellSide * gap
  };
}

export function mapHorizonCoordinatesToNormal(u: number, v: number): Vec3Tuple {
  const safeU = clamp(finiteOr(u, 0.5), 0, 1);
  const safeV = clamp(finiteOr(v, 0.5), 0, 1);
  const azimuth = Math.PI / 6 + safeU * Math.PI * 2 / 3;
  const polarAngle = safeV * Math.PI / 2;
  const sinPolar = Math.sin(polarAngle);
  return [
    sinPolar * Math.cos(azimuth),
    Math.cos(polarAngle),
    sinPolar * Math.sin(azimuth)
  ];
}

/** Deterministic multi-frequency field used as an original, map-like biome mask. */
export function sampleProceduralEarth(normal: Vec3Tuple): PlanetBiome {
  const x = finiteOr(normal[0], 0);
  const y = finiteOr(normal[1], 0);
  const z = finiteOr(normal[2], 0);
  const continentA = gaussian2(x, z, -0.28, 0.58, 0.2, 0.24);
  const continentB = gaussian2(x, z, 0.3, 0.76, 0.25, 0.19);
  const continentC = gaussian2(x, z, 0.06, 0.3, 0.14, 0.15);
  const inlandSea = gaussian2(x, z, 0.18, 0.63, 0.1, 0.1);
  const field =
    continentA * 0.72
    + continentB * 0.64
    + continentC * 0.48
    - inlandSea * 0.5
    + Math.sin(x * 11.2 + z * 6.8 + y * 2.2) * 0.11
    + Math.cos(z * 15.3 - x * 7.6) * 0.07
    - 0.34;
  const land = smoothstep(-0.09, 0.13, field);
  const coast = 1 - smoothstep(0.018, 0.12, Math.abs(field));
  const oceanDepth = (1 - land) * smoothstep(0, 0.34, -field);
  return { land, coast, oceanDepth };
}

export function getSphereCellDimensions(
  frame: SphereFrame,
  gridSize: number,
  radius: number
): SphereCellDimensions {
  if (!Number.isFinite(gridSize) || !Number.isInteger(gridSize) || gridSize <= 0) {
    throw new RangeError('gridSize must be a positive finite integer');
  }
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new RangeError('radius must be a positive finite number');
  }
  const polarAngle = Math.min(1 - Number.EPSILON, Math.max(Number.EPSILON, frame.v)) * Math.PI;
  return {
    x: Math.PI * 2 * radius / gridSize * Math.sin(polarAngle) * SPHERE_CELL_GAP,
    z: Math.PI * radius / gridSize * SPHERE_CELL_GAP
  };
}

function validateSphereArguments(gridSize: number, radius: number): void {
  if (!Number.isFinite(gridSize) || !Number.isInteger(gridSize) || gridSize <= 0) {
    throw new RangeError('gridSize must be a positive finite integer');
  }
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new RangeError('radius must be a positive finite number');
  }
}

export function greatCircleDistance(left: Vec3Tuple, right: Vec3Tuple): number {
  const cosine = normalizedDot(left, right);
  if (cosine === undefined) {
    return Math.PI;
  }
  return Math.acos(clamp(cosine, -1, 1));
}

export function mapSphericalTerrainSample(
  input: SphericalTerrainInput,
  target?: TerrainSample
): TerrainSample {
  const u = finiteOr(input.u, 0);
  const v = finiteOr(input.v, 0);
  const elapsed = finiteOr(input.elapsed, 0);
  const sensitivity = clamp(finiteOr(input.sensitivity, 1), 0.08, 2.8);
  const responseRadius = clamp(finiteOr(input.responseRadius, 0.85), 0.3, 1.5);
  const motionSpeed = clamp(finiteOr(input.motionSpeed, 1), 0.25, 2);
  const bass = clamp(finiteOr(input.bass, 0), 0, 1);
  const mid = clamp(finiteOr(input.mid, 0), 0, 1);
  const treble = clamp(finiteOr(input.treble, 0), 0, 1);
  const precomputedDistance = input.precomputedHotspotDistance;
  const usePrecomputedFrame = input.hotspotNormal === undefined
    && precomputedDistance !== undefined
    && Number.isFinite(precomputedDistance)
    && precomputedDistance >= 0
    && precomputedDistance <= Math.PI;
  const distance = usePrecomputedFrame
    ? precomputedDistance
    : greatCircleDistance(input.normal, input.hotspotNormal ?? NORTH_POLE);
  let longitude: number;
  let latitude: number;
  if (usePrecomputedFrame) {
    longitude = wrap01(u);
    latitude = clamp(v, 0, 1);
  } else {
    const normalScale = Math.max(
      Math.abs(input.normal[0]),
      Math.abs(input.normal[1]),
      Math.abs(input.normal[2])
    );
    const scaledX = normalScale > 0 && Number.isFinite(normalScale) ? input.normal[0] / normalScale : 1;
    const scaledY = normalScale > 0 && Number.isFinite(normalScale) ? input.normal[1] / normalScale : 0;
    const scaledZ = normalScale > 0 && Number.isFinite(normalScale) ? input.normal[2] / normalScale : 0;
    const normalLength = Math.hypot(scaledX, scaledY, scaledZ) || 1;
    const normalX = scaledX / normalLength;
    const normalY = scaledY / normalLength;
    const normalZ = scaledZ / normalLength;
    longitude = wrap01(Math.atan2(normalZ, normalX) / (Math.PI * 2));
    latitude = Math.acos(clamp(normalY, -1, 1)) / Math.PI;
  }

  const hotspotWidth = 0.35 + responseRadius * 0.9;
  const bassEnvelope = Math.exp(-Math.pow(distance / hotspotWidth, 2));
  const bassLift = bass * bassEnvelope * 1.12;
  const ripplePhase = distance * 8 - elapsed * motionSpeed * 4;
  const ripple = input.ripplesEnabled === false
    ? 0
    : bass * Math.exp(-distance * 0.55)
      * (0.025 + 0.12 * (0.5 + 0.5 * Math.sin(ripplePhase)));

  const directionalCoordinate = 0.5 + 0.5 * Math.sin(
    longitude * Math.PI * 2
    + latitude * Math.PI * 0.65
  );
  const midBandCenter = 0.18 + directionalCoordinate * 0.52;
  const midEnergy = finiteOr(
    sampleFrequencyRange(input.spectrum, midBandCenter - 0.045, midBandCenter + 0.045),
    0
  );
  const ridgeWave = 0.5 + 0.5 * Math.sin(
    longitude * Math.PI * 6
    + latitude * Math.PI * 4
    + elapsed * motionSpeed * 1.8
  );
  const midLift = mid * (0.1 + midEnergy * 0.9) * (0.25 + ridgeWave * 0.75);

  const sparkleEnergy = finiteOr(
    sampleCircularFrequencyRange(input.spectrum, longitude, 0.08),
    0
  );
  const sparkle = clamp(treble * (0.12 + sparkleEnergy * 0.88), 0, 1);
  const breathing = 0.055 + 0.015 * Math.sin(
    elapsed * motionSpeed * 0.72 + u * Math.PI * 2 + v * Math.PI
  );
  const height = breathing + (bassLift + midLift + ripple) * sensitivity;

  const result = target ?? { height: 0, bassLift: 0, midLift: 0, sparkle: 0 };
  result.height = clamp(finiteOr(height, 0), 0, 3);
  result.bassLift = bassLift;
  result.midLift = midLift;
  result.sparkle = sparkle;
  return result;
}

function normalizedDot(left: Vec3Tuple, right: Vec3Tuple): number | undefined {
  const leftScale = Math.max(Math.abs(left[0]), Math.abs(left[1]), Math.abs(left[2]));
  const rightScale = Math.max(Math.abs(right[0]), Math.abs(right[1]), Math.abs(right[2]));
  if (!Number.isFinite(leftScale) || leftScale === 0 || !Number.isFinite(rightScale) || rightScale === 0) {
    return undefined;
  }
  const leftX = left[0] / leftScale;
  const leftY = left[1] / leftScale;
  const leftZ = left[2] / leftScale;
  const rightX = right[0] / rightScale;
  const rightY = right[1] / rightScale;
  const rightZ = right[2] / rightScale;
  const leftLength = Math.hypot(leftX, leftY, leftZ);
  const rightLength = Math.hypot(rightX, rightY, rightZ);
  if (!Number.isFinite(leftLength) || leftLength === 0 || !Number.isFinite(rightLength) || rightLength === 0) {
    return undefined;
  }
  return (leftX * rightX + leftY * rightY + leftZ * rightZ) / (leftLength * rightLength);
}

function sampleCircularFrequencyRange(
  bins: readonly number[],
  center: number,
  width: number
): number {
  const halfWidth = width / 2;
  const start = center - halfWidth;
  const end = center + halfWidth;
  if (start < 0) {
    return weightedRangeAverage(bins, 1 + start, 1, -start, 0, end, end, width);
  }
  if (end > 1) {
    return weightedRangeAverage(bins, start, 1, 1 - start, 0, end - 1, end - 1, width);
  }
  return sampleFrequencyRange(bins, start, end);
}

function weightedRangeAverage(
  bins: readonly number[],
  firstStart: number,
  firstEnd: number,
  firstWeight: number,
  secondStart: number,
  secondEnd: number,
  secondWeight: number,
  totalWeight: number
): number {
  return (
    sampleFrequencyRange(bins, firstStart, firstEnd) * firstWeight
    + sampleFrequencyRange(bins, secondStart, secondEnd) * secondWeight
  ) / totalWeight;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

function wrap01(value: number): number {
  return ((value % 1) + 1) % 1;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function gaussian2(
  x: number,
  z: number,
  centerX: number,
  centerZ: number,
  radiusX: number,
  radiusZ: number
): number {
  const dx = (x - centerX) / radiusX;
  const dz = (z - centerZ) / radiusZ;
  return Math.exp(-(dx * dx + dz * dz) * 0.5);
}
