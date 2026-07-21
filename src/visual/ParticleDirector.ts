import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { AppSettings, AudioFeatures, GridDensity, GridTheme, ReactorTheme } from '../types';
import {
  createImpactParticleProfile,
  createFireworkLaunch,
  getImpactBurstParticleCount
} from './fireworkParticles';
import {
  BASS_IMPACT_BEAM_CORE,
  BASS_IMPACT_MAX_WAVES,
  BASS_IMPACT_WAVE_STRIDE,
  createBassImpactProfile,
  mixBassImpactColor,
  mixImpactMusicStrength,
  readBassImpactWave,
  sampleBassImpactEnvelope,
  writeBassImpactWaves,
  type BassImpactEnvelope,
  type BassImpactWave
} from './bassImpact';
import {
  advanceTempoTracker,
  createTempoTrackerState,
  type TempoDecision
} from './tempoTracker';
import {
  advancePlanetRotationAngle,
  dampPlanetAngularSpeed,
  samplePlanetTargetAngularSpeed
} from './planetRotation';
import { STAGE_HOTSPOT, resolveStageHotspotUv, type StageHotspotUv } from './stageHotspot';
import {
  STAGE_LIGHT_COUNT,
  STAGE_LIGHT_STRIDE,
  MOONLIGHT_COLORS,
  MOONLIGHT_COUNT,
  sampleMoonlightIntensity,
  writeStageLightRig
} from './stageDust';
import {
  CRYSTAL_PILLAR_APPEARANCE,
  HEIGHT_HIGHLIGHT_APPEARANCE,
  IMPACT_HIGHLIGHT_APPEARANCE,
  GRID_BASE_HEIGHT,
  GRID_COLUMN_WIDTH_SCALE,
  GRID_MAX_HEIGHT,
  GLASS_LAYERS,
  GLASS_APPEARANCE,
  IMPACT_EMISSIVE_COLOR_SOURCE,
  PULSE_LIGHT_RESPONSE,
  VISUAL_RESPONSE,
  sampleInteriorTransmission,
  writePulseGradientAttributes
} from './gridAppearance';
import { NIGHT_SKY_CAPACITY, createNightStarSeed } from './nightSky';
import {
  IMPACT_SKY_LIGHT,
  sampleImpactSkyEnvelope,
  sampleImpactSkyRadius,
  sampleImpactSkyVerticalTravel
} from './impactSkyIllumination';
import {
  CRYSTAL_CUBE_FIREWORK,
  createCubeRotation,
  sampleCubeVisibility,
  solveCubeUpwardSpeed,
  type CubeRotation,
  type CubeVisibility
} from './crystalCubeFirework';
import { IMPACT_TINT_RESPONSE } from './impactTint';
import { IMPACT_EXPLOSION } from './impactExplosion';
import { IMPACT_OCEAN_WAVE } from './impactOceanWave';
import {
  GRID_THEMES,
  mixThemeGradient,
  REACTOR_THEMES,
  resolveGridTheme,
  resolveReactorTheme
} from './reactorThemes';
import {
  createGridMotionSeed,
  sampleBassDrumhead
} from './musicGridMotion';
import {
  advanceTreblePulse,
  createTreblePulseState,
  sampleTreblePeakEnvelope,
  type TreblePeakEnvelope,
  type TreblePulseDecision
} from './treblePulse';
import {
  TREBLE_HIGHLIGHT_IGNITION,
  mapTrebleHighlightTriggerHeight,
  sampleTrebleHighlightTargetHeight,
  shouldLatchTrebleHighlight
} from './trebleHighlight';
import { TREBLE_LIGHTNING } from './trebleLightning';
import {
  createFlatDiscFrames,
  getFlatDiscCellDimensions,
  getFlatDiscGeometry,
  type SphereFrame
} from './sphericalTerrain';
import {
  GPU_TERRAIN_APPEARANCE,
  GPU_MUSIC_ACTIVITY,
  GPU_HEIGHT_ENCODING,
  GPU_HEIGHT_MEMORY,
  GPU_IMPACT_HIGHLIGHT,
  GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE,
  GPU_TERRAIN_IMPACT_WAVES,
  accumulateImpactSurfaceGlow,
  advanceGpuColumnHeightState,
  capGridDensity,
  clearGpuImpactTextureData,
  createGpuImpactTextureData,
  encodeGpuHeightState,
  getGpuTerrainRenderConfig,
  getNewestFirstImpactSlot,
  isGpuSparseHeightStale,
  resolveViewportGridDensity,
  sampleGpuColumnHeight,
  sampleGpuImpactHighlightEvent,
  sampleGpuImpactSurface,
  sampleGpuSparseHeightDelta,
  sampleGpuStaticColorAmount,
  writeGpuImpactWave
} from './gpuTerrain';
import { IMPACT_FOCUS, selectBoundedImpactFrameIndex } from './impactFocus';

type ParticleDirectorOptions = {
  mount: HTMLElement;
  settings: AppSettings;
};

type GradientTerrainUniforms = {
  time: { value: number };
  tempo: { value: number };
  beatGlow: { value: number };
  bottomColor: { value: THREE.Color };
  topColor: { value: THREE.Color };
  accentColor: { value: THREE.Color };
  fresnelStrength: { value: number };
  iridescenceStrength: { value: number };
  flowSpeed: { value: number };
  interiorLight: { value: number };
  coreColor: { value: THREE.Color };
} & GpuTerrainUniforms;

type GpuTerrainUniforms = {
  terrainTime: { value: number };
  audioBass: { value: number };
  audioMid: { value: number };
  audioTreble: { value: number };
  audioBeat: { value: number };
  terrainResponseRadius: { value: number };
  terrainSensitivity: { value: number };
  terrainHeightScale: { value: number };
  terrainMotionSpeed: { value: number };
  activityHotspotUv: { value: THREE.Vector2 };
  trebleHighlightColor: { value: THREE.Color };
  trebleHighlightThreshold: { value: number };
  impactColors: { value: THREE.Color[] };
  impactData: { value: THREE.DataTexture };
  impactWaveCount: { value: number };
  heightStateTexture: { value: THREE.Texture | null };
};

type InnerTerrainUniforms = GpuTerrainUniforms & {
  interiorLight: { value: number };
  coreColor: { value: THREE.Color };
};

const GRID_SIZES: Record<GridDensity, number> = {
  low: 160,
  medium: 239,
  high: 319
};

const MAX_SPARKS = 360;
const MAX_FIREWORK_PARTICLES = 720;
const MAX_TREBLE_PEAKS = 16;
const MAX_BASS_IMPACTS = 6;
const MAX_PULSE_TOP_GLOWS = 24;
const DISC_RADIUS = 126;
const DISC_CENTER_Y = -8;
const FLAT_DISC_GEOMETRY = getFlatDiscGeometry(DISC_RADIUS);
const SURFACE_OFFSET = 0.035;
const TOP_LIGHT_CONFIG = { color: 0x77bfff, intensity: 2.4 } as const;

export type HorizonCameraRig = {
  azimuth: number;
  radius: number;
  height: number;
  lookAtY: number;
};

export function getPlanetSceneGeometry() {
  return {
    ...FLAT_DISC_GEOMETRY,
    centerY: DISC_CENTER_Y,
    terrainShape: 'flat-circular-disc',
    backingShape: 'flat-glow-disc',
    continuousRotationCoverage: true
  } as const;
}

export function getTrebleHighlightRenderConfig() {
  return {
    colorSetting: 'trebleHighlightColor',
    thresholdSetting: 'trebleHighlightThreshold',
    defaultColor: '#ffd84d',
    defaultThreshold: 0.75,
    heightSource: 'rememberedGpuHeight',
    heightReference: STAGE_HOTSPOT.highlightReferenceHeight,
    ordinaryColorMode: 'exclusive',
    blendStage: 'beforeImpactTint',
    impactCompositionStage: 'afterHighlight',
    perFrameInstanceUpdates: 0,
    eventTransport: 'dynamic-height-state-instance-attribute',
    eventSignalComponents: 2,
    eventWritesPerTrigger: [2, 4],
    triggerHeightRange: TREBLE_HIGHLIGHT_IGNITION.triggerHeightRange,
    triggerEnergy: TREBLE_HIGHLIGHT_IGNITION.engageEnergy,
    lightningTransport: 'shared-instanced-start-energy',
    lightningSignalComponents: 2,
    lightningAttributeUpdates: 'event-only',
    lightningIndependentOfSkySparks: true,
    additionalDrawCalls: 0,
    additionalRenderTargets: 0
  } as const;
}

export function getTrebleHaloCapacity(): number {
  return MAX_TREBLE_PEAKS;
}

export function getFireworkParticleCapacity(): number {
  return MAX_FIREWORK_PARTICLES;
}

export function getImpactParticleRenderConfig() {
  return {
    capacity: MAX_FIREWORK_PARTICLES,
    emissionRange: [160, 210],
    riseRatio: 0.7,
    populations: ['rise', 'burst', 'debris'],
    renderObject: 'InstancedMesh',
    geometry: 'BoxGeometry',
    drawCalls: 1,
    material: 'faceted-emissive-crystal-cube-shader',
    dynamicAttributes: ['instanceMatrix', 'instanceColor', 'instanceOpacity', 'instanceBrightness'],
    perImpactObjectCreation: 0
  } as const;
}

const IMPACT_PARTICLE_VERTEX_SHADER = `
      attribute float instanceOpacity;
      attribute float instanceBrightness;
      varying vec3 vCubeColor;
      varying vec3 vCubeNormal;
      varying vec3 vViewDirection;
      varying float vCubeOpacity;
      varying float vCubeBrightness;
      void main() {
        vec4 localPosition = instanceMatrix * vec4(position, 1.0);
        vec4 viewPosition = modelViewMatrix * localPosition;
        vCubeNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        vViewDirection = normalize(-viewPosition.xyz);
        #ifdef USE_INSTANCING_COLOR
          vCubeColor = instanceColor;
        #else
          vCubeColor = vec3(0.32, 0.48, 1.0);
        #endif
        vCubeOpacity = clamp(instanceOpacity, 0.0, 1.0);
        vCubeBrightness = clamp(instanceBrightness, 0.0, 1.35);
        gl_Position = projectionMatrix * viewPosition;
      }
    `;

const IMPACT_PARTICLE_FRAGMENT_SHADER = `
      varying vec3 vCubeColor;
      varying vec3 vCubeNormal;
      varying vec3 vViewDirection;
      varying float vCubeOpacity;
      varying float vCubeBrightness;
      void main() {
        if (vCubeOpacity <= 0.01) discard;
        vec3 keyDirection = normalize(vec3(-0.36, 0.86, 0.38));
        float facetedLight = 0.24 + max(dot(normalize(vCubeNormal), keyDirection), 0.0) * 0.76;
        float fresnelEdge = pow(1.0 - abs(dot(normalize(vCubeNormal), normalize(vViewDirection))), 2.2);
        vec3 crystalRadiance = vCubeColor
          * (facetedLight + vCubeBrightness * 0.58 + fresnelEdge * 0.42);
        float peak = max(crystalRadiance.r, max(crystalRadiance.g, crystalRadiance.b));
        vec3 boundedRadiance = peak > 1.35 ? crystalRadiance * (1.35 / peak) : crystalRadiance;
        gl_FragColor = vec4(boundedRadiance, vCubeOpacity);
      }
    `;

export function createImpactCubeGeometry(): THREE.BoxGeometry {
  return new THREE.BoxGeometry(1, 1, 1, 1, 1, 1);
}

export function createImpactParticleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    blending: THREE.NormalBlending,
    depthTest: true,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    vertexColors: true,
    vertexShader: IMPACT_PARTICLE_VERTEX_SHADER,
    fragmentShader: IMPACT_PARTICLE_FRAGMENT_SHADER
  });
}

export function getImpactSkyLightRenderConfig() {
  return {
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
  } as const;
}

const IMPACT_SKY_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const IMPACT_SKY_FRAGMENT_SHADER = `
  varying vec2 vUv;
  uniform vec2 impactSkyCenters[3];
  uniform vec3 impactSkyColors[3];
  uniform float impactSkyRadii[3];
  uniform float impactSkyStrengths[3];
  void main() {
    vec3 radiance = vec3(0.0);
    for (int lightIndex = 0; lightIndex < 3; lightIndex += 1) {
      vec2 offset = vUv - impactSkyCenters[lightIndex];
      float radius = max(0.001, impactSkyRadii[lightIndex]);
      vec2 upwardEllipse = vec2(offset.x / radius, offset.y / (radius * 0.72));
      upwardEllipse.y -= 0.22;
      float distanceFromLight = length(upwardEllipse);
      float falloff = 1.0 - smoothstep(0.0, 1.0, distanceFromLight);
      radiance += impactSkyColors[lightIndex]
        * falloff
        * min(impactSkyStrengths[lightIndex], ${IMPACT_SKY_LIGHT.maximumStrength.toFixed(2)});
    }
    float peak = max(radiance.r, max(radiance.g, radiance.b));
    vec3 compressedRadiance = peak > ${IMPACT_SKY_LIGHT.maximumStrength.toFixed(2)}
      ? radiance * (${IMPACT_SKY_LIGHT.maximumStrength.toFixed(2)} / peak)
      : radiance;
    gl_FragColor = vec4(compressedRadiance, 1.0);
  }
`;

function createImpactSkyUniforms() {
  return {
    impactSkyCenters: {
      value: Array.from({ length: IMPACT_SKY_LIGHT.capacity }, () => new THREE.Vector2(-2, -2))
    },
    impactSkyColors: {
      value: Array.from({ length: IMPACT_SKY_LIGHT.capacity }, () => new THREE.Color(0))
    },
    impactSkyRadii: {
      value: Array.from({ length: IMPACT_SKY_LIGHT.capacity }, () => IMPACT_SKY_LIGHT.startRadius)
    },
    impactSkyStrengths: {
      value: Array.from({ length: IMPACT_SKY_LIGHT.capacity }, () => 0)
    }
  };
}

export function createImpactSkyLightMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    transparent: true,
    uniforms: createImpactSkyUniforms(),
    vertexShader: IMPACT_SKY_VERTEX_SHADER,
    fragmentShader: IMPACT_SKY_FRAGMENT_SHADER
  });
}

export function getTopLightConfig(): { color: number; intensity: number } {
  return { ...TOP_LIGHT_CONFIG };
}

export function getBassImpactCapacity(): number {
  return MAX_BASS_IMPACTS;
}

export function getBassImpactBeamColorConfig() {
  return { core: BASS_IMPACT_BEAM_CORE, usesWhiteCore: false } as const;
}

export function getBassImpactGradientConfig() {
  return {
    startSetting: 'impactColorStart',
    endSetting: 'impactColorEnd',
    capturedPerImpact: true,
    progressSource: 'ringProgress',
    tintPath: 'impactTint'
  } as const;
}

export function getBassImpactWaveCapacity() {
  return {
    slots: MAX_BASS_IMPACTS,
    wavesPerSlot: BASS_IMPACT_MAX_WAVES,
    stride: BASS_IMPACT_WAVE_STRIDE
  } as const;
}

export function getUniformGridBaseHeight(elapsed: number): number {
  const time = Number.isFinite(elapsed) ? elapsed : 0;
  return GRID_BASE_HEIGHT * (1 + Math.sin(time * 0.55) * 0.025);
}

export function getStageLightCount(): number { return STAGE_LIGHT_COUNT; }
export function getVisibleStageLightMeshCount(): number { return 0; }
export function getGridColumnProportions() {
  return {
    widthScale: GRID_COLUMN_WIDTH_SCALE,
    baseHeight: GRID_BASE_HEIGHT,
    maxHeight: GPU_HEIGHT_MEMORY.maximumHeight
  };
}

export function getGlassGridRenderConfig() {
  const gpuConfig = getGpuTerrainRenderConfig();
  return {
    terrainMeshes: 2,
    passes: 2,
    dynamicGlowAttributes: 0,
    staticGpuAttributes: gpuConfig.staticInstanceAttributes.length,
    instanceMatrixUsage: gpuConfig.instanceMatrixUsage,
    perFrameColumnLoops: gpuConfig.perFrameColumnLoops,
    perFrameMatrixBytes: gpuConfig.perFrameMatrixBytes,
    perFrameColorBytes: gpuConfig.perFrameColorBytes,
    impactTransport: 'float-texture',
    impactWaveCapacity: gpuConfig.impactWaveCapacity,
    impactWaveProfile: 'irregular-broken-crest',
    impactHeightRandomness: 'deterministic-per-column',
    impactGlowRandomness: 'independent-height-and-brightness',
    impactHeatTransport: 'packed-wave-alpha',
    impactHeatColor: 'soft-cool-white',
    impactHeatProgress: [
      IMPACT_EXPLOSION.heatProgressStart,
      IMPACT_EXPLOSION.heatProgressEnd
    ],
    impactCrestGlowLimit: IMPACT_EXPLOSION.crestGlowLimit,
    normalMusicFocus: 'central-radial-falloff',
    explosionMusicFocus: 'inside-active-impact',
    outsideImpactMusicScale: 0.08,
    bassUsesMusicFocus: true,
    normalProminentColumnProbability: [
      GPU_MUSIC_ACTIVITY.centerProbability,
      GPU_MUSIC_ACTIVITY.edgeProbability
    ],
    impactBypassesCenterProbability: true,
    impactActiveColumnDistribution: [0.8, 0.2],
    impactInsideHeightGain: GPU_MUSIC_ACTIVITY.impactInsideHeight,
    impactOutsideHeightGain: GPU_MUSIC_ACTIVITY.impactOutsideHeight,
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
      normal: GPU_HEIGHT_MEMORY.normalAttackRange,
      impact: GPU_HEIGHT_MEMORY.impactAttackRange
    },
    heightMemoryReleaseSeconds: GPU_HEIGHT_MEMORY.releaseTimeRange,
    heightMemoryDriveMode: 'onset-pulse-envelope',
    heightMemoryRetriggerMultiplier: GPU_HEIGHT_MEMORY.retriggerMultiplier,
    heightMemoryRelease: 'continuous-height-accelerated',
    heightMemoryReleaseGain: GPU_HEIGHT_MEMORY.heightReleaseGain,
    heightMemoryMaximum: GPU_HEIGHT_MEMORY.maximumHeight,
    impactHeightMaximum: GPU_HEIGHT_MEMORY.impactMaximumHeight,
    impactRiseSpeedRange: GPU_HEIGHT_MEMORY.impactRiseSpeedRange,
    heightMemoryPeakReleaseTarget: GPU_HEIGHT_MEMORY.peakReleaseTarget,
    heightMemoryPeakReleaseChannel: 'alpha',
    heightMemoryCpuColumnLoops: 0,
    impactPlacementCenter: 'activityHotspotUv',
    impactPlacementRadiusScale: IMPACT_FOCUS.placementRadiusScale,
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
    faceOpacity: GLASS_LAYERS.faceOpacity,
    edgeOpacity: GLASS_LAYERS.edgeOpacity,
    impactRingMeshes: 0,
    impactEmissiveColorSource: IMPACT_EMISSIVE_COLOR_SOURCE.source,
    impactUsesThemeHighlight: IMPACT_EMISSIVE_COLOR_SOURCE.usesThemeHighlight,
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
    widthScale: GRID_COLUMN_WIDTH_SCALE,
    ...GLASS_APPEARANCE,
    ...VISUAL_RESPONSE
  };
}

export function getPulseLightRenderConfig() {
  return {
    instanceAttributes: 2,
    maxTopGlows: MAX_PULSE_TOP_GLOWS,
    perFrameObjectCreation: 0
  } as const;
}

export function getNightStageRenderConfig() {
  return {
    starPoints: NIGHT_SKY_CAPACITY,
    starDrawCalls: 1,
    moonlights: MOONLIGHT_COUNT,
    visibleLightCones: 0,
    visibleSkyRibbons: 0,
    visibleSkyDustPoints: 0
  };
}

export function getPixelRatioCap(density: GridDensity, devicePixelRatio: number): number {
  const cap: Record<GridDensity, number> = { low: 1, medium: 1.35, high: 1.7 };
  const deviceRatio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
    ? devicePixelRatio
    : 1;
  return Math.min(deviceRatio, cap[density]);
}

export function lowerGridDensity(density: GridDensity): GridDensity {
  if (density === 'high') {
    return 'medium';
  }
  if (density === 'medium') {
    return 'low';
  }
  return 'low';
}

export function getGridSizeForDensity(density: GridDensity): number {
  return GRID_SIZES[density];
}

export function getHorizonCameraRig(
  _rotation: boolean,
  features: AudioFeatures,
  _elapsed: number
): HorizonCameraRig {
  const beat = clampFinite(features.beatPulse, 0, 1);
  const bass = clampFinite(features.bassEnergy, 0, 1);
  const volume = clampFinite(features.volume, 0, 1);
  return {
    azimuth: 0,
    radius: 94 - beat * 5.2,
    height: 42 + bass * 4.4,
    lookAtY: 4 + volume * 1.2
  };
}

export function getPlanetRotationConfig() {
  return {
    node: 'planetGroup',
    axis: 'y',
    tempoSource: 'tempoState.beatInterval',
    settingField: 'cameraRotation',
    stateScalars: 2,
    perFrameAllocations: 0,
    rippleIndependentTempo: true,
    tempoResetOnVisualClear: false,
    maxFrameDelta: 0.25
  } as const;
}

export function getPlanetRotationFrameDelta(elapsed: number, previousElapsed: number): number {
  if (!Number.isFinite(elapsed) || !Number.isFinite(previousElapsed)) {
    return 1 / 60;
  }
  const delta = elapsed - previousElapsed;
  if (delta === 0) {
    return 1 / 60;
  }
  return Math.min(0.25, Math.max(0, delta));
}

export function writeSparkLaunch(
  frame: SphereFrame,
  height: number,
  tangentSpeed: number,
  bitangentSpeed: number,
  outwardSpeed: number,
  positions: Float32Array,
  velocities: Float32Array,
  offset: number
): void {
  const surfaceDistance = height + 0.18;
  positions[offset] = frame.position[0] + frame.normal[0] * surfaceDistance;
  positions[offset + 1] = frame.position[1] + frame.normal[1] * surfaceDistance;
  positions[offset + 2] = frame.position[2] + frame.normal[2] * surfaceDistance;
  velocities[offset] = frame.tangent[0] * tangentSpeed
    + frame.bitangent[0] * bitangentSpeed
    + frame.normal[0] * outwardSpeed;
  velocities[offset + 1] = frame.tangent[1] * tangentSpeed
    + frame.bitangent[1] * bitangentSpeed
    + frame.normal[1] * outwardSpeed;
  velocities[offset + 2] = frame.tangent[2] * tangentSpeed
    + frame.bitangent[2] * bitangentSpeed
    + frame.normal[2] * outwardSpeed;
}

const NIGHT_SKY_VERTEX_SHADER = `
        attribute float aSize;
        attribute float aPhase;
        attribute float aSpeed;
        attribute float aTint;
        uniform float time;
        uniform float treble;
        uniform vec3 starColors[3];
        uniform vec2 impactSkyCenters[3];
        uniform float impactSkyRadii[3];
        uniform float impactSkyStrengths[3];
        uniform float starBrightnessGain;
        uniform float starSizeGain;
        varying vec3 vStarColor;
        varying float vStarAlpha;
        void main() {
          float wave = 0.5 + 0.5 * sin(time * aSpeed + aPhase * 6.2831853);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vec4 clipPosition = projectionMatrix * mvPosition;
          vec2 starUv = clipPosition.xy / max(0.001, clipPosition.w) * 0.5 + 0.5;
          float localSkyLight = 0.0;
          for (int lightIndex = 0; lightIndex < 3; lightIndex += 1) {
            float radius = max(0.001, impactSkyRadii[lightIndex]);
            vec2 offset = starUv - impactSkyCenters[lightIndex];
            vec2 upwardEllipse = vec2(offset.x / radius, offset.y / (radius * 0.72));
            upwardEllipse.y -= 0.22;
            float falloff = 1.0 - smoothstep(0.0, 1.0, length(upwardEllipse));
            localSkyLight = max(localSkyLight, falloff * impactSkyStrengths[lightIndex]);
          }
          vStarAlpha = clamp(
            0.28 + wave * 0.42 + treble * (0.04 + aTint * 0.035)
              + localSkyLight * starBrightnessGain,
            0.0,
            1.0
          );
          vStarColor = aTint < 0.5 ? starColors[0] : (aTint < 1.5 ? starColors[1] : starColors[2]);
          gl_PointSize = aSize
            * (1.0 + localSkyLight * starSizeGain)
            * (150.0 / max(1.0, -mvPosition.z));
          gl_Position = clipPosition;
        }
      `;

const NIGHT_SKY_FRAGMENT_SHADER = `
        varying vec3 vStarColor;
        varying float vStarAlpha;
        void main() {
          float radius = length(gl_PointCoord - vec2(0.5));
          float soft = 1.0 - smoothstep(0.08, 0.5, radius);
          gl_FragColor = vec4(vStarColor, vStarAlpha * soft);
        }
      `;

export function getNightSkyShaderSource() {
  return { vertex: NIGHT_SKY_VERTEX_SHADER, fragment: NIGHT_SKY_FRAGMENT_SHADER } as const;
}

export class ParticleDirector {
  private readonly mount: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(47, 1, 0.1, 260);
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly ambientLight = new THREE.HemisphereLight(0x8ab6ff, 0x09020c, 0.58);
  private readonly coreLight = new THREE.PointLight(0x9f45ff, 8, 105, 1.7);
  private readonly rimLight = new THREE.DirectionalLight(0x246dff, 1.65);
  private readonly topLight = new THREE.DirectionalLight(
    TOP_LIGHT_CONFIG.color,
    TOP_LIGHT_CONFIG.intensity
  );
  private readonly topLightTarget = new THREE.Object3D();
  private readonly moonlights = Array.from(
    { length: MOONLIGHT_COUNT },
    (_, index) => new THREE.SpotLight(MOONLIGHT_COLORS[index], 0, 95, 0.24, 0.76, 1.5)
  );
  private readonly moonlightTargets = Array.from(
    { length: MOONLIGHT_COUNT },
    () => new THREE.Object3D()
  );
  private readonly planetGroup = new THREE.Group();
  private readonly planetCore: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly atmosphere: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private terrain!: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  private terrainInner!: THREE.InstancedMesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private frames: SphereFrame[] = [];
  private heights = new Float32Array();
  private sparseHeightTimes = new Float64Array();
  private sparsePeakRelease = new Uint8Array();
  private sparseDriveEnvelopes = new Float32Array();
  private sparseImpactHighlights = new Uint8Array();
  private sparkleWeights = new Float32Array();
  private cellWidthsX = new Float32Array();
  private cellWidthsZ = new Float32Array();
  private orientations = new Float32Array();
  private drumheadWeights = new Float32Array();
  private localMotionWeights = new Float32Array();
  private localMotionPhases = new Float32Array();
  private localMotionBandMixes = new Float32Array();
  private gridSize = 0;
  private effectiveDensity: GridDensity;
  private performanceDensity: GridDensity;
  private settings: AppSettings;
  private currentSceneTheme: ReactorTheme;
  private currentGridTheme: GridTheme;
  private readonly dummy = new THREE.Object3D();
  private readonly normal = new THREE.Vector3();
  private readonly tangent = new THREE.Vector3();
  private readonly bitangent = new THREE.Vector3();
  private readonly orientation = new THREE.Quaternion();
  private readonly basisMatrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly resizeObserver: ResizeObserver;
  private readonly sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly fireworkParticles: THREE.InstancedMesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private readonly impactSkyLight: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly nightSky: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly stageLightRig = new Float32Array(STAGE_LIGHT_COUNT * STAGE_LIGHT_STRIDE);
  private readonly trebleHalos: THREE.InstancedMesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly pulseTopGlows: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly sparkPositions = new Float32Array(MAX_SPARKS * 3);
  private readonly sparkVelocities = new Float32Array(MAX_SPARKS * 3);
  private readonly sparkLife = new Float32Array(MAX_SPARKS);
  private readonly fireworkPositions = new Float32Array(MAX_FIREWORK_PARTICLES * 3);
  private readonly fireworkVelocities = new Float32Array(MAX_FIREWORK_PARTICLES * 3);
  private readonly fireworkNormals = new Float32Array(MAX_FIREWORK_PARTICLES * 3);
  private readonly fireworkSizes = new Float32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkOpacities = new Float32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkBrightness = new Float32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkBrightnessScales = new Float32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkRotationAxes = new Float32Array(MAX_FIREWORK_PARTICLES * 3);
  private readonly fireworkAngularSpeeds = new Float32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkLife = new Float32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkMaxLife = new Float32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkStartColors = new Uint32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkEndColors = new Uint32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkColor = new THREE.Color();
  private readonly fireworkEndColor = new THREE.Color();
  private readonly impactSkyWorldPosition = new THREE.Vector3();
  private readonly impactSkyEndColor = new THREE.Color();
  private readonly fireworkRotationAxis = new THREE.Vector3();
  private readonly fireworkTravelStart = new THREE.Vector3();
  private readonly fireworkTravelProbe = new THREE.Vector3();
  private readonly fireworkTravelNormal = new THREE.Vector3();
  private readonly cubeRotationSample: CubeRotation = {
    axisX: 0,
    axisY: 0,
    axisZ: 0,
    angularSpeed: 0
  };
  private readonly cubeVisibilitySample: CubeVisibility = { opacity: 1, scale: 1 };
  private impactSkyCursor = 0;
  private readonly impactSkyStartTimes = new Float64Array(IMPACT_SKY_LIGHT.capacity).fill(-1);
  private readonly impactSkyPositions = new Float32Array(IMPACT_SKY_LIGHT.capacity * 3);
  private readonly impactSkyNormals = new Float32Array(IMPACT_SKY_LIGHT.capacity * 3);
  private readonly impactSkyStartColors = new Uint32Array(IMPACT_SKY_LIGHT.capacity);
  private readonly impactSkyEndColors = new Uint32Array(IMPACT_SKY_LIGHT.capacity);
  private readonly treblePulseState = createTreblePulseState();
  private readonly treblePulseDecision: TreblePulseDecision = {
    state: this.treblePulseState,
    trigger: false,
    peakCount: 0
  };
  private readonly trebleEnvelope: TreblePeakEnvelope = {
    alive: false,
    lift: 0,
    halo: 0,
    haloScale: 0
  };
  private readonly treblePeakCenters = new Int32Array(MAX_TREBLE_PEAKS);
  private readonly treblePeakStartTimes = new Float64Array(MAX_TREBLE_PEAKS);
  private readonly treblePeakEnergies = new Float32Array(MAX_TREBLE_PEAKS);
  private treblePeakSignals = new Float32Array();
  private treblePeakSignalAttribute: THREE.BufferAttribute | null = null;
  private treblePeakRenderSignalAttribute: THREE.InstancedBufferAttribute | null = null;
  private readonly haloDummy = new THREE.Object3D();
  private readonly haloAxis = new THREE.Vector3(0, 0, 1);
  private readonly haloNormal = new THREE.Vector3();
  private readonly haloColor = new THREE.Color();
  private readonly pulseGlowStartColor = new THREE.Color();
  private readonly pulseGlowColor = new THREE.Color();
  private readonly pulseGlowEndColor = new THREE.Color();
  private readonly tempoState = createTempoTrackerState();
  private readonly tempoDecision: TempoDecision = {
    state: this.tempoState,
    trigger: false,
    beatInterval: this.tempoState.beatInterval
  };
  private planetRotationAngle = 0;
  private planetRotationSpeed = 0;
  private readonly stageHotspotUv: StageHotspotUv = { u: 0, v: 0 };
  private readonly bassImpactEnvelope: BassImpactEnvelope = {
    alive: false,
    beamProgress: 0,
    beamOpacity: 0,
    flash: 0,
    ringProgress: 0,
    ringOpacity: 0,
    surfaceWave: 0
  };
  private readonly bassImpactCenters = new Int32Array(MAX_BASS_IMPACTS);
  private readonly bassImpactStartTimes = new Float64Array(MAX_BASS_IMPACTS);
  private readonly bassImpactStartColors = new Uint32Array(MAX_BASS_IMPACTS);
  private readonly bassImpactEndColors = new Uint32Array(MAX_BASS_IMPACTS);
  private readonly bassImpactFireworkEmitted = new Uint8Array(MAX_BASS_IMPACTS);
  private readonly bassImpactHighlights = new Uint8Array(MAX_BASS_IMPACTS);
  private readonly bassImpactDurations = new Float32Array(MAX_BASS_IMPACTS);
  private readonly bassImpactWaveDurations = new Float32Array(MAX_BASS_IMPACTS);
  private readonly bassImpactWaveCounts = new Uint8Array(MAX_BASS_IMPACTS);
  private readonly bassImpactWaves = new Float32Array(
    MAX_BASS_IMPACTS * BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE
  );
  private readonly bassImpactTriggerBass = new Float32Array(MAX_BASS_IMPACTS);
  private readonly bassImpactWaveSample: BassImpactWave = {
    axisX: 1,
    axisY: 1,
    rotation: 0,
    offsetX: 0,
    offsetY: 0,
    delay: 0,
    radiusScale: 0.3,
    bandScale: 1,
    heightSeed: 0
  };
  private readonly bassImpactWaveEnvelope: BassImpactEnvelope = {
    alive: false,
    beamProgress: 0,
    beamOpacity: 0,
    flash: 0,
    ringProgress: 0,
    ringOpacity: 0,
    surfaceWave: 0
  };
  private readonly bassImpactBeamGeometry: THREE.CylinderGeometry;
  private readonly bassImpactBeams: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>[];
  private readonly bassImpactLights: THREE.PointLight[];
  private pulseColorStart = new Float32Array();
  private pulseColorEnd = new Float32Array();
  private readonly bassBeamAxis = new THREE.Vector3(0, 1, 0);
  private readonly bassImpactNormal = new THREE.Vector3();
  private readonly gpuImpactData = createGpuImpactTextureData();
  private readonly gpuImpactTexture = new THREE.DataTexture(
    this.gpuImpactData,
    GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE,
    GPU_TERRAIN_IMPACT_WAVES,
    THREE.RGBAFormat,
    THREE.FloatType
  );
  private gpuTerrainUniforms!: GpuTerrainUniforms;
  private readonly heightStateScene = new THREE.Scene();
  private readonly heightStateCamera = new THREE.Camera();
  private heightStatePoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private heightStateTargets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private heightStateReadIndex = 0;
  private gpuImpactSurfaceGlow = 0;
  private sparkCursor = 0;
  private fireworkCursor = 0;
  private treblePeakCursor = 0;
  private bassImpactCursor = 0;
  private lastElapsed = 0;
  private frameAverageMs = 16.7;
  private frameCount = 0;
  private pixelRatio = 0;
  private disposed = false;

  constructor({ mount, settings }: ParticleDirectorOptions) {
    this.mount = mount;
    this.settings = settings;
    this.performanceDensity = settings.gridDensity;
    this.effectiveDensity = resolveViewportGridDensity(
      settings.gridDensity,
      mount.clientWidth || 1
    );
    this.currentSceneTheme = resolveReactorTheme(settings.reactorTheme);
    this.currentGridTheme = resolveGridTheme(settings.reactorTheme);
    this.renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = false;
    this.gpuImpactTexture.minFilter = THREE.NearestFilter;
    this.gpuImpactTexture.magFilter = THREE.NearestFilter;
    this.gpuImpactTexture.generateMipmaps = false;
    this.gpuImpactTexture.needsUpdate = true;

    const renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      0.9,
      CRYSTAL_PILLAR_APPEARANCE.bloomRadius,
      CRYSTAL_PILLAR_APPEARANCE.bloomThreshold
    );
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(renderPass);
    this.composer.addPass(this.bloomPass);

    this.camera.position.set(0, 23, 76);
    this.camera.lookAt(0, 1, 0);
    this.scene.fog = new THREE.FogExp2(0x08264f, 0.011);
    this.scene.add(
      this.ambientLight,
      this.coreLight,
      this.rimLight,
      this.topLight,
      this.topLightTarget
    );
    this.coreLight.position.set(0, 14, 20);
    this.rimLight.position.set(-34, 38, 28);
    this.topLight.position.set(-18, 54, 24);
    this.topLightTarget.position.set(0, 0, -8);
    this.topLight.target = this.topLightTarget;
    for (let index = 0; index < MOONLIGHT_COUNT; index += 1) {
      this.moonlights[index].target = this.moonlightTargets[index];
      this.moonlights[index].castShadow = false;
      this.scene.add(this.moonlights[index], this.moonlightTargets[index]);
    }

    this.planetCore = new THREE.Mesh(
      createFlatDiskGeometry(DISC_RADIUS - 0.35, 128),
      new THREE.MeshStandardMaterial({
        color: 0x05030a,
        emissive: 0x090414,
        emissiveIntensity: 0.3,
        metalness: 0.64,
        roughness: 0.5
      })
    );
    this.atmosphere = new THREE.Mesh(
      createFlatDiskGeometry(DISC_RADIUS + 1.5, 128),
      createAtmosphereMaterial()
    );
    this.planetCore.position.y = -0.55;
    this.atmosphere.position.y = -0.22;
    this.planetGroup.position.y = DISC_CENTER_Y;
    this.planetGroup.add(this.planetCore, this.atmosphere);
    this.scene.add(this.planetGroup);

    this.treblePeakCenters.fill(-1);
    this.treblePeakStartTimes.fill(-1);
    this.bassImpactCenters.fill(-1);
    this.bassImpactStartTimes.fill(-1);
    this.sparks = this.createSparks();
    this.fireworkParticles = this.createFireworkParticles();
    this.impactSkyLight = this.createImpactSkyLight();
    this.nightSky = this.createNightSky();
    this.trebleHalos = this.createTrebleHalos();
    this.pulseTopGlows = this.createPulseTopGlows();
    this.bassImpactBeamGeometry = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
    this.bassImpactBeams = this.createBassImpactBeams();
    this.bassImpactLights = this.createBassImpactLights();
    this.planetGroup.add(
      this.sparks,
      this.fireworkParticles,
      this.trebleHalos,
      this.pulseTopGlows,
      ...this.bassImpactBeams,
      ...this.bassImpactLights
    );
    this.scene.add(this.nightSky);
    this.rebuildTerrain(this.effectiveDensity);
    this.applyTheme(this.currentSceneTheme, this.currentGridTheme);

    this.mount.appendChild(this.renderer.domElement);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.mount);
    this.resize();
  }

  updateSettings(settings: AppSettings): void {
    const densityChanged = settings.gridDensity !== this.settings.gridDensity;
    const pulseColorsChanged = settings.pulseColorStart !== this.settings.pulseColorStart
      || settings.pulseColorEnd !== this.settings.pulseColorEnd;
    const trebleHighlightChanged = settings.trebleHighlightColor !== this.settings.trebleHighlightColor
      || settings.trebleHighlightThreshold !== this.settings.trebleHighlightThreshold;
    const sparksDisabled = this.settings.sparksEnabled && !settings.sparksEnabled;
    const ripplesDisabled = this.settings.ripplesEnabled && !settings.ripplesEnabled;
    this.settings = settings;
    if (sparksDisabled) {
      this.clearSparks();
    }
    if (ripplesDisabled) {
      this.clearBassImpacts();
      this.clearFireworkParticles();
    }
    if (densityChanged) {
      this.performanceDensity = settings.gridDensity;
      this.effectiveDensity = resolveViewportGridDensity(
        settings.gridDensity,
        this.mount.clientWidth || 1
      );
      this.pixelRatio = Math.min(this.pixelRatio, this.targetPixelRatio());
      this.rebuildTerrain(this.effectiveDensity);
      this.resize();
    } else if (pulseColorsChanged) {
      this.writePulseColors();
    }
    if (trebleHighlightChanged && this.gpuTerrainUniforms) {
      this.writeTrebleHighlightSettings();
    }
  }

  update(features: AudioFeatures, elapsedTime: number): void {
    const frameStart = performance.now();
    const rotationDelta = getPlanetRotationFrameDelta(elapsedTime, this.lastElapsed);
    const delta = Math.min(0.05, Math.max(1 / 240, elapsedTime - this.lastElapsed || 1 / 60));
    this.lastElapsed = elapsedTime;
    const requestedSceneTheme = resolveReactorTheme(this.settings.reactorTheme);
    const requestedGridTheme = resolveGridTheme(this.settings.reactorTheme);
    if (
      requestedSceneTheme !== this.currentSceneTheme
      || requestedGridTheme !== this.currentGridTheme
    ) {
      this.currentSceneTheme = requestedSceneTheme;
      this.currentGridTheme = requestedGridTheme;
      this.applyTheme(requestedSceneTheme, requestedGridTheme);
    }

    const sensitivity = this.settings.sensitivity * this.settings.visualIntensity;
    this.updateTreblePeaks(features, elapsedTime);
    const bassImpactFlash = this.updateBassImpacts(features, elapsedTime);
    const maxPulseGlow = this.updateGpuPulseTopGlows(features, elapsedTime, sensitivity);
    const maxImpactGlow = this.gpuImpactSurfaceGlow;
    this.updateTrebleHalos(elapsedTime, features);
    this.updateSparks(features, delta, elapsedTime);
    this.updateFireworkParticles(delta);
    this.updateStageLights(elapsedTime, features);
    const targetPlanetRotationSpeed = samplePlanetTargetAngularSpeed(
      this.settings.cameraRotation,
      this.tempoState.beatInterval,
      features.volume,
      features.beatPulse
    );
    this.planetRotationSpeed = dampPlanetAngularSpeed(
      this.planetRotationSpeed,
      targetPlanetRotationSpeed,
      rotationDelta
    );
    this.planetRotationAngle = advancePlanetRotationAngle(
      this.planetRotationAngle,
      this.planetRotationSpeed,
      rotationDelta
    );
    this.planetGroup.rotation.y = this.planetRotationAngle;
    const hotspotUv = resolveStageHotspotUv(
      this.planetRotationAngle,
      DISC_RADIUS,
      this.stageHotspotUv
    );
    this.gpuTerrainUniforms.activityHotspotUv.value.set(hotspotUv.u, hotspotUv.v);
    const gradientUniforms = this.terrain.material.userData.gradientUniforms as GradientTerrainUniforms;
    gradientUniforms.time.value = elapsedTime;
    gradientUniforms.tempo.value = 0.25 + features.beatPulse * 0.75;
    this.gpuTerrainUniforms.terrainTime.value = elapsedTime;
    this.gpuTerrainUniforms.audioBass.value = clampFinite(features.bassEnergy, 0, 1);
    this.gpuTerrainUniforms.audioMid.value = clampFinite(features.midEnergy, 0, 1);
    this.gpuTerrainUniforms.audioTreble.value = clampFinite(features.trebleEnergy, 0, 1);
    this.gpuTerrainUniforms.audioBeat.value = clampFinite(features.beatPulse, 0, 1);
    this.gpuTerrainUniforms.terrainResponseRadius.value = this.settings.responseRadius;
    this.gpuTerrainUniforms.terrainSensitivity.value = sensitivity;
    this.gpuTerrainUniforms.terrainHeightScale.value = this.settings.terrainHeight;
    this.gpuTerrainUniforms.terrainMotionSpeed.value = this.settings.motionSpeed;
    this.updateHeightState(delta);
    gradientUniforms.beatGlow.value = clampFinite(features.beatPulse, 0, 1);
    const interiorLight = sampleInteriorTransmission(features.bassEnergy, features.volume);
    gradientUniforms.interiorLight.value = interiorLight;
    const innerUniforms = this.terrainInner.material.uniforms as InnerTerrainUniforms;
    innerUniforms.interiorLight.value = interiorLight;
    this.nightSky.material.uniforms.time.value = elapsedTime;
    this.nightSky.material.uniforms.treble.value = clampFinite(features.trebleEnergy, 0, 1);

    const rig = getHorizonCameraRig(false, features, elapsedTime);
    this.camera.position.set(
      Math.sin(rig.azimuth) * rig.radius,
      rig.height,
      Math.cos(rig.azimuth) * rig.radius
    );
    this.camera.lookAt(0, rig.lookAtY, 0);
    this.coreLight.intensity = 7 + interiorLight * 18 + features.beatPulse * 4;
    this.coreLight.position.y = 11 + features.bassEnergy * 8;
    this.planetCore.material.emissiveIntensity = 0.38 + interiorLight * 0.55;
    this.rimLight.intensity = 2.4 + features.midEnergy * 4.2 + features.beatPulse * 1.8;
    this.rimLight.position.x = Math.sin(elapsedTime * (0.16 + features.beatPulse * 0.24)) * 38;
    this.topLight.intensity = 3.4 + features.volume * 5.2 + features.trebleEnergy * 2.4;
    this.topLight.position.x = Math.cos(elapsedTime * 0.2) * 24;
    this.atmosphere.material.uniforms.intensity.value = 0.42 + features.trebleEnergy * 0.18;
    this.bloomPass.strength = Math.min(
      1.7,
      REACTOR_THEMES[this.currentSceneTheme].bloom
        + features.trebleEnergy * 0.3
        + maxPulseGlow * PULSE_LIGHT_RESPONSE.bloomContribution
        + bassImpactFlash * 0.48
        + maxImpactGlow * VISUAL_RESPONSE.impactBloom
    );
    this.composer.render();
    this.updateAdaptiveQuality(performance.now() - frameStart);
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.disposeHeightState();
    this.terrain.dispose();
    this.terrainInner.dispose();
    this.terrain.geometry.dispose();
    this.terrain.material.dispose();
    this.terrainInner.material.dispose();
    this.planetCore.geometry.dispose();
    this.planetCore.material.dispose();
    this.atmosphere.geometry.dispose();
    this.atmosphere.material.dispose();
    this.sparks.geometry.dispose();
    this.sparks.material.dispose();
    this.fireworkParticles.geometry.dispose();
    this.fireworkParticles.material.dispose();
    this.impactSkyLight.geometry.dispose();
    this.impactSkyLight.material.dispose();
    this.nightSky.geometry.dispose();
    this.nightSky.material.dispose();
    this.trebleHalos.geometry.dispose();
    this.trebleHalos.material.dispose();
    this.pulseTopGlows.geometry.dispose();
    this.pulseTopGlows.material.dispose();
    this.bassImpactBeamGeometry.dispose();
    for (const beam of this.bassImpactBeams) {
      beam.material.dispose();
    }
    this.bloomPass.dispose();
    this.composer.dispose();
    this.gpuImpactTexture.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private writePulseColors(geometry?: THREE.BufferGeometry): void {
    const start = parseSettingsColor(this.settings.pulseColorStart);
    const end = parseSettingsColor(this.settings.pulseColorEnd);
    writePulseGradientAttributes(start, end, this.pulseColorStart, this.pulseColorEnd);
    this.pulseGlowStartColor.setHex(start);
    this.pulseGlowEndColor.setHex(end);
    const targetGeometry = geometry ?? this.terrain?.geometry;
    const startAttribute = targetGeometry?.getAttribute('pulseColorStart');
    const endAttribute = targetGeometry?.getAttribute('pulseColorEnd');
    if (startAttribute) startAttribute.needsUpdate = true;
    if (endAttribute) endAttribute.needsUpdate = true;
  }

  private writeTrebleHighlightSettings(): void {
    this.gpuTerrainUniforms.trebleHighlightColor.value.setHex(
      parseSettingsColor(this.settings.trebleHighlightColor)
    );
    this.gpuTerrainUniforms.trebleHighlightThreshold.value = clampFinite(
      this.settings.trebleHighlightThreshold,
      0.4,
      0.95
    );
  }

  private rebuildTerrain(density: GridDensity): void {
    this.disposeHeightState();
    if (this.terrain) {
      this.planetGroup.remove(this.terrain, this.terrainInner);
      this.terrain.dispose();
      this.terrainInner.dispose();
      this.terrain.geometry.dispose();
      this.terrain.material.dispose();
      this.terrainInner.material.dispose();
      this.treblePeakRenderSignalAttribute = null;
    }
    this.gridSize = getGridSizeForDensity(density);
    this.frames = createFlatDiscFrames(this.gridSize, DISC_RADIUS);
    const count = this.frames.length;
    const gridUv = new Float32Array(count * 2);
    const surfaceMask = new Float32Array(count);
    const motionSeedAttributes = new Float32Array(count * 3);
    const drumheadWeightAttributes = new Float32Array(count);
    this.heights = new Float32Array(count);
    this.heights.fill(GRID_BASE_HEIGHT);
    this.sparseHeightTimes = new Float64Array(count);
    this.sparseHeightTimes.fill(-1);
    this.sparsePeakRelease = new Uint8Array(count);
    this.sparseDriveEnvelopes = new Float32Array(count);
    this.sparseImpactHighlights = new Uint8Array(count);
    this.sparkleWeights = new Float32Array(count);
    this.pulseColorStart = new Float32Array(count * 3);
    this.pulseColorEnd = new Float32Array(count * 3);
    this.cellWidthsX = new Float32Array(count);
    this.cellWidthsZ = new Float32Array(count);
    this.orientations = new Float32Array(count * 4);
    this.drumheadWeights = new Float32Array(count);
    this.localMotionWeights = new Float32Array(count);
    this.localMotionPhases = new Float32Array(count);
    this.localMotionBandMixes = new Float32Array(count);
    this.treblePeakSignals = new Float32Array(count * 2);
    for (let index = 0; index < count; index += 1) {
      this.treblePeakSignals[index * 2] = -1;
    }
    clearGpuImpactTextureData(this.gpuImpactData);
    if (this.gpuTerrainUniforms) {
      this.gpuTerrainUniforms.impactWaveCount.value = 0;
    }
    this.gpuImpactTexture.needsUpdate = true;
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.translate(0, 0.5, 0);
    geometry.setAttribute('gridUv', new THREE.InstancedBufferAttribute(gridUv, 2));
    geometry.setAttribute('surfaceMask', new THREE.InstancedBufferAttribute(surfaceMask, 1));
    geometry.setAttribute('motionSeed', new THREE.InstancedBufferAttribute(motionSeedAttributes, 3));
    geometry.setAttribute(
      'drumheadWeight',
      new THREE.InstancedBufferAttribute(drumheadWeightAttributes, 1)
    );
    geometry.setAttribute(
      'pulseColorStart',
      new THREE.InstancedBufferAttribute(this.pulseColorStart, 3).setUsage(THREE.StaticDrawUsage)
    );
    geometry.setAttribute(
      'pulseColorEnd',
      new THREE.InstancedBufferAttribute(this.pulseColorEnd, 3).setUsage(THREE.StaticDrawUsage)
    );
    this.treblePeakRenderSignalAttribute = new THREE.InstancedBufferAttribute(
      this.treblePeakSignals,
      2
    ).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('treblePeakSignal', this.treblePeakRenderSignalAttribute);
    this.writePulseColors(geometry);
    this.gpuTerrainUniforms = createGpuTerrainUniforms(this.gpuImpactTexture);
    this.writeTrebleHighlightSettings();
    const material = createGradientTerrainMaterial(this.currentGridTheme, this.gpuTerrainUniforms);
    this.terrain = new THREE.InstancedMesh(geometry, material, count);
    this.terrain.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    this.terrain.frustumCulled = false;
    this.terrain.renderOrder = 2;
    this.terrainInner = new THREE.InstancedMesh(
      geometry,
      createInnerTerrainMaterial(this.currentGridTheme, this.gpuTerrainUniforms),
      count
    );
    this.terrainInner.instanceMatrix = this.terrain.instanceMatrix;
    this.terrainInner.frustumCulled = false;
    this.terrainInner.renderOrder = 1;
    for (let index = 0; index < count; index += 1) {
      const frame = this.frames[index];
      const motionSeed = createGridMotionSeed(index);
      const uvOffset = index * 2;
      const seedOffset = index * 3;
      gridUv[uvOffset] = frame.u;
      gridUv[uvOffset + 1] = frame.v;
      surfaceMask[index] = frame.surfaceMask;
      motionSeedAttributes[seedOffset] = motionSeed.weight;
      motionSeedAttributes[seedOffset + 1] = motionSeed.phase;
      motionSeedAttributes[seedOffset + 2] = motionSeed.bandMix;
      this.drumheadWeights[index] = sampleBassDrumhead(
        (frame.u - 0.5) * 2,
        (frame.v - 0.5) * 2,
        1
      );
      drumheadWeightAttributes[index] = this.drumheadWeights[index];
      this.localMotionWeights[index] = motionSeed.weight;
      this.localMotionPhases[index] = motionSeed.phase;
      this.localMotionBandMixes[index] = motionSeed.bandMix;
      this.sparkleWeights[index] = frame.surfaceMask
        * clampFinite(motionSeed.bandMix * 0.58 + motionSeed.weight * 0.42, 0, 1);
      const dimensions = getFlatDiscCellDimensions(frame, this.gridSize, DISC_RADIUS);
      this.cellWidthsX[index] = dimensions.x * GRID_COLUMN_WIDTH_SCALE;
      this.cellWidthsZ[index] = dimensions.z * GRID_COLUMN_WIDTH_SCALE;
      this.tangent.fromArray(frame.tangent);
      this.normal.fromArray(frame.normal);
      this.bitangent.fromArray(frame.bitangent).negate();
      this.basisMatrix.makeBasis(this.tangent, this.normal, this.bitangent);
      this.orientation.setFromRotationMatrix(this.basisMatrix).toArray(this.orientations, index * 4);
      this.dummy.position.set(
        frame.position[0] + frame.normal[0] * SURFACE_OFFSET,
        frame.position[1] + frame.normal[1] * SURFACE_OFFSET,
        frame.position[2] + frame.normal[2] * SURFACE_OFFSET
      );
      this.dummy.quaternion.fromArray(this.orientations, index * 4);
      this.dummy.scale.set(
        this.cellWidthsX[index] * frame.surfaceMask,
        1,
        this.cellWidthsZ[index] * frame.surfaceMask
      );
      this.dummy.updateMatrix();
      this.terrain.setMatrixAt(index, this.dummy.matrix);
      this.color.setHex(mixThemeGradient(
        this.currentGridTheme,
        sampleGpuStaticColorAmount(frame.u, frame.v, motionSeed.bandMix)
      ));
      this.terrain.setColorAt(index, this.color);
    }
    this.terrain.instanceMatrix.needsUpdate = true;
    this.terrainInner.instanceColor = this.terrain.instanceColor;
    this.rebuildHeightState(
      gridUv,
      surfaceMask,
      motionSeedAttributes,
      drumheadWeightAttributes,
      this.treblePeakSignals
    );
    this.planetGroup.add(this.terrainInner, this.terrain);
    this.clearTreblePeaks();
    this.clearBassImpacts();
  }

  private rebuildHeightState(
    gridUv: Float32Array,
    surfaceMask: Float32Array,
    motionSeeds: Float32Array,
    drumheadWeights: Float32Array,
    treblePeakSignals: Float32Array
  ): void {
    const count = surfaceMask.length;
    const stateUv = new Float32Array(count * 2);
    const positions = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      const column = index % this.gridSize;
      const row = Math.floor(index / this.gridSize);
      stateUv[index * 2] = (column + 0.5) / this.gridSize;
      stateUv[index * 2 + 1] = (row + 0.5) / this.gridSize;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('stateUv', new THREE.BufferAttribute(stateUv, 2));
    geometry.setAttribute('gridUv', new THREE.BufferAttribute(gridUv, 2));
    geometry.setAttribute('surfaceMask', new THREE.BufferAttribute(surfaceMask, 1));
    geometry.setAttribute('motionSeed', new THREE.BufferAttribute(motionSeeds, 3));
    geometry.setAttribute('drumheadWeight', new THREE.BufferAttribute(drumheadWeights, 1));
    this.treblePeakSignalAttribute = new THREE.BufferAttribute(treblePeakSignals, 2)
      .setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('treblePeakSignal', this.treblePeakSignalAttribute);

    const material = createHeightStateMaterial(this.gpuTerrainUniforms);
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.heightStateScene.add(points);
    this.heightStatePoints = points;
    this.heightStateTargets = [0, 1].map((index) => {
      const target = new THREE.WebGLRenderTarget(this.gridSize, this.gridSize, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: false,
        stencilBuffer: false,
        generateMipmaps: false
      });
      target.texture.colorSpace = THREE.NoColorSpace;
      target.texture.name = `music-show-height-state-${index}`;
      return target;
    }) as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
    this.heightStateReadIndex = 0;

    const previousTarget = this.renderer.getRenderTarget();
    const previousColor = this.renderer.getClearColor(new THREE.Color());
    const previousAlpha = this.renderer.getClearAlpha();
    const initial = encodeGpuHeightState(GRID_BASE_HEIGHT);
    this.renderer.setClearColor(new THREE.Color(initial[0], initial[1], initial[2]), 0);
    for (const target of this.heightStateTargets) {
      this.renderer.setRenderTarget(target);
      this.renderer.clear(true, false, false);
    }
    this.renderer.setRenderTarget(previousTarget);
    this.renderer.setClearColor(previousColor, previousAlpha);
    this.gpuTerrainUniforms.heightStateTexture.value = this.heightStateTargets[0].texture;
  }

  private updateHeightState(delta: number): void {
    if (!this.heightStateTargets || !this.heightStatePoints) return;
    const readTarget = this.heightStateTargets[this.heightStateReadIndex];
    const writeIndex = 1 - this.heightStateReadIndex;
    const writeTarget = this.heightStateTargets[writeIndex];
    const uniforms = this.heightStatePoints.material.uniforms;
    this.gpuTerrainUniforms.heightStateTexture.value = readTarget.texture;
    uniforms.stateDelta.value = clampFinite(delta, 0, GPU_HEIGHT_MEMORY.maximumDelta);
    uniforms.stateBeatInterval.value = clampFinite(this.tempoState.beatInterval, 0.18, 1.6);
    const previousTarget = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(writeTarget);
    this.renderer.render(this.heightStateScene, this.heightStateCamera);
    this.renderer.setRenderTarget(previousTarget);
    this.heightStateReadIndex = writeIndex;
    this.gpuTerrainUniforms.heightStateTexture.value = writeTarget.texture;
  }

  private disposeHeightState(): void {
    if (this.heightStatePoints) {
      this.heightStateScene.remove(this.heightStatePoints);
      this.heightStatePoints.geometry.dispose();
      this.heightStatePoints.material.dispose();
      this.heightStatePoints = null;
      this.treblePeakSignalAttribute = null;
    }
    if (this.heightStateTargets) {
      this.heightStateTargets[0].dispose();
      this.heightStateTargets[1].dispose();
      this.heightStateTargets = null;
    }
    if (this.gpuTerrainUniforms) {
      this.gpuTerrainUniforms.heightStateTexture.value = null;
    }
  }

  private createImpactSkyLight(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      createImpactSkyLightMaterial()
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = -3;
    return mesh;
  }

  private createNightSky(): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const positions = new Float32Array(NIGHT_SKY_CAPACITY * 3);
    const sizes = new Float32Array(NIGHT_SKY_CAPACITY);
    const phases = new Float32Array(NIGHT_SKY_CAPACITY);
    const speeds = new Float32Array(NIGHT_SKY_CAPACITY);
    const tints = new Float32Array(NIGHT_SKY_CAPACITY);
    for (let index = 0; index < NIGHT_SKY_CAPACITY; index += 1) {
      const seed = createNightStarSeed(index);
      const offset = index * 3;
      positions[offset] = seed.x * 86;
      positions[offset + 1] = 9 + seed.y * 58;
      positions[offset + 2] = -72 + seed.z * 42;
      sizes[index] = seed.size;
      phases[index] = seed.phase;
      speeds[index] = seed.speed;
      tints[index] = seed.tint;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geometry.setAttribute('aTint', new THREE.BufferAttribute(tints, 1));
    const skyUniforms = this.impactSkyLight.material.uniforms;
    const material = new THREE.ShaderMaterial({
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      uniforms: {
        time: { value: 0 },
        treble: { value: 0 },
        impactSkyCenters: skyUniforms.impactSkyCenters,
        impactSkyRadii: skyUniforms.impactSkyRadii,
        impactSkyStrengths: skyUniforms.impactSkyStrengths,
        starBrightnessGain: { value: IMPACT_SKY_LIGHT.starBrightnessGain },
        starSizeGain: { value: IMPACT_SKY_LIGHT.starSizeGain },
        starColors: {
          value: [new THREE.Color(0xeaf7ff), new THREE.Color(0x8fdcff), new THREE.Color(0xa892ff)]
        }
      },
      vertexShader: NIGHT_SKY_VERTEX_SHADER,
      fragmentShader: NIGHT_SKY_FRAGMENT_SHADER
    });
    const stars = new THREE.Points(geometry, material);
    stars.frustumCulled = false;
    stars.renderOrder = -2;
    return stars;
  }

  private updateStageLights(elapsed: number, features: AudioFeatures): void {
    writeStageLightRig(
      elapsed,
      this.tempoState.beatInterval,
      { volume: features.volume, mid: features.midEnergy, treble: features.trebleEnergy },
      this.stageLightRig
    );
    for (let index = 0; index < MOONLIGHT_COUNT; index += 1) {
      const offset = index * STAGE_LIGHT_STRIDE;
      const light = this.moonlights[index];
      const target = this.moonlightTargets[index];
      light.position.fromArray(this.stageLightRig, offset);
      light.color.setHex(MOONLIGHT_COLORS[index]);
      light.intensity = Math.min(
        18,
        sampleMoonlightIntensity(features.volume, features.midEnergy, features.beatPulse)
          * clampFinite(this.stageLightRig[offset + 10], 0.55, 1.25)
      );
      target.position.set(
        this.stageLightRig[offset] + this.stageLightRig[offset + 3] * 62,
        this.stageLightRig[offset + 1] + this.stageLightRig[offset + 4] * 62,
        this.stageLightRig[offset + 2] + this.stageLightRig[offset + 5] * 62
      );
    }
  }
  private createBassImpactBeams(): THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>[] {
    return Array.from({ length: MAX_BASS_IMPACTS }, () => {
      const beam = new THREE.Mesh(this.bassImpactBeamGeometry, createBassBeamMaterial());
      beam.frustumCulled = false;
      beam.renderOrder = 4;
      beam.visible = false;
      return beam;
    });
  }

  private createBassImpactLights(): THREE.PointLight[] {
    return Array.from({ length: MAX_BASS_IMPACTS }, () => {
      const light = new THREE.PointLight(0xffffff, 0, 38, 2);
      light.visible = false;
      return light;
    });
  }

  private updateBassImpacts(features: AudioFeatures, elapsed: number): number {
    clearGpuImpactTextureData(this.gpuImpactData);
    this.gpuImpactSurfaceGlow = 0;
    let gpuWaveCount = 0;
    let maxFlash = 0;
    let maxSurfaceGlow = 0;

    // Populate the complete compact wave set before any sparse beam/particle samples
    // the terrain, so overlapping impacts use the same data as the GPU shader.
    for (let slotOffset = 0; slotOffset < MAX_BASS_IMPACTS; slotOffset += 1) {
      const slot = getNewestFirstImpactSlot(
        this.bassImpactCursor,
        MAX_BASS_IMPACTS,
        slotOffset
      );
      const startTime = this.bassImpactStartTimes[slot];
      if (startTime < 0 || elapsed < startTime) continue;
      const impactAge = elapsed - startTime;
      const eventDuration = this.bassImpactDurations[slot] || 0.9;
      if (impactAge >= eventDuration || !this.frames[this.bassImpactCenters[slot]]) continue;
      const musicStrength = mixImpactMusicStrength(
        this.bassImpactTriggerBass[slot],
        features.bassEnergy,
        features.beatPulse
      );
      gpuWaveCount = this.writeGpuImpactWaves(
        slot,
        impactAge,
        musicStrength,
        gpuWaveCount
      );
      maxSurfaceGlow = Math.max(maxSurfaceGlow, this.gpuImpactSurfaceGlow);
    }
    this.gpuImpactSurfaceGlow = maxSurfaceGlow;

    for (let slotOffset = 0; slotOffset < MAX_BASS_IMPACTS; slotOffset += 1) {
      const slot = getNewestFirstImpactSlot(
        this.bassImpactCursor,
        MAX_BASS_IMPACTS,
        slotOffset
      );
      const startTime = this.bassImpactStartTimes[slot];
      if (startTime < 0) {
        this.bassImpactBeams[slot].visible = false;
        this.bassImpactLights[slot].visible = false;
        continue;
      }
      if (elapsed < startTime) {
        this.retireBassImpact(slot);
        continue;
      }
      const impactAge = elapsed - startTime;
      const eventDuration = this.bassImpactDurations[slot] || 0.9;
      if (impactAge >= eventDuration) {
        this.retireBassImpact(slot);
        continue;
      }
      const waveDuration = this.bassImpactWaveDurations[slot] || 0.9;
      sampleBassImpactEnvelope(
        Math.min(impactAge, waveDuration),
        waveDuration,
        this.bassImpactEnvelope
      );
      const center = this.bassImpactCenters[slot];
      const frame = this.frames[center];
      if (!frame) {
        this.retireBassImpact(slot);
        continue;
      }

      const musicStrength = mixImpactMusicStrength(
        this.bassImpactTriggerBass[slot],
        features.bassEnergy,
        features.beatPulse
      );
      const height = this.sampleSparseGpuHeight(center, features, elapsed, gpuWaveCount);
      const surfaceDistance = SURFACE_OFFSET + height + 0.1;
      if (this.bassImpactEnvelope.flash > 0.06 && this.bassImpactFireworkEmitted[slot] === 0) {
        this.emitImpactFireworks(
          frame,
          height,
          this.bassImpactStartColors[slot],
          this.bassImpactEndColors[slot],
          features.bassEnergy,
          this.tempoState.beatIndex
        );
        this.bassImpactFireworkEmitted[slot] = 1;
      }
      this.bassImpactNormal.fromArray(frame.normal);
      const beam = this.bassImpactBeams[slot];
      const beamLength = 18 + this.bassImpactEnvelope.flash * 5;
      const fallingOffset = (1 - this.bassImpactEnvelope.beamProgress) * 22;
      beam.position.set(
        frame.position[0] + frame.normal[0] * (surfaceDistance + fallingOffset + beamLength * 0.5),
        frame.position[1] + frame.normal[1] * (surfaceDistance + fallingOffset + beamLength * 0.5),
        frame.position[2] + frame.normal[2] * (surfaceDistance + fallingOffset + beamLength * 0.5)
      );
      beam.quaternion.setFromUnitVectors(this.bassBeamAxis, this.bassImpactNormal);
      const beamRadius = 0.28 + this.bassImpactEnvelope.flash * 0.46;
      beam.scale.set(beamRadius, beamLength, beamRadius);
      beam.material.uniforms.opacity.value = Math.min(
        1,
        this.bassImpactEnvelope.beamOpacity + this.bassImpactEnvelope.flash * 0.85
      );
      beam.visible = beam.material.uniforms.opacity.value > 0.01;

      const light = this.bassImpactLights[slot];
      light.position.set(
        frame.position[0] + frame.normal[0] * (surfaceDistance + 0.8),
        frame.position[1] + frame.normal[1] * (surfaceDistance + 0.8),
        frame.position[2] + frame.normal[2] * (surfaceDistance + 0.8)
      );
      const surfaceGlow = this.gpuImpactSurfaceGlow;
      maxSurfaceGlow = accumulateImpactSurfaceGlow(maxSurfaceGlow, surfaceGlow);
      light.intensity = this.bassImpactEnvelope.flash * 34
        + surfaceGlow * (4.5 + musicStrength * 7.5);
      light.visible = light.intensity > 0.02;
      maxFlash = Math.max(maxFlash, this.bassImpactEnvelope.flash);
    }

    this.gpuImpactSurfaceGlow = maxSurfaceGlow;
    const decision = advanceTempoTracker(
      this.tempoState,
      features.beatPulse,
      features.bassEnergy,
      elapsed,
      true,
      this.tempoDecision
    );
    if (this.settings.ripplesEnabled && decision.trigger) {
      const center = this.selectBoundedBassImpactIndex(decision.state.beatIndex * 37);
      if (center >= 0) {
        const slot = this.bassImpactCursor;
        this.bassImpactCursor = (this.bassImpactCursor + 1) % MAX_BASS_IMPACTS;
        const startColor = parseSettingsColor(this.settings.impactColorStart);
        const endColor = parseSettingsColor(this.settings.impactColorEnd);
        const ringColor = mixBassImpactColor(startColor, endColor, 0.62);
        const profile = createBassImpactProfile(decision.state.beatIndex * 37, decision.beatInterval);
        this.bassImpactCenters[slot] = center;
        this.bassImpactStartTimes[slot] = elapsed;
        this.bassImpactStartColors[slot] = startColor;
        this.bassImpactEndColors[slot] = endColor;
        this.bassImpactFireworkEmitted[slot] = 0;
        this.bassImpactHighlights[slot] = sampleGpuImpactHighlightEvent(
          decision.state.beatIndex * 37
        ) ? 1 : 0;
        const waveOffset = slot * BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE;
        const waveCount = writeBassImpactWaves(
          decision.state.beatIndex * 37,
          decision.beatInterval,
          this.bassImpactWaves,
          waveOffset
        );
        this.bassImpactWaveCounts[slot] = waveCount;
        this.bassImpactWaveDurations[slot] = profile.duration;
        const lastWave = readBassImpactWave(
          this.bassImpactWaves,
          waveCount - 1,
          waveOffset,
          this.bassImpactWaveSample
        );
        this.bassImpactDurations[slot] = lastWave.delay + profile.duration;
        this.bassImpactTriggerBass[slot] = clampFinite(features.bassEnergy, 0, 1);
        const beamMaterial = this.bassImpactBeams[slot].material;
        beamMaterial.uniforms.startColor.value.setHex(startColor);
        beamMaterial.uniforms.endColor.value.setHex(endColor);
        this.bassImpactLights[slot].color.setHex(ringColor);
      }
    }
    this.gpuTerrainUniforms.impactWaveCount.value = gpuWaveCount;
    this.gpuImpactTexture.needsUpdate = true;
    return maxFlash;
  }

  private selectBoundedBassImpactIndex(seed: number): number {
    return selectBoundedImpactFrameIndex(
      this.frames,
      this.gridSize,
      this.bassImpactCenters,
      seed,
      {
        u: this.gpuTerrainUniforms.activityHotspotUv.value.x,
        v: this.gpuTerrainUniforms.activityHotspotUv.value.y
      },
      this.settings.responseRadius
    );
  }

  private writeGpuImpactWaves(
    slot: number,
    impactAge: number,
    musicStrength: number,
    startIndex: number
  ): number {
    const center = this.bassImpactCenters[slot];
    const centerFrame = this.frames[center];
    if (!centerFrame) {
      this.gpuImpactSurfaceGlow = 0;
      return startIndex;
    }
    const waveDuration = this.bassImpactWaveDurations[slot] || 0.9;
    const waveCount = this.bassImpactWaveCounts[slot];
    const waveOffset = slot * BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE;
    let targetIndex = startIndex;
    let maxSurfaceGlow = 0;
    for (
      let waveIndex = 0;
      waveIndex < waveCount && targetIndex < GPU_TERRAIN_IMPACT_WAVES;
      waveIndex += 1
    ) {
      const wave = readBassImpactWave(
        this.bassImpactWaves,
        waveIndex,
        waveOffset,
        this.bassImpactWaveSample
      );
      const waveAge = impactAge - wave.delay;
      if (waveAge < 0) continue;
      sampleBassImpactEnvelope(waveAge, waveDuration, this.bassImpactWaveEnvelope);
      if (!this.bassImpactWaveEnvelope.alive || this.bassImpactWaveEnvelope.surfaceWave <= 0) {
        continue;
      }
      const strength = clampFinite(
        this.bassImpactWaveEnvelope.surfaceWave * musicStrength,
        0,
        1
      );
      const waveColor = mixBassImpactColor(
        this.bassImpactStartColors[slot],
        this.bassImpactEndColors[slot],
        this.bassImpactWaveEnvelope.ringProgress
      );
      this.gpuTerrainUniforms.impactColors.value[targetIndex].setHex(waveColor);
      writeGpuImpactWave(this.gpuImpactData, targetIndex, {
        centerU: centerFrame.u + wave.offsetX,
        centerV: centerFrame.v + wave.offsetY,
        progress: this.bassImpactWaveEnvelope.ringProgress,
        strength,
        radiusScale: wave.radiusScale,
        bandScale: wave.bandScale,
        heightSeed: wave.heightSeed,
        heat: this.bassImpactWaveEnvelope.flash * musicStrength,
        highlight: this.bassImpactHighlights[slot] > 0
      });
      targetIndex += 1;
      maxSurfaceGlow = Math.max(maxSurfaceGlow, this.bassImpactWaveEnvelope.surfaceWave);
    }
    this.gpuImpactSurfaceGlow = maxSurfaceGlow;
    return targetIndex;
  }

  private clearBassImpacts(): void {
    this.bassImpactCenters.fill(-1);
    this.bassImpactStartTimes.fill(-1);
    this.bassImpactStartColors.fill(0);
    this.bassImpactEndColors.fill(0);
    this.bassImpactFireworkEmitted.fill(0);
    this.bassImpactHighlights.fill(0);
    this.bassImpactTriggerBass.fill(0);
    this.bassImpactDurations.fill(0);
    this.bassImpactWaveDurations.fill(0);
    this.bassImpactWaveCounts.fill(0);
    this.bassImpactWaves.fill(0);
    clearGpuImpactTextureData(this.gpuImpactData);
    this.gpuImpactSurfaceGlow = 0;
    if (this.gpuTerrainUniforms) this.gpuTerrainUniforms.impactWaveCount.value = 0;
    this.gpuImpactTexture.needsUpdate = true;
    this.bassImpactCursor = 0;
    this.clearImpactSkyLights();
    for (let slot = 0; slot < MAX_BASS_IMPACTS; slot += 1) {
      this.bassImpactBeams[slot].visible = false;
      this.bassImpactLights[slot].visible = false;
      this.bassImpactLights[slot].intensity = 0;
    }
  }

  private updateImpactSkyLights(elapsed: number): void {
    const uniforms = this.impactSkyLight.material.uniforms;
    const centers = uniforms.impactSkyCenters.value as THREE.Vector2[];
    const colors = uniforms.impactSkyColors.value as THREE.Color[];
    const radii = uniforms.impactSkyRadii.value as number[];
    const strengths = uniforms.impactSkyStrengths.value as number[];
    this.planetGroup.updateWorldMatrix(true, false);
    this.camera.updateMatrixWorld(true);
    let activeCount = 0;
    for (let slot = 0; slot < IMPACT_SKY_LIGHT.capacity; slot += 1) {
      const startTime = this.impactSkyStartTimes[slot];
      const age = elapsed - startTime;
      if (startTime < 0 || age < 0 || age >= IMPACT_SKY_LIGHT.duration) {
        if (age >= IMPACT_SKY_LIGHT.duration) this.impactSkyStartTimes[slot] = -1;
        centers[slot].set(-2, -2);
        colors[slot].setHex(0);
        radii[slot] = IMPACT_SKY_LIGHT.startRadius;
        strengths[slot] = 0;
        continue;
      }
      const strength = sampleImpactSkyEnvelope(age) * IMPACT_SKY_LIGHT.maximumStrength;
      const radius = sampleImpactSkyRadius(age);
      const offset = slot * 3;
      this.impactSkyWorldPosition.set(
        this.impactSkyPositions[offset] + this.impactSkyNormals[offset] * 1.4,
        this.impactSkyPositions[offset + 1] + this.impactSkyNormals[offset + 1] * 1.4,
        this.impactSkyPositions[offset + 2] + this.impactSkyNormals[offset + 2] * 1.4
      );
      this.impactSkyWorldPosition.applyMatrix4(this.planetGroup.matrixWorld).project(this.camera);
      centers[slot].set(
        clampFinite(this.impactSkyWorldPosition.x * 0.5 + 0.5, 0.05, 0.95),
        clampFinite(
          this.impactSkyWorldPosition.y * 0.5
            + 0.5
            + radius * 0.24
            + sampleImpactSkyVerticalTravel(age),
          0.26,
          0.96
        )
      );
      this.impactSkyEndColor.setHex(this.impactSkyEndColors[slot]);
      colors[slot]
        .setHex(this.impactSkyStartColors[slot])
        .lerp(this.impactSkyEndColor, 0.58);
      radii[slot] = radius;
      strengths[slot] = strength;
      activeCount += 1;
    }
    this.impactSkyLight.visible = activeCount > 0;
  }

  private startImpactSkyLight(
    frame: SphereFrame,
    elapsed: number,
    startColor: number,
    endColor: number
  ): void {
    const slot = this.impactSkyCursor;
    this.impactSkyCursor = (this.impactSkyCursor + 1) % IMPACT_SKY_LIGHT.capacity;
    const offset = slot * 3;
    this.impactSkyStartTimes[slot] = elapsed;
    this.impactSkyPositions[offset] = frame.position[0];
    this.impactSkyPositions[offset + 1] = frame.position[1];
    this.impactSkyPositions[offset + 2] = frame.position[2];
    this.impactSkyNormals[offset] = frame.normal[0];
    this.impactSkyNormals[offset + 1] = frame.normal[1];
    this.impactSkyNormals[offset + 2] = frame.normal[2];
    this.impactSkyStartColors[slot] = startColor;
    this.impactSkyEndColors[slot] = endColor;
  }

  private clearImpactSkyLights(): void {
    if (!this.impactSkyLight) return;
    this.impactSkyCursor = 0;
    this.impactSkyStartTimes.fill(-1);
    this.impactSkyPositions.fill(0);
    this.impactSkyNormals.fill(0);
    this.impactSkyStartColors.fill(0);
    this.impactSkyEndColors.fill(0);
    const uniforms = this.impactSkyLight.material.uniforms;
    const strengths = uniforms.impactSkyStrengths.value as number[];
    const centers = uniforms.impactSkyCenters.value as THREE.Vector2[];
    for (let index = 0; index < IMPACT_SKY_LIGHT.capacity; index += 1) {
      strengths[index] = 0;
      centers[index].set(-2, -2);
    }
    this.impactSkyLight.visible = false;
  }

  private retireBassImpact(slot: number): void {
    this.bassImpactCenters[slot] = -1;
    this.bassImpactStartTimes[slot] = -1;
    this.bassImpactFireworkEmitted[slot] = 0;
    this.bassImpactHighlights[slot] = 0;
    this.bassImpactTriggerBass[slot] = 0;
    this.bassImpactDurations[slot] = 0;
    this.bassImpactWaveDurations[slot] = 0;
    this.bassImpactWaveCounts[slot] = 0;
    this.bassImpactWaves.fill(
      0,
      slot * BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE,
      (slot + 1) * BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE
    );
    this.bassImpactBeams[slot].visible = false;
    this.bassImpactLights[slot].visible = false;
    this.bassImpactLights[slot].intensity = 0;
  }

  private updateGpuPulseTopGlows(
    features: AudioFeatures,
    elapsed: number,
    sensitivity: number
  ): number {
    const bandEnergy = clampFinite(
      Math.max(features.midEnergy, features.trebleEnergy) * sensitivity,
      0,
      1
    );
    if (bandEnergy < 0.08 || this.frames.length === 0) {
      this.pulseTopGlows.count = 0;
      this.pulseTopGlows.visible = false;
      return 0;
    }
    const phase = Math.floor(elapsed * (1.2 + this.settings.motionSpeed * 1.8));
    let glowCount = 0;
    let maxGlow = 0;
    for (let candidate = 0; candidate < MAX_PULSE_TOP_GLOWS; candidate += 1) {
      const u = 0.16 + seeded(candidate, phase * 17 + 5) * 0.68;
      const v = 0.16 + seeded(candidate, phase * 23 + 11) * 0.68;
      const column = Math.min(this.gridSize - 1, Math.floor(u * this.gridSize));
      const row = Math.min(this.gridSize - 1, Math.floor(v * this.gridSize));
      const index = row * this.gridSize + column;
      const frame = this.frames[index];
      if (!frame || frame.surfaceMask === 0) continue;
      const wave = 0.5 + 0.5 * Math.sin(
        elapsed * this.settings.motionSpeed * (1.4 + this.localMotionBandMixes[index])
        + this.localMotionPhases[index]
      );
      const glow = clampFinite(
        bandEnergy * this.localMotionWeights[index] * (0.35 + wave * 1.2),
        0,
        PULSE_LIGHT_RESPONSE.topGlowMax
      );
      if (glow < 0.22) continue;
      const height = this.sampleSparseGpuHeight(index, features, elapsed);
      this.pulseGlowColor.copy(this.pulseGlowStartColor).lerp(this.pulseGlowEndColor, 0.48);
      this.pulseGlowColor.multiplyScalar(0.5 + glow * 0.62);
      this.dummy.position.set(
        frame.position[0] + frame.normal[0] * (SURFACE_OFFSET + height + 0.16),
        frame.position[1] + frame.normal[1] * (SURFACE_OFFSET + height + 0.16),
        frame.position[2] + frame.normal[2] * (SURFACE_OFFSET + height + 0.16)
      );
      this.dummy.quaternion.identity();
      this.dummy.scale.setScalar(0.14 + glow * 0.32);
      this.dummy.updateMatrix();
      this.pulseTopGlows.setMatrixAt(glowCount, this.dummy.matrix);
      this.pulseTopGlows.setColorAt(glowCount, this.pulseGlowColor);
      glowCount += 1;
      maxGlow = Math.max(maxGlow, glow);
    }
    this.pulseTopGlows.count = glowCount;
    this.pulseTopGlows.visible = glowCount > 0;
    if (glowCount > 0) {
      this.pulseTopGlows.instanceMatrix.needsUpdate = true;
      if (this.pulseTopGlows.instanceColor) this.pulseTopGlows.instanceColor.needsUpdate = true;
    }
    return maxGlow;
  }

  private createPulseTopGlows(): THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> {
    const geometry = new THREE.SphereGeometry(1, 12, 8);
    const material = new THREE.MeshBasicMaterial({
      blending: THREE.AdditiveBlending,
      color: 0xffffff,
      depthWrite: false,
      opacity: 0.66,
      toneMapped: false,
      transparent: true,
      vertexColors: true
    });
    const glows = new THREE.InstancedMesh(geometry, material, MAX_PULSE_TOP_GLOWS);
    glows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    glows.count = 0;
    glows.frustumCulled = false;
    glows.renderOrder = 5;
    glows.visible = false;
    return glows;
  }

  private createTrebleHalos(): THREE.InstancedMesh<THREE.RingGeometry, THREE.MeshBasicMaterial> {
    const geometry = new THREE.RingGeometry(0.72, 1, 48);
    const material = new THREE.MeshBasicMaterial({
      blending: THREE.AdditiveBlending,
      color: 0xffffff,
      depthWrite: false,
      opacity: 0.94,
      side: THREE.DoubleSide,
      transparent: true,
      vertexColors: true
    });
    const halos = new THREE.InstancedMesh(geometry, material, MAX_TREBLE_PEAKS);
    halos.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    halos.count = 0;
    halos.frustumCulled = false;
    halos.visible = false;
    return halos;
  }

  private updateTreblePeaks(features: AudioFeatures, elapsed: number): void {
    for (let slot = 0; slot < MAX_TREBLE_PEAKS; slot += 1) {
      const startTime = this.treblePeakStartTimes[slot];
      if (startTime < 0) {
        continue;
      }
      if (elapsed < startTime) {
        this.retireTreblePeak(slot);
        continue;
      }
      sampleTreblePeakEnvelope(elapsed - startTime, this.trebleEnvelope);
      if (!this.trebleEnvelope.alive) {
        this.retireTreblePeak(slot);
        continue;
      }
    }

    const decision = advanceTreblePulse(
      this.treblePulseState,
      features.trebleEnergy,
      elapsed,
      true,
      this.treblePulseDecision
    );
    if (!decision.trigger) {
      return;
    }

    let signalChanged = false;
    for (let selected = 0; selected < decision.peakCount; selected += 1) {
      const center = this.selectBoundedTrebleIndex(
        decision.state.pulseIndex * 19 + selected * 43
      );
      if (center < 0) continue;
      const slot = this.treblePeakCursor;
      this.treblePeakCursor = (this.treblePeakCursor + 1) % MAX_TREBLE_PEAKS;
      this.treblePeakCenters[slot] = center;
      this.treblePeakStartTimes[slot] = elapsed;
      this.treblePeakEnergies[slot] = clampFinite(features.trebleEnergy, 0, 1);
      const signalOffset = center * 2;
      if (signalOffset + 1 < this.treblePeakSignals.length) {
        this.treblePeakSignals[signalOffset] = elapsed;
        this.treblePeakSignals[signalOffset + 1] = this.treblePeakEnergies[slot];
        signalChanged = true;
      }
    }
    if (signalChanged) this.markTreblePeakSignalsChanged();
  }

  private selectBoundedTrebleIndex(seed: number): number {
    for (let candidate = 0; candidate < 32; candidate += 1) {
      const u = 0.12 + seeded(candidate, seed + 7) * 0.76;
      const v = 0.12 + seeded(candidate, seed + 13) * 0.76;
      const column = Math.min(this.gridSize - 1, Math.floor(u * this.gridSize));
      const row = Math.min(this.gridSize - 1, Math.floor(v * this.gridSize));
      const index = row * this.gridSize + column;
      const frame = this.frames[index];
      if (!frame || frame.surfaceMask === 0) continue;
      let available = true;
      for (let slot = 0; slot < MAX_TREBLE_PEAKS; slot += 1) {
        if (this.treblePeakStartTimes[slot] >= 0 && this.treblePeakCenters[slot] === index) {
          available = false;
          break;
        }
      }
      if (available) return index;
    }
    return -1;
  }

  private updateTrebleHalos(elapsed: number, features: AudioFeatures): void {
    if (!this.settings.sparksEnabled) {
      this.trebleHalos.count = 0;
      this.trebleHalos.visible = false;
      return;
    }
    let haloCount = 0;
    const haloHex = REACTOR_THEMES[this.currentSceneTheme].aurora;
    for (let slot = 0; slot < MAX_TREBLE_PEAKS; slot += 1) {
      const startTime = this.treblePeakStartTimes[slot];
      if (startTime < 0 || elapsed < startTime) {
        continue;
      }
      sampleTreblePeakEnvelope(elapsed - startTime, this.trebleEnvelope);
      if (!this.trebleEnvelope.alive || this.trebleEnvelope.halo <= 0) {
        continue;
      }
      const center = this.treblePeakCenters[slot];
      const frame = this.frames[center];
      if (!frame) {
        continue;
      }
      const height = this.sampleSparseGpuHeight(center, features, elapsed);
      const surfaceDistance = SURFACE_OFFSET + height + 0.08;
      this.haloDummy.position.set(
        frame.position[0] + frame.normal[0] * surfaceDistance,
        frame.position[1] + frame.normal[1] * surfaceDistance,
        frame.position[2] + frame.normal[2] * surfaceDistance
      );
      this.haloNormal.fromArray(frame.normal);
      this.haloDummy.quaternion.setFromUnitVectors(this.haloAxis, this.haloNormal);
      this.haloDummy.scale.setScalar(this.trebleEnvelope.haloScale);
      this.haloDummy.updateMatrix();
      this.trebleHalos.setMatrixAt(haloCount, this.haloDummy.matrix);
      this.haloColor.setHex(haloHex).multiplyScalar(this.trebleEnvelope.halo);
      this.trebleHalos.setColorAt(haloCount, this.haloColor);
      haloCount += 1;
    }
    this.trebleHalos.count = haloCount;
    this.trebleHalos.visible = haloCount > 0;
    if (haloCount > 0) {
      this.trebleHalos.instanceMatrix.needsUpdate = true;
      if (this.trebleHalos.instanceColor) {
        this.trebleHalos.instanceColor.needsUpdate = true;
      }
    }
  }

  private clearTreblePeaks(): void {
    this.treblePulseState.active = false;
    this.treblePulseState.lastTriggerAt = 0;
    this.treblePulseState.pulseIndex = 0;
    this.treblePeakCenters.fill(-1);
    this.treblePeakStartTimes.fill(-1);
    this.treblePeakEnergies.fill(0);
    this.treblePeakSignals.fill(0);
    for (let index = 0; index * 2 < this.treblePeakSignals.length; index += 1) {
      this.treblePeakSignals[index * 2] = -1;
    }
    this.markTreblePeakSignalsChanged();
    this.treblePeakCursor = 0;
    this.trebleHalos.count = 0;
    this.trebleHalos.visible = false;
  }

  private retireTreblePeak(slot: number): void {
    const center = this.treblePeakCenters[slot];
    const signalOffset = center * 2;
    if (center >= 0 && signalOffset + 1 < this.treblePeakSignals.length) {
      this.treblePeakSignals[signalOffset] = -1;
      this.treblePeakSignals[signalOffset + 1] = 0;
      this.markTreblePeakSignalsChanged();
    }
    this.treblePeakCenters[slot] = -1;
    this.treblePeakStartTimes[slot] = -1;
    this.treblePeakEnergies[slot] = 0;
  }

  private markTreblePeakSignalsChanged(): void {
    if (this.treblePeakSignalAttribute) this.treblePeakSignalAttribute.needsUpdate = true;
    if (this.treblePeakRenderSignalAttribute) {
      this.treblePeakRenderSignalAttribute.needsUpdate = true;
    }
  }

  private sampleSparseGpuHeight(
    frameIndex: number,
    features: AudioFeatures,
    elapsed: number,
    waveCount = this.gpuTerrainUniforms.impactWaveCount.value
  ): number {
    const frame = this.frames[frameIndex];
    if (!frame || frame.surfaceMask === 0) return GPU_TERRAIN_APPEARANCE.idleHeight;
    const impactSurface = sampleGpuImpactSurface({
      data: this.gpuImpactData,
      waveCount,
      gridU: frame.u,
      gridV: frame.v,
      mid: features.midEnergy,
      treble: features.trebleEnergy,
      elapsed,
      motionSpeed: this.settings.motionSpeed
    });
    let targetHeight = sampleGpuColumnHeight({
      elapsed,
      bass: features.bassEnergy,
      mid: features.midEnergy,
      treble: features.trebleEnergy,
      beat: features.beatPulse,
      sensitivity: this.settings.sensitivity * this.settings.visualIntensity,
      heightScale: this.settings.terrainHeight,
      motionSpeed: this.settings.motionSpeed,
      responseRadius: this.settings.responseRadius,
      drumheadWeight: this.drumheadWeights[frameIndex],
      motionWeight: this.localMotionWeights[frameIndex],
      motionPhase: this.localMotionPhases[frameIndex],
      motionBandMix: this.localMotionBandMixes[frameIndex],
      gridU: frame.u,
      gridV: frame.v,
      hotspotU: this.gpuTerrainUniforms.activityHotspotUv.value.x,
      hotspotV: this.gpuTerrainUniforms.activityHotspotUv.value.y,
      impactLift: impactSurface.lift,
      impactActive: waveCount > 0,
      impactFocus: impactSurface.focus,
      impactTransition: impactSurface.transition,
      impactArea: impactSurface.area,
      impactOceanMotion: impactSurface.oceanMotion,
      impactOceanHeight: impactSurface.oceanHeight
    });
    let treblePeakEnvelope = 0;
    let treblePeakEnergy = 0;
    for (let slot = 0; slot < MAX_TREBLE_PEAKS; slot += 1) {
      if (this.treblePeakCenters[slot] !== frameIndex) continue;
      sampleTreblePeakEnvelope(
        elapsed - this.treblePeakStartTimes[slot],
        this.trebleEnvelope
      );
      if (this.trebleEnvelope.lift > treblePeakEnvelope) {
        treblePeakEnvelope = this.trebleEnvelope.lift;
        treblePeakEnergy = this.treblePeakEnergies[slot];
      }
    }
    targetHeight = Math.max(
      targetHeight,
      sampleTrebleHighlightTargetHeight(treblePeakEnvelope)
    );
    const previousTime = this.sparseHeightTimes[frameIndex];
    const stale = isGpuSparseHeightStale(elapsed, previousTime);
    const delta = sampleGpuSparseHeightDelta(elapsed, previousTime);
    this.sparseHeightTimes[frameIndex] = elapsed;
    const rememberedState = advanceGpuColumnHeightState(
      {
        height: stale ? GRID_BASE_HEIGHT : this.heights[frameIndex],
        peakRelease: stale ? false : this.sparsePeakRelease[frameIndex] > 0,
        driveEnvelope: stale ? 0 : this.sparseDriveEnvelopes[frameIndex],
        impactHighlight: stale ? false : this.sparseImpactHighlights[frameIndex] > 0
      },
      targetHeight,
      delta,
      this.tempoState.beatInterval,
      this.localMotionWeights[frameIndex],
      waveCount > 0,
      impactSurface.highlightTrigger
    );
    if (shouldLatchTrebleHighlight(
      rememberedState.height,
      this.settings.trebleHighlightThreshold,
      treblePeakEnergy,
      treblePeakEnvelope
    )) {
      rememberedState.impactHighlight = true;
    }
    this.heights[frameIndex] = rememberedState.height;
    this.sparsePeakRelease[frameIndex] = rememberedState.peakRelease ? 1 : 0;
    this.sparseDriveEnvelopes[frameIndex] = rememberedState.driveEnvelope ?? 0;
    this.sparseImpactHighlights[frameIndex] = rememberedState.impactHighlight ? 1 : 0;
    return rememberedState.height;
  }

  private createSparks(): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
    this.sparkPositions.fill(-999);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    const material = new THREE.PointsMaterial({
      blending: THREE.AdditiveBlending,
      color: 0xffffff,
      depthWrite: false,
      opacity: 0.92,
      size: 0.75,
      sizeAttenuation: true,
      transparent: true
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return points;
  }

  private updateSparks(features: AudioFeatures, delta: number, elapsed: number): void {
    this.sparks.visible = this.settings.sparksEnabled;
    if (!this.settings.sparksEnabled) {
      return;
    }
    const emissions = features.trebleEnergy > 0.18
      ? Math.min(8, Math.floor(features.trebleEnergy * 6 + features.beatPulse * 3))
      : 0;
    for (let emitted = 0; emitted < emissions; emitted += 1) {
      const sparkIndex = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      const frameIndex = this.selectSparkFrame(sparkIndex, elapsed);
      const frame = this.frames[frameIndex];
      const offset = sparkIndex * 3;
      const height = this.sampleSparseGpuHeight(frameIndex, features, elapsed);
      const tangentSpeed = (seeded(sparkIndex, 31) - 0.5) * 9;
      const bitangentSpeed = (seeded(sparkIndex, 47) - 0.5) * 9;
      const outwardSpeed = 5 + seeded(sparkIndex, 43) * 12 + features.trebleEnergy * 8;
      writeSparkLaunch(
        frame,
        height,
        tangentSpeed,
        bitangentSpeed,
        outwardSpeed,
        this.sparkPositions,
        this.sparkVelocities,
        offset
      );
      this.sparkLife[sparkIndex] = 0.65 + seeded(sparkIndex, 53) * 0.9;
    }

    for (let index = 0; index < MAX_SPARKS; index += 1) {
      if (this.sparkLife[index] <= 0) {
        continue;
      }
      const offset = index * 3;
      this.sparkLife[index] -= delta;
      const length = Math.hypot(
        this.sparkPositions[offset],
        this.sparkPositions[offset + 1],
        this.sparkPositions[offset + 2]
      ) || 1;
      this.sparkVelocities[offset] -= this.sparkPositions[offset] / length * delta * 5;
      this.sparkVelocities[offset + 1] -= this.sparkPositions[offset + 1] / length * delta * 5;
      this.sparkVelocities[offset + 2] -= this.sparkPositions[offset + 2] / length * delta * 5;
      this.sparkPositions[offset] += this.sparkVelocities[offset] * delta;
      this.sparkPositions[offset + 1] += this.sparkVelocities[offset + 1] * delta;
      this.sparkPositions[offset + 2] += this.sparkVelocities[offset + 2] * delta;
      if (this.sparkLife[index] <= 0) {
        this.sparkPositions[offset + 1] = -999;
      }
    }
    (this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  private clearSparks(): void {
    this.sparks.visible = false;
    this.sparkLife.fill(0);
    this.sparkPositions.fill(-999);
    (this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  private createFireworkParticles(): THREE.InstancedMesh<THREE.BoxGeometry, THREE.ShaderMaterial> {
    this.fireworkPositions.fill(-999);
    const geometry = createImpactCubeGeometry();
    const opacity = new THREE.InstancedBufferAttribute(this.fireworkOpacities, 1);
    const brightness = new THREE.InstancedBufferAttribute(this.fireworkBrightness, 1);
    opacity.setUsage(THREE.DynamicDrawUsage);
    brightness.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('instanceOpacity', opacity);
    geometry.setAttribute('instanceBrightness', brightness);
    const material = createImpactParticleMaterial();
    const particles = new THREE.InstancedMesh(geometry, material, MAX_FIREWORK_PARTICLES);
    particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dummy.position.set(0, -999, 0);
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    this.fireworkColor.setHex(0);
    for (let index = 0; index < MAX_FIREWORK_PARTICLES; index += 1) {
      particles.setMatrixAt(index, this.dummy.matrix);
      particles.setColorAt(index, this.fireworkColor);
    }
    if (particles.instanceColor) particles.instanceColor.setUsage(THREE.DynamicDrawUsage);
    particles.frustumCulled = false;
    particles.renderOrder = 6;
    particles.visible = false;
    return particles;
  }

  private emitImpactFireworks(
    frame: SphereFrame,
    height: number,
    startColor: number,
    endColor: number,
    energy: number,
    pulseIndex: number
  ): void {
    const particleCount = getImpactBurstParticleCount(energy);
    const topTravelDistance = this.resolveImpactTopTravelDistance(frame, height);
    for (let emitted = 0; emitted < particleCount; emitted += 1) {
      const particleIndex = this.fireworkCursor;
      this.fireworkCursor = (this.fireworkCursor + 1) % MAX_FIREWORK_PARTICLES;
      const offset = particleIndex * 3;
      const seed = pulseIndex * 1009 + emitted * 17 + particleIndex;
      const launch = createFireworkLaunch(seed, energy);
      const profile = createImpactParticleProfile(
        particleCount > 1 ? emitted / (particleCount - 1) : 0,
        energy
      );
      const jetAngle = (emitted % 8) / 8 * Math.PI * 2;
      const jetSpread = (3.8 + Math.hypot(launch.tangentSpeed, launch.bitangentSpeed) * 0.38)
        * profile.tangentScale;
      const desiredTravel = clampFinite(
        topTravelDistance * profile.travelScale,
        8,
        CRYSTAL_CUBE_FIREWORK.maximumTravelDistance * 1.05
      );
      const outwardSpeed = solveCubeUpwardSpeed(
        desiredTravel,
        profile.life,
        CRYSTAL_CUBE_FIREWORK.gravity
      );
      writeSparkLaunch(
        frame,
        height + 0.12,
        Math.cos(jetAngle) * jetSpread + launch.tangentSpeed * 0.16,
        Math.sin(jetAngle) * jetSpread + launch.bitangentSpeed * 0.16,
        outwardSpeed * profile.outwardScale,
        this.fireworkPositions,
        this.fireworkVelocities,
        offset
      );
      this.fireworkNormals[offset] = frame.normal[0];
      this.fireworkNormals[offset + 1] = frame.normal[1];
      this.fireworkNormals[offset + 2] = frame.normal[2];
      this.fireworkLife[particleIndex] = profile.life;
      this.fireworkMaxLife[particleIndex] = profile.life;
      this.fireworkSizes[particleIndex] = launch.size * 1.8 * profile.sizeScale;
      this.fireworkOpacities[particleIndex] = 1;
      this.fireworkBrightnessScales[particleIndex] = profile.brightnessScale;
      this.fireworkBrightness[particleIndex] = profile.brightnessScale;
      this.fireworkStartColors[particleIndex] = startColor;
      this.fireworkEndColors[particleIndex] = endColor;
      createCubeRotation(seed, this.cubeRotationSample);
      this.fireworkRotationAxes[offset] = this.cubeRotationSample.axisX;
      this.fireworkRotationAxes[offset + 1] = this.cubeRotationSample.axisY;
      this.fireworkRotationAxes[offset + 2] = this.cubeRotationSample.axisZ;
      this.fireworkAngularSpeeds[particleIndex] = this.cubeRotationSample.angularSpeed;
    }
    (this.fireworkParticles.geometry.getAttribute('instanceOpacity') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.fireworkParticles.geometry.getAttribute('instanceBrightness') as THREE.InstancedBufferAttribute).needsUpdate = true;
    this.fireworkParticles.visible = true;
  }

  private resolveImpactTopTravelDistance(frame: SphereFrame, height: number): number {
    this.planetGroup.updateWorldMatrix(true, false);
    this.camera.updateMatrixWorld(true);
    this.fireworkTravelStart.set(
      frame.position[0] + frame.normal[0] * (height + 0.3),
      frame.position[1] + frame.normal[1] * (height + 0.3),
      frame.position[2] + frame.normal[2] * (height + 0.3)
    ).applyMatrix4(this.planetGroup.matrixWorld);
    this.fireworkTravelNormal
      .set(frame.normal[0], frame.normal[1], frame.normal[2])
      .transformDirection(this.planetGroup.matrixWorld);

    let low: number = CRYSTAL_CUBE_FIREWORK.minimumTravelDistance;
    let high: number = CRYSTAL_CUBE_FIREWORK.maximumTravelDistance;
    for (let iteration = 0; iteration < 9; iteration += 1) {
      const probeDistance = (low + high) * 0.5;
      this.fireworkTravelProbe
        .copy(this.fireworkTravelStart)
        .addScaledVector(this.fireworkTravelNormal, probeDistance)
        .project(this.camera);
      if (this.fireworkTravelProbe.y < 0.9) low = probeDistance;
      else high = probeDistance;
    }
    return clampFinite(
      high,
      CRYSTAL_CUBE_FIREWORK.minimumTravelDistance,
      CRYSTAL_CUBE_FIREWORK.maximumTravelDistance
    );
  }

  private updateFireworkParticles(delta: number): void {
    let anyAlive = false;
    for (let index = 0; index < MAX_FIREWORK_PARTICLES; index += 1) {
      const remaining = this.fireworkLife[index];
      if (remaining <= 0) {
        continue;
      }
      const offset = index * 3;
      const nextLife = Math.max(0, remaining - delta);
      this.fireworkLife[index] = nextLife;
      if (nextLife <= 0) {
        this.fireworkPositions[offset] = -999;
        this.fireworkPositions[offset + 1] = -999;
        this.fireworkPositions[offset + 2] = -999;
        this.fireworkSizes[index] = 0;
        this.fireworkOpacities[index] = 0;
        this.fireworkBrightness[index] = 0;
        this.dummy.position.set(0, -999, 0);
        this.dummy.quaternion.identity();
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.fireworkParticles.setMatrixAt(index, this.dummy.matrix);
        continue;
      }

      anyAlive = true;
      const drag = Math.max(0, 1 - delta * 0.04);
      this.fireworkVelocities[offset] = this.fireworkVelocities[offset] * drag
        - this.fireworkNormals[offset] * delta * CRYSTAL_CUBE_FIREWORK.gravity;
      this.fireworkVelocities[offset + 1] = this.fireworkVelocities[offset + 1] * drag
        - this.fireworkNormals[offset + 1] * delta * CRYSTAL_CUBE_FIREWORK.gravity;
      this.fireworkVelocities[offset + 2] = this.fireworkVelocities[offset + 2] * drag
        - this.fireworkNormals[offset + 2] * delta * CRYSTAL_CUBE_FIREWORK.gravity;
      this.fireworkPositions[offset] += this.fireworkVelocities[offset] * delta;
      this.fireworkPositions[offset + 1] += this.fireworkVelocities[offset + 1] * delta;
      this.fireworkPositions[offset + 2] += this.fireworkVelocities[offset + 2] * delta;

      const maxLife = this.fireworkMaxLife[index] || 1;
      const progress = clampFinite(1 - nextLife / maxLife, 0, 1);
      sampleCubeVisibility(progress, this.cubeVisibilitySample);
      this.fireworkOpacities[index] = this.cubeVisibilitySample.opacity;
      this.fireworkBrightness[index] = Math.min(
        1.35,
        this.cubeVisibilitySample.opacity * this.fireworkBrightnessScales[index]
      );
      this.fireworkColor.setHex(this.fireworkStartColors[index]);
      this.fireworkEndColor.setHex(this.fireworkEndColors[index]);
      this.fireworkColor.lerp(this.fireworkEndColor, progress);
      this.fireworkRotationAxis.set(
        this.fireworkRotationAxes[offset],
        this.fireworkRotationAxes[offset + 1],
        this.fireworkRotationAxes[offset + 2]
      );
      this.dummy.position.fromArray(this.fireworkPositions, offset);
      this.dummy.quaternion.setFromAxisAngle(
        this.fireworkRotationAxis,
        progress * maxLife * this.fireworkAngularSpeeds[index]
      );
      this.dummy.scale.setScalar(
        this.fireworkSizes[index] * this.cubeVisibilitySample.scale
      );
      this.dummy.updateMatrix();
      this.fireworkParticles.setMatrixAt(index, this.dummy.matrix);
      this.fireworkParticles.setColorAt(index, this.fireworkColor);
    }
    this.fireworkParticles.visible = anyAlive;
    this.fireworkParticles.instanceMatrix.needsUpdate = true;
    if (this.fireworkParticles.instanceColor) this.fireworkParticles.instanceColor.needsUpdate = true;
    (this.fireworkParticles.geometry.getAttribute('instanceOpacity') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.fireworkParticles.geometry.getAttribute('instanceBrightness') as THREE.InstancedBufferAttribute).needsUpdate = true;
  }

  private clearFireworkParticles(): void {
    this.fireworkCursor = 0;
    this.fireworkLife.fill(0);
    this.fireworkMaxLife.fill(0);
    this.fireworkPositions.fill(-999);
    this.fireworkSizes.fill(0);
    this.fireworkOpacities.fill(0);
    this.fireworkBrightness.fill(0);
    this.fireworkBrightnessScales.fill(0);
    this.fireworkRotationAxes.fill(0);
    this.fireworkAngularSpeeds.fill(0);
    this.dummy.position.set(0, -999, 0);
    this.dummy.quaternion.identity();
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let index = 0; index < MAX_FIREWORK_PARTICLES; index += 1) {
      this.fireworkParticles.setMatrixAt(index, this.dummy.matrix);
    }
    this.fireworkParticles.visible = false;
    this.clearImpactSkyLights();
    this.fireworkParticles.instanceMatrix.needsUpdate = true;
    (this.fireworkParticles.geometry.getAttribute('instanceOpacity') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.fireworkParticles.geometry.getAttribute('instanceBrightness') as THREE.InstancedBufferAttribute).needsUpdate = true;
  }

  private selectSparkFrame(sparkIndex: number, elapsed: number): number {
    const count = this.frames.length;
    let selected = Math.floor(seeded(sparkIndex, Math.floor(elapsed * 8)) * count) % count;
    let selectedWeight = this.sparkleWeights[selected] ?? 0;
    for (let candidate = 1; candidate < 8; candidate += 1) {
      const candidateIndex = Math.floor(seeded(sparkIndex, candidate * 17 + Math.floor(elapsed * 8)) * count) % count;
      const candidateWeight = this.sparkleWeights[candidateIndex] ?? 0;
      if (candidateWeight > selectedWeight) {
        selected = candidateIndex;
        selectedWeight = candidateWeight;
      }
    }
    return selected;
  }

  private applyTheme(sceneTheme: ReactorTheme, gridTheme: GridTheme): void {
    const scenePalette = REACTOR_THEMES[sceneTheme];
    const gridPalette = GRID_THEMES[gridTheme];
    this.scene.background = new THREE.Color(scenePalette.background);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.setHex(scenePalette.fog);
    this.ambientLight.color.setHex(scenePalette.light);
    this.ambientLight.groundColor.setHex(scenePalette.background);
    this.coreLight.color.setHex(scenePalette.light);
    this.rimLight.color.setHex(scenePalette.core);
    this.planetCore.material.color.setHex(scenePalette.gradient[0]);
    this.planetCore.material.emissive.setHex(scenePalette.fog);
    this.atmosphere.material.uniforms.glowColor.value.setHex(scenePalette.atmosphere);
    this.sparks.material.color.setHex(scenePalette.aurora);
    this.terrain.material.emissive.setHex(gridPalette.base);
    const gradientUniforms = this.terrain.material.userData.gradientUniforms as GradientTerrainUniforms;
    gradientUniforms.bottomColor.value.setHex(gridPalette.gradient[0]);
    gradientUniforms.topColor.value.setHex(gridPalette.gradient[2]);
    gradientUniforms.accentColor.value.setHex(gridPalette.gradient[3]);
    gradientUniforms.coreColor.value.setHex(gridPalette.core);
    (this.terrainInner.material.uniforms as InnerTerrainUniforms).coreColor.value.setHex(gridPalette.core);
    this.bloomPass.strength = scenePalette.bloom;
  }

  private updateAdaptiveQuality(frameMs: number): void {
    this.frameAverageMs += (frameMs - this.frameAverageMs) * 0.04;
    this.frameCount += 1;
    if (this.frameCount % 180 !== 0) {
      return;
    }
    const targetRatio = this.targetPixelRatio();
    if (this.frameAverageMs > 22 && this.pixelRatio > 0.75) {
      this.pixelRatio = Math.max(0.75, this.pixelRatio - 0.12);
      this.resize();
    } else if (this.frameAverageMs > 22) {
      const lowerDensity = lowerGridDensity(this.effectiveDensity);
      if (lowerDensity !== this.effectiveDensity) {
        this.performanceDensity = lowerGridDensity(this.performanceDensity);
        this.effectiveDensity = lowerDensity;
        this.pixelRatio = Math.min(this.pixelRatio, this.targetPixelRatio());
        this.rebuildTerrain(this.effectiveDensity);
        this.resize();
      }
    } else if (this.frameAverageMs < 14 && this.pixelRatio < targetRatio) {
      this.pixelRatio = Math.min(targetRatio, this.pixelRatio + 0.08);
      this.resize();
    }
  }

  private targetPixelRatio(): number {
    return getPixelRatioCap(this.effectiveDensity, window.devicePixelRatio || 1);
  }

  private resize(): void {
    const width = this.mount.clientWidth || 1;
    const height = this.mount.clientHeight || 1;
    const viewportDensity = resolveViewportGridDensity(this.settings.gridDensity, width);
    const nextDensity = capGridDensity(viewportDensity, this.performanceDensity);
    if (this.terrain && nextDensity !== this.effectiveDensity) {
      this.effectiveDensity = nextDensity;
      this.rebuildTerrain(nextDensity);
    }
    if (this.pixelRatio <= 0) {
      this.pixelRatio = this.targetPixelRatio();
    }
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(width, height);
  }
}

function createGpuTerrainUniforms(impactTexture: THREE.DataTexture): GpuTerrainUniforms {
  const initialHotspot = resolveStageHotspotUv(0, DISC_RADIUS);
  return {
    terrainTime: { value: 0 },
    audioBass: { value: 0 },
    audioMid: { value: 0 },
    audioTreble: { value: 0 },
    audioBeat: { value: 0 },
    terrainResponseRadius: { value: 0.85 },
    terrainSensitivity: { value: 1 },
    terrainHeightScale: { value: 1 },
    terrainMotionSpeed: { value: 1 },
    activityHotspotUv: { value: new THREE.Vector2(initialHotspot.u, initialHotspot.v) },
    trebleHighlightColor: { value: new THREE.Color(0xffd84d) },
    trebleHighlightThreshold: { value: 0.7 },
    impactColors: {
      value: Array.from(
        { length: GPU_TERRAIN_IMPACT_WAVES },
        () => new THREE.Color(0x24105e)
      )
    },
    impactData: { value: impactTexture },
    impactWaveCount: { value: 0 },
    heightStateTexture: { value: null }
  };
}

const GPU_TERRAIN_VERTEX_DECLARATIONS = `
  attribute vec2 gridUv;
  attribute float surfaceMask;
  attribute vec3 motionSeed;
  attribute float drumheadWeight;
  uniform float terrainTime;
  uniform float audioBass;
  uniform float audioMid;
  uniform float audioTreble;
  uniform float audioBeat;
  uniform float terrainResponseRadius;
  uniform float terrainSensitivity;
  uniform float terrainHeightScale;
  uniform float terrainMotionSpeed;
  uniform vec2 activityHotspotUv;
  uniform vec3 trebleHighlightColor;
  uniform float trebleHighlightThreshold;
  uniform vec3 impactColors[${GPU_TERRAIN_IMPACT_WAVES}];
  uniform sampler2D impactData;
  uniform float impactWaveCount;
  uniform sampler2D heightStateTexture;

  float decodeGpuHeightState(vec3 encodedHeight) {
    float packed = floor(encodedHeight.x * 255.0 + 0.5) * 65536.0
      + floor(encodedHeight.y * 255.0 + 0.5) * 256.0
      + floor(encodedHeight.z * 255.0 + 0.5);
    float encodedRatio = min(${GPU_HEIGHT_ENCODING.maxPacked.toFixed(1)}, packed)
      / 16777215.0;
    return ${GPU_HEIGHT_ENCODING.scale.toFixed(1)} * encodedRatio
      / max(1.0 / 16777215.0, 1.0 - encodedRatio);
  }

  float gpuTerrainStableNoise(vec2 coordinate, float seed) {
    return 0.5 + 0.5 * sin(dot(coordinate, vec2(1.37, 2.11)) + seed * 0.173);
  }

  float decodeGpuImpactHighlight(float encodedMotionState) {
    float packedMotionState = floor(encodedMotionState * 255.0 + 0.5);
    return step(0.5, mod(floor(packedMotionState / 64.0), 2.0));
  }

  vec4 readImpactTexel(int waveIndex, int texelIndex) {
    vec2 uv = vec2(
      (float(texelIndex) + 0.5) / ${GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE.toFixed(1)},
      (float(waveIndex) + 0.5) / ${GPU_TERRAIN_IMPACT_WAVES.toFixed(1)}
    );
    return texture2D(impactData, uv);
  }

  void sampleGpuTerrain(
    out float columnHeight,
    out float pulseGlow,
    out float impactGlowValue,
    out vec3 impactTintValue,
    out float impactHeatValue,
    out float impactHighlightValue
  ) {
    float safeSensitivity = clamp(terrainSensitivity, 0.2, 3.0);
    float responseEdge = mix(0.26, 0.42, clamp((terrainResponseRadius - 0.3) / 1.2, 0.0, 1.0));
    float focusDistance = length((gridUv - activityHotspotUv) / vec2(1.12, 0.78));
    float localResponse = 1.0 - smoothstep(responseEdge * 0.68, responseEdge, focusDistance);
    float bandEnergy = clamp(mix(audioMid, audioTreble, motionSeed.z) * safeSensitivity, 0.0, 1.5);
    float pulseWave = 0.5 + 0.5 * sin(
      terrainTime * terrainMotionSpeed * (1.35 + motionSeed.z * 1.15)
      + motionSeed.y
      + gridUv.x * 17.0
      - gridUv.y * 11.0
    );
    float clusterWave = pow(0.5 + 0.5 * sin(
      gridUv.x * 53.0
      + gridUv.y * 41.0
      - terrainTime * terrainMotionSpeed * 1.7
      + motionSeed.y * 6.2831853
    ), 3.0);
    float normalPulseGlow = surfaceMask * clamp(
      bandEnergy
        * (0.3 + clusterWave * 0.72)
        * (0.22 + pow(pulseWave, 2.2) * 1.28),
      0.0,
      1.0
    );
    float idleRelief = mix(0.92, 1.10, pow(motionSeed.x, 1.35));
    float breathing = ${GRID_BASE_HEIGHT.toFixed(3)} * idleRelief
      * (1.0 + sin(terrainTime * 0.55 + motionSeed.y * 6.2831853) * 0.018);
    float drumLift = drumheadWeight * clamp(audioBass * safeSensitivity, 0.0, 1.0)
      * (4.6 + audioBeat * 1.4) * terrainHeightScale;
    float impactLift = 0.0;
    float impactOceanHeight = 0.0;
    float impactOceanMotion = 0.0;
    float impactInteriorFocus = 0.0;
    float impactFocusTransition = 0.0;
    float impactArea = 0.0;
    float impactResonanceGlow = 0.0;
    float impactCenterFalloff = 0.0;
    float impactCenterActivityFactor = 1.0;
    float impactCenterHeightFactor = 1.0;
    impactGlowValue = 0.0;
    impactTintValue = vec3(0.0);
    impactHeatValue = 0.0;
    impactHighlightValue = 0.0;

    for (int waveIndex = 0; waveIndex < ${GPU_TERRAIN_IMPACT_WAVES}; waveIndex += 1) {
      if (float(waveIndex) >= impactWaveCount) break;
      vec4 placement = readImpactTexel(waveIndex, 0);
      vec4 shape = readImpactTexel(waveIndex, 1);
      if (shape.w < 0.5) continue;
      float heatStrength = clamp(mod(max(0.0, shape.w - 1.0), 2.0), 0.0, 1.0);
      float highlightEnabled = step(3.0, shape.w);
      vec2 delta = gridUv - placement.xy;
      float axisX = mix(0.78, 1.42, gpuTerrainStableNoise(vec2(shape.z, 0.17), 11.0));
      float axisY = mix(0.78, 1.42, gpuTerrainStableNoise(vec2(shape.z, 0.63), 29.0));
      float rotation = gpuTerrainStableNoise(vec2(shape.z, 0.91), 47.0) * 6.2831853;
      vec2 rotationVector = vec2(cos(rotation), sin(rotation));
      vec2 rotated = vec2(
        delta.x * rotationVector.x + delta.y * rotationVector.y,
        -delta.x * rotationVector.y + delta.y * rotationVector.x
      );
      vec2 ellipsePosition = rotated / vec2(axisX, axisY);
      float distanceToCenter = length(ellipsePosition);
      float theta = atan(ellipsePosition.y, ellipsePosition.x);
      float angularWarp = sin(theta * 7.0 + shape.z * 0.031) * ${IMPACT_EXPLOSION.angularWarpA.toFixed(3)}
        + sin(theta * 13.0 - shape.z * 0.017) * ${IMPACT_EXPLOSION.angularWarpB.toFixed(3)};
      float jitterNoise = gpuTerrainStableNoise(gridUv * vec2(17.0, 23.0), shape.z);
      float cellJitter = (jitterNoise - 0.5) * ${IMPACT_EXPLOSION.cellJitter.toFixed(3)};
      float warpedDistance = max(0.0, distanceToCenter + angularWarp + cellJitter);
      float radius = placement.z * shape.x;
      float focusRadius = max(0.025, radius);
      float waveArea = clamp(
        3.14159265 * focusRadius * focusRadius * axisX * axisY,
        0.002,
        0.92
      );
      float waveInteriorFocus = 1.0 - smoothstep(
        focusRadius * 0.78,
        focusRadius * 1.06,
        warpedDistance
      );
      if (waveIndex == 0) {
        impactArea = waveArea;
        impactInteriorFocus = waveInteriorFocus;
        impactFocusTransition = smoothstep(0.0, 0.28, placement.z);
        float impactNormalizedDistance = clamp(warpedDistance / focusRadius, 0.0, 1.0);
        impactCenterFalloff = pow(1.0 - impactNormalizedDistance, ${IMPACT_FOCUS.radialExponent.toFixed(3)});
        impactCenterActivityFactor = mix(${IMPACT_FOCUS.activityEdge.toFixed(3)}, ${IMPACT_FOCUS.activityCenter.toFixed(3)}, impactCenterFalloff);
        float impactHeightNoise = gpuTerrainStableNoise(
          gridUv * vec2(47.0, 59.0),
          shape.z + 509.0
        );
        impactCenterHeightFactor = mix(${IMPACT_FOCUS.heightEdge.toFixed(3)}, ${IMPACT_FOCUS.heightCenter.toFixed(3)}, impactCenterFalloff)
          * mix(${IMPACT_FOCUS.randomHeightMin.toFixed(3)}, ${IMPACT_FOCUS.randomHeightMax.toFixed(3)}, impactHeightNoise);
      }
      float band = max(0.006, 0.018 * shape.y);
      float rawCrest = (1.0 - smoothstep(band, band * 2.1, abs(warpedDistance - radius)))
        * placement.w;
      float gapNoise = gpuTerrainStableNoise(gridUv * vec2(7.0, 9.0), shape.z + 53.0);
      float gapMask = mix(
        ${IMPACT_EXPLOSION.minimumGap.toFixed(2)},
        1.0,
        smoothstep(0.22, 0.46, gapNoise)
      );
      float heightNoise = gpuTerrainStableNoise(gridUv * vec2(31.0, 37.0), shape.z + 101.0);
      float heightFactor = 0.18 + pow(heightNoise, 1.7) * 1.82;
      float splashNoise = gpuTerrainStableNoise(gridUv * vec2(61.0, 67.0), shape.z + 401.0);
      float splashProximity = 1.0 - smoothstep(
        band * 0.7,
        band * 4.2,
        abs(warpedDistance - radius)
      );
      float splash = splashProximity
        * smoothstep(0.72, 0.92, splashNoise)
        * placement.w
        * (0.35 + min(2.0, heightFactor) * 0.325);
      float brightnessNoise = gpuTerrainStableNoise(gridUv * vec2(29.0, 43.0), shape.z + 211.0);
      float brightnessFactor = 0.25 + brightnessNoise * 0.75;
      float crest = rawCrest * gapMask;
      float signedOceanDistance = warpedDistance - radius;
      float leadingInfluence = step(0.000001, signedOceanDistance) * (
        1.0 - smoothstep(
          band * ${IMPACT_OCEAN_WAVE.leadingStartBands.toFixed(1)},
          band * ${IMPACT_OCEAN_WAVE.leadingEndBands.toFixed(1)},
          max(0.0, signedOceanDistance)
        )
      );
      float leadingSwell = leadingInfluence * placement.w * gapMask
        * ${IMPACT_OCEAN_WAVE.leadingGain.toFixed(2)};
      float mainOceanCrest = crest * ${IMPACT_OCEAN_WAVE.crestGain.toFixed(1)};
      float oceanBehindDistance = max(0.0, -signedOceanDistance);
      float oceanReboundOffset = abs(
        oceanBehindDistance - band * ${IMPACT_OCEAN_WAVE.reboundCenterBands.toFixed(1)}
      );
      float oceanReboundInfluence = step(0.000001, -signedOceanDistance) * (
        1.0 - smoothstep(
          band * ${IMPACT_OCEAN_WAVE.reboundInnerBands.toFixed(1)},
          band * ${IMPACT_OCEAN_WAVE.reboundOuterBands.toFixed(1)},
          oceanReboundOffset
        )
      );
      float oceanRebound = oceanReboundInfluence * placement.w * gapMask
        * ${IMPACT_OCEAN_WAVE.reboundGain.toFixed(2)};
      float oceanHeightVariation = mix(
        ${IMPACT_OCEAN_WAVE.heightVariation[0].toFixed(1)},
        ${IMPACT_OCEAN_WAVE.heightVariation[1].toFixed(1)},
        heightNoise
      );
      float oceanLift = max(leadingSwell, max(mainOceanCrest, oceanRebound))
        * oceanHeightVariation;
      float oceanHeightHoldInfluence = signedOceanDistance < 0.0
        ? 1.0 - smoothstep(
          band * ${IMPACT_OCEAN_WAVE.heightHoldStartBands.toFixed(1)},
          band * ${IMPACT_OCEAN_WAVE.heightHoldEndBands.toFixed(1)},
          oceanBehindDistance
        )
        : 1.0 - smoothstep(band, band * 2.1, abs(signedOceanDistance));
      float localOceanHeight = max(
        leadingInfluence * placement.w * gapMask
          * ${IMPACT_OCEAN_WAVE.heightLeadingGain.toFixed(1)},
        max(
          oceanHeightHoldInfluence * placement.w * gapMask
            * ${IMPACT_OCEAN_WAVE.heightCrestGain.toFixed(1)},
          oceanReboundInfluence * placement.w * gapMask
            * ${IMPACT_OCEAN_WAVE.heightReboundGain.toFixed(1)}
        )
      ) * oceanHeightVariation;
      float localOceanMotion = max(
        leadingInfluence * placement.w * gapMask,
        max(
          crest,
          max(
            oceanReboundInfluence * placement.w * gapMask,
            oceanHeightHoldInfluence * placement.w * gapMask
          )
        )
      ) * ${IMPACT_OCEAN_WAVE.motionFloor.toFixed(2)};
      impactOceanHeight = max(impactOceanHeight, localOceanHeight);
      impactOceanMotion = max(impactOceanMotion, localOceanMotion);
      float localBehind = radius - warpedDistance;
      float decayNoise = gpuTerrainStableNoise(gridUv * vec2(19.0, 27.0), shape.z + 131.0);
      float decayLength = mix(0.018, 0.065, decayNoise);
      float wake = localBehind > 0.0
        ? exp(-localBehind / decayLength) * placement.w * gapMask
        : 0.0;
      float releaseLength = max(0.04, shape.x * 0.34);
      float releaseRhythm = 0.78 + 0.22 * (
        0.5 + 0.5 * sin(
          terrainTime * terrainMotionSpeed * 3.2
          + heightNoise * 6.2831853
          + shape.z * 0.013
        )
      );
      float release = localBehind > 0.0
        ? (1.0 - smoothstep(0.0, releaseLength, localBehind))
          * placement.w * gapMask * releaseRhythm
        : 0.0;
      float coreRadius = max(0.02, shape.x * 0.24);
      float core = 1.0 - smoothstep(0.0, coreRadius, distanceToCenter);
      float resonance = core * mix(audioMid, audioTreble, 0.45) * placement.w
        * (0.72 + 0.28 * sin(terrainTime * terrainMotionSpeed * 4.0 + shape.z));
      float waveLift = max(
        max(
          max(oceanLift, splash * 1.15),
          max(wake * heightFactor * 0.55, release * heightFactor * 0.78)
        ),
        resonance * 1.35
      );
      impactLift = max(impactLift, waveLift);
      float highlightRegion = max(core * 0.9, crest);
      impactHighlightValue = max(
        impactHighlightValue,
        highlightEnabled * highlightRegion * placement.w
      );
      float crestGlow = min(
        ${IMPACT_EXPLOSION.crestGlowLimit.toFixed(2)},
        max(crest * brightnessFactor * 1.35, wake * brightnessFactor * 0.3)
      );
      if (crestGlow > impactGlowValue) {
        impactGlowValue = crestGlow;
        impactTintValue = impactColors[waveIndex];
      }
      float heatEnvelope = 1.0 - smoothstep(
        ${IMPACT_EXPLOSION.heatProgressStart.toFixed(2)},
        ${IMPACT_EXPLOSION.heatProgressEnd.toFixed(2)},
        placement.z
      );
      float hotTipNoise = gpuTerrainStableNoise(gridUv * vec2(41.0, 47.0), shape.z + 307.0);
      float hotTipMask = smoothstep(0.9, 0.98, hotTipNoise);
      float waveHeat = max(core * heatStrength, crest * hotTipMask * heatStrength)
        * heatEnvelope;
      impactHeatValue = max(impactHeatValue, clamp(waveHeat, 0.0, 1.0));
      impactResonanceGlow = max(impactResonanceGlow, resonance * 0.9);
    }

    float impactLocalResponse = mix(
      ${GPU_MUSIC_ACTIVITY.inactiveMotion.toFixed(2)},
      1.0,
      sqrt(clamp(impactInteriorFocus, 0.0, 1.0))
    );
    float impactTargetFocus = max(impactLocalResponse * 0.08, impactInteriorFocus);
    float motionFocus = impactWaveCount > 0.5
      ? mix(impactLocalResponse, impactTargetFocus, impactFocusTransition)
      : localResponse;
    float safeImpactArea = clamp(impactArea, 0.002, 0.92);
    float impactTotalDensity = min(
      ${GPU_MUSIC_ACTIVITY.normalProbability.toFixed(2)},
      safeImpactArea / ${GPU_MUSIC_ACTIVITY.impactInsideShare.toFixed(2)} * 0.9
    );
    float insideProbability = clamp(
      impactTotalDensity * ${GPU_MUSIC_ACTIVITY.impactInsideShare.toFixed(2)} / safeImpactArea,
      0.0,
      0.9
    );
    float outsideProbability = clamp(
      impactTotalDensity * ${(1 - GPU_MUSIC_ACTIVITY.impactInsideShare).toFixed(2)}
        / (1.0 - safeImpactArea),
      0.0,
      0.9
    );
    float insideImpact = step(0.5, impactInteriorFocus);
    float centerActivityDistance = clamp(length((gridUv - activityHotspotUv) * 2.0), 0.0, 1.0);
    float centerActivityMix = smoothstep(0.04, 1.0, centerActivityDistance);
    float normalActivityProbability = mix(
      ${GPU_MUSIC_ACTIVITY.centerProbability.toFixed(2)},
      ${GPU_MUSIC_ACTIVITY.edgeProbability.toFixed(2)},
      centerActivityMix
    );
    float radialDensityScale = mix(
      1.0,
      ${IMPACT_FOCUS.saturatedDensityScale.toFixed(3)},
      smoothstep(
        ${IMPACT_FOCUS.densityScaleStart.toFixed(1)},
        ${IMPACT_FOCUS.densityScaleEnd.toFixed(1)},
        insideProbability
      )
    );
    float radialInsideProbability = clamp(
      insideProbability * impactCenterActivityFactor,
      0.0,
      ${IMPACT_FOCUS.maximumProbability.toFixed(1)}
    );
    float radialOutsideProbability = outsideProbability * radialDensityScale;
    float impactActivityProbability = impactWaveCount > 0.5
      ? mix(radialOutsideProbability, radialInsideProbability, insideImpact)
      : normalActivityProbability;
    float normalActivitySelected = step(
      1.0 - normalActivityProbability,
      motionSeed.x
    );
    float impactActivitySelected = step(1.0 - impactActivityProbability, motionSeed.x);
    float normalActivityWeight = mix(
      ${GPU_MUSIC_ACTIVITY.inactiveMotion.toFixed(2)},
      1.0,
      normalActivitySelected
    );
    float impactActivityWeight = mix(
      ${GPU_MUSIC_ACTIVITY.inactiveMotion.toFixed(2)},
      1.0,
      impactActivitySelected
    );
    float oceanWaveMotionFloor = clamp(
      impactOceanMotion,
      0.0,
      ${IMPACT_OCEAN_WAVE.motionFloor.toFixed(2)}
    );
    impactActivityWeight = max(impactActivityWeight, oceanWaveMotionFloor);
    impactHighlightValue *= impactActivitySelected;
    float activityWeight = impactWaveCount > 0.5
      ? impactActivityWeight
      : normalActivityWeight;
    float impactActivityHeight = mix(
      ${GPU_MUSIC_ACTIVITY.impactOutsideHeight.toFixed(2)},
      ${GPU_MUSIC_ACTIVITY.impactInsideHeight.toFixed(2)} * impactCenterHeightFactor,
      insideImpact
    );
    float activityHeight = mix(1.0, impactActivityHeight, impactFocusTransition);
    float radialActivityGain = mix(
      1.0,
      mix(1.0, impactCenterActivityFactor, insideImpact),
      impactFocusTransition
    );
    pulseGlow = max(
      normalPulseGlow * motionFocus * activityWeight * radialActivityGain,
      impactResonanceGlow * activityWeight * radialActivityGain
    );
    drumLift *= motionFocus * activityWeight * activityHeight * radialActivityGain;
    impactLift *= activityWeight * activityHeight;
    impactOceanHeight *= activityWeight * activityHeight;
    float localLift = pulseGlow * ${VISUAL_RESPONSE.localStretch.toFixed(3)} * terrainHeightScale;

    columnHeight = surfaceMask * min(
      ${GRID_MAX_HEIGHT.toFixed(3)},
      breathing + drumLift + localLift
        + impactLift * 3.0 * terrainHeightScale
        + impactOceanHeight * terrainHeightScale
    );
  }
`;

export function getGpuTerrainVertexShaderSource(): string {
  return GPU_TERRAIN_VERTEX_DECLARATIONS;
}

const GPU_TERRAIN_VERTEX_SAMPLE = `
  float rememberedGpuHeight = 0.0;
  float gpuTargetHeight = 0.0;
  float gpuPulseGlow = 0.0;
  float gpuImpactGlow = 0.0;
  float gpuImpactHeat = 0.0;
  float gpuImpactHighlightTrigger = 0.0;
  float rememberedGpuImpactHighlight = 0.0;
  vec3 gpuImpactTint = vec3(0.0);
  sampleGpuTerrain(gpuTargetHeight, gpuPulseGlow, gpuImpactGlow, gpuImpactTint, gpuImpactHeat, gpuImpactHighlightTrigger);
  vec4 gpuHeightMotionState = texture2D(heightStateTexture, gridUv);
  rememberedGpuHeight = decodeGpuHeightState(gpuHeightMotionState.rgb);
  rememberedGpuImpactHighlight = decodeGpuImpactHighlight(gpuHeightMotionState.a);
  transformed.y = position.y * rememberedGpuHeight;
`;

function createHeightStateMaterial(gpuUniforms: GpuTerrainUniforms): THREE.ShaderMaterial {
  const { vertexShader, fragmentShader } = getGpuHeightStateShaderSource();
  return new THREE.ShaderMaterial({
    uniforms: {
      ...gpuUniforms,
      stateDelta: { value: 1 / 60 },
      stateBeatInterval: { value: 0.62 }
    },
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    transparent: false,
    toneMapped: false,
    vertexShader,
    fragmentShader
  });
}

export function getGpuHeightStateShaderSource(): {
  vertexShader: string;
  fragmentShader: string;
} {
  return {
    vertexShader: `
      ${GPU_TERRAIN_VERTEX_DECLARATIONS}
      attribute vec2 stateUv;
      attribute vec2 treblePeakSignal;
      uniform float stateDelta;
      uniform float stateBeatInterval;
      varying float vRememberedHeight;
      varying float vPeakRelease;
      varying float vDriveEnvelope;
      varying float vImpactHighlight;
      void main() {
        float targetHeight = 0.0;
        float pulseGlow = 0.0;
        float impactGlow = 0.0;
        float impactHeat = 0.0;
        float impactHighlightTrigger = 0.0;
        vec3 impactTint = vec3(0.0);
        sampleGpuTerrain(targetHeight, pulseGlow, impactGlow, impactTint, impactHeat, impactHighlightTrigger);
        float treblePeakAge = terrainTime - treblePeakSignal.x;
        float treblePeakEnvelope = 0.0;
        float treblePeakActive = step(0.0, treblePeakAge)
          * step(treblePeakAge, 0.910)
          * step(${TREBLE_HIGHLIGHT_IGNITION.engageEnergy.toFixed(3)}, treblePeakSignal.y);
        if (treblePeakActive > 0.5) {
          if (treblePeakAge < 0.150) {
            treblePeakEnvelope = sin(
              clamp(treblePeakAge / 0.150, 0.0, 1.0) * 1.5707963
            );
          } else if (treblePeakAge < 0.210) {
            treblePeakEnvelope = 1.0;
          } else {
            float treblePeakDecay = clamp((treblePeakAge - 0.210) / 0.700, 0.0, 1.0);
            treblePeakEnvelope = pow(1.0 - treblePeakDecay, 2.0);
          }
        }
        targetHeight = max(
          targetHeight,
          mix(
            ${TREBLE_HIGHLIGHT_IGNITION.targetHeightRange[0].toFixed(3)},
            ${TREBLE_HIGHLIGHT_IGNITION.targetHeightRange[1].toFixed(3)},
            treblePeakEnvelope
          )
        );
        float trebleHighlightSettingMix = clamp(
          (trebleHighlightThreshold - ${TREBLE_HIGHLIGHT_IGNITION.settingRange[0].toFixed(3)})
            / ${(TREBLE_HIGHLIGHT_IGNITION.settingRange[1] - TREBLE_HIGHLIGHT_IGNITION.settingRange[0]).toFixed(3)},
          0.0,
          1.0
        );
        float trebleHighlightTriggerHeight = mix(
          ${TREBLE_HIGHLIGHT_IGNITION.triggerHeightRange[0].toFixed(3)},
          ${TREBLE_HIGHLIGHT_IGNITION.triggerHeightRange[1].toFixed(3)},
          trebleHighlightSettingMix
        );
        vec4 previousState = texture2D(heightStateTexture, stateUv);
        float previousHeight = decodeGpuHeightState(previousState.rgb);
        float packedMotionState = floor(previousState.a * 255.0 + 0.5);
        float peakRelease = step(0.5, mod(floor(packedMotionState / 128.0), 2.0));
        float previousImpactHighlight = step(0.5, mod(floor(packedMotionState / 64.0), 2.0));
        float previousDriveEnvelope = mod(packedMotionState, 64.0) / 63.0;
        float safeDelta = clamp(stateDelta, 0.0, ${GPU_HEIGHT_MEMORY.maximumDelta.toFixed(3)});
        vec2 attackRange = impactWaveCount > 0.5
          ? vec2(
              ${GPU_HEIGHT_MEMORY.impactAttackRange[0].toFixed(3)},
              ${GPU_HEIGHT_MEMORY.impactAttackRange[1].toFixed(3)}
            )
          : vec2(
              ${GPU_HEIGHT_MEMORY.normalAttackRange[0].toFixed(3)},
              ${GPU_HEIGHT_MEMORY.normalAttackRange[1].toFixed(3)}
            );
        float attackTime = mix(attackRange.x, attackRange.y, clamp(motionSeed.x, 0.0, 1.0));
        float impactTempoMix = 1.0 - clamp(
          (stateBeatInterval - ${GPU_HEIGHT_MEMORY.impactTempoIntervalRange[0].toFixed(2)})
            / ${(GPU_HEIGHT_MEMORY.impactTempoIntervalRange[1] - GPU_HEIGHT_MEMORY.impactTempoIntervalRange[0]).toFixed(2)},
          0.0,
          1.0
        );
        float impactRiseSpeed = mix(${GPU_HEIGHT_MEMORY.impactRiseSpeedRange[0].toFixed(3)}, ${GPU_HEIGHT_MEMORY.impactRiseSpeedRange[1].toFixed(3)}, impactTempoMix);
        float tempoReleaseScale = clamp(
          stateBeatInterval / 0.62,
          ${GPU_HEIGHT_MEMORY.releaseTempoRange[0].toFixed(2)},
          ${GPU_HEIGHT_MEMORY.releaseTempoRange[1].toFixed(2)}
        );
        float releaseTime = mix(
          ${GPU_HEIGHT_MEMORY.releaseTimeRange[0].toFixed(2)},
          ${GPU_HEIGHT_MEMORY.releaseTimeRange[1].toFixed(2)},
          clamp(motionSeed.x, 0.0, 1.0)
        ) * tempoReleaseScale;
        float activeDrive = max(
          0.0,
          targetHeight - ${GRID_BASE_HEIGHT.toFixed(3)}
            - ${GPU_HEIGHT_MEMORY.idleDriveMargin.toFixed(3)}
        );
        float normalizedDrive = clamp(
          activeDrive / ${GPU_HEIGHT_MEMORY.driveNormalization.toFixed(3)},
          0.0,
          1.0
        );
        float envelopeTime = normalizedDrive > previousDriveEnvelope
          ? ${GPU_HEIGHT_MEMORY.driveEnvelopeAttackTime.toFixed(3)}
          : ${GPU_HEIGHT_MEMORY.driveEnvelopeReleaseTime.toFixed(3)};
        float envelopeBlend = 1.0 - exp(-safeDelta / envelopeTime);
        float nextDriveEnvelope = mix(previousDriveEnvelope, normalizedDrive, envelopeBlend);
        float nextHeight = previousHeight;
        float nextPeakRelease = peakRelease;
        float nextImpactHighlight = previousImpactHighlight;
        if (impactHighlightTrigger > ${GPU_IMPACT_HIGHLIGHT.triggerThreshold.toFixed(2)}) {
          nextImpactHighlight = 1.0;
        }
        if (peakRelease < 0.5 && previousHeight >= ${GPU_HEIGHT_MEMORY.maximumHeight.toFixed(3)}) {
          nextPeakRelease = 1.0;
        }
        if (nextPeakRelease > 0.5) {
          float peakExcess = max(
            0.0,
            previousHeight - ${GPU_HEIGHT_MEMORY.peakReleaseTarget.toFixed(3)}
          );
          float peakReleaseMultiplier = 1.0
            + peakExcess * ${GPU_HEIGHT_MEMORY.peakReleaseHeightGain.toFixed(3)};
          float peakReleaseBlend = 1.0 - exp(
            -safeDelta / ${GPU_HEIGHT_MEMORY.peakReleaseTime.toFixed(3)}
              * peakReleaseMultiplier
          );
          nextHeight = max(
            ${GPU_HEIGHT_MEMORY.peakReleaseTarget.toFixed(3)},
            mix(
              previousHeight,
              ${GPU_HEIGHT_MEMORY.peakReleaseTarget.toFixed(3)},
              peakReleaseBlend
            )
          );
          if (nextHeight <= ${GPU_HEIGHT_MEMORY.peakReleaseExit.toFixed(3)}) {
            nextPeakRelease = 0.0;
          }
        } else {
          float excessHeight = max(0.0, previousHeight - ${GRID_BASE_HEIGHT.toFixed(3)});
          float releaseMultiplier = 1.0 + excessHeight * ${GPU_HEIGHT_MEMORY.heightReleaseGain.toFixed(3)};
          float releaseBlend = 1.0 - exp(
            -safeDelta / max(0.001, releaseTime) * releaseMultiplier
          );
          nextHeight = mix(previousHeight, ${GRID_BASE_HEIGHT.toFixed(3)}, releaseBlend);
          float onsetDelta = max(0.0, normalizedDrive - previousDriveEnvelope);
          float onsetStrength = smoothstep(
            ${GPU_HEIGHT_MEMORY.onsetThreshold.toFixed(3)},
            ${GPU_HEIGHT_MEMORY.onsetFullStrength.toFixed(3)},
            onsetDelta
          );
          if (onsetStrength > 0.0) {
            float retriggerMultiplier = previousHeight
              > ${GRID_BASE_HEIGHT.toFixed(3)} + ${GPU_HEIGHT_MEMORY.retriggerHeightMargin.toFixed(3)}
              ? ${GPU_HEIGHT_MEMORY.retriggerMultiplier.toFixed(3)}
              : 1.0;
            float impulseGain = impactWaveCount > 0.5
              ? ${GPU_HEIGHT_MEMORY.impactImpulseGain.toFixed(3)}
              : ${GPU_HEIGHT_MEMORY.normalImpulseGain.toFixed(3)};
            float headroomRatio = 1.0
              - previousHeight / ${GPU_HEIGHT_MEMORY.maximumHeight.toFixed(3)};
            float headroomFactor = mix(
              ${GPU_HEIGHT_MEMORY.minimumHeadroomFactor.toFixed(3)},
              1.0,
              clamp(headroomRatio, 0.0, 1.0)
            );
            float motionMaximumHeight = impactWaveCount > 0.5
              ? max(previousHeight, ${GPU_HEIGHT_MEMORY.impactMaximumHeight.toFixed(3)})
              : ${GPU_HEIGHT_MEMORY.maximumHeight.toFixed(3)};
            float impulseTarget = min(
              motionMaximumHeight,
              max(
                targetHeight,
                previousHeight + activeDrive * impulseGain
                  * retriggerMultiplier * headroomFactor
              )
            );
            float attackBlend = (1.0 - exp(-safeDelta / max(0.001, attackTime)))
              * onsetStrength;
            float attackedHeight = mix(previousHeight, impulseTarget, attackBlend);
            nextHeight = impactWaveCount > 0.5
              ? max(nextHeight, attackedHeight)
              : mix(nextHeight, impulseTarget, attackBlend);
          }
          if (impactWaveCount > 0.5 && targetHeight > previousHeight) {
            float continuousImpactTarget = min(
              targetHeight,
              max(previousHeight, ${GPU_HEIGHT_MEMORY.impactMaximumHeight.toFixed(3)})
            );
            float continuousImpactBlend = 1.0 - exp(
              -safeDelta / max(0.001, attackTime)
            );
            nextHeight = max(
              nextHeight,
              mix(previousHeight, continuousImpactTarget, continuousImpactBlend)
            );
          }
        }
        if (impactWaveCount > 0.5 && nextHeight > previousHeight) {
          nextHeight = min(
            nextHeight,
            previousHeight + impactRiseSpeed * safeDelta
          );
        }
        float motionMaximumHeight = impactWaveCount > 0.5
          ? max(previousHeight, ${GPU_HEIGHT_MEMORY.impactMaximumHeight.toFixed(3)})
          : ${GPU_HEIGHT_MEMORY.maximumHeight.toFixed(3)};
        nextHeight = clamp(nextHeight, 0.0, motionMaximumHeight);
        if (
          treblePeakSignal.y >= ${TREBLE_HIGHLIGHT_IGNITION.engageEnergy.toFixed(3)}
          && treblePeakEnvelope > 0.0
          && nextHeight >= trebleHighlightTriggerHeight
        ) {
          nextImpactHighlight = 1.0;
        }
        if (
          impactHighlightTrigger <= ${GPU_IMPACT_HIGHLIGHT.triggerThreshold.toFixed(2)}
          && nextHeight <= ${(GRID_BASE_HEIGHT + GPU_IMPACT_HIGHLIGHT.restClearance).toFixed(3)}
        ) {
          nextImpactHighlight = 0.0;
        }
        if (impactWaveCount < 0.5 && peakRelease < 0.5 && nextHeight >= ${GPU_HEIGHT_MEMORY.maximumHeight.toFixed(3)}) {
          nextPeakRelease = 1.0;
        }
        vRememberedHeight = nextHeight;
        vPeakRelease = nextPeakRelease;
        vDriveEnvelope = nextDriveEnvelope;
        vImpactHighlight = nextImpactHighlight;
        gl_Position = vec4(stateUv * 2.0 - 1.0, 0.0, 1.0);
        gl_PointSize = 1.0;
      }
    `,
    fragmentShader: `
      varying float vRememberedHeight;
      varying float vPeakRelease;
      varying float vDriveEnvelope;
      varying float vImpactHighlight;
      void main() {
        float encodedRatio = clamp(
          vRememberedHeight / (vRememberedHeight + ${GPU_HEIGHT_ENCODING.scale.toFixed(1)}),
          0.0,
          1.0
        );
        float packedHeight = floor(
          min(${GPU_HEIGHT_ENCODING.maxPacked.toFixed(1)}, encodedRatio * 16777215.0) + 0.5
        );
        float highByte = floor(packedHeight / 65536.0) / 255.0;
        float middleByte = floor(mod(packedHeight, 65536.0) / 256.0) / 255.0;
        float lowByte = mod(packedHeight, 256.0) / 255.0;
        float envelopeByte = floor(clamp(vDriveEnvelope, 0.0, 1.0) * 63.0 + 0.5);
        float packedMotionState = envelopeByte
          + vImpactHighlight * 64.0
          + vPeakRelease * 128.0;
        gl_FragColor = vec4(highByte, middleByte, lowByte, packedMotionState / 255.0);
      }
    `
  };
}

const OUTER_TREBLE_HIGHLIGHT_VERTEX_SAMPLE = `
         vRememberedHeight = rememberedGpuHeight;
         vImpactHighlight = rememberedGpuImpactHighlight;
         vTreblePeakSignal = treblePeakSignal;
         vTrebleLightningSeed = clamp(motionSeed.x, 0.0, 1.0);`;

const INNER_TREBLE_HIGHLIGHT_VERTEX_SAMPLE = `
        vRememberedHeight = rememberedGpuHeight;
        vImpactHighlight = rememberedGpuImpactHighlight;
        vTreblePeakSignal = treblePeakSignal;
        vTrebleLightningSeed = clamp(motionSeed.x, 0.0, 1.0);`;

const TREBLE_HIGHLIGHT_MASK_SHADER = `
          float trebleHighlightSettingProgress = clamp(
            (trebleHighlightThreshold - ${TREBLE_HIGHLIGHT_IGNITION.settingRange[0].toFixed(3)})
              / ${(TREBLE_HIGHLIGHT_IGNITION.settingRange[1] - TREBLE_HIGHLIGHT_IGNITION.settingRange[0]).toFixed(3)},
            0.0,
            1.0
          );
          float trebleHighlightTriggerHeight = mix(
            ${TREBLE_HIGHLIGHT_IGNITION.triggerHeightRange[0].toFixed(3)},
            ${TREBLE_HIGHLIGHT_IGNITION.triggerHeightRange[1].toFixed(3)},
            trebleHighlightSettingProgress
          );
          float trebleHighlightHeightFade = smoothstep(
            ${TREBLE_HIGHLIGHT_IGNITION.restClearance.toFixed(3)},
            trebleHighlightTriggerHeight,
            vRememberedHeight
          );
          float trebleHighlightLatch = vImpactHighlight
            * step(${TREBLE_HIGHLIGHT_IGNITION.restClearance.toFixed(3)}, vRememberedHeight);
          float trebleHighlightBodyMix = trebleHighlightLatch
            * (${TREBLE_HIGHLIGHT_IGNITION.bodyMixBase.toFixed(3)} + ${TREBLE_HIGHLIGHT_IGNITION.bodyMixGain.toFixed(3)} * trebleHighlightHeightFade)
            * mix(0.55, 1.0, clamp(vColumnY, 0.0, 1.0));
          float trebleHighlightTopMix = trebleHighlightLatch
            * smoothstep(${TREBLE_HIGHLIGHT_IGNITION.topRegionStart.toFixed(3)}, 1.0, vColumnY)
            * pow(trebleHighlightHeightFade, 1.4);
          float trebleHighlightTrebleStrength = smoothstep(
            ${TREBLE_HIGHLIGHT_IGNITION.engageEnergy.toFixed(3)},
            1.0,
            audioTreble
          );
          float trebleHighlightTopCoreRadiance = trebleHighlightTopMix * mix(
            ${TREBLE_HIGHLIGHT_IGNITION.topRadianceRange[0].toFixed(3)},
            ${TREBLE_HIGHLIGHT_IGNITION.topRadianceRange[1].toFixed(3)},
            trebleHighlightTrebleStrength
          );
          float trebleLightningAge = terrainTime - vTreblePeakSignal.x;
          float trebleLightningOffset = mix(
            ${TREBLE_LIGHTNING.offsetRange[0].toFixed(3)},
            ${TREBLE_LIGHTNING.offsetRange[1].toFixed(3)},
            vTrebleLightningSeed
          );
          float trebleLightningLocalAge = trebleLightningAge - trebleLightningOffset;
          float trebleLightningSelected = step(0.0, vTreblePeakSignal.x)
            * step(${TREBLE_LIGHTNING.engageEnergy.toFixed(3)}, vTreblePeakSignal.y)
            * step(0.0, trebleLightningAge)
            * step(trebleLightningAge, ${TREBLE_LIGHTNING.maximumAge.toFixed(3)});
          float trebleLightningPrimaryProgress = clamp(
            (trebleLightningLocalAge - ${TREBLE_LIGHTNING.primaryWindow[0].toFixed(3)})
              / ${(TREBLE_LIGHTNING.primaryWindow[1] - TREBLE_LIGHTNING.primaryWindow[0]).toFixed(3)},
            0.0,
            1.0
          );
          float trebleLightningPrimary = trebleLightningSelected
            * step(${TREBLE_LIGHTNING.primaryWindow[0].toFixed(3)}, trebleLightningLocalAge)
            * step(trebleLightningLocalAge, ${TREBLE_LIGHTNING.primaryWindow[1].toFixed(3)})
            * sin(trebleLightningPrimaryProgress * 3.14159265);
          float trebleLightningSecondaryProgress = clamp(
            (trebleLightningLocalAge - ${TREBLE_LIGHTNING.secondaryWindow[0].toFixed(3)})
              / ${(TREBLE_LIGHTNING.secondaryWindow[1] - TREBLE_LIGHTNING.secondaryWindow[0]).toFixed(3)},
            0.0,
            1.0
          );
          float trebleLightningSecondary = trebleLightningSelected
            * step(${TREBLE_LIGHTNING.secondaryWindow[0].toFixed(3)}, trebleLightningLocalAge)
            * step(trebleLightningLocalAge, ${TREBLE_LIGHTNING.secondaryWindow[1].toFixed(3)})
            * sin(trebleLightningSecondaryProgress * 3.14159265)
            * mix(
              ${TREBLE_LIGHTNING.secondaryStrength[0].toFixed(3)},
              ${TREBLE_LIGHTNING.secondaryStrength[1].toFixed(3)},
              vTrebleLightningSeed
            );
          float trebleLightningThirdProgress = clamp(
            (trebleLightningLocalAge - ${TREBLE_LIGHTNING.thirdWindow[0].toFixed(3)})
              / ${(TREBLE_LIGHTNING.thirdWindow[1] - TREBLE_LIGHTNING.thirdWindow[0]).toFixed(3)},
            0.0,
            1.0
          );
          float trebleLightningThird = trebleLightningSelected
            * step(${TREBLE_LIGHTNING.thirdFlashEnergy.toFixed(3)}, vTreblePeakSignal.y)
            * step(${TREBLE_LIGHTNING.thirdWindow[0].toFixed(3)}, trebleLightningLocalAge)
            * step(trebleLightningLocalAge, ${TREBLE_LIGHTNING.thirdWindow[1].toFixed(3)})
            * sin(trebleLightningThirdProgress * 3.14159265)
            * mix(
              ${TREBLE_LIGHTNING.thirdStrength[0].toFixed(3)},
              ${TREBLE_LIGHTNING.thirdStrength[1].toFixed(3)},
              vTrebleLightningSeed
            );
          float trebleLightningImpactScale = mix(
            1.0,
            ${TREBLE_LIGHTNING.overlapScale.toFixed(3)},
            step(0.02, vImpactGlow)
          );
          float trebleLightningIntensity = max(
            trebleLightningPrimary,
            max(trebleLightningSecondary, trebleLightningThird)
          ) * trebleLightningImpactScale;
          float trebleLightningWhiteMix = min(
            ${TREBLE_LIGHTNING.whiteMixMax.toFixed(3)},
            trebleLightningIntensity * ${TREBLE_LIGHTNING.whiteMixMax.toFixed(3)}
          );
          float trebleLightningTopMix = smoothstep(
            ${TREBLE_HIGHLIGHT_IGNITION.topRegionStart.toFixed(3)},
            1.0,
            vColumnY
          ) * trebleLightningIntensity;
          float trebleLightningTopRadiance = trebleLightningTopMix * 0.58;
          float trebleHighlightCompositeMix = max(trebleHighlightBodyMix, max(trebleHighlightTopMix, trebleLightningTopMix));
          float impactHighlightRatio = clamp(
            (vRememberedHeight - 1.000) / (${IMPACT_HIGHLIGHT_APPEARANCE.maximumHeight.toFixed(3)} - 1.000),
            0.0,
            1.0
          );
          float impactHighlightHeight = vImpactHighlight
            * step(1.000001, vRememberedHeight)
            * (0.08 + pow(impactHighlightRatio, 0.72) * 0.92);`;

const OUTER_HIGHLIGHT_AND_IMPACT_COLOR_SHADER = `#include <color_fragment>
         diffuseColor.rgb = mix(diffuseColor.rgb, trebleHighlightColor, trebleHighlightBodyMix);
         float impactTintMix = smoothstep(${IMPACT_TINT_RESPONSE.edgeStart.toFixed(2)}, ${IMPACT_TINT_RESPONSE.fullAt.toFixed(2)}, vImpactGlow)
           * ${IMPACT_TINT_RESPONSE.surfaceMix.toFixed(2)};
         diffuseColor.rgb = mix(diffuseColor.rgb, vImpactTint, impactTintMix);
         float impactBodyMix = impactHighlightHeight
           * mix(${IMPACT_HIGHLIGHT_APPEARANCE.bodyMin.toFixed(2)}, ${IMPACT_HIGHLIGHT_APPEARANCE.bodyMax.toFixed(2)}, impactHighlightHeight);
         diffuseColor.rgb = mix(diffuseColor.rgb, trebleHighlightColor, impactBodyMix);`;

const OUTER_HIGHLIGHT_AND_IMPACT_EMISSIVE_SHADER = `float crystalBodyGlow = clamp(
             ${CRYSTAL_PILLAR_APPEARANCE.bodyIdle.toFixed(2)}
             + vPulseGlow * ${CRYSTAL_PILLAR_APPEARANCE.bodyPulse.toFixed(2)},
             0.0,
             1.0
           );
           float crystalTopGlow = clamp(
             ${CRYSTAL_PILLAR_APPEARANCE.topIdle.toFixed(2)}
             + vPulseGlow * ${CRYSTAL_PILLAR_APPEARANCE.topPulse.toFixed(2)}
             + beatGlow * vPulseGlow * ${CRYSTAL_PILLAR_APPEARANCE.topBeat.toFixed(2)},
             0.0,
             1.0
           );
           vec3 ordinaryEmissiveRadiance = emissive * crystalBodyGlow
             + coreColor * interiorTransmission * 0.55
             + pulseColor * vPulseGlow * ${VISUAL_RESPONSE.pulseEmissive.toFixed(2)} * 0.42 * (0.42 + verticalMix * 0.58)
             + mix(coreColor, pulseColor, 0.68) * crystalTopGlow * vTopFace;
           float highlightBodyStrength = mix(${HEIGHT_HIGHLIGHT_APPEARANCE.bodyMin.toFixed(2)}, ${HEIGHT_HIGHLIGHT_APPEARANCE.bodyMax.toFixed(2)}, trebleHighlightHeightFade);
           vec3 trebleLightningColor = mix(
             trebleHighlightColor,
             vec3(0.82, 0.90, 1.0),
             trebleLightningWhiteMix
           );
           vec3 highlightEmissiveRadiance = trebleHighlightColor
             * (highlightBodyStrength + trebleHighlightTopCoreRadiance)
             + trebleLightningColor * trebleLightningTopRadiance;
           float highlightPeak = max(
             highlightEmissiveRadiance.r,
             max(highlightEmissiveRadiance.g, highlightEmissiveRadiance.b)
           );
           float lightningHighlightPeak = highlightPeak;
           float highlightCompression = lightningHighlightPeak > ${TREBLE_LIGHTNING.radianceCap.toFixed(2)}
             ? ${TREBLE_LIGHTNING.radianceCap.toFixed(2)} / lightningHighlightPeak
             : 1.0;
           highlightEmissiveRadiance *= highlightCompression;
           vec3 totalEmissiveRadiance = mix(ordinaryEmissiveRadiance, highlightEmissiveRadiance, trebleHighlightCompositeMix)
             + vImpactTint * vImpactGlow * ${VISUAL_RESPONSE.impactEmissive.toFixed(2)}
             + vec3(0.72, 0.82, 1.0) * min(vImpactHeat, 0.82);
           float impactHighlightTopStrength = mix(
             ${IMPACT_HIGHLIGHT_APPEARANCE.topMin.toFixed(2)},
             ${IMPACT_HIGHLIGHT_APPEARANCE.topMax.toFixed(2)},
             impactHighlightHeight
           ) * impactHighlightHeight;
           vec3 impactHighlightTopRadiance =
             trebleHighlightColor * impactHighlightTopStrength * vTopFace;
           float impactHighlightTopPeak = max(
             impactHighlightTopRadiance.r,
             max(impactHighlightTopRadiance.g, impactHighlightTopRadiance.b)
           );
           float impactHighlightTopCompression = impactHighlightTopPeak > ${IMPACT_HIGHLIGHT_APPEARANCE.radianceCap.toFixed(2)}
             ? ${IMPACT_HIGHLIGHT_APPEARANCE.radianceCap.toFixed(2)} / impactHighlightTopPeak
             : 1.0;
           totalEmissiveRadiance += impactHighlightTopRadiance * impactHighlightTopCompression;`;

const INNER_TERRAIN_FRAGMENT_SHADER = `
      uniform float interiorLight;
      uniform vec3 coreColor;
      uniform float audioTreble;
      uniform float terrainTime;
      uniform vec3 trebleHighlightColor;
      uniform float trebleHighlightThreshold;
      varying float vColumnY;
      varying float vRememberedHeight;
      varying float vImpactHighlight;
      varying vec2 vTreblePeakSignal;
      varying float vTrebleLightningSeed;
      varying vec2 vGridUv;
      varying float vPulseGlow;
      varying vec3 vPulseColorStart;
      varying vec3 vPulseColorEnd;
      varying float vImpactGlow;
      varying float vImpactHeat;
      varying vec3 vImpactTint;
      varying vec3 vInstanceColor;
      void main() {
        float vertical = smoothstep(0.02, 0.98, vColumnY);
        vec3 pulseColor = mix(vPulseColorStart, vPulseColorEnd, vertical);
        float pulse = clamp(vPulseGlow, 0.0, 1.0);
        float brightness = min(
          ${GLASS_LAYERS.innerGlowMax.toFixed(2)},
          ${CRYSTAL_PILLAR_APPEARANCE.innerIdle.toFixed(2)}
            + interiorLight * 0.24
            + pulse * ${CRYSTAL_PILLAR_APPEARANCE.innerPulse.toFixed(2)}
        );
        vec3 color = mix(vInstanceColor, coreColor, 0.58) * brightness;
        color += pulseColor * pulse * ${VISUAL_RESPONSE.pulseEmissive.toFixed(2)} * (0.38 + vertical * 0.62);
        ${TREBLE_HIGHLIGHT_MASK_SHADER}
        float highlightBrightness = mix(${HEIGHT_HIGHLIGHT_APPEARANCE.innerMin.toFixed(2)}, ${HEIGHT_HIGHLIGHT_APPEARANCE.innerMax.toFixed(2)}, trebleHighlightHeightFade);
        vec3 trebleLightningColor = mix(
          trebleHighlightColor,
          vec3(0.82, 0.90, 1.0),
          trebleLightningWhiteMix
        );
        vec3 highlightInteriorRadiance = trebleHighlightColor
          * (highlightBrightness + trebleHighlightTopCoreRadiance * 0.56)
          + trebleLightningColor * trebleLightningTopRadiance * 0.56;
        color = mix(
          color,
          highlightInteriorRadiance, trebleHighlightCompositeMix
        );
        float highlightPeak = max(color.r, max(color.g, color.b));
        float highlightCompression = highlightPeak > ${HEIGHT_HIGHLIGHT_APPEARANCE.radianceCap.toFixed(2)}
          ? ${HEIGHT_HIGHLIGHT_APPEARANCE.radianceCap.toFixed(2)} / highlightPeak
          : 1.0;
        color *= mix(1.0, highlightCompression, trebleHighlightCompositeMix);
        float impactTintMix = smoothstep(${IMPACT_TINT_RESPONSE.edgeStart.toFixed(2)}, ${IMPACT_TINT_RESPONSE.fullAt.toFixed(2)}, vImpactGlow)
          * ${IMPACT_TINT_RESPONSE.innerMix.toFixed(2)};
        vec3 impactInterior = vImpactTint * (0.55 + brightness * 0.45);
        color = mix(color, impactInterior, impactTintMix);
        color += vImpactTint * vImpactGlow * 0.22;
        color += vec3(0.72, 0.82, 1.0) * min(vImpactHeat, 0.82) * 0.36;
        float impactInnerStrength = mix(
          ${IMPACT_HIGHLIGHT_APPEARANCE.innerMin.toFixed(2)},
          ${IMPACT_HIGHLIGHT_APPEARANCE.innerMax.toFixed(2)},
          impactHighlightHeight
        ) * impactHighlightHeight;
        color += trebleHighlightColor * impactInnerStrength;
        float ordinaryAlpha = clamp(0.08 + interiorLight * 0.2 + pulse * 0.16, 0.05, 0.38);
        float highlightAlpha = mix(0.12, 0.20, trebleHighlightHeightFade);
        float alpha = mix(ordinaryAlpha, highlightAlpha, trebleHighlightCompositeMix);
        alpha = clamp(alpha + impactTintMix * 0.06, 0.05, 0.38);
        gl_FragColor = vec4(color, alpha);
      }
    `;

export function getTrebleHighlightShaderChunks() {
  return {
    outerVertexSample: OUTER_TREBLE_HIGHLIGHT_VERTEX_SAMPLE,
    innerVertexSample: INNER_TREBLE_HIGHLIGHT_VERTEX_SAMPLE,
    highlightMask: TREBLE_HIGHLIGHT_MASK_SHADER,
    outerColorAndImpact: OUTER_HIGHLIGHT_AND_IMPACT_COLOR_SHADER,
    outerEmissive: OUTER_HIGHLIGHT_AND_IMPACT_EMISSIVE_SHADER,
    innerFragment: INNER_TERRAIN_FRAGMENT_SHADER
  } as const;
}

function createGradientTerrainMaterial(
  theme: GridTheme,
  gpuUniforms: GpuTerrainUniforms
): THREE.MeshStandardMaterial {
  const palette = GRID_THEMES[theme];
  const uniforms: GradientTerrainUniforms = {
    ...gpuUniforms,
    time: { value: 0 },
    tempo: { value: 0.3 },
    beatGlow: { value: 0 },
    bottomColor: { value: new THREE.Color(palette.gradient[0]) },
    topColor: { value: new THREE.Color(palette.gradient[2]) },
    accentColor: { value: new THREE.Color(palette.gradient[3]) },
    fresnelStrength: { value: CRYSTAL_PILLAR_APPEARANCE.fresnelStrength },
    iridescenceStrength: { value: CRYSTAL_PILLAR_APPEARANCE.iridescenceStrength },
    flowSpeed: { value: GLASS_APPEARANCE.flowSpeed },
    interiorLight: { value: VISUAL_RESPONSE.interiorBase },
    coreColor: { value: new THREE.Color(palette.core) }
  };
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: palette.base,
    emissiveIntensity: CRYSTAL_PILLAR_APPEARANCE.emissiveIntensity,
    metalness: CRYSTAL_PILLAR_APPEARANCE.metalness,
    roughness: CRYSTAL_PILLAR_APPEARANCE.roughness,
    transparent: CRYSTAL_PILLAR_APPEARANCE.transparent,
    depthWrite: CRYSTAL_PILLAR_APPEARANCE.depthWrite
  });
  material.userData.gradientUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         ${GPU_TERRAIN_VERTEX_DECLARATIONS}
         attribute vec3 pulseColorStart;
         attribute vec3 pulseColorEnd;
         attribute vec2 treblePeakSignal;
         varying float vColumnY;
         varying float vRememberedHeight;
         varying float vImpactHighlight;
         varying vec2 vTreblePeakSignal;
         varying float vTrebleLightningSeed;
         varying float vTopFace;
         varying vec2 vGridUv;
         varying vec2 vGridPosition;
         varying float vImpactGlow;
         varying float vImpactHeat;
         varying vec3 vImpactTint;
         varying float vPulseGlow;
         varying vec3 vPulseColorStart;
         varying vec3 vPulseColorEnd;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         ${GPU_TERRAIN_VERTEX_SAMPLE}
         vColumnY = clamp(position.y, 0.0, 1.0);
         ${OUTER_TREBLE_HIGHLIGHT_VERTEX_SAMPLE}
         vTopFace = smoothstep(0.75, 0.98, normal.y);
         vGridUv = gridUv;
         vGridPosition = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
         vImpactGlow = gpuImpactGlow;
         vImpactHeat = gpuImpactHeat;
         vImpactTint = gpuImpactTint;
         vPulseGlow = gpuPulseGlow;
         vPulseColorStart = pulseColorStart;
         vPulseColorEnd = pulseColorEnd;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float time;\nuniform float terrainTime;\nuniform float tempo;\nuniform float beatGlow;\nuniform float audioTreble;\nuniform vec2 activityHotspotUv;\nuniform vec3 trebleHighlightColor;\nuniform float trebleHighlightThreshold;\nuniform vec3 bottomColor;\nuniform vec3 topColor;\nuniform vec3 accentColor;\nuniform float fresnelStrength;\nuniform float iridescenceStrength;\nuniform float flowSpeed;\nuniform float interiorLight;\nuniform vec3 coreColor;\nvarying float vColumnY;\nvarying float vRememberedHeight;\nvarying float vImpactHighlight;\nvarying vec2 vTreblePeakSignal;\nvarying float vTrebleLightningSeed;\nvarying float vTopFace;\nvarying vec2 vGridUv;\nvarying vec2 vGridPosition;\nvarying float vImpactGlow;\nvarying float vImpactHeat;\nvarying vec3 vImpactTint;\nvarying float vPulseGlow;\nvarying vec3 vPulseColorStart;\nvarying vec3 vPulseColorEnd;'
      )
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        `float verticalMix = smoothstep(0.02, 0.98, vColumnY);
         float fieldWave = 0.5 + 0.5 * sin(vGridPosition.x * 0.075 + vGridPosition.y * 0.045 - time * (0.22 + tempo));
         vec3 columnGradient = mix(bottomColor, topColor, verticalMix);
         float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.2);
          float rainbowPhase = vGridPosition.x * 0.08 + vGridPosition.y * 0.05 - time * flowSpeed;
          vec3 rainbow = 0.5 + 0.5 * cos(rainbowPhase + vec3(0.0, 2.094, 4.188));
          vec3 pulseColor = mix(vPulseColorStart, vPulseColorEnd, smoothstep(0.05, 0.95, verticalMix));
          float interiorTransmission = interiorLight * (1.0 - smoothstep(0.08, 1.0, vColumnY));
         columnGradient *= 0.68;
         columnGradient = mix(columnGradient, coreColor, interiorTransmission * 0.58);
         columnGradient = mix(columnGradient, accentColor, fieldWave * (0.10 + verticalMix * 0.14));
          columnGradient = mix(columnGradient, rainbow, iridescenceStrength * (0.26 + fresnel * 0.38));
          columnGradient = mix(columnGradient, pulseColor, vPulseGlow * (0.26 + verticalMix * 0.28));
           columnGradient += vec3(0.72, 0.86, 1.0) * fresnel * fresnelStrength;
            columnGradient += vec3(0.8, 0.9, 1.0) * smoothstep(0.82, 1.0, verticalMix) * ${CRYSTAL_PILLAR_APPEARANCE.topDiffuse.toFixed(2)};
            ${TREBLE_HIGHLIGHT_MASK_SHADER}
             vec4 diffuseColor = vec4(diffuse * columnGradient, 1.0);`
      )
      .replace(
        '#include <color_fragment>',
        OUTER_HIGHLIGHT_AND_IMPACT_COLOR_SHADER
      )
      .replace(
        'vec3 totalEmissiveRadiance = emissive;',
        OUTER_HIGHLIGHT_AND_IMPACT_EMISSIVE_SHADER
      );
  };
  material.customProgramCacheKey = () => 'music-show-solid-crystal-gpu-v2';
  return material;
}

function createInnerTerrainMaterial(
  theme: GridTheme,
  gpuUniforms: GpuTerrainUniforms
): THREE.ShaderMaterial {
  const palette = GRID_THEMES[theme];
  const uniforms: InnerTerrainUniforms = {
    ...gpuUniforms,
    interiorLight: { value: VISUAL_RESPONSE.interiorBase },
    coreColor: { value: new THREE.Color(palette.core) }
  };
  return new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    transparent: true,
    vertexColors: true,
    uniforms,
    vertexShader: `
      ${GPU_TERRAIN_VERTEX_DECLARATIONS}
      attribute vec3 pulseColorStart;
      attribute vec3 pulseColorEnd;
      attribute vec2 treblePeakSignal;
      varying float vColumnY;
      varying float vRememberedHeight;
      varying float vImpactHighlight;
      varying vec2 vTreblePeakSignal;
      varying float vTrebleLightningSeed;
      varying vec2 vGridUv;
      varying float vPulseGlow;
      varying vec3 vPulseColorStart;
      varying vec3 vPulseColorEnd;
      varying float vImpactGlow;
      varying float vImpactHeat;
      varying vec3 vImpactTint;
      varying vec3 vInstanceColor;
      void main() {
        vec3 transformed = vec3(position.x * 0.68, position.y, position.z * 0.68);
        ${GPU_TERRAIN_VERTEX_SAMPLE}
        vColumnY = clamp(position.y, 0.0, 1.0);
        ${INNER_TREBLE_HIGHLIGHT_VERTEX_SAMPLE}
        vGridUv = gridUv;
        vPulseGlow = gpuPulseGlow;
        vPulseColorStart = pulseColorStart;
        vPulseColorEnd = pulseColorEnd;
        vImpactGlow = gpuImpactGlow;
        vImpactHeat = gpuImpactHeat;
        vImpactTint = gpuImpactTint;
        #ifdef USE_INSTANCING_COLOR
          vInstanceColor = instanceColor;
        #else
          vInstanceColor = vec3(0.18, 0.32, 0.72);
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(transformed, 1.0);
      }
    `,
    fragmentShader: INNER_TERRAIN_FRAGMENT_SHADER
  });
}

export function createCurvedDiskGeometry(
  radius: number,
  projectedRadius: number,
  angularSegments: number,
  radialSegments: number
): THREE.BufferGeometry {
  const geometry = new THREE.RingGeometry(
    0,
    projectedRadius,
    angularSegments,
    radialSegments
  );
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normals = geometry.getAttribute('normal') as THREE.BufferAttribute;
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    const y = Math.sqrt(Math.max(0, radius * radius - x * x - z * z));
    positions.setY(index, y);
    normals.setXYZ(index, x / radius, y / radius, z / radius);
  }
  positions.needsUpdate = true;
  normals.needsUpdate = true;
  return geometry;
}

export function createFlatDiskGeometry(radius: number, segments: number): THREE.BufferGeometry {
  const safeRadius = Number.isFinite(radius) && radius > 0 ? radius : 1;
  const safeSegments = Number.isFinite(segments) ? Math.max(3, Math.floor(segments)) : 64;
  const geometry = new THREE.CircleGeometry(safeRadius, safeSegments);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

function createAtmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      glowColor: { value: new THREE.Color(0x322060) },
      intensity: { value: 0.42 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;
      void main() {
        vUv = uv;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 glowColor;
      uniform float intensity;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;
      void main() {
        vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
        float radial = length(vUv - vec2(0.5)) * 2.0;
        float centerLight = 1.0 - smoothstep(0.05, 1.0, radial);
        float rim = smoothstep(0.7, 0.98, radial) * (1.0 - smoothstep(0.98, 1.0, radial));
        float viewSoftness = 0.6 + abs(dot(viewDirection, vWorldNormal)) * 0.4;
        gl_FragColor = vec4(glowColor, (centerLight * 0.12 + rim * 0.28) * intensity * viewSoftness);
      }
    `
  });
}

function createBassBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    uniforms: {
      startColor: { value: new THREE.Color(0x35d8ff) },
      endColor: { value: new THREE.Color(0x8b3dff) },
      coreColor: { value: new THREE.Color(BASS_IMPACT_BEAM_CORE) },
      opacity: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 startColor;
      uniform vec3 endColor;
      uniform vec3 coreColor;
      uniform float opacity;
      varying vec2 vUv;
      void main() {
        float edge = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.78, 1.0, vUv.y));
        float core = pow(max(0.0, sin(vUv.x * 3.14159265)), 14.0);
        vec3 gradient = mix(endColor, startColor, vUv.y);
        vec3 color = mix(gradient, coreColor, core * 0.82);
        gl_FragColor = vec4(color, opacity * edge * (0.52 + core * 0.48));
      }
    `
  });
}

function seeded(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function parseSettingsColor(value: string): number {
  return Number.parseInt(value.slice(1), 16) & 0xffffff;
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
