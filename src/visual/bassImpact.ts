import type { ReactorTheme } from '../types';
import { mapBeatIntervalToImpactDuration } from './tempoTracker';

export type BassImpactProfile = {
  duration: number;
  radiusScale: number;
  bandScale: number;
  secondaryDelay: number;
};

export const BASS_IMPACT_MAX_WAVES = 4;
export const BASS_IMPACT_WAVE_STRIDE = 9;
export const BASS_IMPACT_BEAM_CORE = 0x6b2bc0;

export type BassImpactWave = {
  axisX: number;
  axisY: number;
  rotation: number;
  offsetX: number;
  offsetY: number;
  delay: number;
  radiusScale: number;
  bandScale: number;
  heightSeed: number;
};

export type BassImpactRegion = {
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
};

export type BassImpactState = {
  armed: boolean;
  lastTriggerAt: number;
  pulseIndex: number;
};

export type BassImpactDecision = {
  state: BassImpactState;
  trigger: boolean;
};

export type BassImpactEnvelope = {
  alive: boolean;
  beamProgress: number;
  beamOpacity: number;
  flash: number;
  ringProgress: number;
  ringOpacity: number;
  surfaceWave: number;
};

export type BassImpactPalette = {
  start: number;
  end: number;
  ring: number;
};

export type BassGridWaveSample = {
  lift: number;
  primary: number;
  secondary: number;
  glow: number;
};

const IMPACT_PALETTES: readonly BassImpactPalette[] = [
  { start: 0x24105e, end: 0x6329b8, ring: 0x4a24a8 },
  { start: 0x171052, end: 0x5528bd, ring: 0x7131c6 },
  { start: 0x25146f, end: 0x7a31c4, ring: 0x5c2bb8 },
  { start: 0x10175c, end: 0x4b2aae, ring: 0x8534c7 }
];

const THEME_PALETTE_OFFSETS: Record<ReactorTheme, number> = {
  violet: 0,
  abyss: 2,
  magma: 1
};

const ENGAGE = 0.4;
const RELEASE = 0.3;
const COOLDOWN = 0.72;
const IMPACT_AT = 0.18;
const FLASH_END = 0.26;
const EXPIRES_AT = 0.9;

export function createBassImpactState(): BassImpactState {
  return { armed: true, lastTriggerAt: -COOLDOWN, pulseIndex: 0 };
}

export function advanceBassImpact(
  state: BassImpactState,
  bassEnergy: number,
  elapsed: number,
  enabled: boolean,
  target?: BassImpactDecision
): BassImpactDecision {
  const energy = clampFinite(bassEnergy, 0, 1);
  const time = Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : 0;
  const result = target ?? { state, trigger: false };
  result.state = state;
  result.trigger = false;

  if (time < state.lastTriggerAt) {
    state.lastTriggerAt = time - COOLDOWN;
    state.armed = true;
  }
  if (!enabled) {
    state.armed = true;
    return result;
  }
  if (energy <= RELEASE) {
    state.armed = true;
    return result;
  }
  if (!state.armed || energy < ENGAGE) {
    return result;
  }
  if (time - state.lastTriggerAt + Number.EPSILON * 8 < COOLDOWN) {
    return result;
  }

  state.armed = false;
  state.lastTriggerAt = time;
  state.pulseIndex += 1;
  result.trigger = true;
  return result;
}

export function sampleBassImpactEnvelope(
  age: number,
  durationOrTarget: number | BassImpactEnvelope = EXPIRES_AT,
  target?: BassImpactEnvelope
): BassImpactEnvelope {
  const duration = typeof durationOrTarget === 'number'
    ? Math.max(0.65, durationOrTarget)
    : EXPIRES_AT;
  target = typeof durationOrTarget === 'number' ? target : durationOrTarget;
  const safeAge = Number.isFinite(age) && age > 0 ? age : 0;
  const result = target ?? emptyEnvelope();
  if (safeAge >= duration) {
    resetEnvelope(result);
    return result;
  }

  result.alive = true;
  result.beamProgress = clampFinite(safeAge / IMPACT_AT, 0, 1);
  result.beamOpacity = safeAge < IMPACT_AT
    ? Math.sin(result.beamProgress * Math.PI)
    : Math.max(0, 1 - (safeAge - IMPACT_AT) / 0.12);
  result.flash = safeAge < IMPACT_AT || safeAge >= FLASH_END
    ? 0
    : Math.sin((safeAge - IMPACT_AT) / (FLASH_END - IMPACT_AT) * Math.PI);
  result.ringProgress = safeAge < IMPACT_AT
    ? 0
    : clampFinite((safeAge - IMPACT_AT) / (duration - IMPACT_AT), 0, 1);
  result.ringOpacity = safeAge < IMPACT_AT
    ? 0
    : Math.sin(result.ringProgress * Math.PI) * (1 - result.ringProgress * 0.25);
  result.surfaceWave = result.ringOpacity * (1 - result.ringProgress * 0.35);
  return result;
}

export function sampleBassGridWave(
  distance: number,
  gridSize: number,
  ringProgress: number,
  intensity: number,
  profileOrTarget?: BassImpactProfile | BassGridWaveSample,
  target?: BassGridWaveSample
): BassGridWaveSample {
  const profile = profileOrTarget && 'duration' in profileOrTarget
    ? profileOrTarget
    : undefined;
  target = profile ? target : profileOrTarget as BassGridWaveSample | undefined;
  const result = target ?? { lift: 0, primary: 0, secondary: 0, glow: 0 };
  result.lift = 0;
  result.primary = 0;
  result.secondary = 0;
  result.glow = 0;

  if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(gridSize) || gridSize <= 0) {
    return result;
  }
  const progress = clampFinite(ringProgress, 0, 1);
  const strength = clampFinite(intensity, 0, 1);
  if (strength <= 0) {
    return result;
  }
  const radiusScale = profile?.radiusScale ?? 0.3;
  const bandScale = profile?.bandScale ?? 1;
  const secondaryDelay = profile?.secondaryDelay ?? 0.09;
  const band = Math.max(1.6, gridSize * 0.018 * bandScale);
  const primaryRadius = progress * gridSize * radiusScale;
  const secondaryProgress = clampFinite((progress - secondaryDelay) / (1 - secondaryDelay), 0, 1);
  const secondaryRadius = secondaryProgress * gridSize * radiusScale * 0.86;
  const primary = bandInfluence(distance, primaryRadius, band) * strength;
  const secondary = secondaryProgress > 0
    ? bandInfluence(distance, secondaryRadius, band * 1.08) * strength
    : 0;

  result.primary = primary;
  result.secondary = secondary;
  result.lift = Math.max(primary, secondary * 0.72);
  result.glow = clampFinite(Math.max(primary, secondary * 0.84) * (0.55 + strength * 0.75), 0, 1);
  return result;
}

export function sampleBassGridColorCrest(
  distance: number,
  gridSize: number,
  ringProgress: number,
  intensity: number,
  profileOrTarget?: BassImpactProfile | BassGridWaveSample,
  target?: BassGridWaveSample
): BassGridWaveSample {
  const profile = profileOrTarget && 'duration' in profileOrTarget
    ? profileOrTarget
    : undefined;
  target = profile ? target : profileOrTarget as BassGridWaveSample | undefined;
  const result = target ?? { lift: 0, primary: 0, secondary: 0, glow: 0 };
  result.lift = 0;
  result.primary = 0;
  result.secondary = 0;
  result.glow = 0;

  if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(gridSize) || gridSize <= 0) {
    return result;
  }
  const progress = clampFinite(ringProgress, 0, 1);
  const strength = clampFinite(intensity, 0, 1);
  if (strength <= 0) return result;

  const radiusScale = profile?.radiusScale ?? 0.3;
  const secondaryDelay = profile?.secondaryDelay ?? 0.09;
  const colorBand = 1.6;
  const primaryRadius = progress * gridSize * radiusScale;
  const secondaryProgress = clampFinite((progress - secondaryDelay) / (1 - secondaryDelay), 0, 1);
  const secondaryRadius = secondaryProgress * gridSize * radiusScale * 0.86;
  result.primary = bandInfluence(distance, primaryRadius, colorBand) * strength;
  result.secondary = secondaryProgress > 0
    ? bandInfluence(distance, secondaryRadius, colorBand) * strength
    : 0;
  result.glow = clampFinite(
    Math.max(result.primary, result.secondary * 0.84) * (0.55 + strength * 0.75),
    0,
    1
  );
  return result;
}

export function mixImpactMusicStrength(
  triggerBass: number,
  liveBass: number,
  beatPulse: number
): number {
  const trigger = clampFinite(triggerBass, 0, 1);
  const live = clampFinite(liveBass, 0, 1);
  const beat = clampFinite(beatPulse, 0, 1);
  return clampFinite(trigger * 0.4 + (live * 0.8 + beat * 0.2) * 0.6, 0, 1);
}

export function mixBassImpactColor(start: number, end: number, progress: number): number {
  const amount = clampFinite(progress, 0, 1);
  const red = mixColorChannel(start, end, amount, 16);
  const green = mixColorChannel(start, end, amount, 8);
  const blue = mixColorChannel(start, end, amount, 0);
  return red << 16 | green << 8 | blue;
}

function mixColorChannel(start: number, end: number, amount: number, shift: number): number {
  const from = start >> shift & 0xff;
  const to = end >> shift & 0xff;
  return Math.round(from + (to - from) * amount);
}

export function selectBassImpactPalette(theme: ReactorTheme, pulseIndex: number): BassImpactPalette {
  const safePulse = Number.isFinite(pulseIndex) ? Math.max(0, Math.floor(pulseIndex) - 1) : 0;
  const offset = THEME_PALETTE_OFFSETS[theme] ?? 0;
  return IMPACT_PALETTES[(safePulse + offset) % IMPACT_PALETTES.length];
}

export function createBassImpactProfile(seed: number, beatInterval: number): BassImpactProfile {
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  return {
    duration: mapBeatIntervalToImpactDuration(beatInterval),
    radiusScale: 0.18 + seeded(1, safeSeed) * 0.16,
    bandScale: 0.85 + seeded(2, safeSeed) * 0.4,
    secondaryDelay: 0.06 + seeded(3, safeSeed) * 0.08
  };
}

export function writeBassImpactWaves(
  seed: number,
  beatInterval: number,
  target: Float32Array,
  targetOffset = 0
): number {
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  const safeInterval = clampFinite(beatInterval, 0.18, 1.6);
  const waveCount = 1 + Math.floor(seeded(safeSeed, 71) * BASS_IMPACT_MAX_WAVES);

  for (let waveIndex = 0; waveIndex < waveCount; waveIndex += 1) {
    const offset = targetOffset + waveIndex * BASS_IMPACT_WAVE_STRIDE;
    const ratio = 1.15 + seeded(waveIndex, safeSeed + 11) * 0.7;
    const wideAlongX = seeded(waveIndex, safeSeed + 13) >= 0.5;
    target[offset] = wideAlongX ? ratio : 1;
    target[offset + 1] = wideAlongX ? 1 : ratio;
    target[offset + 2] = seeded(waveIndex, safeSeed + 17) * Math.PI * 2;
    target[offset + 3] = (seeded(waveIndex, safeSeed + 19) * 2 - 1) * 0.04;
    target[offset + 4] = (seeded(waveIndex, safeSeed + 23) * 2 - 1) * 0.04;
    target[offset + 5] = waveIndex === 0
      ? 0
      : waveIndex * safeInterval * (0.94 + seeded(waveIndex, safeSeed + 29) * 0.12);
    target[offset + 6] = 0.18 + seeded(waveIndex, safeSeed + 31) * 0.16;
    target[offset + 7] = 0.85 + seeded(waveIndex, safeSeed + 37) * 0.4;
    target[offset + 8] = safeSeed + seeded(waveIndex, safeSeed + 41) * 997;
  }

  return waveCount;
}

export function readBassImpactWave(
  source: Float32Array,
  waveIndex: number,
  sourceOffset = 0,
  target?: BassImpactWave
): BassImpactWave {
  const offset = sourceOffset + waveIndex * BASS_IMPACT_WAVE_STRIDE;
  const result = target ?? {
    axisX: 1,
    axisY: 1,
    rotation: 0,
    offsetX: 0,
    offsetY: 0,
    delay: 0,
    radiusScale: 0.3,
    bandScale: 1,
    heightSeed: 0
  };
  result.axisX = source[offset];
  result.axisY = source[offset + 1];
  result.rotation = source[offset + 2];
  result.offsetX = source[offset + 3];
  result.offsetY = source[offset + 4];
  result.delay = source[offset + 5];
  result.radiusScale = source[offset + 6];
  result.bandScale = source[offset + 7];
  result.heightSeed = source[offset + 8];
  return result;
}

export function sampleEllipticalDistance(
  deltaRow: number,
  deltaColumn: number,
  wave: BassImpactWave,
  rotationCosine = Math.cos(Number.isFinite(wave.rotation) ? wave.rotation : 0),
  rotationSine = Math.sin(Number.isFinite(wave.rotation) ? wave.rotation : 0)
): number {
  const row = Number.isFinite(deltaRow) ? deltaRow : 0;
  const column = Number.isFinite(deltaColumn) ? deltaColumn : 0;
  const cosine = Number.isFinite(rotationCosine) ? rotationCosine : 1;
  const sine = Number.isFinite(rotationSine) ? rotationSine : 0;
  const rotatedRow = row * cosine - column * sine;
  const rotatedColumn = row * sine + column * cosine;
  const axisX = Math.max(0.001, Math.abs(Number.isFinite(wave.axisX) ? wave.axisX : 1));
  const axisY = Math.max(0.001, Math.abs(Number.isFinite(wave.axisY) ? wave.axisY : 1));
  return Math.hypot(rotatedRow / axisX, rotatedColumn / axisY);
}

export function sampleImpactHeightVariation(
  cellIndex: number,
  heightSeed: number,
  angle: number
): number {
  const index = Number.isFinite(cellIndex) ? Math.floor(cellIndex) : 0;
  const seed = Number.isFinite(heightSeed) ? heightSeed : 0;
  const safeAngle = Number.isFinite(angle) ? angle : 0;
  let hash = Math.imul(index ^ Math.floor(seed * 1024), 0x45d9f3b);
  hash ^= hash >>> 16;
  const randomVariation = ((hash >>> 0) / 0xffffffff - 0.5) * 0.66;
  const angularPhase = (safeAngle * 0.477 + seed * 0.081) % 1;
  const angularVariation = (angularPhase - Math.floor(angularPhase) - 0.5) * 0.14;
  return clampFinite(1 + randomVariation + angularVariation, 0.6, 1.4);
}

export function selectBassImpactIndex(
  weights: ArrayLike<number>,
  gridSize: number,
  seed: number,
  excluded: ArrayLike<number>,
  minimumDistance: number,
  region?: BassImpactRegion
): number {
  if (!Number.isInteger(gridSize) || gridSize <= 0) {
    return -1;
  }
  const count = Math.min(weights.length, gridSize * gridSize);
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  const safeDistance = Math.max(0, Number.isFinite(minimumDistance) ? minimumDistance : 0);
  let bestIndex = -1;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (let index = 0; index < count; index += 1) {
    const u = (index % gridSize + 0.5) / gridSize;
    const v = (Math.floor(index / gridSize) + 0.5) / gridSize;
    if (region && (u < region.minU || u > region.maxU || v < region.minV || v > region.maxV)) {
      continue;
    }
    const weight = weights[index];
    if (!Number.isFinite(weight) || weight <= 0 || !isFarFromExcluded(index, excluded, gridSize, safeDistance)) {
      continue;
    }
    const score = clampFinite(weight, 0, 1) * 0.76 + seeded(index, safeSeed) * 0.44;
    if (score > bestScore) {
      bestIndex = index;
      bestScore = score;
    }
  }
  return bestIndex;
}

function emptyEnvelope(): BassImpactEnvelope {
  return {
    alive: false,
    beamProgress: 0,
    beamOpacity: 0,
    flash: 0,
    ringProgress: 0,
    ringOpacity: 0,
    surfaceWave: 0
  };
}

function resetEnvelope(target: BassImpactEnvelope): void {
  target.alive = false;
  target.beamProgress = 0;
  target.beamOpacity = 0;
  target.flash = 0;
  target.ringProgress = 0;
  target.ringOpacity = 0;
  target.surfaceWave = 0;
}

function isFarFromExcluded(
  index: number,
  excluded: ArrayLike<number>,
  gridSize: number,
  minimumDistance: number
): boolean {
  const row = Math.floor(index / gridSize);
  const column = index % gridSize;
  for (let offset = 0; offset < excluded.length; offset += 1) {
    const other = excluded[offset];
    if (!Number.isInteger(other) || other < 0) {
      continue;
    }
    const otherRow = Math.floor(other / gridSize);
    const otherColumn = other % gridSize;
    if (Math.hypot(row - otherRow, column - otherColumn) < minimumDistance) {
      return false;
    }
  }
  return true;
}

function bandInfluence(distance: number, radius: number, band: number): number {
  return 1 - clampFinite(Math.abs(distance - radius) / band, 0, 1);
}

function seeded(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
