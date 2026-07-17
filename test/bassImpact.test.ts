import { describe, expect, it } from 'vitest';
import {
  advanceBassImpact,
  createBassImpactState,
  sampleBassImpactEnvelope
} from '../src/visual/bassImpact';

describe('bass impact gate', () => {
  it('triggers once on the engage crossing and waits for release', () => {
    const state = createBassImpactState();

    expect(advanceBassImpact(state, 0.5, 1, true).trigger).toBe(true);
    expect(advanceBassImpact(state, 0.9, 1.8, true).trigger).toBe(false);
    expect(advanceBassImpact(state, 0.4, 2.2, true).trigger).toBe(false);
    expect(state.armed).toBe(false);

    advanceBassImpact(state, 0.31, 2.3, true);
    expect(state.armed).toBe(true);
    expect(advanceBassImpact(state, 0.7, 2.31, true).trigger).toBe(true);
  });

  it('enforces cooldown after release and reuses the caller decision', () => {
    const state = createBassImpactState();
    const target = { state, trigger: false };

    expect(advanceBassImpact(state, 0.8, 1, true, target)).toBe(target);
    advanceBassImpact(state, 0.2, 1.1, true, target);
    expect(advanceBassImpact(state, 0.8, 1.3, true, target).trigger).toBe(false);
    expect(advanceBassImpact(state, 0.8, 1.45, true, target).trigger).toBe(true);
  });

  it('stays safe while disabled or given non-finite values', () => {
    const disabled = advanceBassImpact(createBassImpactState(), 1, 1, false);
    const invalid = advanceBassImpact(createBassImpactState(), Number.NaN, Number.POSITIVE_INFINITY, true);

    expect(disabled.trigger).toBe(false);
    expect(disabled.state.armed).toBe(true);
    expect(invalid.trigger).toBe(false);
    expect(Number.isFinite(invalid.state.lastTriggerAt)).toBe(true);
    expect(Number.isFinite(invalid.state.pulseIndex)).toBe(true);
  });
});

describe('bass impact animation', () => {
  it('falls, flashes at impact, expands a ring, and expires by 0.9 seconds', () => {
    const falling = sampleBassImpactEnvelope(0.08);
    const impact = sampleBassImpactEnvelope(0.2);
    const expanding = sampleBassImpactEnvelope(0.5);
    const expired = sampleBassImpactEnvelope(0.9);

    expect(falling.beamProgress).toBeGreaterThan(0);
    expect(falling.beamProgress).toBeLessThan(1);
    expect(falling.beamOpacity).toBeGreaterThan(0);
    expect(impact.flash).toBeGreaterThan(0);
    expect(impact.ringProgress).toBeGreaterThanOrEqual(0);
    expect(expanding.ringProgress).toBeGreaterThan(impact.ringProgress);
    expect(expanding.ringOpacity).toBeGreaterThan(0);
    expect(expanding.surfaceWave).toBeGreaterThan(0);
    expect(expired.alive).toBe(false);
    expect(expired.beamOpacity).toBe(0);
    expect(expired.ringOpacity).toBe(0);
  });

  it('reuses a caller-provided envelope without allocating', () => {
    const target = {
      alive: false,
      beamProgress: 0,
      beamOpacity: 0,
      flash: 0,
      ringProgress: 0,
      ringOpacity: 0,
      surfaceWave: 0
    };

    expect(sampleBassImpactEnvelope(0.32, target)).toBe(target);
    expect(target.alive).toBe(true);
    expect(target.ringOpacity).toBeGreaterThan(0);
  });
});
