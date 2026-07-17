export type TerrainSampleInput = {
  x: number;
  z: number;
  elapsed: number;
  bass: number;
  mid: number;
  treble: number;
  spectrum: readonly number[];
  sensitivity?: number;
  responseRadius?: number;
  motionSpeed?: number;
  ripplesEnabled?: boolean;
};

export type TerrainSample = {
  height: number;
  bassLift: number;
  midLift: number;
  sparkle: number;
};

export function sampleFrequencyRange(
  bins: readonly number[],
  normalizedStart: number,
  normalizedEnd: number
): number {
  if (bins.length === 0) {
    return 0;
  }
  const start = Math.max(0, Math.min(bins.length - 1, Math.floor(bins.length * normalizedStart)));
  const end = Math.max(start + 1, Math.min(bins.length, Math.ceil(bins.length * normalizedEnd)));
  let total = 0;
  for (let index = start; index < end; index += 1) {
    total += clamp(bins[index] ?? 0, 0, 1);
  }
  return total / (end - start);
}

export function mapTerrainSample(input: TerrainSampleInput): TerrainSample {
  const sensitivity = input.sensitivity ?? 1;
  const radiusControl = input.responseRadius ?? 0.85;
  const speed = input.motionSpeed ?? 1;
  const distance = Math.min(Math.SQRT2, Math.hypot(input.x, input.z));
  const bassEnvelope = Math.exp(-distance * distance * (2.2 + radiusControl * 2.4));
  const bassLift = input.bass * bassEnvelope * 1.12;

  const angle = (Math.atan2(input.z, input.x) + Math.PI) / (Math.PI * 2);
  const bandCenter = 0.18 + angle * 0.5;
  const directionalEnergy = sampleFrequencyRange(input.spectrum, bandCenter - 0.035, bandCenter + 0.035);
  const directionalWave = 0.55 + 0.45 * Math.sin(
    input.x * 7.4 - input.z * 4.6 + input.elapsed * speed * 1.75 + angle * Math.PI * 3
  );
  const midLift = input.mid * (0.12 + directionalEnergy * 1.2)
    * (0.3 + directionalWave * 0.7) * (0.35 + distance * 0.38);

  const ripple = input.ripplesEnabled === false
    ? 0
    : input.bass * Math.max(0, 1 - distance * 0.62)
      * (0.05 + 0.13 * (0.5 + 0.5 * Math.sin(distance * 20 - input.elapsed * speed * 5.2)));
  const breathing = 0.055 + Math.sin(input.elapsed * 0.72 * speed + input.x * 1.7 + input.z * 1.1) * 0.018;
  const sparkle = clamp(input.treble * (0.35 + directionalEnergy * 0.65), 0, 1);

  return {
    height: Math.max(0.02, breathing + (bassLift + midLift + ripple) * sensitivity),
    bassLift,
    midLift,
    sparkle
  };
}

export function dampTerrainValue(
  current: number,
  target: number,
  deltaSeconds: number,
  attackRate = 16,
  decayRate = 5
): number {
  const rate = target > current ? attackRate : decayRate;
  const factor = 1 - Math.exp(-Math.max(0, deltaSeconds) * rate);
  return current + (target - current) * factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
