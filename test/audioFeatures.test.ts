import { describe, expect, it } from 'vitest';
import { analyzeFrequencyBins } from '../src/audio/analyzeFrequencyBins';

describe('analyzeFrequencyBins', () => {
  it('returns silence for empty frequency bins', () => {
    const result = analyzeFrequencyBins(new Uint8Array([]), 0);
    expect(result.volume).toBe(0);
    expect(result.bassEnergy).toBe(0);
    expect(result.beatPulse).toBe(0);
  });

  it('normalizes bass, mid, treble, and beat pulse', () => {
    const bins = new Uint8Array([255, 255, 30, 30, 80, 80, 200, 200]);
    const result = analyzeFrequencyBins(bins, 0.2);
    expect(result.bassEnergy).toBeGreaterThan(result.midEnergy);
    expect(result.trebleEnergy).toBeGreaterThan(result.midEnergy);
    expect(result.beatPulse).toBeGreaterThan(0);
    expect(result.frequencyBins.every((value) => value >= 0 && value <= 1)).toBe(true);
  });
});
