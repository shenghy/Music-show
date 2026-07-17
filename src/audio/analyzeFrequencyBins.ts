import type { AudioFeatures } from '../types';

export function analyzeFrequencyBins(bins: Uint8Array<ArrayBufferLike>, previousVolume: number): AudioFeatures {
  if (bins.length === 0) {
    return {
      bassEnergy: 0,
      midEnergy: 0,
      trebleEnergy: 0,
      volume: 0,
      beatPulse: 0,
      frequencyBins: []
    };
  }

  const normalized = Array.from(bins, (value) => value / 255);
  const bassEnd = Math.max(1, Math.floor(normalized.length * 0.18));
  const midEnd = Math.max(bassEnd + 1, Math.floor(normalized.length * 0.58));

  const bassEnergy = average(normalized, 0, bassEnd);
  const midEnergy = average(normalized, bassEnd, midEnd);
  const trebleEnergy = average(normalized, midEnd, normalized.length);
  const volume = average(normalized, 0, normalized.length);
  const beatPulse = clamp((volume - previousVolume) * 4 + bassEnergy * 0.35, 0, 1);

  return {
    bassEnergy,
    midEnergy,
    trebleEnergy,
    volume,
    beatPulse,
    frequencyBins: normalized
  };
}

function average(values: number[], start: number, end: number): number {
  if (end <= start) {
    return 0;
  }

  let total = 0;
  for (let index = start; index < end; index += 1) {
    total += values[index] ?? 0;
  }

  return total / (end - start);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
