import { describe, expect, it } from 'vitest';
import {
  advanceBassImpact,
  createBassImpactState,
  sampleBassImpactEnvelope,
  selectBassImpactIndex,
  selectBassImpactPalette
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

describe('bass impact art direction', () => {
  it('returns deterministic two-color gradients and rotates pairs across pulses', () => {
    const first = selectBassImpactPalette('abyss', 1);
    const repeated = selectBassImpactPalette('abyss', 1);
    const next = selectBassImpactPalette('abyss', 2);

    expect(first).toEqual(repeated);
    expect(first.start).not.toBe(first.end);
    expect(first.ring).not.toBe(first.start);
    expect(next).not.toEqual(first);
    expect(selectBassImpactPalette('violet', 1)).not.toEqual(first);
    expect(selectBassImpactPalette('magma', 1)).not.toEqual(first);
  });

  it('selects a positive weighted cell deterministically', () => {
    const weights = new Float32Array(8 * 8);
    weights[10] = 0.35;
    weights[42] = 1;

    const selected = selectBassImpactIndex(weights, 8, 12, new Int32Array(0), 3);

    expect(selected).toBe(selectBassImpactIndex(weights, 8, 12, new Int32Array(0), 3));
    expect(weights[selected]).toBeGreaterThan(0);
  });

  it('respects active exclusions and minimum grid distance when alternatives exist', () => {
    const weights = new Float32Array(10 * 10);
    weights[55] = 1;
    weights[11] = 0.82;
    weights[88] = 0.74;
    const active = Int32Array.from([55, -1, -1]);

    const selected = selectBassImpactIndex(weights, 10, 4, active, 4);
    const rowDistance = Math.abs(Math.floor(selected / 10) - 5);
    const columnDistance = Math.abs(selected % 10 - 5);

    expect(selected).not.toBe(55);
    expect(Math.hypot(rowDistance, columnDistance)).toBeGreaterThanOrEqual(4);
    expect(weights[selected]).toBeGreaterThan(0);
  });
});
