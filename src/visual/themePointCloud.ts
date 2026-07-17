import type { AppSettings, AudioFeatures, VisualTheme } from '../types';

export type ThemeParticle = {
  theme: VisualTheme;
  layer: 'water' | 'foam' | 'solid';
  targetX: number;
  targetY: number;
  targetZ: number;
  size: number;
  energy: number;
  band: 'bass' | 'mid' | 'treble';
  drift: number;
  seed: number;
  depth: number;
  tone: number;
  crest: number;
};

export type ThemePointCloud = {
  theme: VisualTheme;
  particles: ThemeParticle[];
};

export type ParticleFrame = {
  layer: ThemeParticle['layer'];
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
  energy: number;
  tone: number;
  crest: number;
};

const IDLE_THRESHOLD = 0.001;

export function getPointCloudSize(quality: AppSettings['particleQuality']): number {
  if (quality === 'low') {
    return 6800;
  }
  if (quality === 'high') {
    return 22000;
  }
  return 13600;
}

export function getThemePointCloudSize(theme: VisualTheme, quality: AppSettings['particleQuality']): number {
  if (theme === 'sea') {
    if (quality === 'low') {
      return 26000;
    }
    if (quality === 'high') {
      return 96000;
    }
    return 56000;
  }

  return getPointCloudSize(quality);
}

export function createThemePointCloud(theme: VisualTheme, quality: AppSettings['particleQuality']): ThemePointCloud {
  const count = getThemePointCloudSize(theme, quality);
  const particles = Array.from({ length: count }, (_, index) => createThemeParticle(theme, index, count));
  return { theme, particles };
}

export function isSilentFrame(features: AudioFeatures): boolean {
  return (
    features.frequencyBins.length === 0 ||
    (features.volume <= IDLE_THRESHOLD &&
      features.bassEnergy <= IDLE_THRESHOLD &&
      features.midEnergy <= IDLE_THRESHOLD &&
      features.trebleEnergy <= IDLE_THRESHOLD &&
      features.beatPulse <= IDLE_THRESHOLD)
  );
}

export function updateParticleFrame(
  particle: ThemeParticle,
  features: AudioFeatures,
  elapsedTime: number,
  intensity: number
): ParticleFrame {
  if (particle.theme === 'sea') {
    return updateSeaParticleFrame(particle, features, elapsedTime, intensity);
  }

  const bandEnergy = bandValue(particle.band, features);
  const spectral = spectralValue(particle.seed, features);
  const musicEnergy = isSilentFrame(features)
    ? 0
    : clamp(bandEnergy * 0.58 + spectral * 0.24 + features.beatPulse * 0.18, 0, 1);
  const phase = elapsedTime * (0.62 + particle.drift * 1.7) + particle.seed * Math.PI * 2;
  const lateral = Math.sin(phase) * musicEnergy * 7.5 * intensity;
  const depth = Math.cos(phase * 0.74) * musicEnergy * 6.5 * intensity;
  const jump = (Math.sin(phase * 1.8) * 0.5 + 0.5) * musicEnergy * 12 * intensity;
  const beatLift = features.beatPulse * particle.energy * 9 * intensity;

  return {
    layer: particle.layer,
    x: particle.targetX + lateral * (0.45 + particle.drift * 0.55),
    y: particle.targetY + jump + beatLift,
    z: particle.targetZ + depth,
    size: particle.size * (1 + musicEnergy * 1.18 + features.beatPulse * 0.45),
    alpha: clamp(0.22 + particle.energy * 0.62 + musicEnergy * 0.34, 0.12, 1),
    energy: clamp(particle.energy + musicEnergy * 0.45, 0, 1),
    tone: clamp(particle.tone + musicEnergy * 0.28, 0, 1),
    crest: clamp(particle.crest + musicEnergy * 0.32, 0, 1)
  };
}

function createThemeParticle(theme: VisualTheme, index: number, count: number): ThemeParticle {
  if (theme === 'sea') {
    return createSeaParticle(index, count);
  }
  if (theme === 'city') {
    return createCityParticle(index, count);
  }
  if (theme === 'landscape') {
    return createLandscapeParticle(index, count);
  }
  if (theme === 'love_duet') {
    return createLoveParticle(index, count);
  }
  return createAbstractParticle(index, count);
}

function createSeaParticle(index: number, count: number): ThemeParticle {
  const cols = Math.max(160, Math.round(Math.sqrt(count * 2.35)));
  const rows = Math.ceil(count / cols);
  const row = Math.floor(index / cols);
  const col = index % cols;
  const u = cols <= 1 ? 0.5 : col / (cols - 1);
  const v = rows <= 1 ? 0.5 : row / (rows - 1);
  const xNorm = u * 2 - 1;
  const seed = random(index, 19);
  const width = 212 + Math.sin(v * Math.PI * 1.7) * 5;
  const farLift = Math.pow(1 - v, 1.7) * 3.3;
  const breakerCenter = -0.35 + v * 0.82 + Math.sin(v * Math.PI * 4.1) * 0.075 - (v - 0.58) ** 2 * 0.12;
  const breakerDistance = Math.abs(xNorm - breakerCenter);
  const breakerWindow = smoothstep(0.18, 0.31, v) * (1 - smoothstep(0.86, 0.98, v));
  const breakerFace = Math.exp(-(breakerDistance ** 2) / 0.038) * breakerWindow;
  const breakerStrength = Math.exp(-(breakerDistance ** 2) / 0.0095) * breakerWindow;
  const sprayCap = Math.exp(-((xNorm - breakerCenter + 0.02) ** 2) / 0.017) *
    smoothstep(0.28, 0.43, v) *
    (1 - smoothstep(0.62, 0.76, v));
  const shoreEdge = 0.42 + Math.sin(v * Math.PI * 3.1) * 0.075 - v * 0.08;
  const shoreBase = smoothstep(shoreEdge, shoreEdge + 0.18, xNorm) *
    smoothstep(0.2, 0.43, v) *
    (1 - smoothstep(0.96, 1.04, v));
  const shoreTexture = 0.28 + Math.max(0, Math.sin(v * Math.PI * 25.5 - xNorm * Math.PI * 5.2)) ** 1.7 * 0.72;
  const shoreStrength = shoreBase * shoreTexture;
  const foregroundFoam = Math.max(0, Math.sin(v * Math.PI * 21.5 - xNorm * Math.PI * 4.4 + 0.7)) ** 2.35 *
    smoothstep(0.66, 0.8, v) *
    (1 - smoothstep(0.98, 1.04, v));
  const backwashFoam = Math.max(0, Math.sin((v + xNorm * 0.22) * Math.PI * 21.5)) ** 2.4 *
    smoothstep(0.48, 0.74, v) *
    smoothstep(-0.9, -0.18, -xNorm);
  const foamFleck = seed > 0.982 && (breakerFace > 0.14 || shoreStrength > 0.2 || v > 0.62) ? 0.46 : 0;
  const longWave = Math.sin(v * Math.PI * 10.4 - u * Math.PI * 0.86 + Math.sin(u * Math.PI * 2.2) * 0.42) * 2.35;
  const crossWave = Math.sin(u * Math.PI * 5.1 + v * Math.PI * 3.4) * 1.05;
  const surfaceScale = 0.36 + v * 0.62;
  const crestProfile = clamp(
    breakerStrength * 1.08 +
      sprayCap * 0.78 +
      shoreStrength * 0.76 +
      foregroundFoam * 0.58 +
      backwashFoam * 0.34 +
      foamFleck,
    0,
    1
  );
  const layer = crestProfile > 0.38 ? 'foam' : 'water';
  const crest = clamp(
    crestProfile * 0.82 + breakerFace * 0.18 + (layer === 'foam' ? 0.1 + random(index, 31) * 0.14 : 0),
    0,
    1
  );
  const shallowWater = smoothstep(-0.08, 0.72, xNorm) * smoothstep(0.22, 0.86, v);
  const openDeep = (1 - smoothstep(-0.78, -0.18, xNorm)) * (1 - smoothstep(0.58, 0.82, v));
  const tone = clamp(
    0.12 +
      v * 0.28 +
      shallowWater * 0.28 +
      breakerFace * 0.3 +
      Math.max(0, longWave) * 0.025 +
      crest * (layer === 'foam' ? 0.56 : 0.12) -
      openDeep * 0.1 +
      seed * 0.045,
    0,
    1
  );

  return {
    theme: 'sea',
    layer,
    targetX: (u - 0.5) * width + (seed - 0.5) * (0.8 + v * 1.6),
    targetY:
      -34 +
      farLift +
      (longWave + crossWave) * surfaceScale +
      breakerFace * 1.3 +
      breakerStrength * 3.25 +
      sprayCap * 3.4 +
      shoreBase * 0.55 +
      (layer === 'foam' ? crest * 0.7 : 0) +
      (random(index, 29) - 0.5) * 0.28,
    targetZ: -108 + v * 202 + (random(index, 23) - 0.5) * (0.7 + v * 1.5),
    size: layer === 'foam' ? 0.44 + crest * 0.46 + random(index, 37) * 0.12 : 0.5 + tone * 0.18 + random(index, 41) * 0.08,
    energy: clamp(0.22 + tone * 0.22 + crest * 0.44, 0, 1),
    band: layer === 'foam' ? 'treble' : v > 0.52 ? 'mid' : 'bass',
    drift: 0.16 + random(index, 43) * 0.48,
    seed,
    depth: v,
    tone,
    crest
  };
}

function createCityParticle(index: number, count: number): ThemeParticle {
  const pointsPerTower = 42;
  const towerCount = Math.ceil(count / pointsPerTower);
  const blocksX = 16;
  const blocksZ = Math.ceil(towerCount / blocksX);
  const towerIndex = Math.floor(index / pointsPerTower);
  const floorIndex = index % pointsPerTower;
  const tx = towerIndex % blocksX;
  const tz = Math.floor(towerIndex / blocksX) % blocksZ;
  const u = blocksX <= 1 ? 0.5 : tx / (blocksX - 1);
  const v = blocksZ <= 1 ? 0.5 : tz / (blocksZ - 1);
  const seed = random(towerIndex, 101);
  const height = 20 + Math.pow(random(towerIndex, 107), 1.25) * 74 + Math.sin(tx * 0.7 + tz * 1.1) * 9;
  const floorProgress = floorIndex / (pointsPerTower - 1);
  const side = floorIndex % 4;
  const footprint = 0.85 + seed * 1.75;
  const xOffset = side === 0 ? -footprint : side === 1 ? footprint : (random(index, 109) - 0.5) * footprint;
  const zOffset = side === 2 ? -footprint : side === 3 ? footprint : (random(index, 113) - 0.5) * footprint;

  return {
    theme: 'city',
    layer: 'solid',
    targetX: (u - 0.5) * 118 + xOffset,
    targetY: -14 + floorProgress * height,
    targetZ: (v - 0.5) * 58 + zOffset,
    size: 1.08 + random(index, 127) * 1.36 + floorProgress * 0.74,
    energy: clamp(0.3 + floorProgress * 0.6 + (seed > 0.76 ? 0.18 : 0), 0, 1),
    band: floorProgress > 0.66 ? 'treble' : seed > 0.52 ? 'mid' : 'bass',
    drift: 0.16 + random(index, 131) * 0.42,
    seed,
    depth: v,
    tone: clamp(0.28 + floorProgress * 0.62, 0, 1),
    crest: seed > 0.76 ? 0.48 : 0
  };
}

function createLandscapeParticle(index: number, count: number): ThemeParticle {
  const cols = Math.max(24, Math.round(Math.sqrt(count * 1.7)));
  const row = Math.floor(index / cols);
  const col = index % cols;
  const rows = Math.ceil(count / cols);
  const u = cols <= 1 ? 0.5 : col / (cols - 1);
  const v = rows <= 1 ? 0.5 : row / (rows - 1);
  const seed = random(index, 211);
  const ridgeA = Math.exp(-Math.abs(v - 0.62) * 7) * (22 + Math.sin(u * Math.PI * 5.4) * 7);
  const ridgeB = Math.exp(-Math.abs(v - 0.38) * 9) * (12 + Math.cos(u * Math.PI * 4.2) * 4);
  return {
    theme: 'landscape',
    layer: 'solid',
    targetX: (u - 0.5) * 130 + (seed - 0.5) * 2,
    targetY: -18 + ridgeA + ridgeB + seed * 4,
    targetZ: (v - 0.5) * 98,
    size: 0.62 + seed * 1.1,
    energy: clamp(0.18 + ridgeA / 34 + ridgeB / 28, 0, 1),
    band: v > 0.58 ? 'treble' : v > 0.36 ? 'mid' : 'bass',
    drift: 0.2 + random(index, 223) * 0.58,
    seed,
    depth: v,
    tone: clamp(0.22 + ridgeA / 38 + ridgeB / 32, 0, 1),
    crest: clamp(ridgeA / 42, 0, 0.7)
  };
}

function createLoveParticle(index: number, count: number): ThemeParticle {
  const side = index % 2 === 0 ? -1 : 1;
  const t = (index / count) * Math.PI * 2 * 8;
  const seed = random(index, 307);
  const radius = 9 + seed * 26;
  const bridge = Math.sin(t * 0.5) * 10;
  return {
    theme: 'love_duet',
    layer: 'solid',
    targetX: side * (22 + Math.sin(t) * radius * 0.36) + bridge * (1 - seed),
    targetY: Math.cos(t * 0.82) * radius * 0.32 + Math.sin(t * 1.7) * 6,
    targetZ: Math.sin(t) * radius + (seed - 0.5) * 18,
    size: 0.7 + seed * 1.65,
    energy: clamp(0.28 + seed * 0.58, 0, 1),
    band: index % 3 === 0 ? 'bass' : index % 3 === 1 ? 'mid' : 'treble',
    drift: 0.28 + random(index, 311) * 0.72,
    seed,
    depth: seed,
    tone: clamp(0.32 + seed * 0.58, 0, 1),
    crest: seed > 0.72 ? 0.5 : 0
  };
}

function createAbstractParticle(index: number, count: number): ThemeParticle {
  const progress = index / count;
  const seed = random(index, 401);
  const angle = progress * Math.PI * 2 * 12 + seed * 1.4;
  const radius = 8 + progress * 70 + seed * 14;
  return {
    theme: 'abstract',
    layer: 'solid',
    targetX: Math.cos(angle) * radius,
    targetY: Math.sin(progress * Math.PI * 5) * 18 + (seed - 0.5) * 16,
    targetZ: Math.sin(angle) * radius * 0.72 + (progress - 0.5) * 46,
    size: 0.66 + seed * 1.45,
    energy: clamp(0.24 + seed * 0.72, 0, 1),
    band: index % 3 === 0 ? 'treble' : index % 3 === 1 ? 'mid' : 'bass',
    drift: 0.25 + random(index, 409) * 0.75,
    seed,
    depth: progress,
    tone: clamp(0.24 + seed * 0.72, 0, 1),
    crest: seed > 0.82 ? 0.42 : 0
  };
}

function updateSeaParticleFrame(
  particle: ThemeParticle,
  features: AudioFeatures,
  elapsedTime: number,
  intensity: number
): ParticleFrame {
  const idle = isSilentFrame(features);
  const bass = idle ? 0 : features.bassEnergy;
  const mid = idle ? 0 : features.midEnergy;
  const treble = idle ? 0 : features.trebleEnergy;
  const beat = idle ? 0 : features.beatPulse;
  const spectral = idle ? 0 : spectralValue(particle.seed, features);
  const depthPower = 0.45 + particle.depth * 0.95;
  const travel = elapsedTime * (1.1 + particle.drift * 0.34);
  const longPhase =
    particle.targetZ * 0.074 -
    travel * 2.45 +
    particle.targetX * 0.016 +
    Math.sin(particle.targetX * 0.021 + particle.depth * 2.4) * 0.42;
  const longWave = Math.sin(longPhase);
  const crestWave = Math.max(0, longWave) ** 1.55;
  const troughWave = Math.min(0, longWave) * 0.72;
  const nextSetPhase = particle.targetZ * 0.118 - elapsedTime * (2.9 + particle.drift * 0.22) + particle.targetX * 0.038;
  const nextSet = Math.sin(nextSetPhase);
  const crossWave = Math.sin(particle.targetZ * 0.047 - elapsedTime * (1.35 + particle.drift * 0.2) + particle.targetX * 0.078);
  const oceanSurge = Math.sin(particle.depth * 5.7 + particle.targetX * 0.018 + elapsedTime * 0.82);
  const rollingSet = 0.74 + Math.sin(elapsedTime * 0.36 + particle.depth * 8.2) * 0.18 + Math.sin(elapsedTime * 0.19 + particle.targetX * 0.025) * 0.08;
  const surfaceRoll =
    (crestWave * 3.15 + troughWave * 1.36 + nextSet * 0.9 + crossWave * 0.52 + oceanSurge * 1.05) *
    rollingSet *
    depthPower;
  const waterX = (Math.sin(longPhase * 0.72) * 0.95 + crossWave * 0.34) * depthPower;
  const waterZ = crestWave * 1.15 - Math.max(0, -nextSet) * 0.35 + crossWave * 0.42;
  const movingTone = clamp(particle.tone + crestWave * 0.14 + Math.max(0, nextSet) * 0.05, 0, 1);
  const movingCrest = clamp(particle.crest + crestWave * 0.22, 0, 1);
  const foregroundWeight = smoothstep(0.18, 0.88, particle.depth);
  const rhythmicWeight = 0.16 + foregroundWeight * 1.25;
  const musicDrive = clamp(bass * 0.52 + mid * 0.18 + beat * 0.22 + spectral * 0.08, 0, 1) * intensity;
  const bassSwellPhase =
    particle.targetZ * 0.039 -
    elapsedTime * (1.18 + beat * 0.42) +
    particle.targetX * 0.014 +
    particle.seed * 0.8;
  const bassSwell = Math.sin(bassSwellPhase) * bass * rhythmicWeight * 2.34 * intensity;
  const beatCrestKick = beat * crestWave * rhythmicWeight * 1.46 * intensity;
  const midRoll = Math.sin(nextSetPhase * 0.62 + elapsedTime * 0.48) * mid * rhythmicWeight * 0.82 * intensity;
  const musicLift = (bassSwell + beatCrestKick + midRoll) * (0.7 + particle.energy * 0.42);
  const musicSlide = Math.sin(bassSwellPhase * 0.74) * musicDrive * rhythmicWeight * 0.78;

  if (particle.layer === 'water') {
    return {
      layer: particle.layer,
      x: particle.targetX + waterX + musicSlide,
      y: particle.targetY + surfaceRoll + musicLift,
      z: particle.targetZ + waterZ + Math.max(0, bassSwell) * 0.32 + beatCrestKick * 0.24,
      size: particle.size * (1.08 + musicDrive * 0.1 + beat * crestWave * 0.08),
      alpha: clamp(0.58 + movingTone * 0.4 + crestWave * 0.16 + musicDrive * 0.1, 0.46, 1),
      energy: clamp(particle.energy + musicDrive * 0.28, 0, 1),
      tone: clamp(movingTone + bass * foregroundWeight * 0.08 + musicDrive * 0.07, 0, 1),
      crest: clamp(movingCrest + beat * crestWave * 0.16 + mid * particle.crest * 0.08, 0, 1)
    };
  }

  const foamMusic = clamp(treble * 0.48 + mid * 0.22 + beat * 0.3 + spectral * 0.2, 0, 1);
  const shimmer = Math.sin(elapsedTime * (4.6 + treble * 2.8) + particle.seed * Math.PI * 2);
  const crest = clamp(movingCrest + foamMusic * (0.3 + crestWave * 0.32), 0, 1);
  const tone = clamp(particle.tone + foamMusic * 0.2, 0, 1);
  const naturalBreak = crestWave * (0.6 + particle.crest * 0.8);
  const foamLift =
    (0.58 + crestWave * 1.2 + Math.max(0, shimmer) * 0.62 + naturalBreak) *
    foamMusic *
    intensity *
    (0.92 + particle.crest * 0.72);

  return {
    layer: particle.layer,
    x: particle.targetX + waterX + shimmer * foamMusic * 0.72 * intensity,
    y: particle.targetY + surfaceRoll + foamLift,
    z: particle.targetZ + waterZ + foamMusic * crestWave * 0.55,
    size: particle.size * (0.78 + foamMusic * 0.42 + crest * 0.18),
    alpha: clamp(0.46 + tone * 0.28 + crest * 0.2 + foamMusic * 0.34, 0.28, 1),
    energy: clamp(0.2 + tone * 0.34 + crest * 0.36 + foamMusic * 0.24, 0, 1),
    tone,
    crest
  };
}

function bandValue(band: ThemeParticle['band'], features: AudioFeatures): number {
  if (band === 'bass') {
    return features.bassEnergy;
  }
  if (band === 'mid') {
    return features.midEnergy;
  }
  return features.trebleEnergy;
}

function spectralValue(seed: number, features: AudioFeatures): number {
  if (features.frequencyBins.length === 0) {
    return 0;
  }
  const index = Math.min(features.frequencyBins.length - 1, Math.floor(seed * features.frequencyBins.length));
  return features.frequencyBins[index] ?? 0;
}

function random(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
