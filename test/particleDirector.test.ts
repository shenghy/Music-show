import { describe, expect, it } from 'vitest';
import {
  createCurvedDiskGeometry,
  getBassImpactCapacity,
  getBassImpactBeamColorConfig,
  getBassImpactGradientConfig,
  getBassImpactWaveCapacity,
  getFireworkParticleCapacity,
  getGlassGridRenderConfig,
  getGridSizeForDensity,
  getGridColumnProportions,
  getHorizonCameraRig,
  getNightStageRenderConfig,
  getPlanetSceneGeometry,
  getPlanetRotationFrameDelta,
  getPlanetRotationConfig,
  getPixelRatioCap,
  getPulseLightRenderConfig,
  getTrebleHaloCapacity,
  getStageLightCount,
  getVisibleStageLightMeshCount,
  getTopLightConfig,
  getUniformGridBaseHeight,
  lowerGridDensity,
  writeSparkLaunch
} from '../src/visual/ParticleDirector';
import { BASS_IMPACT_BEAM_CORE } from '../src/visual/bassImpact';
import { createSphereFrames } from '../src/visual/sphericalTerrain';
import type { AudioFeatures } from '../src/types';

const activeFeatures: AudioFeatures = {
  bassEnergy: 0.76,
  midEnergy: 0.44,
  trebleEnergy: 0.62,
  volume: 0.58,
  beatPulse: 0.9,
  frequencyBins: [0.18, 0.48, 0.84, 0.32, 0.7, 0.24, 0.92, 0.4]
};

const quietFeatures: AudioFeatures = {
  bassEnergy: 0,
  midEnergy: 0,
  trebleEnergy: 0,
  volume: 0,
  beatPulse: 0,
  frequencyBins: []
};

describe('planet horizon camera rig', () => {
  it('reserves a bounded GPU particle pool and authored top light', () => {
    expect(getFireworkParticleCapacity()).toBeGreaterThanOrEqual(480);
    expect(getFireworkParticleCapacity()).toBeLessThanOrEqual(960);
    expect(getTopLightConfig()).toEqual({ color: 0x77bfff, intensity: 2.4 });
  });

  it('uses a fixed bass impact pool for overlapping strikes', () => {
    expect(getBassImpactCapacity()).toBe(6);
    expect(getBassImpactWaveCapacity()).toEqual({ slots: 6, wavesPerSlot: 4, stride: 9 });
  });

  it('uses an amethyst beam core without white light mixing', () => {
    expect(getBassImpactBeamColorConfig()).toEqual({
      core: BASS_IMPACT_BEAM_CORE,
      usesWhiteCore: false
    });
  });

  it('captures the user gradient per impact and drives the dedicated tint by expansion progress', () => {
    expect(getBassImpactGradientConfig()).toEqual({
      startSetting: 'impactColorStart',
      endSetting: 'impactColorEnd',
      capturedPerImpact: true,
      progressSource: 'ringProgress',
      tintPath: 'impactTint'
    });
  });

  it('uses five invisible grid lights without cone meshes', () => {
    expect(getStageLightCount()).toBe(5);
    expect(getVisibleStageLightMeshCount()).toBe(0);
  });

  it('renders dense glass with shared translucent shell and inner light passes', () => {
    expect(getGlassGridRenderConfig()).toMatchObject({
      terrainMeshes: 2,
      passes: 2,
      dynamicGlowAttributes: 5,
      pulseColorSource: ['pulseColorStart', 'pulseColorEnd'],
      pulseColorAttributeComponents: 6,
      pulseColorUpdate: 'settingsOrTerrainRebuild',
      perFramePulseColorAllocations: 0,
      impactLiftMultiplier: 2,
      resonanceFocusDistribution: [0.8, 0.2],
      resonanceDurationBeats: 4,
      resonanceFocusLifetime: 'latestImpactOrTerrainRebuild',
      resonanceCoreRadius: 0.5,
      resonanceMaximumMusicMultiplier: 3,
      resonanceEnergyReleaseBeats: 2.5,
      resonanceEnergyReset: 'latestImpactOrTerrainRebuild',
      resonanceEnergyInput: 'postNeighborhoodPulse',
      resonanceTailGate: 'storedEnergyOnly',
      resonanceDeltaSource: 'elapsedTimeWithoutMinimumClamp',
      resonanceGainStage: 'afterNeighborhoodPropagation',
      preallocatedResonanceArrays: 2,
      perFrameAccumulationAllocations: 0,
      perFrameResonanceAllocations: 0,
      shellDepthWrite: false,
      sharedInstanceTransforms: true,
      faceOpacity: 0.4,
      edgeOpacity: 0.65,
      impactRingMeshes: 0,
      impactEmissiveColorSource: 'impactTint',
      impactUsesThemeHighlight: false,
      impactTintComponents: 3,
      impactTintSurfaceStage: 'afterBaseColor',
      innerImpactTint: true,
      baseInstanceColorPreserved: true,
      impactColorLifetime: 'currentCrestOnly',
      retainedImpactTint: false,
      colorBandColumns: [2, 4],
      heightSamplingUnchanged: true,
      sceneThemeSource: 'semanticOrFullSceneSelection',
      gridThemeSource: 'manualOrSemanticSelection',
      gridOnlyThemes: ['black', 'techGreen'],
      gridOnlyFields: ['base', 'gradient', 'core'],
      perFrameTrailAllocations: 0,
      widthScale: 0.9
    });
    expect(getGlassGridRenderConfig()).not.toHaveProperty('stageLights');
    expect(getGlassGridRenderConfig()).toMatchObject({
      impactEmissive: 1.3,
      impactBloom: 0.28,
      localStretch: 4.5
    });
  });

  it('reuses bounded GPU resources for local pulse lights', () => {
    expect(getPulseLightRenderConfig()).toEqual({
      instanceAttributes: 2,
      maxTopGlows: 24,
      perFrameObjectCreation: 0
    });
  });

  it('uses one star draw call and five invisible moonlights', () => {
    expect(getNightStageRenderConfig()).toEqual({
      starPoints: 900,
      starDrawCalls: 1,
      moonlights: 5,
      visibleLightCones: 0,
      visibleSkyRibbons: 0,
      visibleSkyDustPoints: 0
    });
  });

  it('uses taller and thinner bounded columns', () => {
    expect(getGridColumnProportions()).toEqual({ widthScale: 0.9, baseHeight: 1, maxHeight: 12 });
  });

  it('keeps every idle column on one uniform breathing baseline', () => {
    const samples = [0, 1, 3.5, 10, Number.POSITIVE_INFINITY]
      .map((elapsed) => getUniformGridBaseHeight(elapsed));

    expect(samples.every(Number.isFinite)).toBe(true);
    expect(Math.max(...samples) - Math.min(...samples)).toBeLessThan(1 * 0.06);
    expect(samples.every((height) => height > 0.96 && height < 1.04)).toBe(true);
  });

  it('uses a fixed halo pool large enough for overlapping peak pulses', () => {
    expect(getTrebleHaloCapacity()).toBe(16);
  });

  it('uses the approved large-radius shallow horizon geometry', () => {
    const geometry = getPlanetSceneGeometry();

    expect(geometry.radius).toBe(430);
    expect(geometry.centerY).toBeCloseTo(-428, 8);
    expect(geometry.projectedRadius).toBe(84);
    expect(geometry.terrainShape).toBe('circular-cap');
    expect(geometry.backingShape).toBe('subdivided-disk');
    expect(geometry.continuousRotationCoverage).toBe(true);
    expect(geometry.azimuthSpan).toBeLessThan(0.3);
    expect(geometry.polarSpan).toBeLessThan(0.25);
  });

  it('builds a subdivided disk with finite outward normals including its center', () => {
    const radius = 429.58;
    const geometry = createCurvedDiskGeometry(radius, 84, 24, 12);
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');

    for (let index = 0; index < positions.count; index += 1) {
      expect(Math.hypot(
        positions.getX(index),
        positions.getY(index),
        positions.getZ(index)
      )).toBeCloseTo(radius, 4);
      expect(Math.hypot(
        normals.getX(index),
        normals.getY(index),
        normals.getZ(index)
      )).toBeCloseTo(1, 4);
    }
    geometry.dispose();
  });

  it('uses a dense column field at every quality level', () => {
    const expected = { low: 92, medium: 138, high: 184 } as const;
    const previous = { low: 68, medium: 102, high: 136 } as const;

    for (const density of ['low', 'medium', 'high'] as const) {
      const size = getGridSizeForDensity(density);
      expect(size).toBe(expected[density]);
      expect((size * size) / (previous[density] * previous[density])).toBeCloseTo(1.82, 1);
    }
  });

  it('zooms toward the horizon on a beat', () => {
    expect(getHorizonCameraRig(false, activeFeatures, 4).radius)
      .toBeLessThan(getHorizonCameraRig(false, quietFeatures, 4).radius);
  });

  it('lifts the camera with bass energy', () => {
    const quietRig = getHorizonCameraRig(false, quietFeatures, 4);
    expect(quietRig.height).toBe(27);
    expect(quietRig.radius).toBe(76);
    expect(quietRig.lookAtY).toBe(1);
    expect(getHorizonCameraRig(false, activeFeatures, 4).height)
      .toBeGreaterThan(quietRig.height);
  });

  it('keeps camera azimuth fixed while planet rotation is enabled', () => {
    expect(getHorizonCameraRig(false, activeFeatures, 40).azimuth).toBe(0);
    expect(getHorizonCameraRig(true, activeFeatures, 40).azimuth).toBe(0);
    expect(getPlanetRotationConfig()).toEqual({
      node: 'planetGroup',
      axis: 'y',
      tempoSource: 'tempoState.beatInterval',
      settingField: 'cameraRotation',
      stateScalars: 2,
      perFrameAllocations: 0,
      rippleIndependentTempo: true,
      tempoResetOnVisualClear: false,
      maxFrameDelta: 0.25
    });
  });

  it('preserves real frame time at low frame rates while bounding long resumes', () => {
    expect(getPlanetRotationFrameDelta(10.1, 10)).toBeCloseTo(0.1);
    expect(getPlanetRotationFrameDelta(20, 10)).toBe(0.25);
    expect(getPlanetRotationFrameDelta(9, 10)).toBe(0);
  });

  it('returns a finite rig aimed at the upper hemisphere', () => {
    const rig = getHorizonCameraRig(true, activeFeatures, Number.POSITIVE_INFINITY);

    expect(Object.values(rig).every(Number.isFinite)).toBe(true);
    expect(rig.radius).toBeGreaterThan(60);
    expect(rig.height).toBeLessThan(30);
    expect(rig.lookAtY).toBeLessThan(5);
  });
});

describe('planetary spark launch', () => {
  it('launches outside the terrain with tangent, bitangent, and outward velocity', () => {
    const frame = createSphereFrames(8, 30)[21];
    const positions = new Float32Array(6);
    const velocities = new Float32Array(6);

    writeSparkLaunch(frame, 3, 2, -4, 7, positions, velocities, 3);

    expect(Math.hypot(positions[3], positions[4], positions[5])).toBeGreaterThan(33);
    const dotVelocity = (axis: readonly number[]) =>
      velocities[3] * axis[0] + velocities[4] * axis[1] + velocities[5] * axis[2];
    expect(dotVelocity(frame.tangent)).toBeCloseTo(2, 5);
    expect(dotVelocity(frame.bitangent)).toBeCloseTo(-4, 5);
    expect(dotVelocity(frame.normal)).toBeCloseTo(7, 5);
  });
});

describe('adaptive planet quality', () => {
  it('caps device pixel ratio according to the effective grid density', () => {
    expect(getPixelRatioCap('high', 3)).toBe(1.7);
    expect(getPixelRatioCap('medium', 3)).toBe(1.35);
    expect(getPixelRatioCap('low', 3)).toBeLessThanOrEqual(1);
    expect(getPixelRatioCap('high', 1.25)).toBe(1.25);
  });

  it('lowers grid density one step and stops at low', () => {
    expect(lowerGridDensity('high')).toBe('medium');
    expect(lowerGridDensity('medium')).toBe('low');
    expect(lowerGridDensity('low')).toBe('low');
  });
});
