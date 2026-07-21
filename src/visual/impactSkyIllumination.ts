export const IMPACT_SKY_LIGHT = Object.freeze({
  capacity: 3,
  duration: 2.3,
  plumeEnd: 1.9,
  attackEnd: 0.08,
  holdEnd: 0.16,
  startRadius: 0.12,
  endRadius: 0.34,
  maximumStrength: 0.32,
  starBrightnessGain: 0.28,
  starSizeGain: 0.18
});

export function sampleImpactSkyEnvelope(age: number): number {
  const safeAge = finiteOr(age, 0);
  if (safeAge <= 0 || safeAge >= IMPACT_SKY_LIGHT.duration) return 0;
  if (safeAge < IMPACT_SKY_LIGHT.attackEnd) {
    return smoothstep01(safeAge / IMPACT_SKY_LIGHT.attackEnd) * 0.82;
  }
  if (safeAge <= IMPACT_SKY_LIGHT.holdEnd) return 0.82;
  if (safeAge <= IMPACT_SKY_LIGHT.plumeEnd) {
    const rise = clamp01(
      (safeAge - IMPACT_SKY_LIGHT.holdEnd)
        / (IMPACT_SKY_LIGHT.plumeEnd - IMPACT_SKY_LIGHT.holdEnd)
    );
    return mix(0.82, 1, smoothstep01(rise));
  }
  const release = clamp01(
    (safeAge - IMPACT_SKY_LIGHT.plumeEnd)
      / (IMPACT_SKY_LIGHT.duration - IMPACT_SKY_LIGHT.plumeEnd)
  );
  return 1 - smoothstep01(release);
}

export function sampleImpactSkyRadius(age: number): number {
  const progress = clamp01(finiteOr(age, 0) / IMPACT_SKY_LIGHT.plumeEnd);
  const eased = smoothstep01(progress);
  return mix(IMPACT_SKY_LIGHT.startRadius, IMPACT_SKY_LIGHT.endRadius, eased);
}

export function sampleImpactSkyVerticalTravel(age: number): number {
  const progress = clamp01(finiteOr(age, 0) / IMPACT_SKY_LIGHT.plumeEnd);
  return smoothstep01(progress) * 0.62;
}

export function sampleImpactSkySpatialFalloff(normalizedDistance: number): number {
  const distance = Math.max(0, finiteOr(normalizedDistance, 0));
  return 1 - smoothstep01(distance);
}

export function combineImpactSkyStrength(strengths: readonly number[]): number {
  let remaining = 1;
  for (const strength of strengths) {
    remaining *= 1 - clamp01(finiteOr(strength, 0));
  }
  return clamp01(1 - remaining);
}

function smoothstep01(value: number): number {
  const clamped = clamp01(value);
  return clamped * clamped * (3 - 2 * clamped);
}

function mix(start: number, end: number, amount: number): number {
  return start + (end - start) * clamp01(amount);
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
