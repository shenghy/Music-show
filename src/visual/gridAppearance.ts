export const GRID_COLUMN_WIDTH_SCALE = 0.9;
export const GRID_BASE_HEIGHT = 1;
export const GRID_MAX_HEIGHT = 12;

export const GLASS_APPEARANCE = Object.freeze({
  opacity: 0.4,
  fresnelStrength: 0.72,
  topGlow: 0.58,
  iridescenceStrength: 0.68,
  flowSpeed: 0.22
});

export const GLASS_LAYERS = Object.freeze({
  faceOpacity: 0.4,
  edgeOpacity: 0.65,
  innerGlowMax: 0.72
});

export const PULSE_LIGHT_RESPONSE = Object.freeze({
  center: 1,
  neighbor: 0.3,
  outer: 0.1,
  topGlowMax: 0.98,
  bloomContribution: 0.18
});

export const IMPACT_EMISSIVE_COLOR_SOURCE = Object.freeze({
  source: 'impactTint' as const,
  usesThemeHighlight: false,
  extraGpuAttributes: 3
});

export type PulseLightSample = {
  center: number;
  neighbor: number;
  outer: number;
};

export const VISUAL_RESPONSE = Object.freeze({
  impactEmissive: 1.3,
  impactBloom: 0.28,
  localStretch: 4.5,
  pulseEmissive: 0.92,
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

export function samplePulseLight(value: number): PulseLightSample {
  const center = clamp(value);
  return {
    center,
    neighbor: center * PULSE_LIGHT_RESPONSE.neighbor,
    outer: center * PULSE_LIGHT_RESPONSE.outer
  };
}

export function writePulseGradientAttributes(
  start: number,
  end: number,
  startTarget: Float32Array,
  endTarget: Float32Array
): void {
  const startR = srgbByteToLinear((start >>> 16) & 0xff);
  const startG = srgbByteToLinear((start >>> 8) & 0xff);
  const startB = srgbByteToLinear(start & 0xff);
  const endR = srgbByteToLinear((end >>> 16) & 0xff);
  const endG = srgbByteToLinear((end >>> 8) & 0xff);
  const endB = srgbByteToLinear(end & 0xff);
  const length = Math.min(startTarget.length, endTarget.length) - 2;
  for (let offset = 0; offset < length; offset += 3) {
    startTarget[offset] = startR;
    startTarget[offset + 1] = startG;
    startTarget[offset + 2] = startB;
    endTarget[offset] = endR;
    endTarget[offset + 1] = endG;
    endTarget[offset + 2] = endB;
  }
}

function srgbByteToLinear(value: number): number {
  const channel = value / 255;
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

export function sampleGlassOpacity(fresnel: number): number {
  return GLASS_LAYERS.faceOpacity
    + clamp(fresnel) * (GLASS_LAYERS.edgeOpacity - GLASS_LAYERS.faceOpacity);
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
