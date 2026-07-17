import { describe, expect, it } from 'vitest';
import {
  advanceTempoTracker,
  createTempoTrackerState,
  mapBeatIntervalToImpactDuration,
  mapBeatIntervalToLightSpeed
} from '../src/visual/tempoTracker';

describe('tempo tracker', () => {
  it('triggers on a supported beat rising edge without repeating on a held pulse', () => {
    const state = createTempoTrackerState();

    expect(advanceTempoTracker(state, 0.7, 0.35, 1, true).trigger).toBe(true);
    expect(advanceTempoTracker(state, 0.8, 0.7, 1.1, true).trigger).toBe(false);
    advanceTempoTracker(state, 0.1, 0.35, 1.2, true);
    expect(advanceTempoTracker(state, 0.75, 0.35, 1.6, true).trigger).toBe(true);
  });

  it('requires bass support and respects the dynamic protection interval', () => {
    const state = createTempoTrackerState();

    expect(advanceTempoTracker(state, 0.8, 0.23, 1, true).trigger).toBe(false);
    advanceTempoTracker(state, 0.1, 0.4, 1.1, true);
    expect(advanceTempoTracker(state, 0.8, 0.4, 1.2, true).trigger).toBe(true);
    advanceTempoTracker(state, 0.1, 0.4, 1.25, true);
    expect(advanceTempoTracker(state, 0.8, 0.4, 1.35, true).trigger).toBe(false);
  });

  it('stays safe when disabled or given invalid values', () => {
    const state = createTempoTrackerState();
    const target = { state, trigger: false, beatInterval: 0 };

    expect(advanceTempoTracker(state, 1, 1, 1, false, target)).toBe(target);
    expect(target.trigger).toBe(false);
    const invalid = advanceTempoTracker(
      state,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NaN,
      true,
      target
    );
    expect(Object.values(invalid.state).every((value) => typeof value === 'boolean' || Number.isFinite(value))).toBe(true);
  });
});

describe('tempo mappings', () => {
  it('maps fast beats to faster impact waves and faster bounded lights', () => {
    expect(mapBeatIntervalToImpactDuration(0.3))
      .toBeLessThan(mapBeatIntervalToImpactDuration(0.9));
    expect(mapBeatIntervalToImpactDuration(0.01)).toBeGreaterThanOrEqual(0.65);
    expect(mapBeatIntervalToImpactDuration(5)).toBeLessThanOrEqual(1.6);
    expect(mapBeatIntervalToLightSpeed(0.3))
      .toBeGreaterThan(mapBeatIntervalToLightSpeed(0.9));
    expect(mapBeatIntervalToLightSpeed(0)).toBeLessThanOrEqual(0.65);
  });
});
