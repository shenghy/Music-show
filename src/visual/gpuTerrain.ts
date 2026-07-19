import type { GridDensity } from '../types';
import { GRID_BASE_HEIGHT, GRID_MAX_HEIGHT, VISUAL_RESPONSE } from './gridAppearance';

export const GPU_TERRAIN_IMPACT_WAVES = 4;
export const GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE = 2;
const GPU_TERRAIN_IMPACT_FLOATS_PER_WAVE = GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE * 4;

export type GpuImpactWaveInput = {
  centerU: number;
  centerV: number;
  progress: number;
  strength: number;
  radiusScale: number;
  bandScale: number;
  heightSeed: number;
};

export type GpuColumnHeightInput = {
  elapsed: number;
  bass: number;
  mid: number;
  treble: number;
  beat: number;
  sensitivity: number;
  heightScale: number;
  motionSpeed: number;
  responseRadius: number;
  drumheadWeight: number;
  motionWeight: number;
  motionPhase: number;
  motionBandMix: number;
  gridU: number;
  gridV: number;
  impactLift?: number;
};

export const GPU_TERRAIN_APPEARANCE = {
  frameCellCoverage: 0.9,
  columnCoverage: 0.81,
  idleHeight: 1
} as const;

const DENSITY_RANK: Record<GridDensity, number> = {
  low: 0,
  medium: 1,
  high: 2
};

const DENSITIES: readonly GridDensity[] = ['low', 'medium', 'high'];

export function resolveViewportGridDensity(
  requested: GridDensity,
  viewportWidth: number
): GridDensity {
  const width = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1;
  const viewportCap: GridDensity = width < 760
    ? 'low'
    : width < 1100
      ? 'medium'
      : 'high';
  return DENSITIES[Math.min(DENSITY_RANK[requested], DENSITY_RANK[viewportCap])];
}

export function capGridDensity(requested: GridDensity, cap: GridDensity): GridDensity {
  return DENSITIES[Math.min(DENSITY_RANK[requested], DENSITY_RANK[cap])];
}

export function getGpuTerrainRenderConfig() {
  return {
    instanceMatrixUsage: 'static',
    staticInstanceAttributes: ['gridUv', 'surfaceMask', 'motionSeed', 'drumheadWeight'],
    perFrameColumnLoops: 0,
    perFrameMatrixBytes: 0,
    perFrameColorBytes: 0,
    impactWaveCapacity: GPU_TERRAIN_IMPACT_WAVES,
    impactColorTransport: 'captured-uniform-array',
    impactTextureSize: [GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE, GPU_TERRAIN_IMPACT_WAVES],
    audioUniforms: [
      'terrainTime',
      'audioBass',
      'audioMid',
      'audioTreble',
      'audioBeat',
      'terrainResponseRadius',
      'terrainSensitivity',
      'terrainHeightScale',
      'terrainMotionSpeed'
    ]
  } as const;
}

export function createGpuImpactTextureData(): Float32Array {
  return new Float32Array(GPU_TERRAIN_IMPACT_WAVES * GPU_TERRAIN_IMPACT_FLOATS_PER_WAVE);
}

export function clearGpuImpactTextureData(data: Float32Array): void {
  data.fill(0);
}

export function writeGpuImpactWave(
  data: Float32Array,
  waveIndex: number,
  wave: GpuImpactWaveInput
): void {
  if (!Number.isInteger(waveIndex) || waveIndex < 0 || waveIndex >= GPU_TERRAIN_IMPACT_WAVES) {
    return;
  }
  const offset = waveIndex * GPU_TERRAIN_IMPACT_FLOATS_PER_WAVE;
  data[offset] = finiteOr(wave.centerU, 0.5);
  data[offset + 1] = finiteOr(wave.centerV, 0.5);
  data[offset + 2] = clamp01(wave.progress);
  data[offset + 3] = clamp01(wave.strength);
  data[offset + 4] = Math.max(0, finiteOr(wave.radiusScale, 0));
  data[offset + 5] = Math.max(0.01, finiteOr(wave.bandScale, 1));
  data[offset + 6] = finiteOr(wave.heightSeed, 0);
  data[offset + 7] = 1;
}

export function accumulateImpactSurfaceGlow(current: number, candidate: number): number {
  return Math.max(clamp01(current), clamp01(candidate));
}

export function getNewestFirstImpactSlot(
  nextSlot: number,
  slotCount: number,
  offset: number
): number {
  const count = Math.max(1, Math.floor(finiteOr(slotCount, 1)));
  const cursor = Math.floor(finiteOr(nextSlot, 0));
  const age = Math.max(0, Math.floor(finiteOr(offset, 0)));
  return ((cursor - 1 - age) % count + count) % count;
}

export function sampleGpuColumnHeight(input: GpuColumnHeightInput): number {
  const elapsed = finiteOr(input.elapsed, 0);
  const sensitivity = clamp(finiteOr(input.sensitivity, 1), 0.2, 3);
  const heightScale = clamp(finiteOr(input.heightScale, 1), 0.2, 3);
  const motionSpeed = clamp(finiteOr(input.motionSpeed, 1), 0.2, 3);
  const bandMix = clamp01(input.motionBandMix);
  const radialDistance = Math.hypot(
    finiteOr(input.gridU, 0.5) - 0.5,
    finiteOr(input.gridV, 0.5) - 0.5
  );
  const responseRadius = clamp(finiteOr(input.responseRadius, 0.85), 0.3, 1.5);
  const responseEdge = mix(0.24, 0.72, (responseRadius - 0.3) / 1.2);
  const localResponse = 1 - smoothstep(responseEdge * 0.68, responseEdge, radialDistance);
  const bandEnergy = clamp(
    mix(clamp01(input.mid), clamp01(input.treble), bandMix) * sensitivity,
    0,
    1.5
  );
  const pulseWave = 0.5 + 0.5 * Math.sin(
    elapsed * motionSpeed * (1.35 + bandMix * 1.15)
      + finiteOr(input.motionPhase, 0)
      + finiteOr(input.gridU, 0.5) * 17
      - finiteOr(input.gridV, 0.5) * 11
  );
  const pulseGlow = localResponse * clamp(
    clamp01(input.motionWeight) * bandEnergy * (0.32 + pulseWave * 1.18),
    0,
    1
  );
  const breathing = GRID_BASE_HEIGHT * (1 + Math.sin(elapsed * 0.55) * 0.025);
  const drumLift = clamp01(input.drumheadWeight) * clamp(clamp01(input.bass) * sensitivity, 0, 1)
    * (2.75 + clamp01(input.beat) * 1.15) * heightScale;
  const localLift = pulseGlow * VISUAL_RESPONSE.localStretch * heightScale;
  const impactLift = Math.max(0, finiteOr(input.impactLift ?? 0, 0)) * 2 * heightScale;
  return Math.min(GRID_MAX_HEIGHT, breathing + drumLift + localLift + impactLift);
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, finiteOr(value, 0)));
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, finiteOr(value, minimum)));
}

function mix(start: number, end: number, amount: number): number {
  return start + (end - start) * clamp01(amount);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) return value < edge0 ? 0 : 1;
  const amount = clamp01((value - edge0) / (edge1 - edge0));
  return amount * amount * (3 - 2 * amount);
}
