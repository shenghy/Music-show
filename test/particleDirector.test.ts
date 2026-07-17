import { describe, expect, it } from 'vitest';
import { getHorizonCameraRig } from '../src/visual/ParticleDirector';
import type { AudioFeatures } from '../src/types';

const activeFeatures: AudioFeatures = {
  bassEnergy: 0.76,
  midEnergy: 0.44,
  trebleEnergy: 0.62,
  volume: 0.58,
  beatPulse: 0.9,
  frequencyBins: [0.18, 0.48, 0.84, 0.32, 0.7, 0.24, 0.92, 0.4]
};

const quietFeatures: AudioFeatures = {
  bassEnergy: 0,
  midEnergy: 0,
  trebleEnergy: 0,
  volume: 0,
  beatPulse: 0,
  frequencyBins: []
};

describe('planet horizon camera rig', () => {
  it('zooms toward the horizon on a beat', () => {
    expect(getHorizonCameraRig(false, activeFeatures, 4).radius)
      .toBeLessThan(getHorizonCameraRig(false, quietFeatures, 4).radius);
  });

  it('lifts the camera with bass energy', () => {
    expect(getHorizonCameraRig(false, activeFeatures, 4).height)
      .toBeGreaterThan(getHorizonCameraRig(false, quietFeatures, 4).height);
  });

  it('only changes azimuth when rotation is enabled', () => {
    expect(getHorizonCameraRig(false, activeFeatures, 40).azimuth).toBe(0);
    expect(getHorizonCameraRig(true, activeFeatures, 40).azimuth).not.toBe(0);
  });

  it('returns a finite rig aimed at the upper hemisphere', () => {
    const rig = getHorizonCameraRig(true, activeFeatures, Number.POSITIVE_INFINITY);

    expect(Object.values(rig).every(Number.isFinite)).toBe(true);
    expect(rig.lookAtY).toBeGreaterThan(10);
  });
});
