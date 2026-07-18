export const GRID_COLUMN_WIDTH_SCALE = 0.9;
export const GRID_BASE_HEIGHT = 1;
export const GRID_MAX_HEIGHT = 12;

export const GLASS_APPEARANCE = Object.freeze({
  opacity: 0.86,
  fresnelStrength: 0.72,
  topGlow: 0.58,
  iridescenceStrength: 0.68,
  flowSpeed: 0.22
});

export const VISUAL_RESPONSE = Object.freeze({
  impactEmissive: 1.3,
  impactBloom: 0.28,
  localStretch: 4.5,
  interiorBase: 0.22,
  interiorBass: 0.48,
  interiorVolume: 0.22
});

export function sampleInteriorTransmission(bass: number, volume: number): number {
  return clamp(
    VISUAL_RESPONSE.interiorBase
      + clamp(bass) * VISUAL_RESPONSE.interiorBass
      + clamp(volume) * VISUAL_RESPONSE.interiorVolume
  );
}

export function sampleGridGradientPhase(
  u: number,
  v: number,
  elapsed: number,
  tempoSpeed: number
): number {
  const safeU = clamp(u);
  const safeV = clamp(v);
  const time = Math.max(0, Number.isFinite(elapsed) ? elapsed : 0);
  const speed = clamp(tempoSpeed);
  const wave = Math.sin((safeU * 1.3 + safeV * 0.8) * Math.PI * 2 - time * (0.18 + speed * 0.82));
  return clamp(0.5 + wave * 0.5);
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
}
