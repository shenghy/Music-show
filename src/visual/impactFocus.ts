export const IMPACT_FOCUS = {
  placementRadiusScale: 0.55,
  aspectU: 1.12,
  aspectV: 0.78,
  radialExponent: 1.55,
  activityEdge: 0.72,
  activityCenter: 1.98,
  maximumProbability: 0.9,
  densityScaleStart: 0.5,
  densityScaleEnd: 0.9,
  saturatedDensityScale: 0.889,
  heightEdge: 0.7,
  heightCenter: 2.2,
  randomHeightMin: 0.8,
  randomHeightMax: 1.2
} as const;

export type ImpactFocusUv = { u: number; v: number };

export type ImpactFocusFrame = ImpactFocusUv & { surfaceMask: number };

export type ImpactRadialResponse = {
  centerFalloff: number;
  activityFactor: number;
  heightFactor: number;
  randomFactor: number;
};

export type ImpactRadialProbability = { inside: number; outside: number };

export function sampleImpactPlacementUv(
  candidate: number,
  seed: number,
  hotspot: ImpactFocusUv,
  responseRadius: number
): ImpactFocusUv {
  const centerU = clamp01(finiteOr(hotspot.u, 0.5));
  const centerV = clamp01(finiteOr(hotspot.v, 0.5));
  const placementRadius = resolveImpactPlacementRadius(responseRadius);
  const angle = stableUnit(candidate, seed + 17) * Math.PI * 2;
  const radial = Math.sqrt(stableUnit(candidate, seed + 29)) * placementRadius;
  return {
    u: clamp01(centerU + Math.cos(angle) * radial * IMPACT_FOCUS.aspectU),
    v: clamp01(centerV + Math.sin(angle) * radial * IMPACT_FOCUS.aspectV)
  };
}

export function selectBoundedImpactFrameIndex(
  frames: readonly ImpactFocusFrame[],
  gridSize: number,
  activeCenters: ArrayLike<number>,
  seed: number,
  hotspot: ImpactFocusUv,
  responseRadius: number
): number {
  const size = Math.max(1, Math.floor(finiteOr(gridSize, 1)));
  const minimumDistance = Math.max(5, size * 0.12);
  let fallback = -1;
  let fallbackDistance = -1;
  for (let candidate = 0; candidate < 64; candidate += 1) {
    const uv = sampleImpactPlacementUv(candidate, seed, hotspot, responseRadius);
    const column = Math.min(size - 1, Math.floor(uv.u * size));
    const row = Math.min(size - 1, Math.floor(uv.v * size));
    const index = row * size + column;
    const frame = frames[index];
    if (!frame || frame.surfaceMask === 0) continue;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (let slot = 0; slot < activeCenters.length; slot += 1) {
      const other = Math.floor(finiteOr(activeCenters[slot], -1));
      if (other < 0) continue;
      const otherRow = Math.floor(other / size);
      const otherColumn = other % size;
      nearestDistance = Math.min(
        nearestDistance,
        Math.hypot(row - otherRow, column - otherColumn)
      );
    }
    if (nearestDistance >= minimumDistance) return index;
    if (nearestDistance > fallbackDistance) {
      fallback = index;
      fallbackDistance = nearestDistance;
    }
  }
  return fallback;
}

export function sampleImpactHotspotDistance(
  point: ImpactFocusUv,
  hotspot: ImpactFocusUv,
  responseRadius: number
): number {
  const centerU = clamp01(finiteOr(hotspot.u, 0.5));
  const centerV = clamp01(finiteOr(hotspot.v, 0.5));
  const placementRadius = Math.max(0.0001, resolveImpactPlacementRadius(responseRadius));
  return Math.hypot(
    (clamp01(finiteOr(point.u, centerU)) - centerU)
      / (placementRadius * IMPACT_FOCUS.aspectU),
    (clamp01(finiteOr(point.v, centerV)) - centerV)
      / (placementRadius * IMPACT_FOCUS.aspectV)
  );
}

export function sampleImpactRadialResponse(
  normalizedDistance: number,
  seed: number
): ImpactRadialResponse {
  const distance = clamp01(finiteOr(normalizedDistance, 0));
  const centerFalloff = Math.pow(1 - distance, IMPACT_FOCUS.radialExponent);
  const randomFactor = mix(
    IMPACT_FOCUS.randomHeightMin,
    IMPACT_FOCUS.randomHeightMax,
    stableUnit(seed, 101)
  );
  return {
    centerFalloff,
    activityFactor: mix(
      IMPACT_FOCUS.activityEdge,
      IMPACT_FOCUS.activityCenter,
      centerFalloff
    ),
    heightFactor: mix(
      IMPACT_FOCUS.heightEdge,
      IMPACT_FOCUS.heightCenter,
      centerFalloff
    ) * randomFactor,
    randomFactor
  };
}

export function sampleImpactRadialProbability(
  insideProbability: number,
  outsideProbability: number,
  normalizedDistance: number
): ImpactRadialProbability {
  const inside = clamp01(insideProbability);
  const outside = clamp01(outsideProbability);
  const activityFactor = sampleImpactRadialResponse(normalizedDistance, 0).activityFactor;
  const densityMix = smoothstep(
    IMPACT_FOCUS.densityScaleStart,
    IMPACT_FOCUS.densityScaleEnd,
    inside
  );
  const densityScale = mix(1, IMPACT_FOCUS.saturatedDensityScale, densityMix);
  return {
    inside: Math.min(IMPACT_FOCUS.maximumProbability, inside * activityFactor),
    outside: outside * densityScale
  };
}

export function resolveImpactPlacementRadius(responseRadius: number): number {
  const normalized = clamp01((finiteOr(responseRadius, 0.85) - 0.3) / 1.2);
  return mix(0.26, 0.42, normalized) * IMPACT_FOCUS.placementRadiusScale;
}

function stableUnit(index: number, salt: number): number {
  const wave = Math.sin(
    finiteOr(index, 0) * 12.9898 + finiteOr(salt, 0) * 78.233
  ) * 43758.5453;
  return wave - Math.floor(wave);
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, finiteOr(value, 0)));
}

function mix(start: number, end: number, amount: number): number {
  return start + (end - start) * amount;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const amount = clamp01((value - edge0) / Math.max(0.0001, edge1 - edge0));
  return amount * amount * (3 - 2 * amount);
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}
