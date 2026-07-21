export const IMPACT_OCEAN_WAVE = Object.freeze({
  leadingGain: 0.2,
  crestGain: 1.8,
  reboundGain: 0.35,
  heightVariation: [0.7, 1] as const,
  leadingStartBands: 0.8,
  leadingEndBands: 4.8,
  reboundCenterBands: 3.6,
  reboundInnerBands: 0.8,
  reboundOuterBands: 2.2,
  heightLeadingGain: 2.8,
  heightCrestGain: 14,
  heightReboundGain: 4.9,
  heightHoldStartBands: 1,
  heightHoldEndBands: 6,
  motionFloor: 0.72
});

export type ImpactOceanWaveInput = {
  signedDistance: number;
  band: number;
  strength: number;
  gapMask: number;
  heightNoise: number;
};

export type ImpactOceanWaveSample = {
  leadingSwell: number;
  mainCrest: number;
  rebound: number;
  heightVariation: number;
  lift: number;
  heightLift: number;
  motion: number;
};

export function sampleImpactOceanWave(
  input: ImpactOceanWaveInput,
  target: ImpactOceanWaveSample = createEmptySample()
): ImpactOceanWaveSample {
  const signedDistance = finiteOr(input.signedDistance, 0);
  const band = Math.max(0.0001, finiteOr(input.band, 0.0001));
  const strength = clamp01(input.strength);
  const gapMask = clamp01(input.gapMask);
  const heightNoise = clamp01(input.heightNoise);
  const phaseStrength = strength * gapMask;

  const aheadDistance = Math.max(0, signedDistance);
  const behindDistance = Math.max(0, -signedDistance);
  const leadingInfluence = signedDistance > 0
    ? 1 - smoothstep(
      band * IMPACT_OCEAN_WAVE.leadingStartBands,
      band * IMPACT_OCEAN_WAVE.leadingEndBands,
      aheadDistance
    )
    : 0;
  const crestInfluence = 1 - smoothstep(band, band * 2.1, Math.abs(signedDistance));
  const reboundOffset = Math.abs(
    behindDistance - band * IMPACT_OCEAN_WAVE.reboundCenterBands
  );
  const reboundInfluence = signedDistance < 0
    ? 1 - smoothstep(
      band * IMPACT_OCEAN_WAVE.reboundInnerBands,
      band * IMPACT_OCEAN_WAVE.reboundOuterBands,
      reboundOffset
    )
    : 0;

  target.leadingSwell = leadingInfluence * phaseStrength * IMPACT_OCEAN_WAVE.leadingGain;
  target.mainCrest = crestInfluence * phaseStrength * IMPACT_OCEAN_WAVE.crestGain;
  target.rebound = reboundInfluence * phaseStrength * IMPACT_OCEAN_WAVE.reboundGain;
  target.heightVariation = mix(
    IMPACT_OCEAN_WAVE.heightVariation[0],
    IMPACT_OCEAN_WAVE.heightVariation[1],
    heightNoise
  );
  target.lift = Math.max(
    target.leadingSwell,
    target.mainCrest,
    target.rebound
  ) * target.heightVariation;
  const heightHoldInfluence = signedDistance < 0
    ? 1 - smoothstep(
      band * IMPACT_OCEAN_WAVE.heightHoldStartBands,
      band * IMPACT_OCEAN_WAVE.heightHoldEndBands,
      behindDistance
    )
    : crestInfluence;
  target.heightLift = Math.max(
    leadingInfluence * phaseStrength * IMPACT_OCEAN_WAVE.heightLeadingGain,
    heightHoldInfluence * phaseStrength * IMPACT_OCEAN_WAVE.heightCrestGain,
    reboundInfluence * phaseStrength * IMPACT_OCEAN_WAVE.heightReboundGain
  ) * target.heightVariation;
  target.motion = Math.max(
    leadingInfluence * phaseStrength,
    crestInfluence * phaseStrength,
    reboundInfluence * phaseStrength,
    heightHoldInfluence * phaseStrength
  ) * IMPACT_OCEAN_WAVE.motionFloor;
  return target;
}

function createEmptySample(): ImpactOceanWaveSample {
  return {
    leadingSwell: 0,
    mainCrest: 0,
    rebound: 0,
    heightVariation: IMPACT_OCEAN_WAVE.heightVariation[0],
    lift: 0,
    heightLift: 0,
    motion: 0
  };
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, finiteOr(value, 0)));
}

function mix(start: number, end: number, amount: number): number {
  return start + (end - start) * clamp01(amount);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) return value < edge0 ? 0 : 1;
  const amount = clamp01((finiteOr(value, edge0) - edge0) / (edge1 - edge0));
  return amount * amount * (3 - 2 * amount);
}
