import type { GridDensity } from '../types';

export const GPU_TERRAIN_IMPACT_WAVES = 24;
export const GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE = 4;

export const GPU_TERRAIN_APPEARANCE = {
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
      'terrainSensitivity',
      'terrainHeightScale',
      'terrainMotionSpeed'
    ]
  } as const;
}
