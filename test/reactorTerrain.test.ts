import { describe, expect, it } from 'vitest';
import {
  dampTerrainValue,
  mapTerrainSample,
  sampleFrequencyRange
} from '../src/visual/reactorTerrain';

describe('reactor terrain frequency mapping', () => {
  it('samples a normalized range without leaking energy from other bands', () => {
    const bins = [1, 1, 0, 0, 0, 0, 0.5, 0.5];

    expect(sampleFrequencyRange(bins, 0, 0.25)).toBe(1);
    expect(sampleFrequencyRange(bins, 0.25, 0.75)).toBe(0);
    expect(sampleFrequencyRange(bins, 0.75, 1)).toBe(0.5);
  });

  it('raises the center with bass and gives mids a directional ridge', () => {
    const center = mapTerrainSample({
      x: 0,
      z: 0,
      elapsed: 1,
      bass: 1,
      mid: 0.25,
      treble: 0,
      spectrum: [1, 0.8, 0.4, 0.2]
    });
    const edge = mapTerrainSample({
      x: 1,
      z: 1,
      elapsed: 1,
      bass: 1,
      mid: 0.25,
      treble: 0,
      spectrum: [1, 0.8, 0.4, 0.2]
    });
    const east = mapTerrainSample({
      x: 0.75,
      z: 0,
      elapsed: 0.6,
      bass: 0,
      mid: 1,
      treble: 0,
      spectrum: [0, 0.2, 1, 0.2, 0]
    });
    const north = mapTerrainSample({
      x: 0,
      z: 0.75,
      elapsed: 0.6,
      bass: 0,
      mid: 1,
      treble: 0,
      spectrum: [0, 0.2, 1, 0.2, 0]
    });

    expect(center.height).toBeGreaterThan(edge.height);
    expect(Math.abs(east.height - north.height)).toBeGreaterThan(0.02);
  });

  it('keeps a subtle breathing floor in silence', () => {
    const idle = mapTerrainSample({
      x: 0.4,
      z: -0.3,
      elapsed: 2,
      bass: 0,
      mid: 0,
      treble: 0,
      spectrum: []
    });

    expect(idle.height).toBeGreaterThan(0);
    expect(idle.height).toBeLessThan(0.2);
  });
});

describe('terrain smoothing', () => {
  it('attacks faster than it decays', () => {
    const attack = dampTerrainValue(0, 1, 1 / 60, 18, 5);
    const decay = dampTerrainValue(1, 0, 1 / 60, 18, 5);

    expect(attack).toBeGreaterThan(1 - decay);
    expect(attack).toBeGreaterThan(0);
    expect(decay).toBeLessThan(1);
  });
});
