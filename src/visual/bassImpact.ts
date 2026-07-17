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

const ENGAGE = 0.5;
const RELEASE = 0.32;
const COOLDOWN = 0.45;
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
  if (!state.armed || energy < ENGAGE || time - state.lastTriggerAt + Number.EPSILON * 8 < COOLDOWN) {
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
  target?: BassImpactEnvelope
): BassImpactEnvelope {
  const safeAge = Number.isFinite(age) && age > 0 ? age : 0;
  const result = target ?? emptyEnvelope();
  if (safeAge >= EXPIRES_AT) {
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
    : clampFinite((safeAge - IMPACT_AT) / (EXPIRES_AT - IMPACT_AT), 0, 1);
  result.ringOpacity = safeAge < IMPACT_AT
    ? 0
    : Math.sin(result.ringProgress * Math.PI) * (1 - result.ringProgress * 0.25);
  result.surfaceWave = result.ringOpacity * (1 - result.ringProgress * 0.35);
  return result;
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

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
