import { describe, expect, it } from 'vitest';
import {
  clearGpuImpactTextureData,
  createGpuImpactTextureData,
  getGpuTerrainRenderConfig,
  GPU_TERRAIN_APPEARANCE,
  resolveViewportGridDensity,
  writeGpuImpactWave
} from '../src/visual/gpuTerrain';

describe('GPU terrain quality policy', () => {
  it('caps requested density by perceptible viewport size', () => {
    expect(resolveViewportGridDensity('high', 650)).toBe('low');
    expect(resolveViewportGridDensity('high', 759)).toBe('low');
    expect(resolveViewportGridDensity('high', 760)).toBe('medium');
    expect(resolveViewportGridDensity('high', 1099)).toBe('medium');
    expect(resolveViewportGridDensity('high', 1100)).toBe('high');
    expect(resolveViewportGridDensity('medium', 1200)).toBe('medium');
    expect(resolveViewportGridDensity('low', 1200)).toBe('low');
  });

  it('describes a static instanced GPU terrain path', () => {
    expect(getGpuTerrainRenderConfig()).toMatchObject({
      instanceMatrixUsage: 'static',
      perFrameColumnLoops: 0,
      perFrameMatrixBytes: 0,
      perFrameColorBytes: 0,
      impactWaveCapacity: 24
    });
    expect(getGpuTerrainRenderConfig().staticInstanceAttributes).toEqual([
      'gridUv', 'surfaceMask', 'motionSeed', 'drumheadWeight'
    ]);
    expect(getGpuTerrainRenderConfig().audioUniforms).toEqual([
      'terrainTime',
      'audioBass',
      'audioMid',
      'audioTreble',
      'audioBeat',
      'terrainResponseRadius',
      'terrainSensitivity',
      'terrainHeightScale',
      'terrainMotionSpeed'
    ]);
  });

  it('keeps enough gap and idle relief for individually readable columns', () => {
    expect(GPU_TERRAIN_APPEARANCE.columnCoverage).toBeGreaterThanOrEqual(0.78);
    expect(GPU_TERRAIN_APPEARANCE.columnCoverage).toBeLessThanOrEqual(0.84);
    expect(GPU_TERRAIN_APPEARANCE.idleHeight).toBeGreaterThanOrEqual(1);
  });

  it('encodes bounded elliptical impact waves in a compact float texture', () => {
    const data = createGpuImpactTextureData();
    expect(data).toHaveLength(24 * 4 * 4);

    writeGpuImpactWave(data, 0, {
      centerU: 0.4,
      centerV: 0.6,
      axisX: 1.4,
      axisY: 1,
      rotation: Math.PI / 3,
      progress: 0.35,
      strength: 0.8,
      radiusScale: 0.27,
      bandScale: 1.1,
      heightSeed: 19,
      color: 0x5a27b8
    });

    expect([...data].every(Number.isFinite)).toBe(true);
    expect(data[0]).toBeCloseTo(0.4);
    expect(data[1]).toBeCloseTo(0.6);
    expect(data[4]).toBeCloseTo(Math.cos(Math.PI / 3));
    expect(data[5]).toBeCloseTo(Math.sin(Math.PI / 3));
    expect(data[11]).toBe(1);
    expect(data[12]).toBeCloseTo(0x5a / 255);
    expect(data[13]).toBeCloseTo(0x27 / 255);
    expect(data[14]).toBeCloseTo(0xb8 / 255);

    clearGpuImpactTextureData(data);
    expect([...data].every((value) => value === 0)).toBe(true);
  });
});
