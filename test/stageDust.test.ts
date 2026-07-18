import { describe, expect, it } from 'vitest';
import {
  STAGE_DUST_CAPACITY,
  STAGE_DUST_VISIBILITY,
  STAGE_LIGHT_COUNT,
  STAGE_LIGHT_STRIDE,
  MOONLIGHT_COLORS,
  MOONLIGHT_COUNT,
  createStageDustSeed,
  sampleMoonlightIntensity,
  writeStageLightRig
} from '../src/visual/stageDust';

describe('stage dust rig', () => {
  it('defines seven invisible lights and a dense dust field', () => {
    expect(STAGE_LIGHT_COUNT).toBe(7);
    expect(STAGE_DUST_CAPACITY).toBeGreaterThanOrEqual(1000);
    expect(STAGE_DUST_VISIBILITY).toBeCloseTo(0.15);
  });

  it('defines five analogous moonlights with bounded music response', () => {
    expect(MOONLIGHT_COUNT).toBe(5);
    expect(MOONLIGHT_COLORS).toHaveLength(5);
    expect(new Set(MOONLIGHT_COLORS).size).toBe(5);
    expect(sampleMoonlightIntensity(0.9, 0.8, 0.7))
      .toBeGreaterThan(sampleMoonlightIntensity(0.1, 0.1, 0));
    expect(sampleMoonlightIntensity(Infinity, 4, 4)).toBeLessThanOrEqual(18);
    expect(sampleMoonlightIntensity(Number.NaN, Number.NaN, Number.NaN)).toBeGreaterThanOrEqual(0);
  });

  it('creates deterministic reusable particle seeds', () => {
    const target = new Float32Array(4);
    expect(createStageDustSeed(17, target)).toBe(target);
    expect(Array.from(target)).toEqual(Array.from(createStageDustSeed(17)));
    expect(Array.from(target).every((value) => value >= 0 && value <= 1)).toBe(true);
  });

  it('writes finite normalized light directions and reacts to tempo', () => {
    const energy = { volume: 0.6, mid: 0.5, treble: 0.7 };
    const fast = writeStageLightRig(2, 0.3, energy, new Float32Array(STAGE_LIGHT_COUNT * STAGE_LIGHT_STRIDE));
    const slow = writeStageLightRig(2, 1, energy, new Float32Array(STAGE_LIGHT_COUNT * STAGE_LIGHT_STRIDE));
    expect(fast).not.toEqual(slow);
    for (let i = 0; i < STAGE_LIGHT_COUNT; i += 1) {
      const o = i * STAGE_LIGHT_STRIDE;
      expect(Math.hypot(fast[o + 3], fast[o + 4], fast[o + 5])).toBeCloseTo(1, 4);
      expect(fast[o + 9]).toBeGreaterThan(0.8);
      expect(fast[o + 9]).toBeLessThan(1);
      expect(fast[o + 10]).toBeGreaterThanOrEqual(0);
    }
    expect(Array.from(fast).every(Number.isFinite)).toBe(true);
  });

  it('makes all seven dust light paths brighter with music energy', () => {
    const quiet = writeStageLightRig(
      2,
      0.6,
      { volume: 0, mid: 0, treble: 0 },
      new Float32Array(STAGE_LIGHT_COUNT * STAGE_LIGHT_STRIDE)
    );
    const loud = writeStageLightRig(
      2,
      0.6,
      { volume: 0.9, mid: 0.7, treble: 0.8 },
      new Float32Array(STAGE_LIGHT_COUNT * STAGE_LIGHT_STRIDE)
    );
    const sumStrengths = (rig: Float32Array) => Array.from(
      { length: STAGE_LIGHT_COUNT },
      (_, index) => rig[index * STAGE_LIGHT_STRIDE + 10]
    ).reduce((sum, value) => sum + value, 0);

    expect(sumStrengths(loud)).toBeGreaterThan(sumStrengths(quiet));
    expect(Array.from(loud).every(Number.isFinite)).toBe(true);
  });
});
