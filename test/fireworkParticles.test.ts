import { describe, expect, it } from 'vitest';
import {
  createFireworkLaunch,
  createImpactParticleProfile,
  getImpactBurstParticleCount,
  sampleFireworkParticle
} from '../src/visual/fireworkParticles';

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

describe('impact explosion particle profile', () => {
  it('scales a fixed pooled burst from 160 to 210 particles', () => {
    expect(getImpactBurstParticleCount(0)).toBe(160);
    expect(getImpactBurstParticleCount(0.5)).toBe(185);
    expect(getImpactBurstParticleCount(1)).toBe(210);
    expect(getImpactBurstParticleCount(Number.NaN)).toBe(160);
  });

  it('uses seventy percent long-rise cubes followed by burst and debris cubes', () => {
    const rise = createImpactParticleProfile(0.2, 0.8);
    const burst = createImpactParticleProfile(0.75, 0.8);
    const debris = createImpactParticleProfile(0.95, 0.8);

    expect(rise.kind).toBe('rise');
    expect(burst.kind).toBe('burst');
    expect(debris.kind).toBe('debris');
    expect(rise.life).toBeGreaterThan(burst.life);
    expect(rise.travelScale).toBeGreaterThan(burst.travelScale);
    expect(rise.tangentScale).toBeLessThan(burst.tangentScale);
    expect(rise.brightnessScale).toBeGreaterThan(1);
    expect(debris.life).toBeLessThan(rise.life);
    expect(debris.outwardScale).toBeLessThan(burst.outwardScale);
    expect(debris.tangentScale).toBeGreaterThan(burst.tangentScale);
    expect(debris.sizeScale).toBeLessThan(burst.sizeScale);
  });

  it('keeps every particle profile finite and bounded', () => {
    const profiles = [
      createImpactParticleProfile(-1, Number.NaN),
      createImpactParticleProfile(0.69, 1),
      createImpactParticleProfile(0.7, 1),
      createImpactParticleProfile(0.9, 1),
      createImpactParticleProfile(2, Number.POSITIVE_INFINITY)
    ];

    expect(profiles.every((profile) => Object.values(profile)
      .filter((value) => typeof value === 'number')
      .every(Number.isFinite))).toBe(true);
    expect(profiles.every((profile) => profile.life >= 0.28 && profile.life <= 1.9)).toBe(true);
  });
});
