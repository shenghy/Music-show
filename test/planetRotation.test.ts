import { describe, expect, it } from 'vitest';
import {
  advancePlanetRotationAngle,
  dampPlanetAngularSpeed,
  samplePlanetTargetAngularSpeed
} from '../src/visual/planetRotation';

const TAU = Math.PI * 2;

describe('music-driven planet rotation', () => {
  it('maps silence, slow tempo, and fast tempo to the selected C speed range', () => {
    expect(samplePlanetTargetAngularSpeed(false, 0.28, 1, 1)).toBe(0);
    expect(samplePlanetTargetAngularSpeed(true, 0.62, 0, 0)).toBeCloseTo(TAU / 60, 12);

    const slow = samplePlanetTargetAngularSpeed(true, 1.1, 1, 1);
    const medium = samplePlanetTargetAngularSpeed(true, 0.62, 1, 1);
    const fast = samplePlanetTargetAngularSpeed(true, 0.28, 1, 1);
    expect(slow).toBeCloseTo(TAU / 30);
    expect(TAU / medium).toBeGreaterThanOrEqual(14);
    expect(TAU / medium).toBeLessThanOrEqual(18);
    expect(fast).toBeCloseTo(TAU / 7);
  });

  it('uses audio activity to blend continuously from idle to tempo speed', () => {
    const idle = samplePlanetTargetAngularSpeed(true, 0.28, 0, 0);
    const quiet = samplePlanetTargetAngularSpeed(true, 0.28, 0.1, 0.1);
    const active = samplePlanetTargetAngularSpeed(true, 0.28, 0.8, 0.8);
    expect(quiet).toBeGreaterThan(idle);
    expect(active).toBeGreaterThan(quiet);
    expect(active).toBeLessThanOrEqual(TAU / 7);
  });

  it('accelerates promptly, decelerates softly, and never overshoots', () => {
    const target = TAU / 7;
    const accelerated = dampPlanetAngularSpeed(0, target, 1);
    const decelerated = dampPlanetAngularSpeed(target, 0, 1);
    expect(accelerated).toBeGreaterThan(target * 0.8);
    expect(accelerated).toBeLessThanOrEqual(target);
    expect(decelerated).toBeGreaterThan(0);
    expect(decelerated).toBeLessThan(target * 0.35);
  });

  it('advances with consistent inertia across frame rates', () => {
    const target = TAU / 7;
    const simulate = (fps: number) => {
      let speed = 0;
      for (let frame = 0; frame < fps; frame += 1) {
        speed = dampPlanetAngularSpeed(speed, target, 1 / fps);
      }
      return speed;
    };
    expect(simulate(30)).toBeCloseTo(simulate(60), 5);
    expect(simulate(60)).toBeCloseTo(simulate(144), 5);
  });

  it('moves only forward, wraps a full revolution, and sanitizes invalid inputs', () => {
    expect(advancePlanetRotationAngle(0.5, 0.2, 1)).toBeCloseTo(0.7);
    expect(advancePlanetRotationAngle(TAU - 0.1, 0.2, 1)).toBeCloseTo(0.1);
    const values = [
      samplePlanetTargetAngularSpeed(true, Number.NaN, Infinity, Number.NaN),
      dampPlanetAngularSpeed(Infinity, Number.NaN, -Infinity),
      advancePlanetRotationAngle(Number.NaN, Infinity, Number.NaN)
    ];
    expect(values.every(Number.isFinite)).toBe(true);
    expect(values.every((value) => value >= 0)).toBe(true);
  });

  it('settles at an exact stop after the rotation setting is disabled', () => {
    let speed = TAU / 7;
    for (let frame = 0; frame < 60 * 3; frame += 1) {
      speed = dampPlanetAngularSpeed(speed, 0, 1 / 60);
    }
    expect(speed).toBe(0);
    expect(advancePlanetRotationAngle(1.2, speed, 1 / 60)).toBe(1.2);
  });
});
