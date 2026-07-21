import { describe, expect, it } from 'vitest';
import {
  CRYSTAL_CUBE_FIREWORK,
  createCubeRotation,
  sampleCubeLifetime,
  sampleCubeScreenTarget,
  sampleCubeVisibility,
  solveCubeUpwardSpeed
} from '../src/visual/crystalCubeFirework';

describe('crystal cube firework motion', () => {
  it('uses one fixed cube pool and a top-edge disappearance band', () => {
    expect(CRYSTAL_CUBE_FIREWORK.capacity).toBe(720);
    expect(CRYSTAL_CUBE_FIREWORK.fadeStart).toBe(0.85);
    expect(CRYSTAL_CUBE_FIREWORK.screenTargetRange).toEqual([0.85, 1.05]);
    expect(CRYSTAL_CUBE_FIREWORK.minimumTravelDistance).toBeGreaterThanOrEqual(40);
    expect(CRYSTAL_CUBE_FIREWORK.maximumTravelDistance).toBeLessThanOrEqual(90);
  });

  it('samples deterministic screen-top targets and long lifetimes', () => {
    const targets = Array.from({ length: 48 }, (_, seed) => sampleCubeScreenTarget(seed));
    const lifetimes = Array.from({ length: 48 }, (_, seed) => sampleCubeLifetime(seed, 0.8));

    expect(targets.every((value) => value >= 0.85 && value <= 1.05)).toBe(true);
    expect(Math.max(...targets) - Math.min(...targets)).toBeGreaterThan(0.12);
    expect(lifetimes.every((value) => value >= 1.45 && value <= 1.9)).toBe(true);
    expect(sampleCubeScreenTarget(8)).toBe(sampleCubeScreenTarget(8));
  });

  it('solves a finite upward speed that reaches the requested distance', () => {
    const distance = 60;
    const life = 1.6;
    const gravity = CRYSTAL_CUBE_FIREWORK.gravity;
    const speed = solveCubeUpwardSpeed(distance, life, gravity);
    const reached = speed * life - 0.5 * gravity * life * life;

    expect(speed).toBeGreaterThan(0);
    expect(reached).toBeCloseTo(distance, 8);
    expect(Number.isFinite(solveCubeUpwardSpeed(Number.NaN, 0, Number.POSITIVE_INFINITY)))
      .toBe(true);
  });

  it('stays fully visible until the final fifteen percent then shrinks away', () => {
    expect(sampleCubeVisibility(0)).toEqual({ opacity: 1, scale: 1 });
    expect(sampleCubeVisibility(0.84)).toEqual({ opacity: 1, scale: 1 });
    const fading = sampleCubeVisibility(0.92);
    expect(fading.opacity).toBeGreaterThan(0);
    expect(fading.opacity).toBeLessThan(1);
    expect(fading.scale).toBeGreaterThan(0);
    expect(fading.scale).toBeLessThan(1);
    expect(sampleCubeVisibility(1)).toEqual({ opacity: 0, scale: 0 });
  });

  it('creates reusable finite random rotation data', () => {
    const target = { axisX: 0, axisY: 0, axisZ: 0, angularSpeed: 0 };
    expect(createCubeRotation(5, target)).toBe(target);
    expect(Object.values(target).every(Number.isFinite)).toBe(true);
    expect(Math.hypot(target.axisX, target.axisY, target.axisZ)).toBeCloseTo(1, 6);
    expect(Math.abs(target.angularSpeed)).toBeGreaterThan(1);
  });
});
