export type TempoTrackerState = {
  pulseHigh: boolean;
  lastBeatAt: number;
  beatInterval: number;
  beatIndex: number;
};

export type TempoDecision = {
  state: TempoTrackerState;
  trigger: boolean;
  beatInterval: number;
};

const BEAT_ENGAGE = 0.42;
const BEAT_RELEASE = 0.2;
const BASS_SUPPORT = 0.24;
const DEFAULT_INTERVAL = 0.62;

export function createTempoTrackerState(): TempoTrackerState {
  return {
    pulseHigh: false,
    lastBeatAt: -1,
    beatInterval: DEFAULT_INTERVAL,
    beatIndex: 0
  };
}

export function advanceTempoTracker(
  state: TempoTrackerState,
  beatPulse: number,
  bassEnergy: number,
  elapsed: number,
  enabled: boolean,
  target?: TempoDecision
): TempoDecision {
  const pulse = clampFinite(beatPulse, 0, 1);
  const bass = clampFinite(bassEnergy, 0, 1);
  const time = Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : 0;
  const result = target ?? { state, trigger: false, beatInterval: state.beatInterval };
  result.state = state;
  result.trigger = false;

  if (time < state.lastBeatAt) {
    state.lastBeatAt = -1;
    state.pulseHigh = false;
  }
  if (!enabled) {
    state.pulseHigh = false;
    result.beatInterval = state.beatInterval;
    return result;
  }
  if (pulse <= BEAT_RELEASE) {
    state.pulseHigh = false;
  }
  const rising = !state.pulseHigh && pulse >= BEAT_ENGAGE;
  if (!rising) {
    result.beatInterval = state.beatInterval;
    return result;
  }
  state.pulseHigh = true;
  if (bass < BASS_SUPPORT) {
    result.beatInterval = state.beatInterval;
    return result;
  }

  const cooldown = clampFinite(state.beatInterval * 0.55, 0.22, 0.65);
  if (state.lastBeatAt >= 0 && time - state.lastBeatAt < cooldown) {
    result.beatInterval = state.beatInterval;
    return result;
  }
  if (state.lastBeatAt >= 0) {
    const measured = clampFinite(time - state.lastBeatAt, 0.28, 1.1);
    state.beatInterval = clampFinite(
      state.beatInterval * 0.65 + measured * 0.35,
      0.28,
      1.1
    );
  }
  state.lastBeatAt = time;
  state.beatIndex += 1;
  result.trigger = true;
  result.beatInterval = state.beatInterval;
  return result;
}

export function mapBeatIntervalToImpactDuration(interval: number): number {
  const safeInterval = clampFinite(interval, 0.28, 1.1);
  return clampFinite(safeInterval * 1.75, 0.65, 1.6);
}

export function mapBeatIntervalToLightSpeed(interval: number): number {
  const safeInterval = clampFinite(interval, 0.28, 1.1);
  return clampFinite(0.18 + (1.1 - safeInterval) * 0.62, 0.18, 0.65);
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
