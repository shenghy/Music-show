import { describe, expect, it } from 'vitest';
import {
  getGpuTerrainRenderConfig,
  resolveViewportGridDensity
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
  });
});
