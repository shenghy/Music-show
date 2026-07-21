export const STAGE_HOTSPOT = Object.freeze({
  worldX: 0,
  worldZ: -13,
  focusRadius: 0.46,
  highlightReferenceHeight: 40
});

export interface StageHotspotUv {
  u: number;
  v: number;
}

const clampUv = (value: number) => Math.min(1, Math.max(0, value));

export function samplePillarHeightHighlight(
  height: number,
  threshold = 0.75
): number {
  const safeHeight = Number.isFinite(height) ? height : 0;
  const safeThreshold = Number.isNaN(threshold)
    ? 0.75
    : Math.min(0.95, Math.max(0.4, threshold));
  const normalizedHeight = safeHeight / STAGE_HOTSPOT.highlightReferenceHeight;
  const upperThreshold = 1;
  const progress = Math.min(
    1,
    Math.max(0, (normalizedHeight - safeThreshold) / (upperThreshold - safeThreshold))
  );
  const smoothed = progress * progress * (3 - 2 * progress);

  return smoothed;
}

export function resolveStageHotspotUv(
  rotation: number,
  radius: number,
  target?: StageHotspotUv
): StageHotspotUv {
  const angle = Number.isFinite(rotation) ? rotation : 0;
  const safeRadius = Number.isFinite(radius) && radius > 0 ? radius : 1;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const localX = cos * STAGE_HOTSPOT.worldX - sin * STAGE_HOTSPOT.worldZ;
  const localZ = sin * STAGE_HOTSPOT.worldX + cos * STAGE_HOTSPOT.worldZ;
  const result = target ?? { u: 0, v: 0 };

  result.u = clampUv(0.5 + localX / (2 * safeRadius));
  result.v = clampUv(0.5 + localZ / (2 * safeRadius));
  return result;
}
