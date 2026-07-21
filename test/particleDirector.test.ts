import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as particleDirectorModule from '../src/visual/ParticleDirector';
import {
  createCurvedDiskGeometry,
  createFlatDiskGeometry,
  createImpactCubeGeometry,
  createImpactParticleMaterial,
  createImpactSkyLightMaterial,
  getBassImpactCapacity,
  getBassImpactBeamColorConfig,
  getBassImpactGradientConfig,
  getBassImpactWaveCapacity,
  getFireworkParticleCapacity,
  getGpuHeightStateShaderSource,
  getGpuTerrainVertexShaderSource,
  getGlassGridRenderConfig,
  getGridSizeForDensity,
  getGridColumnProportions,
  getHorizonCameraRig,
  getImpactParticleRenderConfig,
  getImpactSkyLightRenderConfig,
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
  getTrebleHighlightRenderConfig,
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

  it('renders a bounded three-population crystal cube fountain in one instanced draw call', () => {
    expect(getImpactParticleRenderConfig()).toEqual({
      capacity: 720,
      emissionRange: [160, 210],
      riseRatio: 0.7,
      populations: ['rise', 'burst', 'debris'],
      renderObject: 'InstancedMesh',
      geometry: 'BoxGeometry',
      drawCalls: 1,
      material: 'faceted-emissive-crystal-cube-shader',
      dynamicAttributes: ['instanceMatrix', 'instanceColor', 'instanceOpacity', 'instanceBrightness'],
      perImpactObjectCreation: 0
    });

    const geometry = createImpactCubeGeometry();
    expect(geometry.type).toBe('BoxGeometry');
    expect(geometry.getAttribute('position').count).toBeGreaterThan(8);
    const material = createImpactParticleMaterial();
    expect(material.vertexShader).toContain('instanceMatrix');
    expect(material.vertexShader).toContain('instanceColor');
    expect(material.vertexShader).toContain('instanceOpacity');
    expect(material.vertexShader).toContain('instanceBrightness');
    expect(material.fragmentShader).toContain('facetedLight');
    expect(material.fragmentShader).toContain('fresnelEdge');
    expect(material.fragmentShader).toContain('boundedRadiance');
    expect(material.fragmentShader).not.toContain('gl_PointCoord');
    expect(material.blending).toBe(THREE.NormalBlending);
    geometry.dispose();
    material.dispose();
  });

  it('disables the firework outer sky light while retaining dormant compatibility resources', () => {
    expect(getImpactSkyLightRenderConfig()).toEqual({
      enabled: false,
      drawCalls: 0,
      capacity: 0,
      duration: 0,
      maximumStrength: 0,
      colorSource: 'disabled',
      backgroundFlash: false,
      starResponse: false,
      centerMotion: 'none',
      verticalTravel: 0,
      releaseTail: 0,
      lifecycleOwner: 'disabled',
      perImpactObjectCreation: 0,
      perFrameReactUpdates: 0
    });

    const material = createImpactSkyLightMaterial();
    expect(material.uniforms.impactSkyCenters.value).toHaveLength(3);
    expect(material.uniforms.impactSkyColors.value).toHaveLength(3);
    expect(material.uniforms.impactSkyRadii.value).toHaveLength(3);
    expect(material.uniforms.impactSkyStrengths.value).toHaveLength(3);
    expect(material.fragmentShader).toContain('upwardEllipse');
    expect(material.fragmentShader).toContain('compressedRadiance');
    expect(material.fragmentShader).toContain('vec4(compressedRadiance, 1.0)');
    expect(material.depthTest).toBe(false);
    expect(material.depthWrite).toBe(false);
    material.dispose();

    const getNightSkyShaderSource = (particleDirectorModule as unknown as {
      getNightSkyShaderSource?: () => { vertex: string; fragment: string };
    }).getNightSkyShaderSource;
    expect(getNightSkyShaderSource).toBeTypeOf('function');
    if (!getNightSkyShaderSource) return;
    const starShader = getNightSkyShaderSource().vertex;
    expect(starShader).toContain('impactSkyCenters[3]');
    expect(starShader).toContain('impactSkyRadii[3]');
    expect(starShader).toContain('impactSkyStrengths[3]');
    expect(starShader).toContain('starBrightnessGain');
    expect(starShader).toContain('starSizeGain');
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
      dynamicGlowAttributes: 0,
      staticGpuAttributes: 4,
      instanceMatrixUsage: 'static',
      perFrameColumnLoops: 0,
      perFrameMatrixBytes: 0,
      perFrameColorBytes: 0,
      impactTransport: 'float-texture',
      impactWaveCapacity: 4,
      impactWaveProfile: 'irregular-broken-crest',
      impactHeightRandomness: 'deterministic-per-column',
      impactGlowRandomness: 'independent-height-and-brightness',
      impactHeatTransport: 'packed-wave-alpha',
      impactHeatColor: 'soft-cool-white',
      impactHeatProgress: [0.04, 0.16],
      impactCrestGlowLimit: 1.35,
      normalMusicFocus: 'central-radial-falloff',
      explosionMusicFocus: 'inside-active-impact',
      outsideImpactMusicScale: 0.08,
      bassUsesMusicFocus: true,
      normalProminentColumnProbability: [0.58, 0.06],
      impactBypassesCenterProbability: true,
      impactActiveColumnDistribution: [0.8, 0.2],
      impactInsideHeightGain: 1.38,
      impactOutsideHeightGain: 0.68,
      activityHotspotUniforms: ['activityHotspotUv'],
      activityHotspotUniformType: 'THREE.Vector2',
      activityHotspotMapping: 'inverse-disc-rotation-before-height-state',
      perFrameHotspotInstanceUpdates: 0,
      sparseHeightHotspotSource: 'activityHotspotUv.xy',
      impactMusicFocusBase: 'impact-local-response',
      heightMemoryBuffers: 2,
      heightMemoryPassesPerFrame: 1,
      heightMemoryEncoding: 'rgb24-rational-in-rgba8',
      heightMemoryAttackSeconds: {
        normal: [0.055, 0.09],
        impact: [0.11, 0.17]
      },
      impactHeightMaximum: 34,
      impactRiseSpeedRange: [48, 70],
      heightMemoryReleaseSeconds: [0.22, 0.38],
      heightMemoryDriveMode: 'onset-pulse-envelope',
      heightMemoryRetriggerMultiplier: 1.8,
      heightMemoryRelease: 'continuous-height-accelerated',
      heightMemoryReleaseGain: 0.06,
      heightMemoryMaximum: 40,
      heightMemoryPeakReleaseTarget: 24,
      heightMemoryPeakReleaseChannel: 'alpha',
      heightMemoryCpuColumnLoops: 0,
      impactPlacementCenter: 'activityHotspotUv',
      impactPlacementRadiusScale: 0.55,
      impactRadialHeightTrend: 'center-to-edge-with-deterministic-variation',
      pulseColorSource: ['pulseColorStart', 'pulseColorEnd'],
      pulseColorAttributeComponents: 6,
      pulseColorUpdate: 'settingsOrTerrainRebuild',
      perFramePulseColorAllocations: 0,
      impactLiftMultiplier: 3,
      impactColumnMotion: 'crest-rise-fall-with-sparse-splash',
      impactColumnRelease: 'tempo-paced-spatial-tail',
      impactFocusTransition: 'progressive-crossfade',
      resonanceFocusDistribution: [0.8, 0.2],
      resonanceFocusLifetime: 'activeGpuImpact',
      resonanceCoreRadius: 0.5,
      resonanceEnergyInput: 'audioUniforms',
      resonanceGainStage: 'gpuVertexShader',
      preallocatedResonanceArrays: 0,
      perFrameAccumulationAllocations: 0,
      perFrameResonanceAllocations: 0,
      shellDepthWrite: false,
      sharedInstanceTransforms: true,
      faceOpacity: 0.4,
      edgeOpacity: 0.65,
      impactRingMeshes: 0,
      impactEmissiveColorSource: 'impactTint',
      impactUsesThemeHighlight: false,
      impactTintComponents: 0,
      impactTintSurfaceStage: 'afterBaseColor',
      innerImpactTint: true,
      baseInstanceColorPreserved: true,
      impactColorLifetime: 'currentCrestOnly',
      retainedImpactTint: false,
      colorBandColumns: [2, 4],
      heightSampling: 'gpuVertexShader',
      fullGridCpuUpdates: 0,
      sceneThemeSource: 'manualSelection',
      gridThemeSource: 'manualOrSemanticSelection',
      gridOnlyThemes: ['black', 'techGreen', 'ricePaper'],
      gridOnlyFields: ['base', 'gradient', 'core'],
      perFrameTrailAllocations: 0,
      widthScale: 0.9
    });
    expect(getGlassGridRenderConfig()).not.toHaveProperty('stageLights');
    expect(getGlassGridRenderConfig()).toMatchObject({
      impactEmissive: 1.3,
      impactBloom: 0.28,
      localStretch: 9
    });
  });

  it('uses the activity hotspot uniform in the actual GPU terrain shader source', () => {
    const shaderSource = getGpuTerrainVertexShaderSource();

    expect(shaderSource).toContain('uniform vec2 activityHotspotUv;');
    expect(shaderSource).toContain(
      'length((gridUv - activityHotspotUv) / vec2(1.12, 0.78))'
    );
    expect(shaderSource).toContain(
      'length((gridUv - activityHotspotUv) * 2.0)'
    );
    expect(shaderSource).not.toContain('gridUv - vec2(0.5, 0.54)');
    expect(shaderSource).not.toContain('gridUv - vec2(0.5))');
  });

  it('uses RGB24 height plus an alpha pulse envelope capped at forty', () => {
    const { vertexShader, fragmentShader } = getGpuHeightStateShaderSource();

    expect(vertexShader).toContain('float decodeGpuHeightState(vec3 encodedHeight)');
    expect(vertexShader).toContain('16777215.0');
    expect(vertexShader).toContain('vec4 previousState = texture2D(heightStateTexture, stateUv);');
    expect(vertexShader).toContain('float packedMotionState = floor(previousState.a * 255.0 + 0.5);');
    expect(vertexShader).toContain('float peakRelease = step(0.5, mod(floor(packedMotionState / 128.0), 2.0));');
    expect(vertexShader).toContain('float previousImpactHighlight = step(0.5, mod(floor(packedMotionState / 64.0), 2.0));');
    expect(vertexShader).toContain('float previousDriveEnvelope = mod(packedMotionState, 64.0) / 63.0;');
    expect(vertexShader).toContain('if (impactHighlightTrigger > 0.15)');
    expect(vertexShader).toContain('nextHeight <= 1.010');
    expect(vertexShader).toContain('if (nextPeakRelease > 0.5)');
    expect(vertexShader).toContain('24.000');
    expect(vertexShader).toContain('40.000');
    expect(vertexShader).toContain('float activeDrive = max(');
    expect(vertexShader).toContain('float onsetStrength = smoothstep(');
    expect(vertexShader).toContain('float continuousImpactTarget =');
    expect(vertexShader).toContain('float continuousImpactBlend =');
    expect(vertexShader).toContain('float retriggerMultiplier = previousHeight');
    expect(vertexShader).toContain('float impactRiseSpeed = mix(48.000, 70.000');
    expect(vertexShader).toContain('previousHeight + impactRiseSpeed * safeDelta');
    expect(vertexShader).toContain('float motionMaximumHeight = impactWaveCount > 0.5');
    expect(vertexShader).toContain('? max(previousHeight, 34.000)');
    expect(vertexShader).toContain('float releaseMultiplier = 1.0 + excessHeight');
    expect(fragmentShader).toContain('min(16777214.0');
    expect(fragmentShader).toContain('float packedMotionState = envelopeByte');
    expect(fragmentShader).toContain('+ vImpactHighlight * 64.0');
    expect(fragmentShader).toContain('+ vPeakRelease * 128.0');
    expect(fragmentShader).toContain('gl_FragColor = vec4(highByte, middleByte, lowByte, packedMotionState / 255.0);');
  });

  it('weights active impact pillars from the blast center toward the edge', () => {
    const shaderSource = getGpuTerrainVertexShaderSource();

    expect(shaderSource).toContain('float impactCenterFalloff = 0.0;');
    expect(shaderSource).toContain('pow(1.0 - impactNormalizedDistance, 1.550)');
    expect(shaderSource).toContain('mix(0.720, 1.980, impactCenterFalloff)');
    expect(shaderSource).toContain('mix(0.700, 2.200, impactCenterFalloff)');
    expect(shaderSource).toContain('mix(0.800, 1.200, impactHeightNoise)');
  });

  it('uses the four-phase ocean wave to raise the active ripple band', () => {
    const shaderSource = getGpuTerrainVertexShaderSource();

    expect(shaderSource).toContain('float leadingSwell =');
    expect(shaderSource).toContain('float mainOceanCrest =');
    expect(shaderSource).toContain('float oceanRebound =');
    expect(shaderSource).toContain('float impactOceanHeight = 0.0;');
    expect(shaderSource).toContain('float oceanHeightHoldInfluence =');
    expect(shaderSource).toContain('float impactOceanMotion = 0.0;');
    expect(shaderSource).toContain('float oceanWaveMotionFloor =');
  });

  it('reconstructs selected treble events in the GPU height-state pass and latches at a reachable height', () => {
    const { vertexShader } = getGpuHeightStateShaderSource();

    expect(vertexShader).toContain('attribute vec2 treblePeakSignal;');
    expect(vertexShader).toContain('float treblePeakAge = terrainTime - treblePeakSignal.x;');
    expect(vertexShader).toContain('float treblePeakEnvelope = 0.0;');
    expect(vertexShader).toContain('treblePeakAge < 0.150');
    expect(vertexShader).toContain('treblePeakAge < 0.210');
    expect(vertexShader).toContain('/ 0.700');
    expect(vertexShader).toContain('1.000,');
    expect(vertexShader).toContain('20.000,');
    expect(vertexShader).toContain('treblePeakEnvelope');
    expect(vertexShader).toContain('(trebleHighlightThreshold - 0.400)');
    expect(vertexShader).toContain('/ 0.550');
    expect(vertexShader).toContain('treblePeakSignal.y >= 0.520');
    expect(vertexShader).toContain('nextHeight >= trebleHighlightTriggerHeight');
    expect(vertexShader).toContain('nextImpactHighlight = 1.0;');
  });

  it('describes sparse event transport without an extra render target or draw call', () => {
    expect(getTrebleHighlightRenderConfig()).toMatchObject({
      eventTransport: 'dynamic-height-state-instance-attribute',
      eventSignalComponents: 2,
      eventWritesPerTrigger: [2, 4],
      triggerHeightRange: [10, 20],
      triggerEnergy: 0.52,
      lightningTransport: 'shared-instanced-start-energy',
      lightningSignalComponents: 2,
      lightningAttributeUpdates: 'event-only',
      lightningIndependentOfSkySparks: true,
      additionalDrawCalls: 0,
      additionalRenderTargets: 0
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
    expect(getGridColumnProportions()).toEqual({ widthScale: 0.9, baseHeight: 1, maxHeight: 40 });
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

  it('uses the approved oversized flat turntable geometry', () => {
    const geometry = getPlanetSceneGeometry();

    expect(geometry.radius).toBe(126);
    expect(geometry.centerY).toBe(-8);
    expect(geometry.diameter).toBe(252);
    expect(geometry.horizontalOverscan).toBeGreaterThanOrEqual(1.35);
    expect(geometry.skyFraction).toBeCloseTo(0.3);
    expect(geometry.terrainShape).toBe('flat-circular-disc');
    expect(geometry.backingShape).toBe('flat-glow-disc');
    expect(geometry.continuousRotationCoverage).toBe(true);
  });

  it('builds a genuinely flat backing disc with upward normals', () => {
    const geometry = createFlatDiskGeometry(126, 64);
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    for (let index = 0; index < positions.count; index += 1) {
      expect(positions.getY(index)).toBeCloseTo(0, 8);
      expect(normals.getY(index)).toBeCloseTo(1, 8);
      expect(Math.hypot(positions.getX(index), positions.getZ(index))).toBeLessThanOrEqual(126.001);
    }
    geometry.dispose();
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
    const expected = { low: 160, medium: 239, high: 319 } as const;
    const previous = { low: 92, medium: 138, high: 184 } as const;

    for (const density of ['low', 'medium', 'high'] as const) {
      const size = getGridSizeForDensity(density);
      expect(size).toBe(expected[density]);
      expect((size * size) / (previous[density] * previous[density])).toBeCloseTo(3, 1);
    }
  });

  it('zooms toward the horizon on a beat', () => {
    expect(getHorizonCameraRig(false, activeFeatures, 4).radius)
      .toBeLessThan(getHorizonCameraRig(false, quietFeatures, 4).radius);
  });

  it('lifts the camera with bass energy', () => {
    const quietRig = getHorizonCameraRig(false, quietFeatures, 4);
    expect(quietRig.height).toBe(42);
    expect(quietRig.radius).toBe(94);
    expect(quietRig.lookAtY).toBe(4);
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
    expect(rig.radius).toBeGreaterThan(70);
    expect(rig.height).toBeLessThan(50);
    expect(rig.lookAtY).toBeLessThan(10);
  });

  it('uses persistent GPU uniforms for center treble highlighting below impact tint', () => {
    const config = getTrebleHighlightRenderConfig();

    expect(config).not.toHaveProperty('energySource');
    expect(config).toEqual({
      colorSetting: 'trebleHighlightColor',
      thresholdSetting: 'trebleHighlightThreshold',
      defaultColor: '#ffd84d',
      defaultThreshold: 0.75,
      heightSource: 'rememberedGpuHeight',
      heightReference: 40,
      ordinaryColorMode: 'exclusive',
      blendStage: 'beforeImpactTint',
      impactCompositionStage: 'afterHighlight',
      perFrameInstanceUpdates: 0,
      eventTransport: 'dynamic-height-state-instance-attribute',
      eventSignalComponents: 2,
      eventWritesPerTrigger: [2, 4],
      triggerHeightRange: [10, 20],
      triggerEnergy: 0.52,
      lightningTransport: 'shared-instanced-start-energy',
      lightningSignalComponents: 2,
      lightningAttributeUpdates: 'event-only',
      lightningIndependentOfSkySparks: true,
      additionalDrawCalls: 0,
      additionalRenderTargets: 0
    });
  });

  it('uses the shared runtime shader chunks for exclusive highlight and later impact composition', () => {
    const getShaderChunks = (particleDirectorModule as unknown as {
      getTrebleHighlightShaderChunks?: () => Record<string, string>;
    }).getTrebleHighlightShaderChunks;

    expect(getShaderChunks).toBeTypeOf('function');
    if (!getShaderChunks) return;

    const chunks = getShaderChunks();
    expect(chunks.outerVertexSample).toContain('vRememberedHeight = rememberedGpuHeight;');
    expect(chunks.innerVertexSample).toContain('vRememberedHeight = rememberedGpuHeight;');
    expect(chunks.highlightMask).not.toContain('activityHotspotUv');
    expect(chunks.highlightMask).not.toContain('highlightCenter');
    expect(chunks.highlightMask).toContain('(trebleHighlightThreshold - 0.400)');
    expect(chunks.highlightMask).toContain('/ 0.550');
    expect(chunks.highlightMask).toContain('float trebleHighlightTriggerHeight = mix(');
    expect(chunks.highlightMask).toContain('10.000,');
    expect(chunks.highlightMask).toContain('20.000,');
    expect(chunks.highlightMask).toContain('float trebleHighlightHeightFade = smoothstep(');
    expect(chunks.highlightMask).toContain('trebleHighlightTriggerHeight,');
    expect(chunks.highlightMask).toContain('float trebleHighlightLatch = vImpactHighlight');
    expect(chunks.highlightMask).toContain('0.060 + 0.280 * trebleHighlightHeightFade');
    expect(chunks.highlightMask).toContain('smoothstep(0.800, 1.0, vColumnY)');
    expect(chunks.highlightMask).toContain('float trebleHighlightTrebleStrength = smoothstep(');
    expect(chunks.highlightMask).toContain('0.520,');
    expect(chunks.highlightMask).toContain('float trebleHighlightTopCoreRadiance = trebleHighlightTopMix * mix(');
    expect(chunks.highlightMask).toContain('0.900,');
    expect(chunks.highlightMask).toContain('1.200,');
    expect(chunks.highlightMask).toContain('float impactHighlightHeight = vImpactHighlight');
    expect(chunks.highlightMask).not.toContain('highlightEnergy');

    expect(chunks.outerColorAndImpact).toContain(
      'mix(diffuseColor.rgb, trebleHighlightColor, trebleHighlightBodyMix)'
    );
    const outerHighlightColor = 'diffuseColor.rgb = mix(diffuseColor.rgb, trebleHighlightColor, trebleHighlightBodyMix);';
    const outerImpactTint = 'diffuseColor.rgb = mix(diffuseColor.rgb, vImpactTint, impactTintMix);';
    expect(chunks.outerColorAndImpact.indexOf(outerHighlightColor))
      .toBeLessThan(chunks.outerColorAndImpact.indexOf(outerImpactTint));
    expect(chunks.outerEmissive).toContain(
      'mix(ordinaryEmissiveRadiance, highlightEmissiveRadiance, trebleHighlightCompositeMix)'
    );
    expect(chunks.outerEmissive).toContain('float highlightBodyStrength = mix(0.28, 0.52, trebleHighlightHeightFade);');
    expect(chunks.outerEmissive).toContain(
      'highlightBodyStrength + trebleHighlightTopCoreRadiance'
    );
    expect(chunks.outerEmissive).toContain('float highlightPeak = max(');
    expect(chunks.outerEmissive).toContain('highlightEmissiveRadiance *= highlightCompression;');
    expect(chunks.outerEmissive).toContain('float impactHighlightTopStrength =');
    expect(chunks.outerEmissive).toContain('trebleHighlightColor * impactHighlightTopStrength * vTopFace');
    const outerHighlightEmissive = 'vec3 totalEmissiveRadiance = mix(ordinaryEmissiveRadiance, highlightEmissiveRadiance, trebleHighlightCompositeMix)';
    const outerImpactEmissive = `+ vImpactTint * vImpactGlow * 1.30`;
    const outerImpactHeat = '+ vec3(0.72, 0.82, 1.0) * min(vImpactHeat, 0.82);';
    expect(chunks.outerEmissive.indexOf(outerHighlightEmissive))
      .toBeLessThan(chunks.outerEmissive.indexOf(outerImpactEmissive));
    expect(chunks.outerEmissive.indexOf(outerHighlightEmissive))
      .toBeLessThan(chunks.outerEmissive.indexOf(outerImpactHeat));

    expect(chunks.innerFragment).toContain('color = mix(');
    const innerHighlightColor = `color = mix(
          color,
          highlightInteriorRadiance, trebleHighlightCompositeMix
        );`;
    const innerImpactTint = 'color = mix(color, impactInterior, impactTintMix);';
    const innerImpactEmissive = 'color += vImpactTint * vImpactGlow * 0.22;';
    const innerImpactHeat = 'color += vec3(0.72, 0.82, 1.0) * min(vImpactHeat, 0.82) * 0.36;';
    expect(chunks.innerFragment.indexOf(innerHighlightColor))
      .toBeLessThan(chunks.innerFragment.indexOf(innerImpactTint));
    expect(chunks.innerFragment.indexOf(innerHighlightColor))
      .toBeLessThan(chunks.innerFragment.indexOf(innerImpactEmissive));
    expect(chunks.innerFragment.indexOf(innerHighlightColor))
      .toBeLessThan(chunks.innerFragment.indexOf(innerImpactHeat));
  });

  it('strengthens inner highlight brightness and alpha with pillar height before impact composition', () => {
    const getShaderChunks = (particleDirectorModule as unknown as {
      getTrebleHighlightShaderChunks?: () => Record<string, string>;
    }).getTrebleHighlightShaderChunks;

    expect(getShaderChunks).toBeTypeOf('function');
    if (!getShaderChunks) return;

    const innerFragment = getShaderChunks().innerFragment;
    expect(innerFragment).toContain('float highlightBrightness = mix(0.32, 0.68, trebleHighlightHeightFade);');
    expect(innerFragment).toContain(
      'highlightBrightness + trebleHighlightTopCoreRadiance * 0.56'
    );
    expect(innerFragment).toContain(
      'float highlightAlpha = mix(0.12, 0.20, trebleHighlightHeightFade);'
    );
    expect(innerFragment).toContain(
      'mix(ordinaryAlpha, highlightAlpha, trebleHighlightCompositeMix)'
    );
    const innerHighlightBrightness = 'highlightBrightness + trebleHighlightTopCoreRadiance * 0.56';
    const innerHighlightAlpha = 'float alpha = mix(ordinaryAlpha, highlightAlpha, trebleHighlightCompositeMix);';
    const innerImpactTint = 'color = mix(color, impactInterior, impactTintMix);';
    const innerImpactEmissive = 'color += vImpactTint * vImpactGlow * 0.22;';
    const innerImpactHeat = 'color += vec3(0.72, 0.82, 1.0) * min(vImpactHeat, 0.82) * 0.36;';
    const innerImpactAlpha = 'alpha = clamp(alpha + impactTintMix * 0.06, 0.05, 0.38);';
    expect(innerFragment.indexOf(innerHighlightBrightness))
      .toBeLessThan(innerFragment.indexOf(innerImpactTint));
    expect(innerFragment.indexOf(innerHighlightBrightness))
      .toBeLessThan(innerFragment.indexOf(innerImpactEmissive));
    expect(innerFragment.indexOf(innerHighlightBrightness))
      .toBeLessThan(innerFragment.indexOf(innerImpactHeat));
    expect(innerFragment.indexOf(innerHighlightAlpha))
      .toBeLessThan(innerFragment.indexOf(innerImpactAlpha));
  });

  it('renders a bounded local thunderstorm sequence from the shared treble signal', () => {
    const getShaderChunks = (particleDirectorModule as unknown as {
      getTrebleHighlightShaderChunks?: () => Record<string, string>;
    }).getTrebleHighlightShaderChunks;

    expect(getShaderChunks).toBeTypeOf('function');
    if (!getShaderChunks) return;

    const chunks = getShaderChunks();
    expect(chunks.outerVertexSample).toContain('vTreblePeakSignal = treblePeakSignal;');
    expect(chunks.outerVertexSample).toContain('vTrebleLightningSeed = clamp(motionSeed.x');
    expect(chunks.innerVertexSample).toContain('vTreblePeakSignal = treblePeakSignal;');
    expect(chunks.highlightMask).toContain('float trebleLightningAge = terrainTime - vTreblePeakSignal.x;');
    expect(chunks.highlightMask).toContain('float trebleLightningOffset = mix(');
    expect(chunks.highlightMask).toContain('0.010,');
    expect(chunks.highlightMask).toContain('0.035,');
    expect(chunks.highlightMask).toContain('float trebleLightningPrimary =');
    expect(chunks.highlightMask).toContain('float trebleLightningSecondary =');
    expect(chunks.highlightMask).toContain('float trebleLightningThird =');
    expect(chunks.highlightMask).toContain('step(0.840, vTreblePeakSignal.y)');
    expect(chunks.highlightMask).toContain('0.600,');
    expect(chunks.highlightMask).toContain('0.850,');
    expect(chunks.highlightMask).toContain('0.320,');
    expect(chunks.highlightMask).toContain('0.480,');
    expect(chunks.highlightMask).toContain('float trebleLightningImpactScale = mix(');
    expect(chunks.highlightMask).toContain('0.650,');
    expect(chunks.highlightMask).toContain('step(0.02, vImpactGlow)');
    expect(chunks.highlightMask).toContain('float trebleLightningWhiteMix = min(');
    expect(chunks.highlightMask).toContain('float trebleLightningTopMix = smoothstep(');
    expect(chunks.highlightMask).toContain(
      'max(trebleHighlightTopMix, trebleLightningTopMix)'
    );
    expect(chunks.outerEmissive).toContain('vec3 trebleLightningColor = mix(');
    expect(chunks.outerEmissive).toContain('vec3(0.82, 0.90, 1.0),');
    expect(chunks.outerEmissive).toContain('float lightningHighlightPeak = highlightPeak;');
    expect(chunks.outerEmissive).toContain('lightningHighlightPeak > 1.20');
    expect(chunks.innerFragment).toContain('trebleLightningTopRadiance * 0.56');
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
