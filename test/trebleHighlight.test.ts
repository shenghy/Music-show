import { describe, expect, it } from 'vitest';
import { advanceGpuColumnHeightState } from '../src/visual/gpuTerrain';
import {
  TREBLE_HIGHLIGHT_IGNITION,
  mapTrebleHighlightTriggerHeight,
  sampleTrebleHighlightAppearance,
  sampleTrebleHighlightTargetHeight,
  shouldLatchTrebleHighlight
} from '../src/visual/trebleHighlight';
import { sampleTreblePeakEnvelope } from '../src/visual/treblePulse';

describe('guaranteed treble highlight ignition', () => {
  it('maps every persisted setting to a reachable world-space height', () => {
    expect(mapTrebleHighlightTriggerHeight(0.4)).toBe(10);
    expect(mapTrebleHighlightTriggerHeight(0.75)).toBeCloseTo(16.363636, 5);
    expect(mapTrebleHighlightTriggerHeight(0.95)).toBe(20);
  });

  it('maps the authored peak envelope to the full one-to-twenty target range', () => {
    expect(sampleTrebleHighlightTargetHeight(0)).toBe(1);
    expect(sampleTrebleHighlightTargetHeight(0.5)).toBe(10.5);
    expect(sampleTrebleHighlightTargetHeight(1)).toBe(20);
  });

  it('requires both accepted treble energy and the mapped height', () => {
    const triggerHeight = mapTrebleHighlightTriggerHeight(0.75);

    expect(shouldLatchTrebleHighlight(triggerHeight + 1, 0.75, 0.51, 1)).toBe(false);
    expect(shouldLatchTrebleHighlight(triggerHeight - 0.01, 0.75, 0.52, 1)).toBe(false);
    expect(shouldLatchTrebleHighlight(triggerHeight, 0.75, 0.52, 1)).toBe(true);
    expect(shouldLatchTrebleHighlight(triggerHeight + 1, 0.75, 0.8, 0)).toBe(false);
  });

  it('guarantees default ignition within 0.15 seconds for every motion seed', () => {
    const triggerHeight = mapTrebleHighlightTriggerHeight(0.75);

    for (const seed of [0, 0.25, 0.5, 0.75, 1]) {
      let state = { height: 1, peakRelease: false, driveEnvelope: 0 };
      let ignitionTime = Number.POSITIVE_INFINITY;
      for (let frame = 0; frame <= 9; frame += 1) {
        const age = frame / 60;
        const envelope = sampleTreblePeakEnvelope(age).lift;
        state = advanceGpuColumnHeightState(
          state,
          sampleTrebleHighlightTargetHeight(envelope),
          1 / 60,
          0.5,
          seed,
          false
        );
        if (shouldLatchTrebleHighlight(state.height, 0.75, 0.52, envelope)) {
          ignitionTime = age;
          break;
        }
      }
      expect(ignitionTime).toBeLessThanOrEqual(0.15);
      expect(state.height).toBeGreaterThanOrEqual(triggerHeight);
    }
  });

  it('keeps the top core brighter than a visible body without exceeding its cap', () => {
    const ignition = sampleTrebleHighlightAppearance({
      height: mapTrebleHighlightTriggerHeight(0.75),
      threshold: 0.75,
      latched: true,
      trebleEnergy: 0.52,
      columnY: 1
    });
    const strong = sampleTrebleHighlightAppearance({
      height: 24,
      threshold: 0.75,
      latched: true,
      trebleEnergy: 1,
      columnY: 1
    });

    expect(ignition.bodyMix).toBeGreaterThanOrEqual(0.28);
    expect(ignition.topCoreRadiance).toBeGreaterThanOrEqual(0.9);
    expect(ignition.topCoreRadiance).toBeGreaterThan(ignition.bodyMix);
    expect(strong.topCoreRadiance).toBeLessThanOrEqual(1.2);
    expect(strong.topCoreRadiance).toBeGreaterThan(ignition.topCoreRadiance);
  });

  it('fades a latched body with height and clears unlatched or invalid samples', () => {
    const high = sampleTrebleHighlightAppearance({
      height: 18,
      threshold: 0.75,
      latched: true,
      trebleEnergy: 0.2,
      columnY: 0.5
    });
    const low = sampleTrebleHighlightAppearance({
      height: 4,
      threshold: 0.75,
      latched: true,
      trebleEnergy: 0.2,
      columnY: 0.5
    });
    const off = sampleTrebleHighlightAppearance({
      height: Number.NaN,
      threshold: Number.NaN,
      latched: false,
      trebleEnergy: Number.POSITIVE_INFINITY,
      columnY: Number.NaN
    });

    expect(high.bodyMix).toBeGreaterThan(low.bodyMix);
    expect(low.bodyMix).toBeGreaterThan(0);
    expect(off).toEqual({ bodyMix: 0, topMix: 0, topCoreRadiance: 0 });
    expect(Object.values(high).every(Number.isFinite)).toBe(true);
    expect(TREBLE_HIGHLIGHT_IGNITION.restClearance).toBe(1.01);
  });
});
