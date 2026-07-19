import { describe, expect, it } from 'vitest';
import {
  accumulateImpactSurfaceGlow,
  clearGpuImpactTextureData,
  createGpuImpactTextureData,
  getGpuTerrainRenderConfig,
  getNewestFirstImpactSlot,
  GPU_TERRAIN_APPEARANCE,
  sampleGpuColumnHeight,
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
      impactWaveCapacity: 4,
      impactColorTransport: 'captured-uniform-array'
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
    expect(data).toHaveLength(4 * 2 * 4);

    writeGpuImpactWave(data, 0, {
      centerU: 0.4,
      centerV: 0.6,
      progress: 0.35,
      strength: 0.8,
      radiusScale: 0.27,
      bandScale: 1.1,
      heightSeed: 19
    });

    expect([...data].every(Number.isFinite)).toBe(true);
    expect(data[0]).toBeCloseTo(0.4);
    expect(data[1]).toBeCloseTo(0.6);
    expect(data[2]).toBeCloseTo(0.35);
    expect(data[3]).toBeCloseTo(0.8);
    expect(data[4]).toBeCloseTo(0.27);
    expect(data[5]).toBeCloseTo(1.1);
    expect(data[6]).toBe(19);
    expect(data[7]).toBe(1);

    clearGpuImpactTextureData(data);
    expect([...data].every((value) => value === 0)).toBe(true);
  });

  it('resets and accumulates impact surface glow by the strongest active slot', () => {
    expect(accumulateImpactSurfaceGlow(0, 0.35)).toBeCloseTo(0.35);
    expect(accumulateImpactSurfaceGlow(0.7, 0.2)).toBeCloseTo(0.7);
    expect(accumulateImpactSurfaceGlow(Number.NaN, 2)).toBe(1);
  });

  it('prioritizes newest impact slots when compact GPU capacity is full', () => {
    expect(Array.from({ length: 6 }, (_, offset) => getNewestFirstImpactSlot(3, 6, offset)))
      .toEqual([2, 1, 0, 5, 4, 3]);
    expect(Array.from({ length: 3 }, (_, offset) => getNewestFirstImpactSlot(0, 3, offset)))
      .toEqual([2, 1, 0]);
  });

  it('samples bounded audio-driven height for sparse overlay effects', () => {
    const base = {
      elapsed: 1.2,
      bass: 0.1,
      mid: 0.1,
      treble: 0.1,
      beat: 0,
      sensitivity: 1,
      heightScale: 1,
      motionSpeed: 1,
      responseRadius: 0.85,
      drumheadWeight: 0.8,
      motionWeight: 0.7,
      motionPhase: 0.4,
      motionBandMix: 0.5,
      gridU: 0.5,
      gridV: 0.5,
      impactLift: 0
    };
    const idle = sampleGpuColumnHeight(base);
    const active = sampleGpuColumnHeight({ ...base, bass: 0.9, mid: 0.8, treble: 0.7, beat: 1 });
    expect(active).toBeGreaterThan(idle);
    expect(active).toBeLessThanOrEqual(12);
    expect(Number.isFinite(sampleGpuColumnHeight({ ...base, bass: Number.NaN }))).toBe(true);
  });
});
