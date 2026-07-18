import { describe, expect, it } from 'vitest';
import {
  BASS_IMPACT_BEAM_CORE,
  BASS_IMPACT_MAX_WAVES,
  BASS_IMPACT_WAVE_STRIDE,
  advanceBassImpact,
  createBassImpactProfile,
  mixBassImpactColor,
  mixImpactMusicStrength,
  createBassImpactState,
  readBassImpactWave,
  sampleEllipticalDistance,
  sampleImpactHeightVariation,
  sampleBassGridColorCrest,
  sampleBassGridWave,
  sampleBassImpactEnvelope,
  selectBassImpactIndex,
  selectBassImpactPalette,
  writeBassImpactWaves
} from '../src/visual/bassImpact';

describe('bass impact gate', () => {
  it('triggers once at two fifths and does not repeat while bass stays high', () => {
    const state = createBassImpactState();

    expect(advanceBassImpact(state, 0.39, 1, true).trigger).toBe(false);
    expect(advanceBassImpact(state, 0.4, 1.01, true).trigger).toBe(true);
    expect(advanceBassImpact(state, 0.9, 2, true).trigger).toBe(false);
    expect(state.armed).toBe(false);
  });

  it('rearams only after bass releases to 0.3', () => {
    const state = createBassImpactState();
    const target = { state, trigger: false };

    expect(advanceBassImpact(state, 0.4, 1, true, target)).toBe(target);
    expect(advanceBassImpact(state, 0.31, 1.4, true, target).trigger).toBe(false);
    expect(state.armed).toBe(false);
    advanceBassImpact(state, 0.3, 1.5, true, target);
    expect(state.armed).toBe(true);
    expect(advanceBassImpact(state, 0.39, 1.8, true, target).trigger).toBe(false);
    expect(advanceBassImpact(state, 0.4, 1.9, true, target).trigger).toBe(true);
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
  it('writes deterministic beat-spaced elliptical waves into a fixed buffer', () => {
    expect(BASS_IMPACT_MAX_WAVES).toBe(4);
    expect(BASS_IMPACT_WAVE_STRIDE).toBe(9);

    const first = new Float32Array(BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE);
    const repeated = new Float32Array(first.length);
    const count = writeBassImpactWaves(31, 0.5, first);

    expect(count).toBeGreaterThanOrEqual(1);
    expect(count).toBeLessThanOrEqual(4);
    expect(writeBassImpactWaves(31, 0.5, repeated)).toBe(count);
    expect(Array.from(repeated)).toEqual(Array.from(first));
    expect(readBassImpactWave(first, 0).delay).toBe(0);

    for (let index = 0; index < count; index += 1) {
      const wave = readBassImpactWave(first, index);
      expect(Math.max(wave.axisX, wave.axisY) / Math.min(wave.axisX, wave.axisY))
        .toBeGreaterThanOrEqual(1.15);
      expect(Math.max(wave.axisX, wave.axisY) / Math.min(wave.axisX, wave.axisY))
        .toBeLessThanOrEqual(1.85);
      expect(wave.rotation).toBeGreaterThanOrEqual(0);
      expect(wave.rotation).toBeLessThan(Math.PI * 2);
      expect(Math.abs(wave.offsetX)).toBeLessThanOrEqual(0.04);
      expect(Math.abs(wave.offsetY)).toBeLessThanOrEqual(0.04);
      expect(wave.radiusScale).toBeGreaterThan(0);
      expect(wave.bandScale).toBeGreaterThan(0);
      expect(Number.isFinite(wave.heightSeed)).toBe(true);
      if (index > 0) {
        expect(wave.delay).toBeGreaterThan(readBassImpactWave(first, index - 1).delay);
      }
    }
  });

  it('creates deterministic varied profiles whose duration follows tempo', () => {
    const fast = createBassImpactProfile(3, 0.32);
    const repeated = createBassImpactProfile(3, 0.32);
    const slow = createBassImpactProfile(9, 0.95);

    expect(fast).toEqual(repeated);
    expect(fast).not.toEqual(slow);
    expect(fast.duration).toBeLessThan(slow.duration);
    expect(fast.radiusScale).toBeGreaterThanOrEqual(0.18);
    expect(fast.radiusScale).toBeLessThanOrEqual(0.34);
    expect(fast.bandScale).toBeGreaterThanOrEqual(0.85);
    expect(fast.bandScale).toBeLessThanOrEqual(1.25);
  });

  it('keeps a slow impact alive longer than a fast one', () => {
    expect(sampleBassImpactEnvelope(1, 1.4).alive).toBe(true);
    expect(sampleBassImpactEnvelope(1, 0.7).alive).toBe(false);
  });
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

describe('bass grid wave sampling', () => {
  it('samples rotated ellipses and stable per-cell height variation', () => {
    const wave = {
      axisX: 1.6,
      axisY: 1,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
      delay: 0,
      radiusScale: 0.3,
      bandScale: 1,
      heightSeed: 9
    };

    expect(sampleEllipticalDistance(16, 0, wave))
      .toBeCloseTo(sampleEllipticalDistance(0, 10, wave), 5);
    expect(sampleEllipticalDistance(12, 4, { ...wave, rotation: Math.PI / 2 }))
      .not.toBe(sampleEllipticalDistance(12, 4, wave));

    const variation = sampleImpactHeightVariation(100, 9, 1.2);
    expect(variation).toBeGreaterThanOrEqual(0.6);
    expect(variation).toBeLessThanOrEqual(1.4);
    expect(variation).toBe(sampleImpactHeightVariation(100, 9, 1.2));
    expect(variation).not.toBe(sampleImpactHeightVariation(101, 9, 1.2));
  });

  it('raises live impact strength with current music energy while retaining the trigger', () => {
    const strong = mixImpactMusicStrength(0.8, 0.9, 0.8);
    const weak = mixImpactMusicStrength(0.8, 0.1, 0.1);

    expect(strong).toBeGreaterThan(weak);
    expect(mixImpactMusicStrength(1, 0, 0)).toBeCloseTo(0.4);
    expect([
      mixImpactMusicStrength(Number.NaN, Infinity, -Infinity),
      mixImpactMusicStrength(4, 4, 4)
    ].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)).toBe(true);
  });

  it('forms a leading primary wave and a delayed secondary wave', () => {
    const primary = sampleBassGridWave(15, 100, 0.5, 1);
    const secondary = sampleBassGridWave(11.7, 100, 0.5, 1);

    expect(primary.primary).toBeGreaterThan(0.8);
    expect(primary.primary).toBeGreaterThan(primary.secondary);
    expect(secondary.secondary).toBeGreaterThan(0.8);
    expect(secondary.secondary).toBeGreaterThan(secondary.primary);
    expect(primary.lift).toBeGreaterThan(0);
    expect(secondary.lift).toBeGreaterThan(0);
    expect(primary.glow).toBeGreaterThan(0.7);
    expect(sampleBassGridWave(45, 100, 0.5, 1).glow).toBe(0);
  });

  it('limits impact color to a two-to-four-column band around the crest', () => {
    const crestRadius = 0.5 * 184 * 0.3;

    expect(sampleBassGridColorCrest(crestRadius, 184, 0.5, 1).glow).toBeGreaterThan(0.9);
    expect(sampleBassGridColorCrest(crestRadius - 1.5, 184, 0.5, 1).glow).toBeGreaterThan(0);
    expect(sampleBassGridColorCrest(crestRadius + 1.5, 184, 0.5, 1).glow).toBeGreaterThan(0);
    expect(sampleBassGridColorCrest(crestRadius - 1.7, 184, 0.5, 1).glow).toBe(0);
    expect(sampleBassGridColorCrest(crestRadius + 1.7, 184, 0.5, 1).glow).toBe(0);
  });

  it('does not narrow the existing impact lift animation', () => {
    const crestRadius = 0.5 * 184 * 0.3;
    const outsideColorBand = crestRadius + 1.7;

    expect(sampleBassGridColorCrest(outsideColorBand, 184, 0.5, 1).glow).toBe(0);
    expect(sampleBassGridWave(outsideColorBand, 184, 0.5, 1).lift).toBeGreaterThan(0);
  });

  it('reuses and sanitizes the narrow color crest sample', () => {
    const target = { lift: 4, primary: 4, secondary: 4, glow: 4 };
    const result = sampleBassGridColorCrest(Number.NaN, 0, Infinity, Number.NaN, target);

    expect(result).toBe(target);
    expect(result).toEqual({ lift: 0, primary: 0, secondary: 0, glow: 0 });
  });

  it('leaves distant cells untouched and sanitizes invalid values', () => {
    const distant = sampleBassGridWave(44, 100, 0.5, 1);
    const invalid = sampleBassGridWave(Number.NaN, 0, Number.POSITIVE_INFINITY, Number.NaN);

    expect(distant).toEqual({ lift: 0, primary: 0, secondary: 0, glow: 0 });
    expect(Object.values(invalid).every(Number.isFinite)).toBe(true);
    expect(Object.values(invalid).every((value) => value >= 0 && value <= 1)).toBe(true);
  });

  it('reuses a caller-provided wave sample target', () => {
    const target = { lift: 0, primary: 0, secondary: 0, glow: 0 };
    const result = sampleBassGridWave(15, 100, 0.5, 0.75, target);

    expect(result).toBe(target);
    expect(target.lift).toBeGreaterThan(0);
    expect(target.lift).toBeLessThanOrEqual(1);
  });
});

describe('bass impact art direction', () => {
  it('interpolates the configured impact color from center to edge', () => {
    expect(mixBassImpactColor(0x24105e, 0x6329b8, 0)).toBe(0x24105e);
    expect(mixBassImpactColor(0x24105e, 0x6329b8, 1)).toBe(0x6329b8);
    expect(mixBassImpactColor(0x000000, 0xffffff, 0.5)).toBe(0x808080);
    expect(mixBassImpactColor(0x24105e, 0x6329b8, -2)).toBe(0x24105e);
    expect(mixBassImpactColor(0x24105e, 0x6329b8, 8)).toBe(0x6329b8);
    expect(mixBassImpactColor(0x24105e, 0x6329b8, Number.NaN)).toBe(0x24105e);
  });

  it('keeps every impact color dark amethyst without a near-white channel mix', () => {
    const isDarkAmethyst = (color: number) => {
      const red = color >> 16 & 0xff;
      const green = color >> 8 & 0xff;
      const blue = color & 0xff;
      return blue > red
        && blue > green
        && Math.max(red, green, blue) < 210
        && Math.max(red, green, blue) - Math.min(red, green, blue) > 45;
    };

    for (const theme of ['violet', 'abyss', 'magma'] as const) {
      for (let pulse = 1; pulse <= 12; pulse += 1) {
        const palette = selectBassImpactPalette(theme, pulse);
        expect([palette.start, palette.end, palette.ring].every(isDarkAmethyst)).toBe(true);
      }
    }
    expect(isDarkAmethyst(BASS_IMPACT_BEAM_CORE)).toBe(true);
  });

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

  it('constrains impact selection to the middle rear region', () => {
    const weights = new Float32Array(20 * 20).fill(1);
    const region = { minU: 0.2, maxU: 0.8, minV: 0.48, maxV: 0.72 };
    const selected = selectBassImpactIndex(weights, 20, 8, new Int32Array(0), 0, region);
    const u = (selected % 20 + 0.5) / 20;
    const v = (Math.floor(selected / 20) + 0.5) / 20;

    expect(u).toBeGreaterThanOrEqual(region.minU);
    expect(u).toBeLessThanOrEqual(region.maxU);
    expect(v).toBeGreaterThanOrEqual(region.minV);
    expect(v).toBeLessThanOrEqual(region.maxV);
  });
});
