import { describe, expect, it } from 'vitest';
import {
  NIGHT_SKY_CAPACITY,
  createNightStarSeed,
  sampleStarTwinkle
} from '../src/visual/nightSky';

describe('night sky', () => {
  it('uses one fixed dense GPU star pool', () => {
    expect(NIGHT_SKY_CAPACITY).toBe(900);
  });

  it('creates deterministic bounded stars above the horizon', () => {
    const seed = createNightStarSeed(14);

    expect(seed).toEqual(createNightStarSeed(14));
    expect(seed.x).toBeGreaterThanOrEqual(-1);
    expect(seed.x).toBeLessThanOrEqual(1);
    expect(seed.y).toBeGreaterThan(0);
    expect(seed.y).toBeLessThanOrEqual(1);
    expect(seed.z).toBeGreaterThanOrEqual(-1);
    expect(seed.z).toBeLessThanOrEqual(1);
    expect(Object.values(seed).every(Number.isFinite)).toBe(true);
  });

  it('keeps most stars cold white and twinkle slow and bounded', () => {
    const seeds = Array.from({ length: 200 }, (_, index) => createNightStarSeed(index));
    const coldWhite = seeds.filter((seed) => seed.tint === 0).length;
    const samples = seeds.map((seed) => sampleStarTwinkle(seed, 2, 0.8));

    expect(coldWhite / seeds.length).toBeGreaterThanOrEqual(0.8);
    expect(samples.every((value) => Number.isFinite(value) && value >= 0 && value <= 1)).toBe(true);
    expect(sampleStarTwinkle(seeds[0], 3, 1)).toBeGreaterThanOrEqual(
      sampleStarTwinkle(seeds[0], 3, 0)
    );
  });
});
