export const TREBLE_HIGHLIGHT_IGNITION = Object.freeze({
  engageEnergy: 0.52,
  settingRange: [0.4, 0.95] as const,
  triggerHeightRange: [10, 20] as const,
  targetHeightRange: [1, 20] as const,
  restClearance: 1.01,
  topRegionStart: 0.8,
  bodyMixBase: 0.06,
  bodyMixGain: 0.28,
  topRadianceRange: [0.9, 1.2] as const
});

export type TrebleHighlightAppearanceInput = {
  height: number;
  threshold: number;
  latched: boolean;
  trebleEnergy: number;
  columnY: number;
};

export type TrebleHighlightAppearance = {
  bodyMix: number;
  topMix: number;
  topCoreRadiance: number;
};

export function mapTrebleHighlightTriggerHeight(setting: number): number {
  const settingProgress = normalizeRange(
    setting,
    TREBLE_HIGHLIGHT_IGNITION.settingRange[0],
    TREBLE_HIGHLIGHT_IGNITION.settingRange[1]
  );
  return mix(
    TREBLE_HIGHLIGHT_IGNITION.triggerHeightRange[0],
    TREBLE_HIGHLIGHT_IGNITION.triggerHeightRange[1],
    settingProgress
  );
}

export function sampleTrebleHighlightTargetHeight(envelope: number): number {
  return mix(
    TREBLE_HIGHLIGHT_IGNITION.targetHeightRange[0],
    TREBLE_HIGHLIGHT_IGNITION.targetHeightRange[1],
    clamp01(envelope)
  );
}

export function shouldLatchTrebleHighlight(
  height: number,
  threshold: number,
  eventEnergy: number,
  eventEnvelope: number
): boolean {
  return finiteOr(eventEnergy, 0) >= TREBLE_HIGHLIGHT_IGNITION.engageEnergy
    && clamp01(eventEnvelope) > 0
    && finiteOr(height, 0) >= mapTrebleHighlightTriggerHeight(threshold);
}

export function sampleTrebleHighlightAppearance(
  input: TrebleHighlightAppearanceInput,
  target: TrebleHighlightAppearance = { bodyMix: 0, topMix: 0, topCoreRadiance: 0 }
): TrebleHighlightAppearance {
  const height = Math.max(0, finiteOr(input.height, 0));
  if (!input.latched || height <= TREBLE_HIGHLIGHT_IGNITION.restClearance) {
    target.bodyMix = 0;
    target.topMix = 0;
    target.topCoreRadiance = 0;
    return target;
  }

  const triggerHeight = mapTrebleHighlightTriggerHeight(input.threshold);
  const heightFade = smoothstep(
    TREBLE_HIGHLIGHT_IGNITION.restClearance,
    triggerHeight,
    height
  );
  const vertical = clamp01(input.columnY);
  const bodyVertical = mix(0.55, 1, vertical);
  target.bodyMix = (
    TREBLE_HIGHLIGHT_IGNITION.bodyMixBase
      + TREBLE_HIGHLIGHT_IGNITION.bodyMixGain * heightFade
  ) * bodyVertical;
  const topRegion = smoothstep(TREBLE_HIGHLIGHT_IGNITION.topRegionStart, 1, vertical);
  target.topMix = topRegion * Math.pow(heightFade, 1.4);
  const trebleStrength = smoothstep(
    TREBLE_HIGHLIGHT_IGNITION.engageEnergy,
    1,
    input.trebleEnergy
  );
  target.topCoreRadiance = target.topMix * mix(
    TREBLE_HIGHLIGHT_IGNITION.topRadianceRange[0],
    TREBLE_HIGHLIGHT_IGNITION.topRadianceRange[1],
    trebleStrength
  );
  return target;
}

function normalizeRange(value: number, minimum: number, maximum: number): number {
  return clamp01((finiteOr(value, minimum) - minimum) / (maximum - minimum));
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
  const progress = clamp01((finiteOr(value, edge0) - edge0) / (edge1 - edge0));
  return progress * progress * (3 - 2 * progress);
}
