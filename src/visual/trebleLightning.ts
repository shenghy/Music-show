export const TREBLE_LIGHTNING = Object.freeze({
  engageEnergy: 0.52,
  thirdFlashEnergy: 0.84,
  offsetRange: [0.01, 0.035] as const,
  primaryWindow: [0, 0.055] as const,
  secondaryWindow: [0.09, 0.145] as const,
  thirdWindow: [0.18, 0.235] as const,
  secondaryStrength: [0.6, 0.85] as const,
  thirdStrength: [0.32, 0.48] as const,
  whiteMixMax: 0.16,
  overlapScale: 0.65,
  radianceCap: 1.2,
  maximumAge: 0.27
});

export type TrebleLightningInput = {
  age: number;
  energy: number;
  seed: number;
  selected?: boolean;
};

export type TrebleLightningProfile = {
  offset: number;
  secondaryStrength: number;
  thirdStrength: number;
};

export type TrebleLightningSample = {
  intensity: number;
  primary: number;
  secondary: number;
  third: number;
  whiteMix: number;
};

export function getTrebleLightningProfile(seed: number): TrebleLightningProfile {
  const normalizedSeed = clamp01(seed);
  return {
    offset: mixRange(TREBLE_LIGHTNING.offsetRange, normalizedSeed),
    secondaryStrength: mixRange(TREBLE_LIGHTNING.secondaryStrength, normalizedSeed),
    thirdStrength: mixRange(TREBLE_LIGHTNING.thirdStrength, normalizedSeed)
  };
}

export function sampleTrebleLightning(
  input: TrebleLightningInput,
  target: TrebleLightningSample = createEmptySample()
): TrebleLightningSample {
  clearSample(target);
  const age = finiteOr(input.age, -1);
  const energy = clamp01(input.energy);
  if (
    input.selected === false
    || age < 0
    || age > TREBLE_LIGHTNING.maximumAge
    || energy < TREBLE_LIGHTNING.engageEnergy
  ) {
    return target;
  }

  const profile = getTrebleLightningProfile(input.seed);
  const localAge = age - profile.offset;
  target.primary = sampleRaisedSine(localAge, TREBLE_LIGHTNING.primaryWindow);
  target.secondary = sampleRaisedSine(localAge, TREBLE_LIGHTNING.secondaryWindow)
    * profile.secondaryStrength;
  target.third = energy >= TREBLE_LIGHTNING.thirdFlashEnergy
    ? sampleRaisedSine(localAge, TREBLE_LIGHTNING.thirdWindow) * profile.thirdStrength
    : 0;
  target.intensity = Math.max(target.primary, target.secondary, target.third);
  target.whiteMix = target.intensity * TREBLE_LIGHTNING.whiteMixMax;
  return target;
}

function sampleRaisedSine(
  age: number,
  window: readonly [number, number]
): number {
  if (age < window[0] || age > window[1]) return 0;
  const progress = (age - window[0]) / (window[1] - window[0]);
  return Math.sin(progress * Math.PI);
}

function createEmptySample(): TrebleLightningSample {
  return { intensity: 0, primary: 0, secondary: 0, third: 0, whiteMix: 0 };
}

function clearSample(target: TrebleLightningSample): void {
  target.intensity = 0;
  target.primary = 0;
  target.secondary = 0;
  target.third = 0;
  target.whiteMix = 0;
}

function mixRange(range: readonly [number, number], amount: number): number {
  return range[0] + (range[1] - range[0]) * clamp01(amount);
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, finiteOr(value, 0)));
}
