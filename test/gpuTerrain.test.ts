import { describe, expect, it } from 'vitest';
import * as gpuTerrainModule from '../src/visual/gpuTerrain';
import {
  accumulateImpactSurfaceGlow,
  advanceGpuColumnHeight,
  advanceGpuColumnHeightState,
  decodeGpuPeakRelease,
  decodeGpuHeightState,
  encodeGpuPeakRelease,
  encodeGpuHeightState,
  isGpuSparseHeightStale,
  sampleGpuSparseHeightDelta,
  clearGpuImpactTextureData,
  createGpuImpactTextureData,
  getGpuTerrainRenderConfig,
  getNewestFirstImpactSlot,
  GPU_HEIGHT_ENCODING,
  GPU_HEIGHT_MEMORY,
  GPU_TERRAIN_APPEARANCE,
  mapGpuColumnVertexY,
  normalizeGpuColumnY,
  readPackedImpactHeat,
  sampleGpuMusicFocus,
  resolveGpuImpactActivityProbabilities,
  sampleGpuActivitySelection,
  sampleGpuCenterActivityProbability,
  sampleGpuImpactLift,
  sampleGpuImpactSurface,
  sampleGpuColumnHeight,
  sampleGpuStaticColorAmount,
  resolveViewportGridDensity,
  writeGpuImpactWave
} from '../src/visual/gpuTerrain';
import { GRID_BASE_HEIGHT } from '../src/visual/gridAppearance';

describe('GPU terrain quality policy', () => {
  it('selects about seventy percent of meteor events for highlight deterministically', () => {
    const sampleEvent = (gpuTerrainModule as unknown as {
      sampleGpuImpactHighlightEvent?: (seed: number) => boolean;
    }).sampleGpuImpactHighlightEvent;

    expect(sampleEvent).toBeTypeOf('function');
    if (!sampleEvent) return;
    const first = Array.from({ length: 10_000 }, (_, seed) => sampleEvent(seed));
    const second = Array.from({ length: 10_000 }, (_, seed) => sampleEvent(seed));
    const ratio = first.filter(Boolean).length / first.length;

    expect(second).toEqual(first);
    expect(ratio).toBeGreaterThan(0.68);
    expect(ratio).toBeLessThan(0.72);
  });

  it('round-trips envelope, impact highlight, and peak release through one alpha byte', () => {
    const helpers = gpuTerrainModule as unknown as {
      encodeGpuHeightMotionAlpha?: (state: {
        driveEnvelope: number;
        impactHighlight: boolean;
        peakRelease: boolean;
      }) => number;
      decodeGpuHeightMotionAlpha?: (encoded: number) => {
        driveEnvelope: number;
        impactHighlight: boolean;
        peakRelease: boolean;
      };
    };

    expect(helpers.encodeGpuHeightMotionAlpha).toBeTypeOf('function');
    expect(helpers.decodeGpuHeightMotionAlpha).toBeTypeOf('function');
    if (!helpers.encodeGpuHeightMotionAlpha || !helpers.decodeGpuHeightMotionAlpha) return;
    for (const state of [
      { driveEnvelope: 0.37, impactHighlight: false, peakRelease: false },
      { driveEnvelope: 0.72, impactHighlight: true, peakRelease: false },
      { driveEnvelope: 0.48, impactHighlight: true, peakRelease: true }
    ]) {
      const decoded = helpers.decodeGpuHeightMotionAlpha(
        helpers.encodeGpuHeightMotionAlpha(state)
      );
      expect(decoded.driveEnvelope).toBeCloseTo(state.driveEnvelope, 1);
      expect(decoded.impactHighlight).toBe(state.impactHighlight);
      expect(decoded.peakRelease).toBe(state.peakRelease);
    }
  });

  it('keeps meteor highlight latched until the pillar fully returns to rest', () => {
    type HighlightState = {
      height: number;
      peakRelease: boolean;
      driveEnvelope: number;
      impactHighlight: boolean;
    };
    const advance = advanceGpuColumnHeightState as unknown as (
      state: HighlightState,
      targetHeight: number,
      delta: number,
      beatInterval: number,
      seed: number,
      impactActive: boolean,
      impactHighlightTrigger: number
    ) => HighlightState;
    let state = advance(
      { height: GRID_BASE_HEIGHT, peakRelease: false, driveEnvelope: 0, impactHighlight: false },
      22,
      1 / 60,
      0.5,
      0.3,
      true,
      1
    );

    expect(state.impactHighlight).toBe(true);
    state = advance(state, GRID_BASE_HEIGHT, 1 / 60, 0.5, 0.3, false, 0);
    expect(state.height).toBeGreaterThan(GRID_BASE_HEIGHT);
    expect(state.impactHighlight).toBe(true);

    for (let frame = 0; frame < 240 && state.height > GRID_BASE_HEIGHT + 0.01; frame += 1) {
      state = advance(state, GRID_BASE_HEIGHT, 1 / 60, 0.5, 0.3, false, 0);
    }
    expect(state.height).toBeLessThanOrEqual(GRID_BASE_HEIGHT + 0.01);
    expect(state.impactHighlight).toBe(false);
  });

  it('reuses the highlight latch for a selected treble pillar until it reaches rest', () => {
    let state = advanceGpuColumnHeightState(
      { height: 16.5, peakRelease: false, driveEnvelope: 0, impactHighlight: false },
      20,
      1 / 60,
      0.5,
      0.4,
      false,
      1
    );
    expect(state.impactHighlight).toBe(true);

    for (let frame = 0; frame < 240 && state.height > 1.01; frame += 1) {
      state = advanceGpuColumnHeightState(state, 1, 1 / 60, 0.5, 0.4, false, 0);
      if (state.height > 1.01) expect(state.impactHighlight).toBe(true);
    }
    expect(state.height).toBeLessThanOrEqual(1.01);
    expect(state.impactHighlight).toBe(false);
  });
  it('advances remembered column height with fast attack and tempo-paced release', () => {
    const attack = advanceGpuColumnHeight(1, 9, 1 / 60, 0.5, 0.4, true);
    const release = advanceGpuColumnHeight(9, 1, 1 / 60, 0.5, 0.4, true);
    expect(attack - 1).toBeGreaterThan(9 - release);
    expect(attack).toBeGreaterThan(1);
    expect(release).toBeLessThan(9);
  });

  it('caps an actively pulsing pillar at forty and latches peak release', () => {
    const state = advanceGpuColumnHeightState(
      { height: 40, peakRelease: false, driveEnvelope: 0 },
      40,
      1 / 60,
      0.5,
      0.4,
      false
    );

    expect(state.height).toBe(40);
    expect(state.peakRelease).toBe(true);
  });

  it('limits impact rise speed by tempo without changing the normal forty-unit ceiling', () => {
    const initial = { height: GRID_BASE_HEIGHT, peakRelease: false, driveEnvelope: 0 };
    const slow = advanceGpuColumnHeightState(initial, 30, 1 / 60, 1.2, 0.4, true);
    const fast = advanceGpuColumnHeightState(initial, 30, 1 / 60, 0.25, 0.4, true);
    const normal = advanceGpuColumnHeightState(
      { height: 39.9, peakRelease: false, driveEnvelope: 0 },
      99,
      0.1,
      0.25,
      0.4,
      false
    );

    expect(slow.height - GRID_BASE_HEIGHT).toBeLessThanOrEqual(48 / 60 + 0.001);
    expect(fast.height - GRID_BASE_HEIGHT).toBeLessThanOrEqual(70 / 60 + 0.001);
    expect(fast.height).toBeGreaterThan(slow.height);
    expect(normal.height).toBeLessThanOrEqual(40);
  });

  it('continuously follows an active ocean-wave target after the onset envelope is saturated', () => {
    let state = { height: 5, peakRelease: false, driveEnvelope: 1 };
    for (let frame = 0; frame < 4; frame += 1) {
      const previousHeight = state.height;
      state = advanceGpuColumnHeightState(state, 30, 1 / 60, 0.25, 0.5, true);
      expect(state.height).toBeGreaterThan(previousHeight);
      expect(state.height - previousHeight).toBeLessThanOrEqual(70 / 60 + 0.001);
      expect(state.height).toBeLessThanOrEqual(GPU_HEIGHT_MEMORY.maximumHeight);
    }

    const released = advanceGpuColumnHeightState(
      state,
      GRID_BASE_HEIGHT,
      1 / 60,
      0.25,
      0.5,
      false
    );
    expect(released.height).toBeLessThan(state.height);
  });

  it('caps impact pillars at thirty-four while allowing ordinary pillars above it', () => {
    const impact = advanceGpuColumnHeightState(
      { height: 33.8, peakRelease: false, driveEnvelope: 0 },
      99,
      0.1,
      0.25,
      0.2,
      true
    );
    expect(impact.height).toBeLessThanOrEqual(34);
    expect(GPU_HEIGHT_MEMORY.maximumHeight).toBe(40);
    expect(GPU_HEIGHT_MEMORY.maximumHeight).toBeGreaterThan(
      GPU_HEIGHT_MEMORY.impactMaximumHeight
    );
  });

  it('releases from forty toward twenty-four quickly without an instantaneous jump', () => {
    let state = { height: 40, peakRelease: true, driveEnvelope: 0 };
    const first = advanceGpuColumnHeightState(state, 20, 1 / 60, 0.5, 0.4, false);
    expect(first.height).toBeLessThan(40);
    expect(first.height).toBeGreaterThan(34);
    expect(first.peakRelease).toBe(true);
    state = first;

    let releaseFrames = 1;
    while (state.peakRelease && releaseFrames < 120) {
      const previousHeight = state.height;
      state = advanceGpuColumnHeightState(state, 20, 1 / 60, 0.5, 0.4, false);
      expect(state.height).toBeLessThanOrEqual(previousHeight);
      expect(state.height).toBeGreaterThanOrEqual(GPU_HEIGHT_MEMORY.peakReleaseTarget);
      releaseFrames += 1;
    }

    expect(releaseFrames / 60).toBeGreaterThanOrEqual(0.3);
    expect(releaseFrames / 60).toBeLessThanOrEqual(0.5);
    expect(state.height).toBeLessThanOrEqual(GPU_HEIGHT_MEMORY.peakReleaseExit);
    expect(state.peakRelease).toBe(false);
    for (let frame = 0; frame < 8; frame += 1) {
      state = advanceGpuColumnHeightState(state, GRID_BASE_HEIGHT, 1 / 60, 0.5, 0.4, false);
    }
    const risingAgain = advanceGpuColumnHeightState(state, 20, 1 / 60, 0.5, 0.4, false);
    expect(risingAgain.height).toBeGreaterThan(state.height);
  });

  it('preserves the peak-release latch through encoded per-frame feedback', () => {
    const encodedHeight = encodeGpuHeightState(40);
    const encodedPeak = encodeGpuPeakRelease(true);
    let state = {
      height: decodeGpuHeightState(...encodedHeight),
      peakRelease: decodeGpuPeakRelease(encodedPeak),
      driveEnvelope: 0
    };
    state = advanceGpuColumnHeightState(state, 20, 1 / 60, 0.5, 0.4, false);

    expect(state.height).toBeLessThan(40);
    expect(state.height).toBeGreaterThan(34);
    expect(state.peakRelease).toBe(true);
    expect(encodeGpuPeakRelease(false)).toBe(0);
    expect(encodeGpuPeakRelease(true)).toBe(1);
  });

  it('releases taller remembered columns faster in amount and excess-height proportion', () => {
    const shortCurrent = 10;
    const tallCurrent = 35;
    const shortNext = advanceGpuColumnHeight(
      shortCurrent, GRID_BASE_HEIGHT, 1 / 60, 0.5, 0.4, false
    );
    const tallNext = advanceGpuColumnHeight(
      tallCurrent, GRID_BASE_HEIGHT, 1 / 60, 0.5, 0.4, false
    );
    const shortRelease = shortCurrent - shortNext;
    const tallRelease = tallCurrent - tallNext;

    expect(tallRelease).toBeGreaterThan(shortRelease);
    expect(tallRelease / (tallCurrent - GRID_BASE_HEIGHT))
      .toBeGreaterThan(shortRelease / (shortCurrent - GRID_BASE_HEIGHT));
  });

  it('keeps encoded peak release consistent across frame rates', () => {
    const releasePeak = (fps: number) => {
      let state = { height: 40, peakRelease: true, driveEnvelope: 0 };
      let frames = 0;
      while (state.peakRelease && frames < fps * 2) {
        state = advanceGpuColumnHeightState(state, 20, 1 / fps, 0.5, 0.6, false);
        const encoded = encodeGpuHeightState(state.height);
        state = {
          height: decodeGpuHeightState(...encoded),
          peakRelease: decodeGpuPeakRelease(encodeGpuPeakRelease(state.peakRelease)),
          driveEnvelope: state.driveEnvelope
        };
        frames += 1;
      }
      return { height: state.height, seconds: frames / fps };
    };
    const release = (fps: number) => {
      let height = 40;
      for (let frame = 0; frame < fps; frame += 1) {
        height = advanceGpuColumnHeight(
          height, GRID_BASE_HEIGHT, 1 / fps, 0.5, 0.6, false
        );
        height = decodeGpuHeightState(...encodeGpuHeightState(height));
      }
      return height;
    };
    const peakResults = [30, 60, 120].map(releasePeak);
    const releaseResults = [30, 60, 120].map(release);

    expect(peakResults.every((result) => result.seconds >= 0.3 && result.seconds <= 0.5)).toBe(true);
    expect(Math.max(...peakResults.map((result) => result.seconds))
      - Math.min(...peakResults.map((result) => result.seconds))).toBeLessThan(0.05);
    expect(Math.max(...releaseResults) - Math.min(...releaseResults)).toBeLessThan(0.08);
  });

  it('sanitizes remembered column height and enforces the forty-unit ceiling', () => {
    expect(advanceGpuColumnHeight(Number.NaN, 12, 1 / 60, 0.5, 0.4, false))
      .toBeGreaterThan(GRID_BASE_HEIGHT);
    expect(advanceGpuColumnHeight(12, Infinity, 1 / 60, 0.5, 0.4, false))
      .toBeLessThan(12);
    expect(advanceGpuColumnHeight(12, GRID_BASE_HEIGHT, Number.NaN, 0.5, 0.4, false))
      .toBe(12);
    const extreme = advanceGpuColumnHeight(20, Number.MAX_VALUE, 1 / 60, 0.5, 1, true);
    expect(Number.isFinite(extreme)).toBe(true);
    expect(extreme).toBeGreaterThan(20);
    expect(extreme).toBeLessThanOrEqual(40);
    expect(advanceGpuColumnHeight(39.8, 99, 1, 0.5, 1, true)).toBeLessThanOrEqual(40);
  });

  it('round-trips growing remembered heights through non-saturating RGB24 encoding', () => {
    expect(GPU_HEIGHT_ENCODING).toEqual({ scale: 20, maxPacked: 16777214 });
    let previousDecoded = -1;
    for (const height of [0, 1, 20, 30, 40]) {
      const encoded = encodeGpuHeightState(height);
      expect(encoded).toHaveLength(3);
      expect(encoded.every((value) => value >= 0 && value <= 1)).toBe(true);
      const packed = Math.round(encoded[0] * 255) * 65536
        + Math.round(encoded[1] * 255) * 256
        + Math.round(encoded[2] * 255);
      expect(packed).toBeLessThan(16777215);
      const decoded = decodeGpuHeightState(...encoded);
      expect(decoded).toBeGreaterThan(previousDecoded);
      expect(Math.abs(decoded - height)).toBeLessThan(0.5);
      previousDecoded = decoded;
    }
  });

  it('turns sustained audio into a pulse that falls instead of growing monotonically', () => {
    let state = { height: GRID_BASE_HEIGHT, peakRelease: false, driveEnvelope: 0 };
    const heights: number[] = [];

    for (let frame = 0; frame < 90; frame += 1) {
      state = advanceGpuColumnHeightState(state, 20, 1 / 60, 0.5, 0.35, false);
      heights.push(state.height);
    }

    const peak = Math.max(...heights);
    expect(peak).toBeGreaterThan(GRID_BASE_HEIGHT + 4);
    expect(heights.at(-1)).toBeLessThan(peak - 2);
    expect(heights.some((height, index) => index > 0 && height < heights[index - 1])).toBe(true);
  });

  it('re-triggers a falling pillar with a stronger second impulse', () => {
    let state = { height: GRID_BASE_HEIGHT, peakRelease: false, driveEnvelope: 0 };
    const firstBase = state.height;
    state = advanceGpuColumnHeightState(state, 22, 1 / 60, 0.5, 0.2, false);
    const firstRise = state.height - firstBase;

    for (let frame = 0; frame < 8; frame += 1) {
      state = advanceGpuColumnHeightState(state, GRID_BASE_HEIGHT, 1 / 60, 0.5, 0.2, false);
    }
    const secondBase = state.height;
    state = advanceGpuColumnHeightState(state, 22, 1 / 60, 0.5, 0.2, false);
    const secondRise = state.height - secondBase;

    expect(secondBase).toBeGreaterThan(GRID_BASE_HEIGHT);
    expect(secondRise).toBeGreaterThan(firstRise * 1.4);
    expect(state.height).toBeLessThanOrEqual(40);
  });

  it('resets stale sparse overlays instead of integrating idle time into a new target', () => {
    expect(isGpuSparseHeightStale(10, -1)).toBe(true);
    expect(isGpuSparseHeightStale(10, 9.95)).toBe(false);
    expect(isGpuSparseHeightStale(10, 8)).toBe(true);
    expect(sampleGpuSparseHeightDelta(10, 9.95)).toBeCloseTo(0.05);
    expect(sampleGpuSparseHeightDelta(10, 8)).toBeCloseTo(1 / 60);
  });
  it('caps requested density by perceptible viewport size', () => {
    expect(resolveViewportGridDensity('high', 650)).toBe('low');
    expect(resolveViewportGridDensity('high', 759)).toBe('low');
    expect(resolveViewportGridDensity('high', 760)).toBe('medium');
    expect(resolveViewportGridDensity('high', 1099)).toBe('medium');
    expect(resolveViewportGridDensity('high', 1100)).toBe('high');
    expect(resolveViewportGridDensity('medium', 1200)).toBe('medium');
    expect(resolveViewportGridDensity('low', 1200)).toBe('low');
  });

  it('describes a static instanced GPU terrain path', () => {
    expect(getGpuTerrainRenderConfig()).toMatchObject({
      instanceMatrixUsage: 'static',
      perFrameColumnLoops: 0,
      perFrameMatrixBytes: 0,
      perFrameColorBytes: 0,
      impactWaveCapacity: 4,
      impactColorTransport: 'captured-uniform-array',
      gradientCoordinateSource: 'instance-local-position',
      overlayHeightSampling: 'shared-cpu-gpu-formula',
      impactRandomField: 'stable-harmonic',
      impactWaveWritePass: 'complete-before-overlay-sampling'
    });
    expect(getGpuTerrainRenderConfig().staticInstanceAttributes).toEqual([
      'gridUv', 'surfaceMask', 'motionSeed', 'drumheadWeight'
    ]);
    expect(getGpuTerrainRenderConfig().audioUniforms).toEqual([
      'terrainTime',
      'audioBass',
      'audioMid',
      'audioTreble',
      'audioBeat',
      'terrainResponseRadius',
      'terrainSensitivity',
      'terrainHeightScale',
      'terrainMotionSpeed'
    ]);
  });

  it('keeps enough gap and idle relief for individually readable columns', () => {
    expect(GPU_TERRAIN_APPEARANCE.columnCoverage).toBeGreaterThanOrEqual(0.78);
    expect(GPU_TERRAIN_APPEARANCE.columnCoverage).toBeLessThanOrEqual(0.84);
    expect(GPU_TERRAIN_APPEARANCE.idleHeight).toBeGreaterThanOrEqual(1);
  });

  it('anchors every GPU column at the sphere surface and spans the full gradient', () => {
    expect(mapGpuColumnVertexY(0, 6)).toBe(0);
    expect(mapGpuColumnVertexY(1, 6)).toBe(6);
    expect(normalizeGpuColumnY(0)).toBe(0);
    expect(normalizeGpuColumnY(1)).toBe(1);
  });

  it('samples the same elliptical impact crest used by sparse overlays', () => {
    const data = createGpuImpactTextureData();
    writeGpuImpactWave(data, 0, {
      centerU: 0.5,
      centerV: 0.5,
      progress: 0.5,
      strength: 0.8,
      radiusScale: 0.4,
      bandScale: 1,
      heightSeed: 23
    });

    expect(sampleGpuImpactLift({
      data,
      waveCount: 1,
      gridU: 0.5,
      gridV: 0.5,
      mid: 0.7,
      treble: 0.5,
      elapsed: 1,
      motionSpeed: 1
    })).toBeGreaterThan(0);
    expect(sampleGpuImpactLift({
      data,
      waveCount: 0,
      gridU: 0.5,
      gridV: 0.5,
      mid: 0.7,
      treble: 0.5,
      elapsed: 1,
      motionSpeed: 1
    })).toBe(0);

    const interior = sampleGpuImpactSurface({
      data,
      waveCount: 1,
      gridU: 0.5,
      gridV: 0.5,
      mid: 0.7,
      treble: 0.5,
      elapsed: 1,
      motionSpeed: 1
    });
    expect(interior.focus).toBeGreaterThan(0.95);
  });

  it('carries the ocean-wave motion floor into sparse CPU pillar heights', () => {
    const data = createGpuImpactTextureData();
    writeGpuImpactWave(data, 0, {
      centerU: 0.5,
      centerV: 0.5,
      progress: 0.55,
      strength: 0.82,
      radiusScale: 0.32,
      bandScale: 1,
      heightSeed: 41
    });
    const oceanMotion = Math.max(...Array.from({ length: 31 * 31 }, (_, index) => (
      sampleGpuImpactSurface({
        data,
        waveCount: 1,
        gridU: 0.3 + (index % 31) / 30 * 0.4,
        gridV: 0.3 + Math.floor(index / 31) / 30 * 0.4,
        mid: 0.4,
        treble: 0.3,
        elapsed: 1,
        motionSpeed: 1
      }).oceanMotion
    )));
    expect(oceanMotion).toBeGreaterThan(0.3);

    const baseInput = {
      elapsed: 1,
      bass: 0,
      mid: 0,
      treble: 0,
      beat: 0,
      sensitivity: 1,
      heightScale: 1,
      motionSpeed: 1,
      responseRadius: 0.85,
      drumheadWeight: 0,
      motionWeight: 0,
      motionPhase: 0,
      motionBandMix: 0,
      gridU: 0.8,
      gridV: 0.5,
      impactLift: 1,
      impactActive: true,
      impactFocus: 0,
      impactTransition: 1,
      impactArea: 0.2
    };
    const inactiveHeight = sampleGpuColumnHeight({ ...baseInput, impactOceanMotion: 0 });
    const waveBandHeight = sampleGpuColumnHeight({ ...baseInput, impactOceanMotion: 0.72 });
    expect(waveBandHeight).toBeGreaterThan(inactiveHeight + 1);
  });

  it('raises remembered pillars visibly while a strong ocean-wave crest passes', () => {
    const data = createGpuImpactTextureData();
    let state = { height: GRID_BASE_HEIGHT, peakRelease: false, driveEnvelope: 0 };
    let peak = state.height;

    for (let frame = 0; frame < 28; frame += 1) {
      writeGpuImpactWave(data, 0, {
        centerU: 0.5,
        centerV: 0.5,
        progress: 0.38 + frame / 27 * 0.34,
        strength: 0.9,
        radiusScale: 0.3,
        bandScale: 1,
        heightSeed: 41
      });
      const surface = sampleGpuImpactSurface({
        data,
        waveCount: 1,
        gridU: 0.68,
        gridV: 0.5,
        mid: 0.4,
        treble: 0.3,
        elapsed: frame / 60,
        motionSpeed: 1
      });
      const target = sampleGpuColumnHeight({
        elapsed: frame / 60,
        bass: 0.7,
        mid: 0.4,
        treble: 0.3,
        beat: 0.8,
        sensitivity: 1,
        heightScale: 1,
        motionSpeed: 1,
        responseRadius: 0.85,
        drumheadWeight: 0,
        motionWeight: 1,
        motionPhase: 0,
        motionBandMix: 0.4,
        gridU: 0.68,
        gridV: 0.5,
        impactLift: surface.lift,
        impactActive: true,
        impactFocus: surface.focus,
        impactTransition: surface.transition,
        impactArea: surface.area,
        impactOceanMotion: surface.oceanMotion,
        impactOceanHeight: surface.oceanHeight
      });
      state = advanceGpuColumnHeightState(state, target, 1 / 60, 0.5, 0.4, true);
      peak = Math.max(peak, state.height);
    }

    expect(peak).toBeGreaterThanOrEqual(8);
  });

  it('encodes bounded elliptical impact waves in a compact float texture', () => {
    const data = createGpuImpactTextureData();
    expect(data).toHaveLength(4 * 2 * 4);

    writeGpuImpactWave(data, 0, {
      centerU: 0.4,
      centerV: 0.6,
      progress: 0.35,
      strength: 0.8,
      radiusScale: 0.27,
      bandScale: 1.1,
      heightSeed: 19,
      heat: 0.65
    });

    expect([...data].every(Number.isFinite)).toBe(true);
    expect(data[0]).toBeCloseTo(0.4);
    expect(data[1]).toBeCloseTo(0.6);
    expect(data[2]).toBeCloseTo(0.35);
    expect(data[3]).toBeCloseTo(0.8);
    expect(data[4]).toBeCloseTo(0.27);
    expect(data[5]).toBeCloseTo(1.1);
    expect(data[6]).toBe(19);
    expect(data[7]).toBeCloseTo(1.65);
    expect(readPackedImpactHeat(data[7])).toBeCloseTo(0.65);

    writeGpuImpactWave(data, 1, {
      centerU: 0.5,
      centerV: 0.5,
      progress: 0.1,
      strength: 0.2,
      radiusScale: 0.2,
      bandScale: 1,
      heightSeed: 7,
      heat: 0
    });
    expect(data[15]).toBe(1);
    expect(readPackedImpactHeat(data[15])).toBe(0);

    clearGpuImpactTextureData(data);
    expect([...data].every((value) => value === 0)).toBe(true);
  });

  it('uses the newest primary wave as the stable activity allocation circle', () => {
    const data = createGpuImpactTextureData();
    const wave = {
      progress: 0.55, strength: 0.8, radiusScale: 0.3,
      bandScale: 1, heightSeed: 19, heat: 0
    };
    writeGpuImpactWave(data, 0, { ...wave, centerU: 0.35, centerV: 0.5 });
    const single = sampleGpuImpactSurface({
      data, waveCount: 1, gridU: 0.5, gridV: 0.5,
      mid: 0.5, treble: 0.5, elapsed: 1, motionSpeed: 1
    });
    writeGpuImpactWave(data, 1, { ...wave, centerU: 0.65, centerV: 0.5, heightSeed: 29 });
    const combined = sampleGpuImpactSurface({
      data, waveCount: 2, gridU: 0.5, gridV: 0.5,
      mid: 0.5, treble: 0.5, elapsed: 1, motionSpeed: 1
    });
    expect(combined.area).toBeCloseTo(single.area);
  });

  it('resets and accumulates impact surface glow by the strongest active slot', () => {
    expect(accumulateImpactSurfaceGlow(0, 0.35)).toBeCloseTo(0.35);
    expect(accumulateImpactSurfaceGlow(0.7, 0.2)).toBeCloseTo(0.7);
    expect(accumulateImpactSurfaceGlow(Number.NaN, 2)).toBe(1);
  });

  it('prioritizes newest impact slots when compact GPU capacity is full', () => {
    expect(Array.from({ length: 6 }, (_, offset) => getNewestFirstImpactSlot(3, 6, offset)))
      .toEqual([2, 1, 0, 5, 4, 3]);
    expect(Array.from({ length: 3 }, (_, offset) => getNewestFirstImpactSlot(0, 3, offset)))
      .toEqual([2, 1, 0]);
  });

  it('samples bounded audio-driven height for sparse overlay effects', () => {
    const base = {
      elapsed: 1.2,
      bass: 0.1,
      mid: 0.1,
      treble: 0.1,
      beat: 0,
      sensitivity: 1,
      heightScale: 1,
      motionSpeed: 1,
      responseRadius: 0.85,
      drumheadWeight: 0.8,
      motionWeight: 0.7,
      motionPhase: 0.4,
      motionBandMix: 0.5,
      gridU: 0.5,
      gridV: 0.5,
      impactLift: 0
    };
    const idle = sampleGpuColumnHeight(base);
    const active = sampleGpuColumnHeight({ ...base, bass: 0.9, mid: 0.8, treble: 0.7, beat: 1 });
    expect(active).toBeGreaterThan(idle);
    expect(active).toBeLessThanOrEqual(12);
    expect(Number.isFinite(sampleGpuColumnHeight({ ...base, bass: Number.NaN }))).toBe(true);
  });

  it('concentrates normal music motion around the supplied hotspot', () => {
    const hotspot = { u: 0.72, v: 0.3 };
    const focused = sampleGpuMusicFocus(hotspot.u, hotspot.v, 0.85, hotspot.u, hotspot.v);
    const geometricCenter = sampleGpuMusicFocus(0.5, 0.5, 0.85, hotspot.u, hotspot.v);
    const edge = sampleGpuMusicFocus(0.02, 0.98, 0.85, hotspot.u, hotspot.v);

    expect(focused).toBeGreaterThan(0.95);
    expect(focused).toBeGreaterThan(geometricCenter);
    expect(geometricCenter).toBeGreaterThan(edge);
  });

  it('defaults ordinary music focus to the approved unrotated stage hotspot', () => {
    const defaultHotspotV = 0.5 - 13 / (126 * 2);
    expect(sampleGpuMusicFocus(0.5, defaultHotspotV, 0.85)).toBeGreaterThan(
      sampleGpuMusicFocus(0.5, 0.78, 0.85)
    );
  });

  it('uses an active impact interior as the temporary music focus', () => {
    const base = {
      elapsed: 1.2, bass: 0.9, mid: 0.8, treble: 0.7, beat: 1,
      sensitivity: 1, heightScale: 1, motionSpeed: 1, responseRadius: 0.85,
      drumheadWeight: 0.8, motionWeight: 0.9, motionPhase: 0.4,
      motionBandMix: 0.5, gridU: 0.82, gridV: 0.5, impactLift: 0
    };
    const outsideNormal = sampleGpuColumnHeight(base);
    const insideImpact = sampleGpuColumnHeight({ ...base, impactActive: true, impactFocus: 1 });
    const outsideImpact = sampleGpuColumnHeight({ ...base, impactActive: true, impactFocus: 0 });
    expect(insideImpact).toBeGreaterThan(outsideNormal + 1);
    expect(outsideImpact).toBeLessThan(insideImpact);
  });

  it('crossfades into impact focus instead of dropping raised columns in one frame', () => {
    const base = {
      elapsed: 1.2, bass: 0.9, mid: 0.8, treble: 0.7, beat: 1,
      sensitivity: 1, heightScale: 1, motionSpeed: 1, responseRadius: 0.85,
      drumheadWeight: 0.8, motionWeight: 0.9, motionPhase: 0.4,
      motionBandMix: 0.5, gridU: 0.5, gridV: 0.54, impactLift: 0,
      impactActive: true, impactFocus: 0
    };
    const before = sampleGpuColumnHeight({ ...base, impactTransition: 0 });
    const during = sampleGpuColumnHeight({ ...base, impactTransition: 0.5 });
    const focused = sampleGpuColumnHeight({ ...base, impactTransition: 1 });
    expect(before).toBeGreaterThan(during);
    expect(during).toBeGreaterThan(focused);
  });

  it('keeps normal prominent music columns near thirty percent', () => {
    const active = Array.from({ length: 10_000 }, (_, index) =>
      sampleGpuActivitySelection((index + 0.5) / 10_000, 0.3)
    ).filter(Boolean).length;
    expect(active / 10_000).toBeCloseTo(0.3, 2);
  });

  it('concentrates ordinary music activity at the supplied hotspot with a smooth edge floor', () => {
    const hotspot = { u: 0.72, v: 0.3 };
    const center = sampleGpuCenterActivityProbability(
      hotspot.u, hotspot.v, hotspot.u, hotspot.v
    );
    const inner = sampleGpuCenterActivityProbability(0.62, 0.38, hotspot.u, hotspot.v);
    const middle = sampleGpuCenterActivityProbability(0.5, 0.5, hotspot.u, hotspot.v);
    const edge = sampleGpuCenterActivityProbability(0, 1, hotspot.u, hotspot.v);

    expect(center).toBeCloseTo(0.58);
    expect(center).toBeGreaterThan(inner);
    expect(inner).toBeGreaterThan(middle);
    expect(middle).toBeGreaterThan(edge);
    expect(edge).toBeCloseTo(0.06);
    expect(sampleGpuCenterActivityProbability(Number.NaN, Infinity)).toBeGreaterThan(0);
  });

  it('raises ordinary columns most at the supplied hotspot and least at the edge', () => {
    const hotspot = { u: 0.72, v: 0.3 };
    const base = {
      elapsed: 1.2, bass: 0.9, mid: 0.8, treble: 0.7, beat: 1,
      sensitivity: 1, heightScale: 1, motionSpeed: 1, responseRadius: 0.85,
      drumheadWeight: 0.8, motionWeight: 0.5, motionPhase: 0.4,
      motionBandMix: 0.5, impactLift: 0,
      hotspotU: hotspot.u, hotspotV: hotspot.v
    };
    const focused = sampleGpuColumnHeight({ ...base, gridU: hotspot.u, gridV: hotspot.v });
    const geometricCenter = sampleGpuColumnHeight({ ...base, gridU: 0.5, gridV: 0.5 });
    const edge = sampleGpuColumnHeight({ ...base, gridU: 0.02, gridV: 0.98 });

    expect(focused).toBeGreaterThan(geometricCenter);
    expect(geometricCenter).toBeGreaterThan(edge);
  });

  it('uses center probability only for ordinary motion while preserving impact allocation', () => {
    const impact = resolveGpuImpactActivityProbabilities(0.25);
    expect(impact.inside).toBeCloseTo(0.9);
    expect(impact.outside).toBeGreaterThan(0);
    expect(sampleGpuCenterActivityProbability(1, 1)).toBeLessThan(
      sampleGpuCenterActivityProbability(0.5, 0.5)
    );
  });

  it('uses impact activity selection from the first impact frame without center-probability mixing', () => {
    const base = {
      elapsed: 1.2, bass: 0.9, mid: 0.8, treble: 0.7, beat: 1,
      sensitivity: 1, heightScale: 1, motionSpeed: 1, responseRadius: 0.85,
      drumheadWeight: 0.8, motionWeight: 0.2, motionPhase: 0.4,
      motionBandMix: 0.5, gridU: 0.5, gridV: 0.5, impactLift: 0,
      impactFocus: 1, impactArea: 0.25
    };
    const ordinary = sampleGpuColumnHeight(base);
    const firstImpactFrame = sampleGpuColumnHeight({
      ...base,
      impactActive: true,
      impactTransition: 0.01
    });

    expect(firstImpactFrame).toBeGreaterThan(ordinary + 2);
  });

  it('keeps impact selection and lift isolated from the ordinary stage hotspot', () => {
    const base = {
      elapsed: 1.2, bass: 0.9, mid: 0.8, treble: 0.7, beat: 1,
      sensitivity: 1, heightScale: 1, motionSpeed: 1, responseRadius: 0.85,
      drumheadWeight: 0.8, motionWeight: 0.2, motionPhase: 0.4,
      motionBandMix: 0.5, gridU: 0.82, gridV: 0.5, impactLift: 0,
      impactActive: true, impactFocus: 0.42, impactTransition: 0.36, impactArea: 0.25
    };
    const firstHotspot = sampleGpuColumnHeight({ ...base, hotspotU: 0.82, hotspotV: 0.5 });
    const secondHotspot = sampleGpuColumnHeight({ ...base, hotspotU: 0.1, hotspotV: 0.9 });

    expect(firstHotspot).toBeCloseTo(secondHotspot, 10);
    expect(resolveGpuImpactActivityProbabilities(0.25)).toMatchObject({
      inside: 0.9,
      insideHeight: 1.38,
      outsideHeight: 0.68
    });
  });

  it('allocates about eighty percent of active impact columns inside the circle', () => {
    for (const area of [0.08, 0.25, 0.55, 0.8]) {
      const probabilities = resolveGpuImpactActivityProbabilities(area);
      const insideCount = Math.round(20_000 * area);
      let insideActive = 0;
      let outsideActive = 0;
      for (let index = 0; index < 20_000; index += 1) {
        const seed = (index * 0.61803398875) % 1;
        const inside = index < insideCount;
        if (sampleGpuActivitySelection(
          seed,
          inside ? probabilities.inside : probabilities.outside
        )) {
          if (inside) insideActive += 1;
          else outsideActive += 1;
        }
      }
      const share = insideActive / (insideActive + outsideActive);
      expect(share).toBeGreaterThan(0.77);
      expect(share).toBeLessThan(0.83);
      expect(probabilities.insideHeight).toBeGreaterThan(probabilities.outsideHeight);
    }
  });

  it('keeps idle breathing subtly irregular without restoring a terrain field', () => {
    const idle = {
      elapsed: 0.8,
      bass: 0,
      mid: 0,
      treble: 0,
      beat: 0,
      sensitivity: 1,
      heightScale: 1,
      motionSpeed: 1,
      responseRadius: 0.85,
      drumheadWeight: 0.5,
      motionWeight: 0.1,
      motionPhase: 0.2,
      motionBandMix: 0.5,
      gridU: 0.5,
      gridV: 0.5,
      impactLift: 0
    };
    const shortCell = sampleGpuColumnHeight(idle);
    const tallCell = sampleGpuColumnHeight({ ...idle, motionWeight: 0.9, motionPhase: 0.8 });
    expect(tallCell).toBeGreaterThan(shortCell);
    expect(tallCell - shortCell).toBeLessThan(0.2);
    expect(shortCell).toBeGreaterThanOrEqual(0.8);
    expect(tallCell).toBeLessThanOrEqual(1.3);
  });

  it('assigns static spatial color bands without per-frame instance colors', () => {
    const first = sampleGpuStaticColorAmount(0.15, 0.25, 0.2);
    const second = sampleGpuStaticColorAmount(0.72, 0.61, 0.8);
    expect(first).not.toBeCloseTo(second);
    expect(first).toBeGreaterThanOrEqual(0.1);
    expect(second).toBeLessThanOrEqual(0.78);
  });
});
