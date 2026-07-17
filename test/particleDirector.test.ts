import { describe, expect, it } from 'vitest';
import { getCameraRig } from '../src/visual/ParticleDirector';
import type { AudioFeatures } from '../src/types';

const activeFeatures: AudioFeatures = {
  bassEnergy: 0.76,
  midEnergy: 0.44,
  trebleEnergy: 0.62,
  volume: 0.58,
  beatPulse: 0.9,
  frequencyBins: [0.18, 0.48, 0.84, 0.32, 0.7, 0.24, 0.92, 0.4]
};

describe('particle director camera rigs', () => {
  it('gives the sea camera bass weight and beat zoom for musical motion', () => {
    const rig = getCameraRig('sea', false, activeFeatures);

    expect(rig.bassLift).toBeGreaterThan(1.2);
    expect(rig.beatZoom).toBeGreaterThan(5);
    expect(rig.float).toBeGreaterThan(0.8);
  });
});
