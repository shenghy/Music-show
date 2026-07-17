import { describe, expect, it } from 'vitest';
import { createParticleColor } from '../src/visual/particleColor';
import type { AudioFeatures } from '../src/types';
import type { ParticleColorFrame } from '../src/visual/particleColor';

const calm: AudioFeatures = {
  bassEnergy: 0,
  midEnergy: 0,
  trebleEnergy: 0,
  volume: 0,
  beatPulse: 0,
  frequencyBins: []
};

const loud: AudioFeatures = {
  bassEnergy: 0.76,
  midEnergy: 0.48,
  trebleEnergy: 0.86,
  volume: 0.72,
  beatPulse: 0.94,
  frequencyBins: [0.24, 0.72, 0.9, 0.52, 0.86]
};

describe('particle color', () => {
  it('renders sea particles as dark water, shallow blue, and white foam', () => {
    const deep = createParticleColor('sea', seaFrame({ layer: 'water', tone: 0.06, crest: 0.02, energy: 0.22 }), calm, true);
    const shallow = createParticleColor('sea', seaFrame({ layer: 'water', tone: 0.62, crest: 0.16, energy: 0.52 }), calm, true);
    const foam = createParticleColor('sea', seaFrame({ layer: 'foam', tone: 0.94, crest: 1, energy: 1 }), calm, false);

    expect(deep.b).toBeGreaterThan(deep.g);
    expect(deep.g).toBeGreaterThan(deep.r);
    expect(shallow.g).toBeGreaterThan(deep.g);
    expect(shallow.b).toBeGreaterThan(deep.b);
    expect(foam.r).toBeGreaterThan(shallow.r);
    expect(foam.g).toBeGreaterThan(shallow.g);
    expect(foam.b).toBeGreaterThan(0.9);
  });

  it('gives sea water a subtle musical lift while high frequencies brighten foam', () => {
    const calmWater = createParticleColor('sea', seaFrame({ layer: 'water', tone: 0.45, crest: 0.08, energy: 0.38 }), calm, true);
    const loudWater = createParticleColor('sea', seaFrame({ layer: 'water', tone: 0.45, crest: 0.08, energy: 0.38 }), loud, false);
    const calmFoam = createParticleColor('sea', seaFrame({ layer: 'foam', tone: 0.72, crest: 0.74, energy: 0.62 }), calm, true);
    const loudFoam = createParticleColor('sea', seaFrame({ layer: 'foam', tone: 0.72, crest: 0.74, energy: 0.62 }), loud, false);

    expect(brightness(loudWater) - brightness(calmWater)).toBeGreaterThan(0.06);
    expect(colorDistance(calmWater, loudWater)).toBeLessThan(0.24);
    expect(brightness(loudFoam) - brightness(calmFoam)).toBeGreaterThan(0.24);
  });
});

function seaFrame(overrides: Partial<ParticleColorFrame>): ParticleColorFrame {
  return {
    layer: 'water',
    z: 0,
    energy: 0.4,
    tone: 0.4,
    crest: 0,
    ...overrides
  };
}

function brightness(color: { r: number; g: number; b: number }): number {
  return color.r + color.g + color.b;
}

function colorDistance(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }): number {
  return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
}
