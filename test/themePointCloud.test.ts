import { describe, expect, it } from 'vitest';
import {
  createThemePointCloud,
  getPointCloudSize,
  getThemePointCloudSize,
  updateParticleFrame
} from '../src/visual/themePointCloud';
import type { AudioFeatures } from '../src/types';

const silentFeatures: AudioFeatures = {
  bassEnergy: 0,
  midEnergy: 0,
  trebleEnergy: 0,
  volume: 0,
  beatPulse: 0,
  frequencyBins: []
};

const activeFeatures: AudioFeatures = {
  bassEnergy: 0.76,
  midEnergy: 0.44,
  trebleEnergy: 0.62,
  volume: 0.58,
  beatPulse: 0.9,
  frequencyBins: [0.18, 0.48, 0.84, 0.32, 0.7, 0.24, 0.92, 0.4]
};

describe('theme point cloud', () => {
  it('creates a sea-shaped 3D point cloud with waves and depth', () => {
    const cloud = createThemePointCloud('sea', 'medium');
    const heights = cloud.particles.map((particle) => particle.targetY);
    const depths = cloud.particles.map((particle) => particle.targetZ);
    const water = cloud.particles.filter((particle) => particle.layer === 'water');
    const foam = cloud.particles.filter((particle) => particle.layer === 'foam');
    const farWater = water.filter((particle) => particle.depth < 0.22);
    const nearWater = water.filter((particle) => particle.depth > 0.78);
    const farSea = cloud.particles.filter((particle) => particle.depth < 0.22);
    const nearSea = cloud.particles.filter((particle) => particle.depth > 0.78);
    const farWidth = span(farSea.map((particle) => particle.targetX));
    const nearWidth = span(nearSea.map((particle) => particle.targetX));
    const tones = water.map((particle) => particle.tone);
    const farSize = average(farWater.map((particle) => particle.size));
    const nearSize = average(nearWater.map((particle) => particle.size));

    expect(cloud.theme).toBe('sea');
    expect(cloud.particles.length).toBe(getThemePointCloudSize('sea', 'medium'));
    expect(cloud.particles.length).toBeGreaterThan(getPointCloudSize('medium') * 3.65);
    expect(water.length).toBeGreaterThan(cloud.particles.length * 0.66);
    expect(foam.length).toBeGreaterThan(cloud.particles.length * 0.16);
    expect(span(depths)).toBeGreaterThan(190);
    expect(span(heights)).toBeLessThan(32);
    expect(Math.abs(nearWidth - farWidth)).toBeLessThan(farWidth * 0.22);
    expect(nearSize / farSize).toBeLessThan(1.25);
    expect(Math.min(...tones)).toBeLessThan(0.18);
    expect(Math.max(...foam.map((particle) => particle.crest))).toBeGreaterThan(0.86);
  });

  it('forms a coastal breaking wave like the reference image', () => {
    const cloud = createThemePointCloud('sea', 'medium');
    const foam = cloud.particles.filter((particle) => particle.layer === 'foam');
    const water = cloud.particles.filter((particle) => particle.layer === 'water');
    const mainBreaker = foam.filter((particle) => particle.crest > 0.82 && particle.targetZ > -48 && particle.targetZ < 48);
    const shoreFoam = foam.filter((particle) => particle.targetX > 38 && particle.depth > 0.28 && particle.depth < 0.92);
    const foregroundFoam = foam.filter((particle) => particle.depth > 0.72);
    const deepWater = water.filter((particle) => particle.targetX < -34 && particle.depth < 0.48);
    const breakerSlope = slope(mainBreaker.map((particle) => [particle.targetZ, particle.targetX]));
    const averageWaterHeight = average(water.map((particle) => particle.targetY));
    const averageBreakerHeight = average(mainBreaker.map((particle) => particle.targetY));

    expect(mainBreaker.length).toBeGreaterThan(1600);
    expect(shoreFoam.length).toBeGreaterThan(foam.length * 0.24);
    expect(foregroundFoam.length).toBeGreaterThan(foam.length * 0.2);
    expect(deepWater.length).toBeGreaterThan(water.length * 0.12);
    expect(breakerSlope).toBeGreaterThan(0.32);
    expect(averageBreakerHeight - averageWaterHeight).toBeGreaterThan(2.8);
  });

  it('creates a city-shaped 3D point cloud with tower clusters', () => {
    const cloud = createThemePointCloud('city', 'medium');
    const sample = cloud.particles;
    const heights = sample.map((particle) => particle.targetY);
    const uniqueColumns = new Set(sample.map((particle) => `${Math.round(particle.targetX / 4)}:${Math.round(particle.targetZ / 4)}`));

    expect(cloud.theme).toBe('city');
    expect(Math.max(...heights)).toBeGreaterThan(35);
    expect(heights.filter((height) => height > 18).length).toBeGreaterThan(240);
    expect(uniqueColumns.size).toBeGreaterThan(140);
  });

  it('keeps theme structure while music energizes sea foam particles', () => {
    const cloud = createThemePointCloud('sea', 'low');
    const foam = cloud.particles.find((particle) => particle.layer === 'foam');
    expect(foam).toBeDefined();

    const idle = updateParticleFrame(foam!, silentFeatures, 1.4, 1);
    const active = updateParticleFrame(foam!, activeFeatures, 1.4, 1);

    expect(active.alpha).toBeGreaterThan(idle.alpha);
    expect(active.size).toBeGreaterThan(idle.size);
    expect(Math.abs(active.x - foam!.targetX)).toBeLessThan(3);
    expect(Math.abs(active.z - foam!.targetZ)).toBeLessThan(3);
  });

  it('lets bass energy push sea water while foam responds more sharply', () => {
    const cloud = createThemePointCloud('sea', 'medium');
    const waterLine = cloud.particles.filter((particle) => particle.layer === 'water' && particle.depth > 0.45 && particle.depth < 0.5);
    const foamLine = cloud.particles.filter((particle) => particle.layer === 'foam' && particle.depth > 0.45 && particle.depth < 0.5);
    const idleWater = waterLine.map((particle) => updateParticleFrame(particle, silentFeatures, 1.6, 1));
    const activeWater = waterLine.map((particle) => updateParticleFrame(particle, activeFeatures, 1.6, 1));
    const idleFoam = foamLine.map((particle) => updateParticleFrame(particle, silentFeatures, 1.6, 1));
    const activeFoam = foamLine.map((particle) => updateParticleFrame(particle, activeFeatures, 1.6, 1));
    const waterHeightDelta = activeWater.map((frame, index) => Math.abs(frame.y - idleWater[index].y));
    const foamAlphaDelta = average(activeFoam.map((frame, index) => frame.alpha - idleFoam[index].alpha));
    const foamSizeDelta = average(activeFoam.map((frame, index) => frame.size - idleFoam[index].size));
    const foamHeightDelta = average(activeFoam.map((frame, index) => Math.abs(frame.y - idleFoam[index].y)));

    expect(waterLine.length).toBeGreaterThan(60);
    expect(foamLine.length).toBeGreaterThan(12);
    expect(average(waterHeightDelta)).toBeGreaterThan(0.42);
    expect(Math.max(...waterHeightDelta)).toBeLessThan(3.2);
    expect(foamHeightDelta).toBeGreaterThan(average(waterHeightDelta));
    expect(foamAlphaDelta).toBeGreaterThan(0.08);
    expect(foamSizeDelta).toBeGreaterThan(0.2);
  });

  it('makes near water carry more musical weight than the distant horizon', () => {
    const cloud = createThemePointCloud('sea', 'medium');
    const farWater = cloud.particles.filter((particle) => particle.layer === 'water' && particle.depth > 0.16 && particle.depth < 0.28);
    const nearWater = cloud.particles.filter((particle) => particle.layer === 'water' && particle.depth > 0.72 && particle.depth < 0.84);
    const idleFar = farWater.map((particle) => updateParticleFrame(particle, silentFeatures, 2.2, 1));
    const activeFar = farWater.map((particle) => updateParticleFrame(particle, activeFeatures, 2.2, 1));
    const idleNear = nearWater.map((particle) => updateParticleFrame(particle, silentFeatures, 2.2, 1));
    const activeNear = nearWater.map((particle) => updateParticleFrame(particle, activeFeatures, 2.2, 1));
    const farMotion = average(activeFar.map((frame, index) => Math.abs(frame.y - idleFar[index].y)));
    const nearMotion = average(activeNear.map((frame, index) => Math.abs(frame.y - idleNear[index].y)));
    const activeNearSpan = span(activeNear.map((frame) => frame.y));

    expect(farWater.length).toBeGreaterThan(1200);
    expect(nearWater.length).toBeGreaterThan(1200);
    expect(nearMotion).toBeGreaterThan(farMotion + 0.32);
    expect(activeNearSpan).toBeGreaterThan(6);
  });

  it('keeps sea water moving even when no music is playing', () => {
    const cloud = createThemePointCloud('sea', 'medium');
    const waterLine = cloud.particles.filter((particle) => particle.layer === 'water' && particle.depth > 0.42 && particle.depth < 0.58);
    const early = waterLine.map((particle) => updateParticleFrame(particle, silentFeatures, 0.5, 1));
    const later = waterLine.map((particle) => updateParticleFrame(particle, silentFeatures, 2.4, 1));
    const movement = later.map((frame, index) => Math.abs(frame.y - early[index].y));

    expect(waterLine.length).toBeGreaterThan(160);
    expect(average(movement)).toBeGreaterThan(0.8);
    expect(span(later.map((frame) => frame.y))).toBeGreaterThan(6);
  });
});

function span(values: number[]): number {
  return Math.max(...values) - Math.min(...values);
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function slope(points: Array<[number, number]>): number {
  const xMean = average(points.map(([x]) => x));
  const yMean = average(points.map(([, y]) => y));
  const numerator = points.reduce((sum, [x, y]) => sum + (x - xMean) * (y - yMean), 0);
  const denominator = points.reduce((sum, [x]) => sum + (x - xMean) ** 2, 0);
  return numerator / denominator;
}
