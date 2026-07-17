export type TreblePulseState = {
  active: boolean;
  lastTriggerAt: number;
  pulseIndex: number;
};

export type TreblePulseDecision = {
  state: TreblePulseState;
  trigger: boolean;
  peakCount: number;
};

export type TreblePeakEnvelope = {
  alive: boolean;
  lift: number;
  halo: number;
  haloScale: number;
};

const TREBLE_ENGAGE = 0.52;
const TREBLE_RELEASE = 0.32;
const TREBLE_COOLDOWN = 0.45;

export const TREBLE_ATTACK = 0.15;
export const TREBLE_HOLD = 0.06;
export const TREBLE_DECAY = 0.7;
export const TREBLE_HALO_DURATION = 0.5;

export function createTreblePulseState(): TreblePulseState {
  return { active: false, lastTriggerAt: 0, pulseIndex: 0 };
}

export function advanceTreblePulse(
  state: TreblePulseState,
  trebleEnergy: number,
  elapsed: number,
  enabled: boolean,
  target?: TreblePulseDecision
): TreblePulseDecision {
  const energy = clampFinite(trebleEnergy, 0, 1);
  const time = Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : 0;
  const decision = target ?? { state, trigger: false, peakCount: 0 };
  decision.state = state;
  decision.trigger = false;
  decision.peakCount = 0;

  if (!enabled || energy <= TREBLE_RELEASE || time < state.lastTriggerAt) {
    state.active = false;
    state.lastTriggerAt = time;
    return decision;
  }

  const entering = !state.active && energy >= TREBLE_ENGAGE;
  if (entering) {
    state.active = true;
  }
  if (!state.active) {
    return decision;
  }

  if (entering || time - state.lastTriggerAt + Number.EPSILON * 8 >= TREBLE_COOLDOWN) {
    state.lastTriggerAt = time;
    state.pulseIndex += 1;
    decision.trigger = true;
    decision.peakCount = energy < 0.68 ? 2 : energy < 0.84 ? 3 : 4;
  }
  return decision;
}

export function sampleTreblePeakEnvelope(
  age: number,
  target?: TreblePeakEnvelope
): TreblePeakEnvelope {
  const safeAge = Number.isFinite(age) && age > 0 ? age : 0;
  const totalDuration = TREBLE_ATTACK + TREBLE_HOLD + TREBLE_DECAY;
  const result = target ?? { alive: false, lift: 0, halo: 0, haloScale: 0 };
  if (safeAge >= totalDuration) {
    result.alive = false;
    result.lift = 0;
    result.halo = 0;
    result.haloScale = 0;
    return result;
  }

  let lift: number;
  if (safeAge < TREBLE_ATTACK) {
    const progress = safeAge / TREBLE_ATTACK;
    lift = Math.sin(progress * Math.PI / 2);
  } else if (safeAge < TREBLE_ATTACK + TREBLE_HOLD) {
    lift = 1;
  } else {
    const progress = (safeAge - TREBLE_ATTACK - TREBLE_HOLD) / TREBLE_DECAY;
    lift = Math.pow(1 - clampFinite(progress, 0, 1), 2);
  }

  const haloAge = safeAge - TREBLE_ATTACK;
  if (haloAge < 0 || haloAge >= TREBLE_HALO_DURATION) {
    result.alive = true;
    result.lift = lift;
    result.halo = 0;
    result.haloScale = 0;
    return result;
  }
  const haloProgress = haloAge / TREBLE_HALO_DURATION;
  result.alive = true;
  result.lift = lift;
  result.halo = Math.sin(haloProgress * Math.PI);
  result.haloScale = 0.4 + (1 - Math.pow(1 - haloProgress, 2)) * 2.8;
  return result;
}

export function selectTreblePeakIndices(
  weights: ArrayLike<number>,
  requestedCount: number,
  gridSize: number,
  seed: number,
  target: Int32Array
): number {
  if (!Number.isInteger(gridSize) || gridSize <= 0 || target.length === 0) {
    return 0;
  }
  const cellCount = Math.min(weights.length, gridSize * gridSize);
  const count = Math.min(target.length, Math.max(0, Math.floor(requestedCount)), cellCount);
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  const minimumDistance = Math.max(2, gridSize * 0.12);
  let selectedCount = 0;

  while (selectedCount < count) {
    let bestIndex = -1;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (let index = 0; index < cellCount; index += 1) {
      const rawWeight = weights[index];
      if (!Number.isFinite(rawWeight) || rawWeight < 0) {
        continue;
      }
      if (!isSeparated(index, target, selectedCount, gridSize, minimumDistance)) {
        continue;
      }
      const weight = clampFinite(rawWeight, 0, 1);
      const score = weight + seeded(index, safeSeed + selectedCount * 101) * 0.18;
      if (score > bestScore) {
        bestIndex = index;
        bestScore = score;
      }
    }
    if (bestIndex < 0) {
      break;
    }
    target[selectedCount] = bestIndex;
    selectedCount += 1;
  }
  return selectedCount;
}

export function applyTreblePeakLift(
  buffer: Float32Array,
  gridSize: number,
  centerIndex: number,
  envelope: number,
  amplitude: number
): void {
  if (!Number.isInteger(gridSize) || gridSize <= 0 || centerIndex < 0
    || centerIndex >= Math.min(buffer.length, gridSize * gridSize)) {
    return;
  }
  const safeEnvelope = clampFinite(envelope, 0, 1);
  const safeAmplitude = Math.max(0, Number.isFinite(amplitude) ? amplitude : 0);
  if (safeEnvelope === 0 || safeAmplitude === 0) {
    return;
  }
  const radius = Math.max(2, Math.round(gridSize * 0.04));
  const centerRow = Math.floor(centerIndex / gridSize);
  const centerColumn = centerIndex % gridSize;
  const rowStart = Math.max(0, centerRow - radius);
  const rowEnd = Math.min(gridSize - 1, centerRow + radius);
  const columnStart = Math.max(0, centerColumn - radius);
  const columnEnd = Math.min(gridSize - 1, centerColumn + radius);

  for (let row = rowStart; row <= rowEnd; row += 1) {
    for (let column = columnStart; column <= columnEnd; column += 1) {
      const distance = Math.hypot(row - centerRow, column - centerColumn) / radius;
      if (distance > 1) {
        continue;
      }
      const influence = 1 - smoothstep(distance);
      const index = row * gridSize + column;
      buffer[index] = Math.max(buffer[index], influence * safeEnvelope * safeAmplitude);
    }
  }
}

function isSeparated(
  index: number,
  selected: Int32Array,
  selectedCount: number,
  gridSize: number,
  minimumDistance: number
): boolean {
  const row = Math.floor(index / gridSize);
  const column = index % gridSize;
  for (let selectedIndex = 0; selectedIndex < selectedCount; selectedIndex += 1) {
    const other = selected[selectedIndex];
    if (other === index) {
      return false;
    }
    const otherRow = Math.floor(other / gridSize);
    const otherColumn = other % gridSize;
    if (Math.hypot(row - otherRow, column - otherColumn) < minimumDistance) {
      return false;
    }
  }
  return true;
}

function seeded(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function smoothstep(value: number): number {
  const t = clampFinite(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
