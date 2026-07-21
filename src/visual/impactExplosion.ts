import {
  sampleImpactOceanWave,
  type ImpactOceanWaveSample
} from './impactOceanWave';

export const IMPACT_EXPLOSION = {
  angularWarpA: 0.014,
  angularWarpB: 0.008,
  cellJitter: 0.025,
  minimumGap: 0.12,
  maximumHeightFactor: 2,
  crestGlowLimit: 1.35,
  heatProgressStart: 0.04,
  heatProgressEnd: 0.16
} as const;

export type ImpactExplosionInput = {
  centerU: number;
  centerV: number;
  gridU: number;
  gridV: number;
  progress: number;
  strength: number;
  heatStrength: number;
  radiusScale: number;
  bandScale: number;
  seed: number;
  mid: number;
  treble: number;
  elapsed: number;
  motionSpeed: number;
};

export type ImpactExplosionSample = {
  lift: number;
  crest: number;
  wake: number;
  glow: number;
  heat: number;
  gapMask: number;
  heightFactor: number;
  brightnessFactor: number;
  interiorFocus: number;
  splash: number;
  release: number;
  interiorArea: number;
  leadingSwell: number;
  mainCrest: number;
  rebound: number;
  oceanHeight: number;
  oceanMotion: number;
};

const oceanWaveScratch: ImpactOceanWaveSample = {
  leadingSwell: 0,
  mainCrest: 0,
  rebound: 0,
  heightVariation: 0.7,
  lift: 0,
  heightLift: 0,
  motion: 0
};

export function stableImpactNoise(x: number, y: number, seed: number): number {
  return 0.5 + 0.5 * Math.sin(
    finiteOr(x, 0) * 1.37 + finiteOr(y, 0) * 2.11 + finiteOr(seed, 0) * 0.173
  );
}

export function sampleImpactExplosionField(
  input: ImpactExplosionInput,
  target: ImpactExplosionSample = createEmptySample()
): ImpactExplosionSample {
  const centerU = clamp01(input.centerU);
  const centerV = clamp01(input.centerV);
  const gridU = clamp01(input.gridU);
  const gridV = clamp01(input.gridV);
  const progress = clamp01(input.progress);
  const strength = clamp01(input.strength);
  const heatStrength = clamp01(input.heatStrength);
  const radiusScale = Math.max(0, finiteOr(input.radiusScale, 0));
  const bandScale = Math.max(0.01, finiteOr(input.bandScale, 1));
  const seed = finiteOr(input.seed, 0);
  const deltaU = gridU - centerU;
  const deltaV = gridV - centerV;
  const axisX = mix(0.78, 1.42, stableImpactNoise(seed, 0.17, 11));
  const axisY = mix(0.78, 1.42, stableImpactNoise(seed, 0.63, 29));
  const rotation = stableImpactNoise(seed, 0.91, 47) * Math.PI * 2;
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const rotatedU = deltaU * cosine + deltaV * sine;
  const rotatedV = -deltaU * sine + deltaV * cosine;
  const ellipseU = rotatedU / axisX;
  const ellipseV = rotatedV / axisY;
  const distanceToCenter = Math.hypot(ellipseU, ellipseV);
  const theta = Math.atan2(ellipseV, ellipseU);
  const angularWarp = Math.sin(theta * 7 + seed * 0.031) * IMPACT_EXPLOSION.angularWarpA
    + Math.sin(theta * 13 - seed * 0.017) * IMPACT_EXPLOSION.angularWarpB;
  const jitterNoise = stableImpactNoise(gridU * 17, gridV * 23, seed);
  const cellJitter = (jitterNoise - 0.5) * IMPACT_EXPLOSION.cellJitter;
  const warpedDistance = Math.max(0, distanceToCenter + angularWarp + cellJitter);
  const radius = progress * radiusScale;
  const focusRadius = Math.max(0.025, radius);
  const interiorArea = clamp(Math.PI * focusRadius * focusRadius * axisX * axisY, 0.002, 0.92);
  const interiorFocus = 1 - smoothstep(focusRadius * 0.78, focusRadius * 1.06, warpedDistance);
  const band = Math.max(0.006, 0.018 * bandScale);
  const rawCrest = (1 - smoothstep(band, band * 2.1, Math.abs(warpedDistance - radius)))
    * strength;
  const gapNoise = stableImpactNoise(gridU * 7, gridV * 9, seed + 53);
  const gapMask = mix(
    IMPACT_EXPLOSION.minimumGap,
    1,
    smoothstep(0.22, 0.46, gapNoise)
  );
  const heightNoise = stableImpactNoise(gridU * 31, gridV * 37, seed + 101);
  const heightFactor = 0.18 + Math.pow(heightNoise, 1.7) * 1.82;
  const splashNoise = stableImpactNoise(gridU * 61, gridV * 67, seed + 401);
  const splashProximity = 1 - smoothstep(band * 0.7, band * 4.2, Math.abs(warpedDistance - radius));
  const splash = splashProximity
    * smoothstep(0.72, 0.92, splashNoise)
    * strength
    * (0.35 + Math.min(2, heightFactor) * 0.325);
  const brightnessNoise = stableImpactNoise(gridU * 29, gridV * 43, seed + 211);
  const brightnessFactor = 0.25 + brightnessNoise * 0.75;
  const crest = rawCrest * gapMask;
  sampleImpactOceanWave({
    signedDistance: warpedDistance - radius,
    band,
    strength,
    gapMask,
    heightNoise
  }, oceanWaveScratch);
  const localBehind = radius - warpedDistance;
  const decayNoise = stableImpactNoise(gridU * 19, gridV * 27, seed + 131);
  const decayLength = mix(0.018, 0.065, decayNoise);
  const wake = localBehind > 0
    ? Math.exp(-localBehind / decayLength) * strength * gapMask
    : 0;
  const releaseLength = Math.max(0.04, radiusScale * 0.34);
  const releaseRhythm = 0.78 + 0.22 * (
    0.5 + 0.5 * Math.sin(
      finiteOr(input.elapsed, 0) * clamp(finiteOr(input.motionSpeed, 1), 0.2, 3) * 3.2
      + heightNoise * Math.PI * 2
      + seed * 0.013
    )
  );
  const release = localBehind > 0
    ? (1 - smoothstep(0, releaseLength, localBehind)) * strength * gapMask * releaseRhythm
    : 0;
  const coreRadius = Math.max(0.02, radiusScale * 0.24);
  const core = 1 - smoothstep(0, coreRadius, distanceToCenter);
  const resonance = core
    * mix(clamp01(input.mid), clamp01(input.treble), 0.45)
    * strength
    * (0.72 + 0.28 * Math.sin(
      finiteOr(input.elapsed, 0) * clamp(finiteOr(input.motionSpeed, 1), 0.2, 3) * 4 + seed
    ));
  const crestLift = Math.max(oceanWaveScratch.lift, splash * 1.15);
  const wakeLift = Math.max(wake * heightFactor * 0.55, release * heightFactor * 0.78);
  const lift = Math.max(0, crestLift, wakeLift, resonance * 1.35);
  const glow = clamp(
    Math.max(crest * brightnessFactor * 1.35, wake * brightnessFactor * 0.3),
    0,
    IMPACT_EXPLOSION.crestGlowLimit
  );
  const heatEnvelope = 1 - smoothstep(
    IMPACT_EXPLOSION.heatProgressStart,
    IMPACT_EXPLOSION.heatProgressEnd,
    progress
  );
  const hotTipNoise = stableImpactNoise(gridU * 41, gridV * 47, seed + 307);
  const hotTipMask = smoothstep(0.9, 0.98, hotTipNoise);
  const heat = clamp(
    Math.max(core * heatStrength, crest * hotTipMask * heatStrength) * heatEnvelope,
    0,
    1
  );

  target.lift = lift;
  target.crest = crest;
  target.wake = wake;
  target.glow = glow;
  target.heat = heat;
  target.gapMask = gapMask;
  target.heightFactor = Math.min(IMPACT_EXPLOSION.maximumHeightFactor, heightFactor);
  target.brightnessFactor = brightnessFactor;
  target.interiorFocus = clamp01(interiorFocus);
  target.splash = Math.max(0, splash);
  target.release = Math.max(0, release);
  target.interiorArea = interiorArea;
  target.leadingSwell = oceanWaveScratch.leadingSwell;
  target.mainCrest = oceanWaveScratch.mainCrest;
  target.rebound = oceanWaveScratch.rebound;
  target.oceanHeight = oceanWaveScratch.heightLift;
  target.oceanMotion = oceanWaveScratch.motion;
  return target;
}

function createEmptySample(): ImpactExplosionSample {
  return {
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
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, finiteOr(value, minimum)));
}

function mix(start: number, end: number, amount: number): number {
  return start + (end - start) * clamp01(amount);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) return value < edge0 ? 0 : 1;
  const amount = clamp01((finiteOr(value, edge0) - edge0) / (edge1 - edge0));
  return amount * amount * (3 - 2 * amount);
}
