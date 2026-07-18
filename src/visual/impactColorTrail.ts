const DISPLACEMENT_START = 0.02;
const FULL_DISPLACEMENT = 0.45;
const MAX_DISPLACEMENT_STRENGTH = 0.86;
const RELEASE_RATE = 8;
const CLEAR_EPSILON = 0.004;

const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const progress = clamp01((value - edge0) / (edge1 - edge0));
  return progress * progress * (3 - 2 * progress);
};

export const sampleImpactDisplacementStrength = (displacement: number) => {
  const safeDisplacement = Number.isFinite(displacement) ? Math.max(0, displacement) : 0;
  return smoothstep(DISPLACEMENT_START, FULL_DISPLACEMENT, safeDisplacement)
    * MAX_DISPLACEMENT_STRENGTH;
};

export const advanceImpactTrailStrength = (
  previousStrength: number,
  waveGlow: number,
  displacement: number,
  delta: number
) => {
  const previous = clamp01(previousStrength);
  const currentWave = clamp01(waveGlow);
  const displacementStrength = sampleImpactDisplacementStrength(displacement);
  const target = Math.max(currentWave, displacementStrength);

  if (target >= previous) return target;

  const safeDelta = Number.isFinite(delta) ? Math.max(0, delta) : 0;
  const release = 1 - Math.exp(-safeDelta * RELEASE_RATE);
  const next = clamp01(previous + (target - previous) * release);

  return target === 0 && next <= CLEAR_EPSILON ? 0 : next;
};
