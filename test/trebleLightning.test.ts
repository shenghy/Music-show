import { describe, expect, it } from 'vitest';
import {
  TREBLE_LIGHTNING,
  getTrebleLightningProfile,
  sampleTrebleLightning
} from '../src/visual/trebleLightning';

describe('local treble thunderstorm flash', () => {
  it('derives a deterministic ten-to-thirty-five millisecond timing offset', () => {
    expect(getTrebleLightningProfile(0).offset).toBeCloseTo(0.01);
    expect(getTrebleLightningProfile(0.5).offset).toBeCloseTo(0.0225);
    expect(getTrebleLightningProfile(1).offset).toBeCloseTo(0.035);
    expect(getTrebleLightningProfile(0.5)).toEqual(getTrebleLightningProfile(0.5));
  });

  it('keeps the primary flash stronger than its authored echoes', () => {
    const profile = getTrebleLightningProfile(0);
    const primary = sampleTrebleLightning({ age: profile.offset + 0.0275, energy: 1, seed: 0 });
    const secondary = sampleTrebleLightning({ age: profile.offset + 0.1175, energy: 1, seed: 0 });
    const third = sampleTrebleLightning({ age: profile.offset + 0.2075, energy: 1, seed: 0 });

    expect(primary.intensity).toBeCloseTo(1);
    expect(secondary.intensity).toBeCloseTo(0.6);
    expect(third.intensity).toBeCloseTo(0.32);
    expect(primary.intensity).toBeGreaterThan(secondary.intensity);
    expect(secondary.intensity).toBeGreaterThan(third.intensity);
  });

  it('varies echo strength within the approved deterministic bounds', () => {
    const low = getTrebleLightningProfile(0);
    const high = getTrebleLightningProfile(1);

    expect(low.secondaryStrength).toBeCloseTo(0.6);
    expect(high.secondaryStrength).toBeCloseTo(0.85);
    expect(low.thirdStrength).toBeCloseTo(0.32);
    expect(high.thirdStrength).toBeCloseTo(0.48);
  });

  it('requires accepted energy and gates the third echo at 0.84', () => {
    const profile = getTrebleLightningProfile(0.4);
    const primaryAge = profile.offset + 0.0275;
    const thirdAge = profile.offset + 0.2075;

    expect(sampleTrebleLightning({ age: primaryAge, energy: 0.519, seed: 0.4 }).intensity)
      .toBe(0);
    expect(sampleTrebleLightning({ age: thirdAge, energy: 0.839, seed: 0.4 }).third)
      .toBe(0);
    expect(sampleTrebleLightning({ age: thirdAge, energy: 0.84, seed: 0.4 }).third)
      .toBeGreaterThan(0);
  });

  it('returns no lightning for unselected pillars or after the global lifetime', () => {
    expect(sampleTrebleLightning({ age: 0.04, energy: 1, seed: 0.5, selected: false }))
      .toEqual({ intensity: 0, primary: 0, secondary: 0, third: 0, whiteMix: 0 });
    expect(sampleTrebleLightning({ age: TREBLE_LIGHTNING.maximumAge + 0.001, energy: 1, seed: 1 }).intensity)
      .toBe(0);
  });

  it('bounds the cool-white mix and supports allocation-free target reuse', () => {
    const target = { intensity: 9, primary: 9, secondary: 9, third: 9, whiteMix: 9 };
    const result = sampleTrebleLightning({ age: 0.05, energy: 1, seed: 0 }, target);

    expect(result).toBe(target);
    expect(result.whiteMix).toBeGreaterThan(0);
    expect(result.whiteMix).toBeLessThanOrEqual(0.16);
    expect(Object.values(result).every(Number.isFinite)).toBe(true);
  });
});
