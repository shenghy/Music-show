export type GridMotionSeed = {
  weight: number;
  phase: number;
  bandMix: number;
};

export const IMPACT_LIFT_HEIGHT_SCALE = 11.6;
const BASE_ACTIVE_CORE_RATE = 0.16;
const SAFE_BEAT_INTERVAL = 0.62;

export function createGridMotionSeed(index: number): GridMotionSeed {
  const safeIndex = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  return {
    weight: seeded(safeIndex, 17.31),
    phase: seeded(safeIndex, 43.77),
    bandMix: seeded(safeIndex, 91.13)
  };
}

export function sampleBassDrumhead(u: number, v: number, bass: number): number {
  const x = Number.isFinite(u) ? u : 1;
  const y = Number.isFinite(v) ? v : 1;
  const energy = clampFinite(bass, 0, 1);
  if (energy <= 0) {
    return 0;
  }
  const distance = Math.hypot(x, y);
  const radial = 1 - smoothstep(0.15, 1.25, distance);
  return clampFinite(energy * (0.28 + radial * 0.72), 0, 1);
}

export function sampleImpactResonanceEnvelope(age: number, beatInterval: number): number {
  const safeAge = Number.isFinite(age) ? Math.max(0, age) : 0;
  const interval = Number.isFinite(beatInterval) && beatInterval > 0
    ? beatInterval
    : SAFE_BEAT_INTERVAL;
  const beats = safeAge / interval;
  if (beats <= 1) return 1;
  if (beats >= 4) return 0;
  return 1 - smoothstep(1, 4, beats);
}

export function isInsideImpactResonance(distance: number, radius: number): boolean {
  const safeDistance = Number.isFinite(distance) ? Math.max(0, distance) : Number.POSITIVE_INFINITY;
  const safeRadius = Number.isFinite(radius) ? Math.max(0, radius) : 0;
  return safeRadius > 0 && safeDistance <= safeRadius;
}

export function sampleResonanceSparseWeight(
  seedWeight: number,
  inside: boolean,
  insideFraction: number,
  envelope: number
): number {
  const weight = clampFinite(seedWeight, 0, 1);
  const focus = clampFinite(envelope, 0, 1);
  const baseline = sampleSparseWeight(weight);
  if (focus <= 0) return baseline;

  const area = clampFinite(insideFraction, 0.05, 0.95);
  const insideProbability = clampFinite(BASE_ACTIVE_CORE_RATE * 0.8 / area, 0.01, 0.96);
  const outsideProbability = clampFinite(
    area * insideProbability * 0.25 / (1 - area),
    0.001,
    0.96
  );
  const probability = inside ? insideProbability : outsideProbability;
  const focused = weight >= 1 - probability ? 1 : 0.004;
  return baseline + (focused - baseline) * focus;
}

export function sampleResonanceDomeMultiplier(normalizedDistance: number): number {
  const distance = Number.isFinite(normalizedDistance)
    ? Math.max(0, normalizedDistance)
    : Number.POSITIVE_INFINITY;
  if (distance > 1) return 1;
  const centerWeight = 1 - smoothstep(0, 1, distance);
  return 1.25 + centerWeight * 0.75;
}

export function sampleCompactResonanceWeight(normalizedDistance: number): number {
  const distance = Number.isFinite(normalizedDistance)
    ? Math.max(0, normalizedDistance)
    : Number.POSITIVE_INFINITY;
  if (distance >= 0.5) return 0;
  return 1 - smoothstep(0, 0.5, distance);
}

export function advanceCompactResonanceEnergy(
  currentEnergy: number,
  coreWeight: number,
  pulseStrength: number,
  delta: number,
  beatInterval: number
): number {
  const current = clampFinite(currentEnergy, 0, 1);
  const weight = clampFinite(coreWeight, 0, 1);
  const pulse = clampFinite(pulseStrength, 0, 1);
  const frameDelta = clampFinite(delta, 0, 0.05);
  const interval = Number.isFinite(beatInterval) && beatInterval > 0
    ? Math.max(0.2, beatInterval)
    : SAFE_BEAT_INTERVAL;
  const activePulse = smoothstep(0.08, 0.65, pulse) * weight;
  const injection = activePulse * (0.62 / interval) * frameDelta;
  const release = frameDelta / (interval * 2.5) * (1 - activePulse * 0.85);
  return clampFinite(current + injection - release, 0, 1);
}

export function sampleAccumulatedResonanceMultiplier(
  accumulatedEnergy: number,
  seedWeight: number,
  phase: number,
  elapsed: number,
  musicEnergy: number
): number {
  const energy = clampFinite(accumulatedEnergy, 0, 1);
  if (energy <= 0) return 1;
  const seed = clampFinite(seedWeight, 0, 1);
  const safePhase = clampFinite(phase, 0, 1);
  const time = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const music = clampFinite(musicEnergy, 0, 1);
  const dynamicWave = 0.5 + 0.5 * Math.sin(
    time * (2.8 + music * 3.2) + safePhase * Math.PI * 2
  );
  const cellMaximum = 2.7 + seed * 0.3;
  const irregular = 0.82 + dynamicWave * 0.18;
  return clampFinite(1 + energy * (cellMaximum - 1) * irregular, 1, 3);
}

export function sampleResonanceIrregularMultiplier(
  baseMultiplier: number,
  seedWeight: number,
  phase: number,
  elapsed: number,
  envelope: number,
  musicEnergy: number
): number {
  const base = clampFinite(baseMultiplier, 1, 2);
  const focus = clampFinite(envelope, 0, 1);
  if (base <= 1 || focus <= 0) return 1;

  const seed = clampFinite(seedWeight, 0, 1);
  const safePhase = clampFinite(phase, 0, 1);
  const time = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const energy = clampFinite(musicEnergy, 0, 1);
  const dynamicWave = 0.5 + 0.5 * Math.sin(
    time * (3.4 + energy * 3.6) + safePhase * Math.PI * 2
  );
  const irregular = 0.65 + seed * 0.3 + dynamicWave * 0.2;
  return 1 + (base - 1) * irregular * focus;
}

export function scaleImpactLift(lift: number, terrainHeight: number): number {
  return clampFinite(lift, 0, 1.4)
    * IMPACT_LIFT_HEIGHT_SCALE
    * clampFinite(terrainHeight, 0, 2);
}

export function sampleLocalGridPulse(
  seed: GridMotionSeed,
  mid: number,
  treble: number,
  elapsed: number,
  sparseWeightOverride = Number.NaN,
  amplitude = 1
): number {
  const midEnergy = clampFinite(mid, 0, 1);
  const trebleEnergy = clampFinite(treble, 0, 1);
  const time = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const weight = clampFinite(seed?.weight, 0, 1);
  const phase = clampFinite(seed?.phase, 0, 1);
  const bandMix = clampFinite(seed?.bandMix, 0, 1);
  const energy = midEnergy * (1 - bandMix * 0.58) + trebleEnergy * (0.42 + bandMix * 0.58);
  if (energy <= 0) {
    return 0;
  }

  const speed = 4.2 + bandMix * 5.6;
  const pulse = Math.pow(0.5 + 0.5 * Math.sin(time * speed + phase * Math.PI * 2), 3.2);
  const rotatingGroup = 0.35 + 0.65 * Math.pow(
    0.5 + 0.5 * Math.sin(time * 0.46 + phase * 11.7),
    2
  );
  const sparseWeight = Number.isFinite(sparseWeightOverride)
    ? clampFinite(sparseWeightOverride, 0, 1)
    : sampleSparseWeight(weight);
  const gain = clampFinite(amplitude, 0, 2.15);
  return clampFinite(energy * sparseWeight * pulse * rotatingGroup * gain, 0, 1);
}

function sampleSparseWeight(weight: number): number {
  return 0.004 + smoothstep(0.84, 0.99, clampFinite(weight, 0, 1)) * 0.996;
}

export function writeLocalPulseNeighborhood(
  source: ArrayLike<number>,
  gridSize: number,
  elapsed: number,
  target: Float32Array
): Float32Array {
  target.fill(0);
  if (!Number.isInteger(gridSize) || gridSize <= 0) {
    return target;
  }
  const time = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const count = Math.min(source.length, target.length, gridSize * gridSize);
  for (let index = 0; index < count; index += 1) {
    const pulse = clampFinite(source[index], 0, 1);
    if (pulse <= 0.01) {
      continue;
    }
    const row = Math.floor(index / gridSize);
    const column = index % gridSize;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nextRow = row + dy;
        const nextColumn = column + dx;
        if (nextRow < 0 || nextRow >= gridSize || nextColumn < 0 || nextColumn >= gridSize) {
          continue;
        }
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        const weight = ring === 0 ? 1 : ring === 1 ? 0.35 : 0.12;
        const delay = ring === 0 ? 1 : 0.9 + 0.1 * Math.sin(time * 5 - ring * 0.65);
        const targetIndex = nextRow * gridSize + nextColumn;
        target[targetIndex] = Math.max(target[targetIndex], pulse * weight * delay);
      }
    }
  }
  return target;
}

function seeded(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function smoothstep(min: number, max: number, value: number): number {
  const amount = clampFinite((value - min) / (max - min), 0, 1);
  return amount * amount * (3 - 2 * amount);
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
