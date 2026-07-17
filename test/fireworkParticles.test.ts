import { describe, expect, it } from 'vitest';
import { createFireworkLaunch, sampleFireworkParticle } from '../src/visual/fireworkParticles';

describe('firework particle launch', () => {
  it('creates deterministic upward-biased particles with bounded life and size', () => {
    const launch = createFireworkLaunch(7, 0.8);

    expect(launch).toEqual(createFireworkLaunch(7, 0.8));
    expect(launch.outwardSpeed).toBeGreaterThan(Math.abs(launch.tangentSpeed));
    expect(launch.outwardSpeed).toBeGreaterThan(Math.abs(launch.bitangentSpeed));
    expect(launch.outwardSpeed).toBeGreaterThan(8);
    expect(launch.life).toBeGreaterThan(0.45);
    expect(launch.life).toBeLessThanOrEqual(1.1);
    expect(launch.size).toBeGreaterThan(0);
  });

  it('sanitizes invalid launch inputs', () => {
    const launch = createFireworkLaunch(Number.NaN, Number.POSITIVE_INFINITY);
    expect(Object.values(launch).every(Number.isFinite)).toBe(true);
  });

  it('spreads a fountain into visibly separated upward jets', () => {
    const launches = Array.from({ length: 64 }, (_, index) => createFireworkLaunch(index, 0.8));
    const widest = Math.max(...launches.map((launch) =>
      Math.hypot(launch.tangentSpeed, launch.bitangentSpeed)
    ));

    expect(widest).toBeGreaterThan(5);
    expect(Math.min(...launches.map((launch) => launch.outwardSpeed))).toBeGreaterThan(14);
  });
});

describe('firework particle lifetime', () => {
  it('applies gravity and fades particles over their lifetime', () => {
    const start = sampleFireworkParticle(0, 1, 4.5);
    const later = sampleFireworkParticle(0.6, 1, 4.5);

    expect(later.verticalOffset).toBeLessThan(4.5 * 0.6);
    expect(later.opacity).toBeLessThan(start.opacity);
    expect(later.alive).toBe(true);
  });

  it('expires cleanly and keeps invalid inputs finite', () => {
    expect(sampleFireworkParticle(1, 1, 4.5)).toEqual({
      alive: false,
      verticalOffset: 0,
      opacity: 0
    });
    expect(Object.values(sampleFireworkParticle(Number.NaN, Number.NaN, Number.NaN))
      .filter((value) => typeof value === 'number')
      .every(Number.isFinite)).toBe(true);
  });

  it('reuses a caller-provided lifetime sample without allocating', () => {
    const target = { alive: false, verticalOffset: 0, opacity: 0 };
    expect(sampleFireworkParticle(0.3, 1, 12, target)).toBe(target);
    expect(target.alive).toBe(true);
    expect(target.opacity).toBeGreaterThan(0);
  });
});
