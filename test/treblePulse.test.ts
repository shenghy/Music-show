import { describe, expect, it } from 'vitest';
import {
  applyTreblePeakLift,
  advanceTreblePulse,
  createTreblePulseState,
  sampleTreblePeakEnvelope,
  selectTreblePeakIndices
} from '../src/visual/treblePulse';

describe('treble pulse gate', () => {
  it('triggers on entry and repeats every 0.45 seconds while armed', () => {
    const state = createTreblePulseState();
    const entered = advanceTreblePulse(state, 0.7, 1, true);

    expect(entered.trigger).toBe(true);
    expect(entered.peakCount).toBe(3);
    expect(advanceTreblePulse(state, 0.7, 1.3, true).trigger).toBe(false);
    expect(advanceTreblePulse(state, 0.7, 1.45, true).trigger).toBe(true);
  });

  it('uses hysteresis and rearms only below the release threshold', () => {
    const state = createTreblePulseState();
    advanceTreblePulse(state, 0.8, 1, true);

    const held = advanceTreblePulse(state, 0.4, 1.45, true);
    expect(held.trigger).toBe(true);
    const released = advanceTreblePulse(state, 0.3, 1.6, true);
    expect(released.state.active).toBe(false);
    expect(advanceTreblePulse(state, 0.51, 2.2, true).trigger).toBe(false);
    expect(advanceTreblePulse(state, 0.7, 2.3, true).trigger).toBe(true);
  });

  it('maps high-frequency energy to two, three, or four peaks', () => {
    expect(advanceTreblePulse(createTreblePulseState(), 0.52, 1, true).peakCount).toBe(2);
    expect(advanceTreblePulse(createTreblePulseState(), 0.7, 1, true).peakCount).toBe(3);
    expect(advanceTreblePulse(createTreblePulseState(), 0.9, 1, true).peakCount).toBe(4);
  });

  it('does not trigger while disabled and sanitizes non-finite input', () => {
    const disabled = advanceTreblePulse(createTreblePulseState(), 1, 1, false);
    const invalid = advanceTreblePulse(createTreblePulseState(), Number.NaN, Number.NaN, true);

    expect(disabled.trigger).toBe(false);
    expect(disabled.state.active).toBe(false);
    expect(invalid.trigger).toBe(false);
    expect(typeof invalid.state.active).toBe('boolean');
    expect(Number.isFinite(invalid.state.lastTriggerAt)).toBe(true);
    expect(Number.isFinite(invalid.state.pulseIndex)).toBe(true);
  });
});

describe('treble peak animation', () => {
  it('rises, reaches the apex halo, and expires after falling', () => {
    const start = sampleTreblePeakEnvelope(0);
    const apex = sampleTreblePeakEnvelope(0.15);
    const halo = sampleTreblePeakEnvelope(0.22);
    const expired = sampleTreblePeakEnvelope(0.92);

    expect(start.lift).toBe(0);
    expect(start.halo).toBe(0);
    expect(apex.lift).toBeCloseTo(1, 6);
    expect(halo.halo).toBeGreaterThan(0);
    expect(halo.haloScale).toBeGreaterThan(0.4);
    expect(expired.alive).toBe(false);
    expect(expired.lift).toBe(0);
  });

  it('reuses a caller-provided envelope target in the animation loop', () => {
    const target = { alive: false, lift: 0, halo: 0, haloScale: 0 };
    const result = sampleTreblePeakEnvelope(0.22, target);

    expect(result).toBe(target);
    expect(target.alive).toBe(true);
    expect(target.halo).toBeGreaterThan(0);
  });

  it('selects deterministic, unique, spatially separated weighted hotspots', () => {
    const weights = Float32Array.from({ length: 12 * 12 }, (_, index) => index / 143);
    const first = new Int32Array(4);
    const second = new Int32Array(4);
    const firstCount = selectTreblePeakIndices(weights, 3, 12, 7, first);
    const secondCount = selectTreblePeakIndices(weights, 3, 12, 7, second);

    expect(firstCount).toBe(3);
    expect(secondCount).toBe(3);
    expect([...first.slice(0, firstCount)]).toEqual([...second.slice(0, secondCount)]);
    expect(new Set(first.slice(0, firstCount)).size).toBe(3);
    for (let left = 0; left < firstCount; left += 1) {
      for (let right = left + 1; right < firstCount; right += 1) {
        const rowDistance = Math.abs(Math.floor(first[left] / 12) - Math.floor(first[right] / 12));
        const columnDistance = Math.abs(first[left] % 12 - first[right] % 12);
        expect(Math.hypot(rowDistance, columnDistance)).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('skips negative masked hotspots used by active peaks', () => {
    const weights = new Float32Array(8 * 8);
    weights.fill(-1);
    weights[19] = 1;
    const selected = new Int32Array(4);

    const count = selectTreblePeakIndices(weights, 3, 8, 4, selected);

    expect(count).toBe(1);
    expect(selected[0]).toBe(19);
  });

  it('adds a smooth local lift without touching distant cells', () => {
    const lift = new Float32Array(12 * 12);
    applyTreblePeakLift(lift, 12, 6 * 12 + 6, 1, 9);

    expect(lift[6 * 12 + 6]).toBeCloseTo(9, 5);
    expect(lift[6 * 12 + 7]).toBeGreaterThan(0);
    expect(lift[6 * 12 + 7]).toBeLessThan(lift[6 * 12 + 6]);
    expect(lift[0]).toBe(0);
    expect([...lift].every(Number.isFinite)).toBe(true);
  });
});
