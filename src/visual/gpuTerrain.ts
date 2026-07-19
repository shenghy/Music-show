import type { GridDensity } from '../types';

export const GPU_TERRAIN_IMPACT_WAVES = 24;
export const GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE = 4;
const GPU_TERRAIN_IMPACT_FLOATS_PER_WAVE = GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE * 4;

export type GpuImpactWaveInput = {
  centerU: number;
  centerV: number;
  axisX: number;
  axisY: number;
  rotation: number;
  progress: number;
  strength: number;
  radiusScale: number;
  bandScale: number;
  heightSeed: number;
  color: number;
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
  data[offset + 2] = Math.max(0.01, finiteOr(wave.axisX, 1));
  data[offset + 3] = Math.max(0.01, finiteOr(wave.axisY, 1));
  const rotation = finiteOr(wave.rotation, 0);
  data[offset + 4] = Math.cos(rotation);
  data[offset + 5] = Math.sin(rotation);
  data[offset + 6] = clamp01(wave.progress);
  data[offset + 7] = clamp01(wave.strength);
  data[offset + 8] = Math.max(0, finiteOr(wave.radiusScale, 0));
  data[offset + 9] = Math.max(0.01, finiteOr(wave.bandScale, 1));
  data[offset + 10] = finiteOr(wave.heightSeed, 0);
  data[offset + 11] = 1;
  const color = Number.isFinite(wave.color) ? Math.max(0, Math.floor(wave.color)) : 0;
  data[offset + 12] = (color >> 16 & 0xff) / 255;
  data[offset + 13] = (color >> 8 & 0xff) / 255;
  data[offset + 14] = (color & 0xff) / 255;
  data[offset + 15] = 0;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, finiteOr(value, 0)));
}
