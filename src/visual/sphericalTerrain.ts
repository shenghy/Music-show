import {
  sampleFrequencyRange,
  type TerrainSample
} from './reactorTerrain';

export type Vec3Tuple = readonly [number, number, number];

export type SphericalTerrainInput = {
  readonly u: number;
  readonly v: number;
  readonly normal: Vec3Tuple;
  readonly elapsed: number;
  readonly bass: number;
  readonly mid: number;
  readonly treble: number;
  readonly spectrum: readonly number[];
  readonly sensitivity?: number;
  readonly responseRadius?: number;
  readonly motionSpeed?: number;
  readonly ripplesEnabled?: boolean;
  readonly hotspotNormal?: Vec3Tuple;
};

export type SphereFrame = {
  readonly position: Vec3Tuple;
  readonly normal: Vec3Tuple;
  readonly tangent: Vec3Tuple;
  readonly bitangent: Vec3Tuple;
  readonly u: number;
  readonly v: number;
};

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
        v
      });
    }
  }

  return frames;
}

export function greatCircleDistance(left: Vec3Tuple, right: Vec3Tuple): number {
  const leftLength = Math.hypot(left[0], left[1], left[2]);
  const rightLength = Math.hypot(right[0], right[1], right[2]);
  const denominator = leftLength * rightLength;

  if (!Number.isFinite(denominator) || denominator <= Number.EPSILON) {
    return 0;
  }

  const cosine = (
    left[0] * right[0]
    + left[1] * right[1]
    + left[2] * right[2]
  ) / denominator;
  return Math.acos(clamp(cosine, -1, 1));
}

export function mapSphericalTerrainSample(input: SphericalTerrainInput): TerrainSample {
  const u = finiteOr(input.u, 0);
  const v = finiteOr(input.v, 0);
  const elapsed = finiteOr(input.elapsed, 0);
  const sensitivity = Math.max(0, finiteOr(input.sensitivity, 1));
  const responseRadius = clamp(finiteOr(input.responseRadius, 0.85), 0, 1);
  const motionSpeed = Math.max(0, finiteOr(input.motionSpeed, 1));
  const bass = Math.max(0, finiteOr(input.bass, 0));
  const mid = Math.max(0, finiteOr(input.mid, 0));
  const treble = Math.max(0, finiteOr(input.treble, 0));
  const hotspotNormal = input.hotspotNormal ?? [0, 1, 0];
  const distance = greatCircleDistance(input.normal, hotspotNormal);

  const hotspotWidth = 0.35 + responseRadius * 0.9;
  const bassEnvelope = Math.exp(-Math.pow(distance / hotspotWidth, 2));
  const bassLift = bass * bassEnvelope * 1.12;
  const ripplePhase = distance * 8 - elapsed * motionSpeed * 4;
  const ripple = input.ripplesEnabled === false
    ? 0
    : bass * Math.exp(-distance * 0.55)
      * (0.025 + 0.12 * (0.5 + 0.5 * Math.sin(ripplePhase)));

  const directionalCoordinate = wrap01(u * 0.72 + v * 0.28);
  const midBandCenter = 0.18 + directionalCoordinate * 0.52;
  const midEnergy = finiteOr(
    sampleFrequencyRange(input.spectrum, midBandCenter - 0.045, midBandCenter + 0.045),
    0
  );
  const ridgeWave = 0.5 + 0.5 * Math.sin(
    u * Math.PI * 6
    + v * Math.PI * 4
    + elapsed * motionSpeed * 1.8
  );
  const midLift = mid * (0.1 + midEnergy * 0.9) * (0.25 + ridgeWave * 0.75);

  const sparkleEnergy = finiteOr(
    sampleFrequencyRange(input.spectrum, wrap01(u) - 0.04, wrap01(u) + 0.04),
    0
  );
  const sparkle = clamp(treble * (0.12 + sparkleEnergy * 0.88), 0, 1);
  const breathing = 0.055 + 0.015 * Math.sin(
    elapsed * motionSpeed * 0.72 + u * Math.PI * 2 + v * Math.PI
  );
  const height = breathing + (bassLift + midLift + ripple) * sensitivity;

  return {
    height: finiteNonNegative(height),
    bassLift: finiteNonNegative(bassLift),
    midLift: finiteNonNegative(midLift),
    sparkle
  };
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

function wrap01(value: number): number {
  return ((value % 1) + 1) % 1;
}

function finiteNonNegative(value: number): number {
  if (Number.isNaN(value) || value <= 0) {
    return 0;
  }
  return Number.isFinite(value) ? value : Number.MAX_VALUE;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
