import type { GridDensity } from '../types';
import { GRID_BASE_HEIGHT, GRID_MAX_HEIGHT, VISUAL_RESPONSE } from './gridAppearance';
import {
  sampleImpactExplosionField,
  type ImpactExplosionInput,
  type ImpactExplosionSample
} from './impactExplosion';
import { resolveStageHotspotUv } from './stageHotspot';
import { IMPACT_OCEAN_WAVE } from './impactOceanWave';

export const GPU_TERRAIN_IMPACT_WAVES = 4;
export const GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE = 2;
const GPU_TERRAIN_IMPACT_FLOATS_PER_WAVE = GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE * 4;

export type GpuImpactWaveInput = {
  centerU: number;
  centerV: number;
  progress: number;
  strength: number;
  radiusScale: number;
  bandScale: number;
  heightSeed: number;
  heat?: number;
  highlight?: boolean;
};

export type GpuColumnHeightInput = {
  elapsed: number;
  bass: number;
  mid: number;
  treble: number;
  beat: number;
  sensitivity: number;
  heightScale: number;
  motionSpeed: number;
  responseRadius: number;
  drumheadWeight: number;
  motionWeight: number;
  motionPhase: number;
  motionBandMix: number;
  gridU: number;
  gridV: number;
  hotspotU?: number;
  hotspotV?: number;
  impactLift?: number;
  impactActive?: boolean;
  impactFocus?: number;
  impactTransition?: number;
  impactArea?: number;
  impactOceanMotion?: number;
  impactOceanHeight?: number;
};

export type GpuImpactLiftInput = {
  data: Float32Array;
  waveCount: number;
  gridU: number;
  gridV: number;
  mid: number;
  treble: number;
  elapsed: number;
  motionSpeed: number;
};

export type GpuImpactSurfaceSample = {
  lift: number;
  focus: number;
  transition: number;
  area: number;
  highlightTrigger: number;
  oceanHeight: number;
  oceanMotion: number;
};

export const GPU_MUSIC_ACTIVITY = {
  normalProbability: 0.3,
  centerProbability: 0.58,
  edgeProbability: 0.06,
  inactiveMotion: 0.08,
  impactInsideShare: 0.8,
  impactInsideHeight: 1.38,
  impactOutsideHeight: 0.68
} as const;

export const GPU_HEIGHT_MEMORY = {
  normalAttackRange: [0.055, 0.09],
  impactAttackRange: [0.11, 0.17],
  releaseTimeRange: [0.22, 0.38],
  releaseTempoRange: [0.8, 1.15],
  maximumDelta: 0.1,
  idleDriveMargin: 0.35,
  driveNormalization: 20,
  driveEnvelopeAttackTime: 0.12,
  driveEnvelopeReleaseTime: 0.08,
  onsetThreshold: 0.035,
  onsetFullStrength: 0.28,
  normalImpulseGain: 1,
  impactImpulseGain: 0.62,
  impactMaximumHeight: 34,
  impactRiseSpeedRange: [48, 70],
  impactTempoIntervalRange: [0.25, 1.2],
  retriggerHeightMargin: 0.75,
  retriggerMultiplier: 1.8,
  minimumHeadroomFactor: 0.35,
  heightReleaseGain: 0.06,
  maximumHeight: 40,
  peakReleaseTarget: 24,
  peakReleaseExit: 24.5,
  peakReleaseTime: 0.13,
  peakReleaseHeightGain: 0.02
} as const;

export const GPU_HEIGHT_ENCODING = {
  scale: 20,
  maxPacked: 16777214
} as const;

export const GPU_IMPACT_HIGHLIGHT = {
  eventProbability: 0.7,
  triggerThreshold: 0.15,
  restClearance: 0.01,
  envelopeLevels: 63
} as const;

export type GpuImpactActivityProbabilities = {
  inside: number;
  outside: number;
  insideHeight: number;
  outsideHeight: number;
};

export type GpuColumnHeightState = {
  height: number;
  peakRelease: boolean;
  driveEnvelope: number;
  impactHighlight?: boolean;
};

export const GPU_TERRAIN_APPEARANCE = {
  frameCellCoverage: 0.9,
  columnCoverage: 0.81,
  idleHeight: 1
} as const;

const DENSITY_RANK: Record<GridDensity, number> = {
  low: 0,
  medium: 1,
  high: 2
};

const DENSITIES: readonly GridDensity[] = ['low', 'medium', 'high'];
const DEFAULT_STAGE_HOTSPOT_UV = resolveStageHotspotUv(0, 126);

export function resolveViewportGridDensity(
  requested: GridDensity,
  viewportWidth: number
): GridDensity {
  const width = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1;
  const viewportCap: GridDensity = width < 760
    ? 'low'
    : width < 1100
      ? 'medium'
      : 'high';
  return DENSITIES[Math.min(DENSITY_RANK[requested], DENSITY_RANK[viewportCap])];
}

export function capGridDensity(requested: GridDensity, cap: GridDensity): GridDensity {
  return DENSITIES[Math.min(DENSITY_RANK[requested], DENSITY_RANK[cap])];
}

export function getGpuTerrainRenderConfig() {
  return {
    instanceMatrixUsage: 'static',
    staticInstanceAttributes: ['gridUv', 'surfaceMask', 'motionSeed', 'drumheadWeight'],
    perFrameColumnLoops: 0,
    perFrameMatrixBytes: 0,
    perFrameColorBytes: 0,
    impactWaveCapacity: GPU_TERRAIN_IMPACT_WAVES,
    impactColorTransport: 'captured-uniform-array',
    gradientCoordinateSource: 'instance-local-position',
    overlayHeightSampling: 'shared-cpu-gpu-formula',
    impactRandomField: 'stable-harmonic',
    impactWaveWritePass: 'complete-before-overlay-sampling',
    impactTextureSize: [GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE, GPU_TERRAIN_IMPACT_WAVES],
    audioUniforms: [
      'terrainTime',
      'audioBass',
      'audioMid',
      'audioTreble',
      'audioBeat',
      'terrainResponseRadius',
      'terrainSensitivity',
      'terrainHeightScale',
      'terrainMotionSpeed'
    ]
  } as const;
}

export function createGpuImpactTextureData(): Float32Array {
  return new Float32Array(GPU_TERRAIN_IMPACT_WAVES * GPU_TERRAIN_IMPACT_FLOATS_PER_WAVE);
}

export function clearGpuImpactTextureData(data: Float32Array): void {
  data.fill(0);
}

export function writeGpuImpactWave(
  data: Float32Array,
  waveIndex: number,
  wave: GpuImpactWaveInput
): void {
  if (!Number.isInteger(waveIndex) || waveIndex < 0 || waveIndex >= GPU_TERRAIN_IMPACT_WAVES) {
    return;
  }
  const offset = waveIndex * GPU_TERRAIN_IMPACT_FLOATS_PER_WAVE;
  data[offset] = finiteOr(wave.centerU, 0.5);
  data[offset + 1] = finiteOr(wave.centerV, 0.5);
  data[offset + 2] = clamp01(wave.progress);
  data[offset + 3] = clamp01(wave.strength);
  data[offset + 4] = Math.max(0, finiteOr(wave.radiusScale, 0));
  data[offset + 5] = Math.max(0.01, finiteOr(wave.bandScale, 1));
  data[offset + 6] = finiteOr(wave.heightSeed, 0);
  data[offset + 7] = 1
    + clamp01(wave.heat ?? 0)
    + (wave.highlight ? 2 : 0);
}

export function readPackedImpactHeat(packedActiveHeat: number): number {
  const payload = Math.max(0, finiteOr(packedActiveHeat, 0) - 1);
  return clamp01(payload % 2);
}

export function readPackedImpactHighlight(packedActiveHeat: number): boolean {
  return finiteOr(packedActiveHeat, 0) >= 3;
}

export function accumulateImpactSurfaceGlow(current: number, candidate: number): number {
  return Math.max(clamp01(current), clamp01(candidate));
}

export function getNewestFirstImpactSlot(
  nextSlot: number,
  slotCount: number,
  offset: number
): number {
  const count = Math.max(1, Math.floor(finiteOr(slotCount, 1)));
  const cursor = Math.floor(finiteOr(nextSlot, 0));
  const age = Math.max(0, Math.floor(finiteOr(offset, 0)));
  return ((cursor - 1 - age) % count + count) % count;
}

export function mapGpuColumnVertexY(positionY: number, columnHeight: number): number {
  const normalizedY = normalizeGpuColumnY(positionY);
  return normalizedY * Math.max(0, finiteOr(columnHeight, 0));
}

export function normalizeGpuColumnY(positionY: number): number {
  return clamp01(finiteOr(positionY, 0));
}

export function sampleGpuStaticColorAmount(u: number, v: number, bandMix: number): number {
  const safeU = clamp01(u);
  const safeV = clamp01(v);
  const safeBandMix = clamp01(bandMix);
  const primary = 0.5 + 0.5 * Math.sin(
    safeU * Math.PI * 4.2 + safeV * Math.PI * 2.6 + safeBandMix * 3.1
  );
  const crossing = 0.5 + 0.5 * Math.cos(
    safeU * Math.PI * 1.8 - safeV * Math.PI * 3.4 + safeBandMix * 1.7
  );
  return clamp(0.12 + primary * 0.34 + crossing * 0.16 + safeBandMix * 0.08, 0.1, 0.78);
}

export function sampleGpuImpactLift(input: GpuImpactLiftInput): number {
  return sampleGpuImpactSurface(input).lift;
}

export function sampleGpuImpactSurface(
  input: GpuImpactLiftInput,
  target: GpuImpactSurfaceSample = {
    lift: 0,
    focus: 0,
    transition: 0,
    area: 0,
    highlightTrigger: 0,
    oceanHeight: 0,
    oceanMotion: 0
  }
): GpuImpactSurfaceSample {
  const waveCount = Math.min(
    GPU_TERRAIN_IMPACT_WAVES,
    Math.max(0, Math.floor(finiteOr(input.waveCount, 0)))
  );
  const gridU = clamp01(input.gridU);
  const gridV = clamp01(input.gridV);
  let impactLift = 0;
  let impactFocus = 0;
  let impactTransition = 0;
  let impactArea = 0;
  let impactHighlightTrigger = 0;
  let impactOceanHeight = 0;
  let impactOceanMotion = 0;
  let primaryWaveAssigned = false;
  const explosionInput: ImpactExplosionInput = {
    centerU: 0.5,
    centerV: 0.5,
    gridU,
    gridV,
    progress: 0,
    strength: 0,
    heatStrength: 0,
    radiusScale: 0,
    bandScale: 1,
    seed: 0,
    mid: input.mid,
    treble: input.treble,
    elapsed: input.elapsed,
    motionSpeed: input.motionSpeed
  };
  const explosionSample: ImpactExplosionSample = {
    lift: 0,
    crest: 0,
    wake: 0,
    glow: 0,
    heat: 0,
    gapMask: 0,
    heightFactor: 0,
    brightnessFactor: 0,
    interiorFocus: 0,
    splash: 0,
    release: 0,
    interiorArea: 0,
    leadingSwell: 0,
    mainCrest: 0,
    rebound: 0,
    oceanHeight: 0,
    oceanMotion: 0
  };
  for (let waveIndex = 0; waveIndex < waveCount; waveIndex += 1) {
    const offset = waveIndex * GPU_TERRAIN_IMPACT_FLOATS_PER_WAVE;
    if (input.data[offset + 7] < 0.5) continue;
    explosionInput.centerU = input.data[offset];
    explosionInput.centerV = input.data[offset + 1];
    explosionInput.progress = input.data[offset + 2];
    explosionInput.strength = input.data[offset + 3];
    explosionInput.radiusScale = input.data[offset + 4];
    explosionInput.bandScale = input.data[offset + 5];
    explosionInput.seed = input.data[offset + 6];
    explosionInput.heatStrength = readPackedImpactHeat(input.data[offset + 7]);
    sampleImpactExplosionField(explosionInput, explosionSample);
    impactLift = Math.max(impactLift, explosionSample.lift);
    impactOceanHeight = Math.max(impactOceanHeight, explosionSample.oceanHeight);
    impactOceanMotion = Math.max(impactOceanMotion, explosionSample.oceanMotion);
    if (readPackedImpactHighlight(input.data[offset + 7])) {
      impactHighlightTrigger = Math.max(
        impactHighlightTrigger,
        Math.max(
          explosionSample.crest,
          explosionSample.interiorFocus * Math.min(1, explosionSample.lift) * 0.45
        )
      );
    }
    if (!primaryWaveAssigned) {
      impactFocus = explosionSample.interiorFocus;
      impactTransition = smoothstep(0, 0.28, explosionInput.progress);
      impactArea = explosionSample.interiorArea;
      primaryWaveAssigned = true;
    }
  }
  target.lift = Math.max(0, impactLift);
  target.focus = clamp01(impactFocus);
  target.transition = clamp01(impactTransition);
  target.area = clamp(impactArea, 0, 0.92);
  target.highlightTrigger = clamp01(impactHighlightTrigger);
  target.oceanHeight = Math.max(0, impactOceanHeight);
  target.oceanMotion = clamp(impactOceanMotion, 0, IMPACT_OCEAN_WAVE.motionFloor);
  return target;
}

export function sampleGpuImpactHighlightEvent(seed: number): boolean {
  const wave = Math.sin(finiteOr(seed, 0) * 12.9898 + 703 * 78.233) * 43758.5453;
  const unit = wave - Math.floor(wave);
  return unit >= 1 - GPU_IMPACT_HIGHLIGHT.eventProbability;
}

export function sampleGpuActivitySelection(seed: number, probability: number): boolean {
  return clamp01(seed) >= 1 - clamp01(probability);
}

export function sampleGpuCenterActivityProbability(
  u: number,
  v: number,
  hotspotU = DEFAULT_STAGE_HOTSPOT_UV.u,
  hotspotV = DEFAULT_STAGE_HOTSPOT_UV.v
): number {
  const centerU = clamp01(finiteOr(hotspotU, DEFAULT_STAGE_HOTSPOT_UV.u));
  const centerV = clamp01(finiteOr(hotspotV, DEFAULT_STAGE_HOTSPOT_UV.v));
  const radialDistance = Math.min(1, Math.hypot(
    (clamp01(u) - centerU) * 2,
    (clamp01(v) - centerV) * 2
  ));
  const edgeMix = smoothstep(0.04, 1, radialDistance);
  return mix(
    GPU_MUSIC_ACTIVITY.centerProbability,
    GPU_MUSIC_ACTIVITY.edgeProbability,
    edgeMix
  );
}

export function advanceGpuColumnHeight(
  currentHeight: number,
  targetHeight: number,
  delta: number,
  beatInterval: number,
  seed: number,
  impactActive: boolean
): number {
  return advanceGpuColumnHeightState(
    { height: currentHeight, peakRelease: false, driveEnvelope: 0, impactHighlight: false },
    targetHeight,
    delta,
    beatInterval,
    seed,
    impactActive
  ).height;
}

export function advanceGpuColumnHeightState(
  state: GpuColumnHeightState,
  targetHeight: number,
  delta: number,
  beatInterval: number,
  seed: number,
  impactActive: boolean,
  impactHighlightTrigger = 0
): GpuColumnHeightState {
  const current = clamp(
    finiteOr(state.height, GRID_BASE_HEIGHT),
    0,
    GPU_HEIGHT_MEMORY.maximumHeight
  );
  const target = Math.max(0, finiteOr(targetHeight, GRID_BASE_HEIGHT));
  const frameDelta = clamp(finiteOr(delta, 0), 0, GPU_HEIGHT_MEMORY.maximumDelta);
  const peakRelease = Boolean(state.peakRelease);
  const triggerHighlight = finiteOr(impactHighlightTrigger, 0)
    > GPU_IMPACT_HIGHLIGHT.triggerThreshold;
  let impactHighlight = Boolean(state.impactHighlight) || triggerHighlight;
  const previousDriveEnvelope = clamp01(finiteOr(state.driveEnvelope, 0));
  if (frameDelta <= 0) {
    return { height: current, peakRelease, driveEnvelope: previousDriveEnvelope, impactHighlight };
  }
  const activeDrive = Math.max(
    0,
    target - GRID_BASE_HEIGHT - GPU_HEIGHT_MEMORY.idleDriveMargin
  );
  const normalizedDrive = clamp01(activeDrive / GPU_HEIGHT_MEMORY.driveNormalization);
  const envelopeTime = normalizedDrive > previousDriveEnvelope
    ? GPU_HEIGHT_MEMORY.driveEnvelopeAttackTime
    : GPU_HEIGHT_MEMORY.driveEnvelopeReleaseTime;
  const envelopeBlend = 1 - Math.exp(-frameDelta / envelopeTime);
  const driveEnvelope = mix(previousDriveEnvelope, normalizedDrive, envelopeBlend);
  if (!peakRelease && current >= GPU_HEIGHT_MEMORY.maximumHeight) {
    return {
      height: GPU_HEIGHT_MEMORY.maximumHeight,
      peakRelease: true,
      driveEnvelope,
      impactHighlight
    };
  }
  if (peakRelease) {
    const excess = Math.max(0, current - GPU_HEIGHT_MEMORY.peakReleaseTarget);
    const releaseMultiplier = 1 + excess * GPU_HEIGHT_MEMORY.peakReleaseHeightGain;
    const releaseBlend = 1 - Math.exp(
      -frameDelta / GPU_HEIGHT_MEMORY.peakReleaseTime * releaseMultiplier
    );
    const nextHeight = Math.max(
      GPU_HEIGHT_MEMORY.peakReleaseTarget,
      mix(current, GPU_HEIGHT_MEMORY.peakReleaseTarget, releaseBlend)
    );
    return {
      height: nextHeight,
      peakRelease: nextHeight > GPU_HEIGHT_MEMORY.peakReleaseExit,
      driveEnvelope,
      impactHighlight
    };
  }
  const safeSeed = clamp01(seed);
  const attackRange = impactActive
    ? GPU_HEIGHT_MEMORY.impactAttackRange
    : GPU_HEIGHT_MEMORY.normalAttackRange;
  const attackTime = mix(attackRange[0], attackRange[1], safeSeed);
  const tempoReleaseScale = clamp(
    finiteOr(beatInterval, 0.62) / 0.62,
    GPU_HEIGHT_MEMORY.releaseTempoRange[0],
    GPU_HEIGHT_MEMORY.releaseTempoRange[1]
  );
  const releaseTime = mix(
    GPU_HEIGHT_MEMORY.releaseTimeRange[0],
    GPU_HEIGHT_MEMORY.releaseTimeRange[1],
    safeSeed
  ) * tempoReleaseScale;
  const excessHeight = Math.max(0, current - GRID_BASE_HEIGHT);
  const releaseMultiplier = 1 + excessHeight * GPU_HEIGHT_MEMORY.heightReleaseGain;
  const releaseBlend = 1 - Math.exp(-frameDelta / releaseTime * releaseMultiplier);
  let nextHeight = mix(current, GRID_BASE_HEIGHT, releaseBlend);

  const onsetDelta = Math.max(0, normalizedDrive - previousDriveEnvelope);
  const onsetStrength = smoothstep(
    GPU_HEIGHT_MEMORY.onsetThreshold,
    GPU_HEIGHT_MEMORY.onsetFullStrength,
    onsetDelta
  );
  if (onsetStrength > 0) {
    const retriggerMultiplier = current > GRID_BASE_HEIGHT + GPU_HEIGHT_MEMORY.retriggerHeightMargin
      ? GPU_HEIGHT_MEMORY.retriggerMultiplier
      : 1;
    const impulseGain = impactActive
      ? GPU_HEIGHT_MEMORY.impactImpulseGain
      : GPU_HEIGHT_MEMORY.normalImpulseGain;
    const headroomRatio = 1 - current / GPU_HEIGHT_MEMORY.maximumHeight;
    const headroomFactor = mix(
      GPU_HEIGHT_MEMORY.minimumHeadroomFactor,
      1,
      clamp01(headroomRatio)
    );
    const motionMaximumHeight = impactActive
      ? Math.max(current, GPU_HEIGHT_MEMORY.impactMaximumHeight)
      : GPU_HEIGHT_MEMORY.maximumHeight;
    const impulseTarget = Math.min(
      motionMaximumHeight,
      Math.max(
        target,
        current + activeDrive * impulseGain * retriggerMultiplier * headroomFactor
      )
    );
    const attackBlend = (1 - Math.exp(-frameDelta / attackTime)) * onsetStrength;
    const attackedHeight = mix(current, impulseTarget, attackBlend);
    nextHeight = impactActive
      ? Math.max(nextHeight, attackedHeight)
      : mix(nextHeight, impulseTarget, attackBlend);
  }
  if (impactActive && target > current) {
    const continuousImpactTarget = Math.min(
      target,
      Math.max(current, GPU_HEIGHT_MEMORY.impactMaximumHeight)
    );
    const continuousImpactBlend = 1 - Math.exp(-frameDelta / Math.max(0.001, attackTime));
    nextHeight = Math.max(
      nextHeight,
      mix(current, continuousImpactTarget, continuousImpactBlend)
    );
  }
  if (impactActive && nextHeight > current) {
    const tempoMix = 1 - clamp01(
      (finiteOr(beatInterval, 0.62) - GPU_HEIGHT_MEMORY.impactTempoIntervalRange[0])
        / (GPU_HEIGHT_MEMORY.impactTempoIntervalRange[1]
          - GPU_HEIGHT_MEMORY.impactTempoIntervalRange[0])
    );
    const impactRiseSpeed = mix(
      GPU_HEIGHT_MEMORY.impactRiseSpeedRange[0],
      GPU_HEIGHT_MEMORY.impactRiseSpeedRange[1],
      tempoMix
    );
    nextHeight = Math.min(nextHeight, current + impactRiseSpeed * frameDelta);
  }
  const motionMaximumHeight = impactActive
    ? Math.max(current, GPU_HEIGHT_MEMORY.impactMaximumHeight)
    : GPU_HEIGHT_MEMORY.maximumHeight;
  const safeNextHeight = clamp(
    finiteOr(nextHeight, GRID_BASE_HEIGHT),
    0,
    motionMaximumHeight
  );
  if (!triggerHighlight && safeNextHeight <= GRID_BASE_HEIGHT + GPU_IMPACT_HIGHLIGHT.restClearance) {
    impactHighlight = false;
  }
  return {
    height: safeNextHeight,
    peakRelease: !impactActive && safeNextHeight >= GPU_HEIGHT_MEMORY.maximumHeight,
    driveEnvelope,
    impactHighlight
  };
}

export function encodeGpuHeightMotionAlpha(state: {
  driveEnvelope: number;
  impactHighlight: boolean;
  peakRelease: boolean;
}): number {
  const envelopeByte = Math.round(
    clamp01(state.driveEnvelope) * GPU_IMPACT_HIGHLIGHT.envelopeLevels
  );
  const packed = envelopeByte
    + (state.impactHighlight ? 64 : 0)
    + (state.peakRelease ? 128 : 0);
  return packed / 255;
}

export function decodeGpuHeightMotionAlpha(encoded: number): {
  driveEnvelope: number;
  impactHighlight: boolean;
  peakRelease: boolean;
} {
  const packed = Math.round(clamp01(encoded) * 255);
  return {
    driveEnvelope: (packed % 64) / GPU_IMPACT_HIGHLIGHT.envelopeLevels,
    impactHighlight: Math.floor(packed / 64) % 2 === 1,
    peakRelease: Math.floor(packed / 128) % 2 === 1
  };
}

export function encodeGpuPeakRelease(peakRelease: boolean): number {
  return peakRelease ? 1 : 0;
}

export function decodeGpuPeakRelease(encoded: number): boolean {
  return finiteOr(encoded, 0) >= 0.5;
}

export function encodeGpuHeightState(height: number): [number, number, number] {
  const safeHeight = Math.max(0, finiteOr(height, GRID_BASE_HEIGHT));
  const ratio = safeHeight / (safeHeight + GPU_HEIGHT_ENCODING.scale);
  const packed = Math.min(
    GPU_HEIGHT_ENCODING.maxPacked,
    Math.round(ratio * 16777215)
  );
  return [
    Math.floor(packed / 65536) / 255,
    Math.floor((packed % 65536) / 256) / 255,
    (packed % 256) / 255
  ];
}

export function decodeGpuHeightState(high: number, middle: number, low: number): number {
  const packed = Math.round(clamp01(high) * 255) * 65536
    + Math.round(clamp01(middle) * 255) * 256
    + Math.round(clamp01(low) * 255);
  const ratio = Math.min(GPU_HEIGHT_ENCODING.maxPacked, packed) / 16777215;
  return GPU_HEIGHT_ENCODING.scale * ratio / Math.max(1 / 16777215, 1 - ratio);
}

export function isGpuSparseHeightStale(elapsed: number, previousElapsed: number): boolean {
  if (!Number.isFinite(previousElapsed) || previousElapsed < 0) return true;
  const current = finiteOr(elapsed, previousElapsed);
  const gap = current - previousElapsed;
  return gap < 0 || gap > GPU_HEIGHT_MEMORY.maximumDelta * 1.5;
}

export function sampleGpuSparseHeightDelta(elapsed: number, previousElapsed: number): number {
  if (isGpuSparseHeightStale(elapsed, previousElapsed)) return 1 / 60;
  return clamp(elapsed - previousElapsed, 0, GPU_HEIGHT_MEMORY.maximumDelta);
}

export function resolveGpuImpactActivityProbabilities(
  area: number
): GpuImpactActivityProbabilities {
  const safeArea = clamp(finiteOr(area, 0.05), 0.002, 0.92);
  const totalDensity = Math.min(
    GPU_MUSIC_ACTIVITY.normalProbability,
    safeArea / GPU_MUSIC_ACTIVITY.impactInsideShare * 0.9
  );
  return {
    inside: clamp(totalDensity * GPU_MUSIC_ACTIVITY.impactInsideShare / safeArea, 0, 0.9),
    outside: clamp(
      totalDensity * (1 - GPU_MUSIC_ACTIVITY.impactInsideShare) / (1 - safeArea),
      0,
      0.9
    ),
    insideHeight: GPU_MUSIC_ACTIVITY.impactInsideHeight,
    outsideHeight: GPU_MUSIC_ACTIVITY.impactOutsideHeight
  };
}

export function sampleGpuMusicFocus(
  u: number,
  v: number,
  responseRadius: number,
  hotspotU = DEFAULT_STAGE_HOTSPOT_UV.u,
  hotspotV = DEFAULT_STAGE_HOTSPOT_UV.v
): number {
  const safeRadius = clamp(finiteOr(responseRadius, 0.85), 0.3, 1.5);
  const edge = mix(0.26, 0.42, (safeRadius - 0.3) / 1.2);
  const centerU = clamp01(finiteOr(hotspotU, DEFAULT_STAGE_HOTSPOT_UV.u));
  const centerV = clamp01(finiteOr(hotspotV, DEFAULT_STAGE_HOTSPOT_UV.v));
  const ellipseDistance = Math.hypot(
    (clamp01(u) - centerU) / 1.12,
    (clamp01(v) - centerV) / 0.78
  );
  return 1 - smoothstep(edge * 0.68, edge, ellipseDistance);
}

export function sampleGpuColumnHeight(input: GpuColumnHeightInput): number {
  const elapsed = finiteOr(input.elapsed, 0);
  const sensitivity = clamp(finiteOr(input.sensitivity, 1), 0.2, 3);
  const heightScale = clamp(finiteOr(input.heightScale, 1), 0.2, 3);
  const motionSpeed = clamp(finiteOr(input.motionSpeed, 1), 0.2, 3);
  const bandMix = clamp01(input.motionBandMix);
  const normalFocus = sampleGpuMusicFocus(
    input.gridU,
    input.gridV,
    input.responseRadius,
    input.hotspotU,
    input.hotspotV
  );
  const impactFocus = clamp01(input.impactFocus ?? 0);
  const impactLocalResponse = mix(
    GPU_MUSIC_ACTIVITY.inactiveMotion,
    1,
    Math.sqrt(impactFocus)
  );
  const impactTargetFocus = Math.max(impactLocalResponse * 0.08, impactFocus);
  const motionFocus = input.impactActive
    ? mix(impactLocalResponse, impactTargetFocus, clamp01(input.impactTransition ?? 1))
    : normalFocus;
  const impactProbabilities = resolveGpuImpactActivityProbabilities(input.impactArea ?? 0.05);
  const insideImpact = impactFocus >= 0.5;
  const activityProbability = input.impactActive
    ? insideImpact ? impactProbabilities.inside : impactProbabilities.outside
    : GPU_MUSIC_ACTIVITY.normalProbability;
  const normalActive = sampleGpuActivitySelection(
    input.motionWeight,
    sampleGpuCenterActivityProbability(
      input.gridU,
      input.gridV,
      input.hotspotU,
      input.hotspotV
    )
  );
  const impactSelected = sampleGpuActivitySelection(input.motionWeight, activityProbability);
  const normalActivityWeight = normalActive ? 1 : GPU_MUSIC_ACTIVITY.inactiveMotion;
  let impactActivityWeight = impactSelected ? 1 : GPU_MUSIC_ACTIVITY.inactiveMotion;
  impactActivityWeight = Math.max(
    impactActivityWeight,
    clamp(finiteOr(input.impactOceanMotion ?? 0, 0), 0, IMPACT_OCEAN_WAVE.motionFloor)
  );
  const transition = input.impactActive ? clamp01(input.impactTransition ?? 1) : 0;
  const activityWeight = input.impactActive ? impactActivityWeight : normalActivityWeight;
  const impactHeight = insideImpact
    ? impactProbabilities.insideHeight
    : impactProbabilities.outsideHeight;
  const activityHeight = mix(1, impactHeight, transition);
  const bandEnergy = clamp(
    mix(clamp01(input.mid), clamp01(input.treble), bandMix) * sensitivity,
    0,
    1.5
  );
  const motionWeight = clamp01(input.motionWeight);
  const motionPhase = clamp01(input.motionPhase);
  const pulseWave = 0.5 + 0.5 * Math.sin(
    elapsed * motionSpeed * (1.35 + bandMix * 1.15)
      + motionPhase
      + finiteOr(input.gridU, 0.5) * 17
      - finiteOr(input.gridV, 0.5) * 11
  );
  const clusterWave = Math.pow(0.5 + 0.5 * Math.sin(
    finiteOr(input.gridU, 0.5) * 53
      + finiteOr(input.gridV, 0.5) * 41
      - elapsed * motionSpeed * 1.7
      + motionPhase * Math.PI * 2
  ), 3);
  const pulseGlow = motionFocus * clamp(
    bandEnergy
      * activityWeight
      * (0.3 + clusterWave * 0.72)
      * (0.22 + Math.pow(pulseWave, 2.2) * 1.28),
    0,
    1
  );
  const idleRelief = mix(0.92, 1.1, Math.pow(motionWeight, 1.35));
  const breathing = GRID_BASE_HEIGHT * idleRelief
    * (1 + Math.sin(elapsed * 0.55 + motionPhase * Math.PI * 2) * 0.018);
  const drumLift = clamp01(input.drumheadWeight) * clamp(clamp01(input.bass) * sensitivity, 0, 1)
    * (4.6 + clamp01(input.beat) * 1.4)
    * heightScale * motionFocus * activityWeight * activityHeight;
  const localLift = pulseGlow * VISUAL_RESPONSE.localStretch * heightScale;
  const impactLift = Math.max(0, finiteOr(input.impactLift ?? 0, 0))
    * 3 * heightScale * activityWeight * activityHeight;
  const oceanHeightLift = Math.max(0, finiteOr(input.impactOceanHeight ?? 0, 0))
    * heightScale * activityWeight * activityHeight;
  return Math.min(
    GRID_MAX_HEIGHT,
    breathing + drumLift + localLift + impactLift + oceanHeightLift
  );
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, finiteOr(value, 0)));
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, finiteOr(value, minimum)));
}

function mix(start: number, end: number, amount: number): number {
  return start + (end - start) * clamp01(amount);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) return value < edge0 ? 0 : 1;
  const amount = clamp01((value - edge0) / (edge1 - edge0));
  return amount * amount * (3 - 2 * amount);
}
