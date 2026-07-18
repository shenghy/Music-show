export const IMPACT_TINT_RESPONSE = Object.freeze({
  edgeStart: 0.02,
  fullAt: 0.28,
  surfaceMix: 0.86,
  innerMix: 0.78
});

export type ImpactTintLayer = 'surface' | 'inner';

export function selectImpactTintColor(
  primaryColor: number,
  primaryInfluence: number,
  secondaryColor: number,
  secondaryInfluence: number
): number {
  const primary = clamp01(primaryInfluence);
  const secondary = clamp01(secondaryInfluence);
  if (primary <= 0 && secondary <= 0) {
    return 0;
  }
  return normalizeHexColor(secondary > primary ? secondaryColor : primaryColor);
}

export function sampleImpactTintMix(
  glow: number,
  layer: ImpactTintLayer = 'surface'
): number {
  const value = clamp01(glow);
  const range = IMPACT_TINT_RESPONSE.fullAt - IMPACT_TINT_RESPONSE.edgeStart;
  const progress = clamp01((value - IMPACT_TINT_RESPONSE.edgeStart) / range);
  const smooth = progress * progress * (3 - 2 * progress);
  const maximum = layer === 'inner'
    ? IMPACT_TINT_RESPONSE.innerMix
    : IMPACT_TINT_RESPONSE.surfaceMix;
  return smooth * maximum;
}

function normalizeHexColor(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value)) & 0xffffff;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
}
