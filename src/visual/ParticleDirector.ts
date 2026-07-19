import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { AppSettings, AudioFeatures, GridDensity, GridTheme, ReactorTheme, SongInsight } from '../types';
import {
  createFireworkLaunch,
  sampleFireworkParticle,
  type FireworkParticleSample
} from './fireworkParticles';
import {
  BASS_IMPACT_BEAM_CORE,
  BASS_IMPACT_MAX_WAVES,
  BASS_IMPACT_WAVE_STRIDE,
  createBassImpactProfile,
  mixBassImpactColor,
  mixImpactMusicStrength,
  readBassImpactWave,
  sampleBassGridColorCrest,
  sampleBassGridWave,
  sampleBassImpactEnvelope,
  sampleEllipticalDistance,
  sampleImpactHeightVariation,
  selectBassImpactIndex,
  writeBassImpactWaves,
  type BassImpactProfile,
  type BassImpactEnvelope,
  type BassGridWaveSample,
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
import {
  STAGE_LIGHT_COUNT,
  STAGE_LIGHT_STRIDE,
  MOONLIGHT_COLORS,
  MOONLIGHT_COUNT,
  sampleMoonlightIntensity,
  writeStageLightRig
} from './stageDust';
import {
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
  IMPACT_TINT_RESPONSE,
  selectImpactTintColor
} from './impactTint';
import { dampTerrainValue, type TerrainSample } from './reactorTerrain';
import {
  GRID_THEMES,
  mixThemeGradient,
  REACTOR_THEMES,
  resolveGridTheme,
  resolveReactorTheme
} from './reactorThemes';
import {
  advanceCompactResonanceEnergy,
  createGridMotionSeed,
  isInsideImpactResonance,
  sampleAccumulatedResonanceMultiplier,
  sampleBassDrumhead,
  sampleCompactResonanceWeight,
  sampleImpactResonanceEnvelope,
  sampleLocalGridPulse,
  sampleResonanceFrameDelta,
  sampleResonanceSparseWeight,
  scaleImpactLift,
  writeLocalPulseNeighborhood,
  type GridMotionSeed
} from './musicGridMotion';
import {
  advanceTreblePulse,
  applyTreblePeakLift,
  createTreblePulseState,
  sampleTreblePeakEnvelope,
  selectTreblePeakIndices,
  type TreblePeakEnvelope,
  type TreblePulseDecision
} from './treblePulse';
import {
  createHorizonPatchFrames,
  getHorizonPatchCellDimensions,
  getHorizonPatchGeometry,
  mapSphericalTerrainSample,
  type SphereFrame,
  type SphericalTerrainInput
} from './sphericalTerrain';

type ParticleDirectorOptions = {
  mount: HTMLElement;
  settings: AppSettings;
};

type GradientTerrainUniforms = {
  time: { value: number };
  tempo: { value: number };
  bottomColor: { value: THREE.Color };
  topColor: { value: THREE.Color };
  accentColor: { value: THREE.Color };
  fresnelStrength: { value: number };
  iridescenceStrength: { value: number };
  flowSpeed: { value: number };
  interiorLight: { value: number };
  coreColor: { value: THREE.Color };
};

type InnerTerrainUniforms = {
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
const PLANET_RADIUS = 430;
const PLANET_CENTER_Y = 2 - PLANET_RADIUS;
const HORIZON_GEOMETRY = getHorizonPatchGeometry(PLANET_RADIUS);
const SURFACE_OFFSET = 0.035;
const TOP_LIGHT_CONFIG = { color: 0x77bfff, intensity: 2.4 } as const;

type MutableSphericalTerrainInput = {
  -readonly [Key in keyof SphericalTerrainInput]: SphericalTerrainInput[Key];
};

export type HorizonCameraRig = {
  azimuth: number;
  radius: number;
  height: number;
  lookAtY: number;
};

export function getPlanetSceneGeometry() {
  return {
    ...HORIZON_GEOMETRY,
    centerY: PLANET_CENTER_Y,
    terrainShape: 'circular-cap',
    backingShape: 'subdivided-disk',
    continuousRotationCoverage: true
  } as const;
}

export function getTrebleHaloCapacity(): number {
  return MAX_TREBLE_PEAKS;
}

export function getFireworkParticleCapacity(): number {
  return MAX_FIREWORK_PARTICLES;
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
  return { widthScale: GRID_COLUMN_WIDTH_SCALE, baseHeight: GRID_BASE_HEIGHT, maxHeight: GRID_MAX_HEIGHT };
}

export function getGlassGridRenderConfig() {
  return {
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
    faceOpacity: GLASS_LAYERS.faceOpacity,
    edgeOpacity: GLASS_LAYERS.edgeOpacity,
    impactRingMeshes: 0,
    impactEmissiveColorSource: IMPACT_EMISSIVE_COLOR_SOURCE.source,
    impactUsesThemeHighlight: IMPACT_EMISSIVE_COLOR_SOURCE.usesThemeHighlight,
    impactTintComponents: IMPACT_EMISSIVE_COLOR_SOURCE.extraGpuAttributes,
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
    radius: 76 - beat * 4.8,
    height: 27 + bass * 3.4,
    lookAtY: 1 + volume * 1.4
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
  private sparkleWeights = new Float32Array();
  private cellWidthsX = new Float32Array();
  private cellWidthsZ = new Float32Array();
  private orientations = new Float32Array();
  private drumheadWeights = new Float32Array();
  private localMotionWeights = new Float32Array();
  private localMotionPhases = new Float32Array();
  private localMotionBandMixes = new Float32Array();
  private localPulseSource = new Float32Array();
  private localPulseNeighborhood = new Float32Array();
  private resonanceInside = new Uint8Array();
  private resonanceCoreWeight = new Float32Array();
  private resonanceEnergy = new Float32Array();
  private resonanceStartedAt = -1;
  private resonanceBeatInterval = 0.62;
  private resonanceInsideFraction = 0;
  private readonly localMotionSeed: GridMotionSeed = { weight: 0, phase: 0, bandMix: 0 };
  private gridSize = 0;
  private effectiveDensity: GridDensity;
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
  private readonly sampleInput: MutableSphericalTerrainInput = {
    u: 0,
    v: 0,
    normal: [0, 1, 0],
    elapsed: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    spectrum: [],
    sensitivity: 1,
    responseRadius: 0.85,
    motionSpeed: 1,
    ripplesEnabled: true
  };
  private readonly sample: TerrainSample = { height: 0, bassLift: 0, midLift: 0, sparkle: 0 };
  private readonly resizeObserver: ResizeObserver;
  private readonly sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly fireworkParticles: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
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
  private readonly fireworkColors = new Float32Array(MAX_FIREWORK_PARTICLES * 3);
  private readonly fireworkLife = new Float32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkMaxLife = new Float32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkStartColors = new Uint32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkEndColors = new Uint32Array(MAX_FIREWORK_PARTICLES);
  private readonly fireworkColor = new THREE.Color();
  private readonly fireworkEndColor = new THREE.Color();
  private readonly fireworkParticleSample: FireworkParticleSample = {
    alive: false,
    verticalOffset: 0,
    opacity: 0
  };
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
  private readonly selectedTreblePeaks = new Int32Array(4);
  private treblePeakLift = new Float32Array();
  private treblePeakWeights = new Float32Array();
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
  private readonly bassImpactDurations = new Float32Array(MAX_BASS_IMPACTS);
  private readonly bassImpactWaveDurations = new Float32Array(MAX_BASS_IMPACTS);
  private readonly bassImpactWaveCounts = new Uint8Array(MAX_BASS_IMPACTS);
  private readonly bassImpactWaves = new Float32Array(
    MAX_BASS_IMPACTS * BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE
  );
  private readonly bassImpactTriggerBass = new Float32Array(MAX_BASS_IMPACTS);
  private readonly bassImpactProfile: BassImpactProfile = {
    duration: 0.9, radiusScale: 0.3, bandScale: 1, secondaryDelay: 0.09
  };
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
  private bassImpactWeights = new Float32Array();
  private bassImpactLift = new Float32Array();
  private bassImpactPrimary = new Float32Array();
  private bassImpactSecondary = new Float32Array();
  private impactGlow = new Float32Array();
  private impactTint = new Float32Array();
  private pulseGlow = new Float32Array();
  private pulseColorStart = new Float32Array();
  private pulseColorEnd = new Float32Array();
  private bassImpactPrimaryColors = new Uint32Array();
  private bassImpactSecondaryColors = new Uint32Array();
  private readonly bassGridWaveSample: BassGridWaveSample = { lift: 0, primary: 0, secondary: 0, glow: 0 };
  private readonly bassGridColorSample: BassGridWaveSample = { lift: 0, primary: 0, secondary: 0, glow: 0 };
  private readonly bassBeamAxis = new THREE.Vector3(0, 1, 0);
  private readonly bassImpactNormal = new THREE.Vector3();
  private readonly impactTintColor = new THREE.Color();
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
    this.effectiveDensity = settings.gridDensity;
    this.currentSceneTheme = resolveReactorTheme(settings.reactorTheme, settings.defaultTheme);
    this.currentGridTheme = resolveGridTheme(settings.reactorTheme, settings.defaultTheme);
    this.renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = false;

    const renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.9, 0.55, 0.22);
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
      createCurvedDiskGeometry(
        PLANET_RADIUS - 0.42,
        HORIZON_GEOMETRY.projectedRadius,
        96,
        48
      ),
      new THREE.MeshStandardMaterial({
        color: 0x05030a,
        emissive: 0x090414,
        emissiveIntensity: 0.3,
        metalness: 0.64,
        roughness: 0.5
      })
    );
    this.atmosphere = new THREE.Mesh(
      createCurvedDiskGeometry(
        PLANET_RADIUS + 1.25,
        HORIZON_GEOMETRY.projectedRadius,
        96,
        48
      ),
      createAtmosphereMaterial()
    );
    this.planetGroup.position.y = PLANET_CENTER_Y;
    this.planetGroup.add(this.planetCore, this.atmosphere);
    this.scene.add(this.planetGroup);

    this.treblePeakCenters.fill(-1);
    this.treblePeakStartTimes.fill(-1);
    this.bassImpactCenters.fill(-1);
    this.bassImpactStartTimes.fill(-1);
    this.sparks = this.createSparks();
    this.fireworkParticles = this.createFireworkParticles();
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
    const sparksDisabled = this.settings.sparksEnabled && !settings.sparksEnabled;
    const ripplesDisabled = this.settings.ripplesEnabled && !settings.ripplesEnabled;
    this.settings = settings;
    if (sparksDisabled) {
      this.clearSparks();
      this.clearTreblePeaks();
    }
    if (ripplesDisabled) {
      this.clearBassImpacts();
      this.clearFireworkParticles();
    }
    if (densityChanged) {
      this.effectiveDensity = settings.gridDensity;
      this.pixelRatio = Math.min(this.pixelRatio, this.targetPixelRatio());
      this.rebuildTerrain(this.effectiveDensity);
      this.resize();
    } else if (pulseColorsChanged) {
      this.writePulseColors();
    }
  }

  update(features: AudioFeatures, elapsedTime: number, insight: SongInsight): void {
    const frameStart = performance.now();
    const resonanceDelta = sampleResonanceFrameDelta(elapsedTime, this.lastElapsed);
    const rotationDelta = getPlanetRotationFrameDelta(elapsedTime, this.lastElapsed);
    const delta = Math.min(0.05, Math.max(1 / 240, elapsedTime - this.lastElapsed || 1 / 60));
    this.lastElapsed = elapsedTime;
    const requestedSceneTheme = resolveReactorTheme(this.settings.reactorTheme, insight.theme);
    const requestedGridTheme = resolveGridTheme(this.settings.reactorTheme, insight.theme);
    if (
      requestedSceneTheme !== this.currentSceneTheme
      || requestedGridTheme !== this.currentGridTheme
    ) {
      this.currentSceneTheme = requestedSceneTheme;
      this.currentGridTheme = requestedGridTheme;
      this.applyTheme(requestedSceneTheme, requestedGridTheme);
    }

    const sensitivity = this.settings.sensitivity * this.settings.visualIntensity;
    this.sampleInput.elapsed = elapsedTime;
    this.sampleInput.bass = 0;
    this.sampleInput.mid = features.midEnergy;
    this.sampleInput.treble = features.trebleEnergy;
    this.sampleInput.spectrum = features.frequencyBins;
    this.sampleInput.sensitivity = sensitivity;
    this.sampleInput.responseRadius = this.settings.responseRadius;
    this.sampleInput.motionSpeed = this.settings.motionSpeed;
    this.sampleInput.ripplesEnabled = false;
    this.updateTreblePeaks(features, elapsedTime);
    const bassImpactFlash = this.updateBassImpacts(features, elapsedTime);
    const bassStrength = clampFinite(features.bassEnergy * sensitivity, 0, 1);
    const resonanceEnvelope = this.resonanceStartedAt >= 0
      ? sampleImpactResonanceEnvelope(
        elapsedTime - this.resonanceStartedAt,
        this.resonanceBeatInterval
      )
      : 0;
    const resonanceMusicEnergy = Math.max(features.midEnergy, features.trebleEnergy);
    for (let index = 0; index < this.frames.length; index += 1) {
      this.localMotionSeed.weight = this.localMotionWeights[index];
      this.localMotionSeed.phase = this.localMotionPhases[index];
      this.localMotionSeed.bandMix = this.localMotionBandMixes[index];
      const insideResonance = this.resonanceInside[index] === 1;
      const resonanceSparseWeight = sampleResonanceSparseWeight(
        this.localMotionWeights[index],
        insideResonance,
        this.resonanceInsideFraction,
        resonanceEnvelope
      );
      const basePulse = sampleLocalGridPulse(
        this.localMotionSeed,
        features.midEnergy * sensitivity,
        features.trebleEnergy * sensitivity,
        elapsedTime * this.settings.motionSpeed,
        resonanceSparseWeight,
        1
      );
      this.localPulseSource[index] = basePulse;
    }
    writeLocalPulseNeighborhood(
      this.localPulseSource,
      this.gridSize,
      elapsedTime * this.settings.motionSpeed,
      this.localPulseNeighborhood
    );
    let maxImpactGlow = 0;
    let maxPulseGlow = 0;
    let pulseTopGlowCount = 0;
    for (let index = 0; index < this.frames.length; index += 1) {
      const frame = this.frames[index];
      const nextResonanceEnergy = advanceCompactResonanceEnergy(
        this.resonanceEnergy[index],
        this.resonanceCoreWeight[index] * resonanceEnvelope,
        this.localPulseNeighborhood[index],
        resonanceDelta,
        this.resonanceBeatInterval
      );
      this.resonanceEnergy[index] = nextResonanceEnergy;
      const resonanceAmplitude = sampleAccumulatedResonanceMultiplier(
        nextResonanceEnergy,
        this.localMotionWeights[index],
        this.localMotionPhases[index],
        elapsedTime * this.settings.motionSpeed,
        resonanceMusicEnergy
      );
      const localPulseHeight = Math.min(
        3,
        this.localPulseNeighborhood[index] * resonanceAmplitude
      );
      const localPulseGlow = clampFinite(localPulseHeight, 0, 1);
      this.pulseGlow[index] = localPulseGlow;
      maxPulseGlow = Math.max(maxPulseGlow, localPulseGlow);
      this.sampleInput.u = frame.u;
      this.sampleInput.v = frame.v;
      this.sampleInput.normal = frame.normal;
      this.sampleInput.precomputedHotspotDistance = frame.hotspotDistance;
      mapSphericalTerrainSample(this.sampleInput, this.sample);
      const baseTargetHeight = Math.min(GRID_MAX_HEIGHT, getUniformGridBaseHeight(elapsedTime)
        + this.drumheadWeights[index] * bassStrength * 3.2 * this.settings.terrainHeight
        + localPulseHeight * VISUAL_RESPONSE.localStretch * this.settings.terrainHeight
        + this.treblePeakLift[index]);
      const targetHeight = Math.min(
        GRID_MAX_HEIGHT,
        baseTargetHeight + scaleImpactLift(this.bassImpactLift[index], this.settings.terrainHeight)
      );
      const height = dampTerrainValue(this.heights[index] ?? 0.24, targetHeight, delta);
      this.heights[index] = height;
      this.sparkleWeights[index] = clampFinite(
        this.sample.sparkle,
        0,
        1
      );

      this.dummy.position.set(
        frame.position[0] + frame.normal[0] * SURFACE_OFFSET,
        frame.position[1] + frame.normal[1] * SURFACE_OFFSET,
        frame.position[2] + frame.normal[2] * SURFACE_OFFSET
      );
      this.dummy.quaternion.fromArray(this.orientations, index * 4);
      this.dummy.scale.set(this.cellWidthsX[index], height, this.cellWidthsZ[index]);
      this.dummy.updateMatrix();
      this.terrain.setMatrixAt(index, this.dummy.matrix);

      const heightGlow = Math.min(1, height / 9);
      const colorAmount = clampFinite(
        0.24
          + heightGlow * 0.29
          + this.sparkleWeights[index] * 0.32,
        0,
        1
      );
      this.color.setHex(mixThemeGradient(this.currentGridTheme, colorAmount));
      const primaryImpact = this.bassImpactPrimary[index];
      const secondaryImpact = this.bassImpactSecondary[index];
      const impactTint = selectImpactTintColor(
        this.bassImpactPrimaryColors[index],
        primaryImpact,
        this.bassImpactSecondaryColors[index],
        secondaryImpact
      );
      const tintOffset = index * 3;
      if (impactTint !== 0) {
        this.impactTintColor.setHex(impactTint);
        this.impactTint[tintOffset] = this.impactTintColor.r;
        this.impactTint[tintOffset + 1] = this.impactTintColor.g;
        this.impactTint[tintOffset + 2] = this.impactTintColor.b;
      } else {
        this.impactTint[tintOffset] = 0;
        this.impactTint[tintOffset + 1] = 0;
        this.impactTint[tintOffset + 2] = 0;
      }
      maxImpactGlow = Math.max(maxImpactGlow, this.impactGlow[index]);
      this.terrain.setColorAt(index, this.color);
      if (
        this.localPulseSource[index] > 0.38
        && pulseTopGlowCount < MAX_PULSE_TOP_GLOWS
      ) {
        const glow = Math.min(PULSE_LIGHT_RESPONSE.topGlowMax, this.localPulseSource[index]);
        this.pulseGlowColor.copy(this.pulseGlowStartColor).lerp(this.pulseGlowEndColor, 0.48);
        this.pulseGlowColor.multiplyScalar(0.55 + glow * 0.65);
        this.dummy.position.set(
          frame.position[0] + frame.normal[0] * (SURFACE_OFFSET + height + 0.16),
          frame.position[1] + frame.normal[1] * (SURFACE_OFFSET + height + 0.16),
          frame.position[2] + frame.normal[2] * (SURFACE_OFFSET + height + 0.16)
        );
        this.dummy.quaternion.identity();
        this.dummy.scale.setScalar(0.16 + glow * 0.36);
        this.dummy.updateMatrix();
        this.pulseTopGlows.setMatrixAt(pulseTopGlowCount, this.dummy.matrix);
        this.pulseTopGlows.setColorAt(pulseTopGlowCount, this.pulseGlowColor);
        pulseTopGlowCount += 1;
      }
    }

    this.terrain.instanceMatrix.needsUpdate = true;
    if (this.terrain.instanceColor) {
      this.terrain.instanceColor.needsUpdate = true;
    }
    (this.terrain.geometry.getAttribute('impactGlow') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.terrain.geometry.getAttribute('impactTint') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.terrain.geometry.getAttribute('pulseGlow') as THREE.InstancedBufferAttribute).needsUpdate = true;
    this.pulseTopGlows.count = pulseTopGlowCount;
    this.pulseTopGlows.visible = pulseTopGlowCount > 0;
    if (pulseTopGlowCount > 0) {
      this.pulseTopGlows.instanceMatrix.needsUpdate = true;
      if (this.pulseTopGlows.instanceColor) {
        this.pulseTopGlows.instanceColor.needsUpdate = true;
      }
    }
    this.updateTrebleHalos(elapsedTime);
    this.updateSparks(features, delta, elapsedTime);
    this.updateFireworkParticles(delta);
    this.updateStageLights(elapsedTime, features);
    const gradientUniforms = this.terrain.material.userData.gradientUniforms as GradientTerrainUniforms;
    gradientUniforms.time.value = elapsedTime;
    gradientUniforms.tempo.value = 0.25 + features.beatPulse * 0.75;
    const interiorLight = sampleInteriorTransmission(features.bassEnergy, features.volume);
    gradientUniforms.interiorLight.value = interiorLight;
    const innerUniforms = this.terrainInner.material.uniforms as InnerTerrainUniforms;
    innerUniforms.interiorLight.value = interiorLight;
    this.nightSky.material.uniforms.time.value = elapsedTime;
    this.nightSky.material.uniforms.treble.value = clampFinite(features.trebleEnergy, 0, 1);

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

  private rebuildTerrain(density: GridDensity): void {
    if (this.terrain) {
      this.planetGroup.remove(this.terrain, this.terrainInner);
      this.terrain.dispose();
      this.terrainInner.dispose();
      this.terrain.geometry.dispose();
      this.terrain.material.dispose();
      this.terrainInner.material.dispose();
    }
    this.gridSize = getGridSizeForDensity(density);
    this.frames = createHorizonPatchFrames(this.gridSize, PLANET_RADIUS);
    const count = this.frames.length;
    this.heights = new Float32Array(count);
    this.heights.fill(0.24);
    this.sparkleWeights = new Float32Array(count);
    this.treblePeakLift = new Float32Array(count);
    this.treblePeakWeights = new Float32Array(count);
    this.bassImpactWeights = new Float32Array(count);
    this.bassImpactWeights.fill(1);
    this.bassImpactLift = new Float32Array(count);
    this.bassImpactPrimary = new Float32Array(count);
    this.bassImpactSecondary = new Float32Array(count);
    this.impactGlow = new Float32Array(count);
    this.impactTint = new Float32Array(count * 3);
    this.pulseGlow = new Float32Array(count);
    this.pulseColorStart = new Float32Array(count * 3);
    this.pulseColorEnd = new Float32Array(count * 3);
    this.bassImpactPrimaryColors = new Uint32Array(count);
    this.bassImpactSecondaryColors = new Uint32Array(count);
    this.cellWidthsX = new Float32Array(count);
    this.cellWidthsZ = new Float32Array(count);
    this.orientations = new Float32Array(count * 4);
    this.drumheadWeights = new Float32Array(count);
    this.localMotionWeights = new Float32Array(count);
    this.localMotionPhases = new Float32Array(count);
    this.localMotionBandMixes = new Float32Array(count);
    this.localPulseSource = new Float32Array(count);
    this.localPulseNeighborhood = new Float32Array(count);
    this.resonanceInside = new Uint8Array(count);
    this.resonanceCoreWeight = new Float32Array(count);
    this.resonanceEnergy = new Float32Array(count);
    this.resonanceStartedAt = -1;
    this.resonanceInsideFraction = 0;
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.translate(0, 0.5, 0);
    geometry.setAttribute(
      'impactGlow',
      new THREE.InstancedBufferAttribute(this.impactGlow, 1).setUsage(THREE.DynamicDrawUsage)
    );
    geometry.setAttribute(
      'impactTint',
      new THREE.InstancedBufferAttribute(this.impactTint, 3).setUsage(THREE.DynamicDrawUsage)
    );
    geometry.setAttribute(
      'pulseGlow',
      new THREE.InstancedBufferAttribute(this.pulseGlow, 1).setUsage(THREE.DynamicDrawUsage)
    );
    geometry.setAttribute(
      'pulseColorStart',
      new THREE.InstancedBufferAttribute(this.pulseColorStart, 3).setUsage(THREE.DynamicDrawUsage)
    );
    geometry.setAttribute(
      'pulseColorEnd',
      new THREE.InstancedBufferAttribute(this.pulseColorEnd, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.writePulseColors(geometry);
    const material = createGradientTerrainMaterial(this.currentGridTheme);
    this.terrain = new THREE.InstancedMesh(geometry, material, count);
    this.terrain.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.terrain.frustumCulled = false;
    this.terrain.renderOrder = 2;
    this.terrainInner = new THREE.InstancedMesh(
      geometry,
      createInnerTerrainMaterial(this.currentGridTheme),
      count
    );
    this.terrainInner.instanceMatrix = this.terrain.instanceMatrix;
    this.terrainInner.frustumCulled = false;
    this.terrainInner.renderOrder = 1;
    for (let index = 0; index < count; index += 1) {
      const frame = this.frames[index];
      const motionSeed = createGridMotionSeed(index);
      this.drumheadWeights[index] = sampleBassDrumhead(
        (frame.u - 0.5) * 2,
        (frame.v - 0.5) * 2,
        1
      );
      this.localMotionWeights[index] = motionSeed.weight;
      this.localMotionPhases[index] = motionSeed.phase;
      this.localMotionBandMixes[index] = motionSeed.bandMix;
      const dimensions = getHorizonPatchCellDimensions(frame, this.gridSize, PLANET_RADIUS);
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
      this.dummy.scale.set(this.cellWidthsX[index], this.heights[index], this.cellWidthsZ[index]);
      this.dummy.updateMatrix();
      this.terrain.setMatrixAt(index, this.dummy.matrix);
      this.color.setHex(mixThemeGradient(
        this.currentGridTheme,
        0.24
      ));
      this.terrain.setColorAt(index, this.color);
    }
    this.terrainInner.instanceColor = this.terrain.instanceColor;
    this.planetGroup.add(this.terrainInner, this.terrain);
    this.clearTreblePeaks();
    this.clearBassImpacts();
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
    const material = new THREE.ShaderMaterial({
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      uniforms: {
        time: { value: 0 },
        treble: { value: 0 },
        starColors: {
          value: [new THREE.Color(0xeaf7ff), new THREE.Color(0x8fdcff), new THREE.Color(0xa892ff)]
        }
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute float aSpeed;
        attribute float aTint;
        uniform float time;
        uniform float treble;
        uniform vec3 starColors[3];
        varying vec3 vStarColor;
        varying float vStarAlpha;
        void main() {
          float wave = 0.5 + 0.5 * sin(time * aSpeed + aPhase * 6.2831853);
          vStarAlpha = clamp(0.28 + wave * 0.42 + treble * (0.04 + aTint * 0.035), 0.0, 1.0);
          vStarColor = aTint < 0.5 ? starColors[0] : (aTint < 1.5 ? starColors[1] : starColors[2]);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (150.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vStarColor;
        varying float vStarAlpha;
        void main() {
          float radius = length(gl_PointCoord - vec2(0.5));
          float soft = 1.0 - smoothstep(0.08, 0.5, radius);
          gl_FragColor = vec4(vStarColor, vStarAlpha * soft);
        }
      `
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
    this.bassImpactLift.fill(0);
    this.bassImpactPrimary.fill(0);
    this.bassImpactSecondary.fill(0);
    this.impactGlow.fill(0);
    this.bassImpactPrimaryColors.fill(0);
    this.bassImpactSecondaryColors.fill(0);
    let maxFlash = 0;

    for (let slot = 0; slot < MAX_BASS_IMPACTS; slot += 1) {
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

      const height = this.heights[center] ?? 0.2;
      const musicStrength = mixImpactMusicStrength(
        this.bassImpactTriggerBass[slot],
        features.bassEnergy,
        features.beatPulse
      );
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
      const surfaceGlow = this.writeBassSurfaceWave(slot, impactAge, musicStrength);
      light.intensity = this.bassImpactEnvelope.flash * 34
        + surfaceGlow * (4.5 + musicStrength * 7.5);
      light.visible = light.intensity > 0.02;
      maxFlash = Math.max(maxFlash, this.bassImpactEnvelope.flash);
    }

    const decision = advanceTempoTracker(
      this.tempoState,
      features.beatPulse,
      features.bassEnergy,
      elapsed,
      true,
      this.tempoDecision
    );
    if (this.settings.ripplesEnabled && decision.trigger) {
      const center = selectBassImpactIndex(
        this.bassImpactWeights,
        this.gridSize,
        decision.state.beatIndex * 37,
        this.bassImpactCenters,
        Math.max(5, this.gridSize * 0.12),
        { minU: 0.2, maxU: 0.8, minV: 0.48, maxV: 0.72 }
      );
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
        const waveOffset = slot * BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE;
        const waveCount = writeBassImpactWaves(
          decision.state.beatIndex * 37,
          decision.beatInterval,
          this.bassImpactWaves,
          waveOffset
        );
        this.bassImpactWaveCounts[slot] = waveCount;
        this.bassImpactWaveDurations[slot] = profile.duration;
        const primaryWave = readBassImpactWave(
          this.bassImpactWaves,
          0,
          waveOffset,
          this.bassImpactWaveSample
        );
        this.captureImpactResonance(
          center,
          primaryWave,
          elapsed,
          decision.beatInterval
        );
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
    return maxFlash;
  }

  private captureImpactResonance(
    center: number,
    wave: BassImpactWave,
    elapsed: number,
    beatInterval: number
  ): void {
    if (this.gridSize <= 0 || center < 0) return;
    const centerRow = Math.floor(center / this.gridSize) + wave.offsetY * this.gridSize;
    const centerColumn = center % this.gridSize + wave.offsetX * this.gridSize;
    const radius = this.gridSize * wave.radiusScale;
    const cosine = Math.cos(wave.rotation);
    const sine = Math.sin(wave.rotation);
    let insideCount = 0;
    this.resonanceEnergy.fill(0);
    for (let row = 0; row < this.gridSize; row += 1) {
      for (let column = 0; column < this.gridSize; column += 1) {
        const index = row * this.gridSize + column;
        const distance = sampleEllipticalDistance(
          row - centerRow,
          column - centerColumn,
          wave,
          cosine,
          sine
        );
        const inside = isInsideImpactResonance(distance, radius);
        this.resonanceInside[index] = inside ? 1 : 0;
        this.resonanceCoreWeight[index] = sampleCompactResonanceWeight(
          radius > 0 ? distance / radius : Number.POSITIVE_INFINITY
        );
        if (inside) insideCount += 1;
      }
    }
    this.resonanceInsideFraction = insideCount / this.resonanceInside.length;
    this.resonanceStartedAt = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
    this.resonanceBeatInterval = Number.isFinite(beatInterval) && beatInterval > 0
      ? beatInterval
      : 0.62;
  }

  private writeBassSurfaceWave(slot: number, impactAge: number, musicStrength: number): number {
    if (this.gridSize <= 0) {
      return 0;
    }
    const center = this.bassImpactCenters[slot];
    if (center < 0) {
      return 0;
    }
    const centerRow = Math.floor(center / this.gridSize);
    const centerColumn = center % this.gridSize;
    const waveDuration = this.bassImpactWaveDurations[slot] || 0.9;
    const waveCount = this.bassImpactWaveCounts[slot];
    const waveOffset = slot * BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE;
    let maxSurfaceGlow = 0;

    for (let waveIndex = 0; waveIndex < waveCount; waveIndex += 1) {
      const wave = readBassImpactWave(
        this.bassImpactWaves,
        waveIndex,
        waveOffset,
        this.bassImpactWaveSample
      );
      const waveAge = impactAge - wave.delay;
      if (waveAge < 0) {
        continue;
      }
      sampleBassImpactEnvelope(waveAge, waveDuration, this.bassImpactWaveEnvelope);
      if (!this.bassImpactWaveEnvelope.alive || this.bassImpactWaveEnvelope.surfaceWave <= 0) {
        continue;
      }
      maxSurfaceGlow = Math.max(maxSurfaceGlow, this.bassImpactWaveEnvelope.surfaceWave);
      const waveCenterRow = centerRow + wave.offsetY * this.gridSize;
      const waveCenterColumn = centerColumn + wave.offsetX * this.gridSize;
      this.bassImpactProfile.duration = waveDuration;
      this.bassImpactProfile.radiusScale = wave.radiusScale;
      this.bassImpactProfile.bandScale = wave.bandScale;
      this.bassImpactProfile.secondaryDelay = 0.999;
      const band = Math.max(1.6, this.gridSize * 0.018 * wave.bandScale);
      const maxAxis = Math.max(wave.axisX, wave.axisY);
      const extent = Math.ceil(this.gridSize * wave.radiusScale * maxAxis + band * maxAxis);
      const rowStart = Math.max(0, Math.floor(waveCenterRow - extent));
      const rowEnd = Math.min(this.gridSize - 1, Math.ceil(waveCenterRow + extent));
      const columnStart = Math.max(0, Math.floor(waveCenterColumn - extent));
      const columnEnd = Math.min(this.gridSize - 1, Math.ceil(waveCenterColumn + extent));
      const waveColor = mixBassImpactColor(
        this.bassImpactStartColors[slot],
        this.bassImpactEndColors[slot],
        this.bassImpactWaveEnvelope.ringProgress
      );
      const rotationCosine = Math.cos(wave.rotation);
      const rotationSine = Math.sin(wave.rotation);

      for (let row = rowStart; row <= rowEnd; row += 1) {
        for (let column = columnStart; column <= columnEnd; column += 1) {
          const deltaRow = row - waveCenterRow;
          const deltaColumn = column - waveCenterColumn;
          const distance = sampleEllipticalDistance(
            deltaRow,
            deltaColumn,
            wave,
            rotationCosine,
            rotationSine
          );
          sampleBassGridWave(
            distance,
            this.gridSize,
            this.bassImpactWaveEnvelope.ringProgress,
            this.bassImpactWaveEnvelope.surfaceWave * musicStrength,
            this.bassImpactProfile,
            this.bassGridWaveSample
          );
          sampleBassGridColorCrest(
            distance,
            this.gridSize,
            this.bassImpactWaveEnvelope.ringProgress,
            this.bassImpactWaveEnvelope.surfaceWave * musicStrength,
            this.bassImpactProfile,
            this.bassGridColorSample
          );
          const index = row * this.gridSize + column;
          if (this.bassGridColorSample.glow > this.impactGlow[index]) {
            this.impactGlow[index] = this.bassGridColorSample.glow;
          }
          const angle = deltaRow * 0.11 + deltaColumn * 0.07;
          const variedLift = this.bassGridWaveSample.lift
            * sampleImpactHeightVariation(index, wave.heightSeed, angle);
          if (variedLift > this.bassImpactLift[index]) {
            this.bassImpactLift[index] = variedLift;
          }
          if (this.bassGridColorSample.primary > this.bassImpactPrimary[index]) {
            this.bassImpactPrimary[index] = this.bassGridColorSample.primary;
            this.bassImpactPrimaryColors[index] = waveColor;
          }
          if (this.bassGridColorSample.secondary > this.bassImpactSecondary[index]) {
            this.bassImpactSecondary[index] = this.bassGridColorSample.secondary;
            this.bassImpactSecondaryColors[index] = waveColor;
          }
        }
      }
    }
    return maxSurfaceGlow;
  }

  private clearBassImpacts(): void {
    this.bassImpactCenters.fill(-1);
    this.bassImpactStartTimes.fill(-1);
    this.bassImpactStartColors.fill(0);
    this.bassImpactEndColors.fill(0);
    this.bassImpactFireworkEmitted.fill(0);
    this.bassImpactTriggerBass.fill(0);
    this.bassImpactDurations.fill(0);
    this.bassImpactWaveDurations.fill(0);
    this.bassImpactWaveCounts.fill(0);
    this.bassImpactWaves.fill(0);
    this.bassImpactLift.fill(0);
    this.bassImpactPrimary.fill(0);
    this.bassImpactSecondary.fill(0);
    this.impactGlow.fill(0);
    this.impactTint.fill(0);
    this.bassImpactPrimaryColors.fill(0);
    this.bassImpactSecondaryColors.fill(0);
    this.resonanceInside.fill(0);
    this.resonanceCoreWeight.fill(0);
    this.resonanceEnergy.fill(0);
    this.resonanceStartedAt = -1;
    this.resonanceBeatInterval = 0.62;
    this.resonanceInsideFraction = 0;
    this.bassImpactCursor = 0;
    for (let slot = 0; slot < MAX_BASS_IMPACTS; slot += 1) {
      this.bassImpactBeams[slot].visible = false;
      this.bassImpactLights[slot].visible = false;
      this.bassImpactLights[slot].intensity = 0;
    }
  }

  private retireBassImpact(slot: number): void {
    this.bassImpactCenters[slot] = -1;
    this.bassImpactStartTimes[slot] = -1;
    this.bassImpactFireworkEmitted[slot] = 0;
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
    this.treblePeakLift.fill(0);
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
      applyTreblePeakLift(
        this.treblePeakLift,
        this.gridSize,
        this.treblePeakCenters[slot],
        this.trebleEnvelope.lift,
        7 + this.treblePeakEnergies[slot] * 3
      );
    }

    const decision = advanceTreblePulse(
      this.treblePulseState,
      features.trebleEnergy,
      elapsed,
      this.settings.sparksEnabled,
      this.treblePulseDecision
    );
    if (!decision.trigger) {
      return;
    }

    for (let index = 0; index < this.frames.length; index += 1) {
      this.treblePeakWeights[index] = clampFinite(
        this.sparkleWeights[index] * 0.62
          + seeded(index, decision.state.pulseIndex * 19) * 0.23
          + Math.min(1, this.heights[index] / 9) * 0.15,
        0,
        1
      );
    }
    for (let slot = 0; slot < MAX_TREBLE_PEAKS; slot += 1) {
      const center = this.treblePeakCenters[slot];
      if (this.treblePeakStartTimes[slot] >= 0 && center >= 0 && center < this.treblePeakWeights.length) {
        this.treblePeakWeights[center] = -1;
      }
    }
    const selectedCount = selectTreblePeakIndices(
      this.treblePeakWeights,
      decision.peakCount,
      this.gridSize,
      decision.state.pulseIndex,
      this.selectedTreblePeaks
    );
    for (let selected = 0; selected < selectedCount; selected += 1) {
      const slot = this.treblePeakCursor;
      this.treblePeakCursor = (this.treblePeakCursor + 1) % MAX_TREBLE_PEAKS;
      this.treblePeakCenters[slot] = this.selectedTreblePeaks[selected];
      this.treblePeakStartTimes[slot] = elapsed;
      this.treblePeakEnergies[slot] = clampFinite(features.trebleEnergy, 0, 1);
    }
  }

  private updateTrebleHalos(elapsed: number): void {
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
      const height = this.heights[center] ?? 0;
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
    this.treblePeakLift.fill(0);
    this.treblePeakCursor = 0;
    this.trebleHalos.count = 0;
    this.trebleHalos.visible = false;
  }

  private retireTreblePeak(slot: number): void {
    this.treblePeakCenters[slot] = -1;
    this.treblePeakStartTimes[slot] = -1;
    this.treblePeakEnergies[slot] = 0;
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
      const height = this.heights[frameIndex] ?? 0.24;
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

  private createFireworkParticles(): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
    this.fireworkPositions.fill(-999);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.fireworkPositions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.fireworkColors, 3));
    const material = new THREE.PointsMaterial({
      blending: THREE.AdditiveBlending,
      color: 0xffffff,
      depthWrite: false,
      opacity: 1,
      size: 1.18,
      sizeAttenuation: true,
      transparent: true,
      vertexColors: true
    });
    const particles = new THREE.Points(geometry, material);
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
    const particleCount = 72;
    this.fireworkColor.setHex(startColor);
    for (let emitted = 0; emitted < particleCount; emitted += 1) {
      const particleIndex = this.fireworkCursor;
      this.fireworkCursor = (this.fireworkCursor + 1) % MAX_FIREWORK_PARTICLES;
      const offset = particleIndex * 3;
      const seed = pulseIndex * 1009 + emitted * 17 + particleIndex;
      const launch = createFireworkLaunch(seed, energy);
      const jetAngle = (emitted % 8) / 8 * Math.PI * 2;
      const jetSpread = 3.8 + Math.hypot(launch.tangentSpeed, launch.bitangentSpeed) * 0.38;
      writeSparkLaunch(
        frame,
        height + 0.12,
        Math.cos(jetAngle) * jetSpread + launch.tangentSpeed * 0.16,
        Math.sin(jetAngle) * jetSpread + launch.bitangentSpeed * 0.16,
        launch.outwardSpeed,
        this.fireworkPositions,
        this.fireworkVelocities,
        offset
      );
      this.fireworkNormals[offset] = frame.normal[0];
      this.fireworkNormals[offset + 1] = frame.normal[1];
      this.fireworkNormals[offset + 2] = frame.normal[2];
      this.fireworkLife[particleIndex] = launch.life;
      this.fireworkMaxLife[particleIndex] = launch.life;
      this.fireworkStartColors[particleIndex] = startColor;
      this.fireworkEndColors[particleIndex] = endColor;
      this.fireworkColor.toArray(this.fireworkColors, offset);
    }
    this.fireworkParticles.visible = true;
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
        this.fireworkColors[offset] = 0;
        this.fireworkColors[offset + 1] = 0;
        this.fireworkColors[offset + 2] = 0;
        continue;
      }

      anyAlive = true;
      const drag = Math.max(0, 1 - delta * 0.48);
      this.fireworkVelocities[offset] = this.fireworkVelocities[offset] * drag
        - this.fireworkNormals[offset] * delta * 6.8;
      this.fireworkVelocities[offset + 1] = this.fireworkVelocities[offset + 1] * drag
        - this.fireworkNormals[offset + 1] * delta * 6.8;
      this.fireworkVelocities[offset + 2] = this.fireworkVelocities[offset + 2] * drag
        - this.fireworkNormals[offset + 2] * delta * 6.8;
      this.fireworkPositions[offset] += this.fireworkVelocities[offset] * delta;
      this.fireworkPositions[offset + 1] += this.fireworkVelocities[offset + 1] * delta;
      this.fireworkPositions[offset + 2] += this.fireworkVelocities[offset + 2] * delta;

      const maxLife = this.fireworkMaxLife[index] || 1;
      const progress = clampFinite(1 - nextLife / maxLife, 0, 1);
      sampleFireworkParticle(
        maxLife - nextLife,
        maxLife,
        0,
        this.fireworkParticleSample
      );
      const brightness = this.fireworkParticleSample.opacity * 1.8;
      this.fireworkColor.setHex(this.fireworkStartColors[index]);
      this.fireworkEndColor.setHex(this.fireworkEndColors[index]);
      this.fireworkColor.lerp(this.fireworkEndColor, progress).multiplyScalar(brightness);
      this.fireworkColor.toArray(this.fireworkColors, offset);
    }
    this.fireworkParticles.visible = anyAlive;
    (this.fireworkParticles.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.fireworkParticles.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }

  private clearFireworkParticles(): void {
    this.fireworkCursor = 0;
    this.fireworkLife.fill(0);
    this.fireworkMaxLife.fill(0);
    this.fireworkPositions.fill(-999);
    this.fireworkColors.fill(0);
    this.fireworkParticles.visible = false;
    (this.fireworkParticles.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.fireworkParticles.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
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

function createGradientTerrainMaterial(theme: GridTheme): THREE.MeshStandardMaterial {
  const palette = GRID_THEMES[theme];
  const uniforms: GradientTerrainUniforms = {
    time: { value: 0 },
    tempo: { value: 0.3 },
    bottomColor: { value: new THREE.Color(palette.gradient[0]) },
    topColor: { value: new THREE.Color(palette.gradient[2]) },
    accentColor: { value: new THREE.Color(palette.gradient[3]) },
    fresnelStrength: { value: GLASS_APPEARANCE.fresnelStrength },
    iridescenceStrength: { value: GLASS_APPEARANCE.iridescenceStrength },
    flowSpeed: { value: GLASS_APPEARANCE.flowSpeed },
    interiorLight: { value: VISUAL_RESPONSE.interiorBase },
    coreColor: { value: new THREE.Color(palette.core) }
  };
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: palette.base,
    emissiveIntensity: 0.92,
    metalness: 0.5,
    opacity: GLASS_APPEARANCE.opacity,
    premultipliedAlpha: true,
    roughness: 0.2,
    transparent: true,
    depthWrite: false
  });
  material.userData.gradientUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float impactGlow;\nattribute vec3 impactTint;\nattribute float pulseGlow;\nattribute vec3 pulseColorStart;\nattribute vec3 pulseColorEnd;\nvarying float vColumnY;\nvarying vec2 vGridPosition;\nvarying float vImpactGlow;\nvarying vec3 vImpactTint;\nvarying float vPulseGlow;\nvarying vec3 vPulseColorStart;\nvarying vec3 vPulseColorEnd;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvColumnY = position.y;\nvGridPosition = vec2(instanceMatrix[3].x, instanceMatrix[3].z);\nvImpactGlow = impactGlow;\nvImpactTint = impactTint;\nvPulseGlow = pulseGlow;\nvPulseColorStart = pulseColorStart;\nvPulseColorEnd = pulseColorEnd;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float time;\nuniform float tempo;\nuniform vec3 bottomColor;\nuniform vec3 topColor;\nuniform vec3 accentColor;\nuniform float fresnelStrength;\nuniform float iridescenceStrength;\nuniform float flowSpeed;\nuniform float interiorLight;\nuniform vec3 coreColor;\nvarying float vColumnY;\nvarying vec2 vGridPosition;\nvarying float vImpactGlow;\nvarying vec3 vImpactTint;\nvarying float vPulseGlow;\nvarying vec3 vPulseColorStart;\nvarying vec3 vPulseColorEnd;'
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
          columnGradient += vec3(0.8, 0.9, 1.0) * smoothstep(0.82, 1.0, verticalMix) * ${GLASS_APPEARANCE.topGlow.toFixed(2)};
          float frostedNoise = 0.5 + 0.5 * sin(vGridPosition.x * 0.41 + vGridPosition.y * 0.37 + vColumnY * 7.0);
          float shellAlpha = mix(${GLASS_LAYERS.faceOpacity.toFixed(2)}, ${GLASS_LAYERS.edgeOpacity.toFixed(2)}, fresnel);
          shellAlpha *= 0.82 + frostedNoise * 0.18;
           vec4 diffuseColor = vec4(diffuse * columnGradient, shellAlpha);`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float impactTintMix = smoothstep(${IMPACT_TINT_RESPONSE.edgeStart.toFixed(2)}, ${IMPACT_TINT_RESPONSE.fullAt.toFixed(2)}, vImpactGlow)
           * ${IMPACT_TINT_RESPONSE.surfaceMix.toFixed(2)};
         diffuseColor.rgb = mix(diffuseColor.rgb, vImpactTint, impactTintMix);`
      )
      .replace(
        'vec3 totalEmissiveRadiance = emissive;',
        `vec3 totalEmissiveRadiance = emissive
          + coreColor * interiorTransmission * 0.55
          + pulseColor * vPulseGlow * ${VISUAL_RESPONSE.pulseEmissive.toFixed(2)} * (0.42 + verticalMix * 0.58)
          + vImpactTint * vImpactGlow * ${VISUAL_RESPONSE.impactEmissive.toFixed(2)};`
      );
  };
  material.customProgramCacheKey = () => 'music-show-pulse-gradient-v6';
  return material;
}

function createInnerTerrainMaterial(theme: GridTheme): THREE.ShaderMaterial {
  const palette = GRID_THEMES[theme];
  const uniforms: InnerTerrainUniforms = {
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
      attribute float pulseGlow;
      attribute vec3 pulseColorStart;
      attribute vec3 pulseColorEnd;
      attribute float impactGlow;
      attribute vec3 impactTint;
      varying float vColumnY;
      varying float vPulseGlow;
      varying vec3 vPulseColorStart;
      varying vec3 vPulseColorEnd;
      varying float vImpactGlow;
      varying vec3 vImpactTint;
      varying vec3 vInstanceColor;
      void main() {
        vColumnY = position.y;
        vPulseGlow = pulseGlow;
        vPulseColorStart = pulseColorStart;
        vPulseColorEnd = pulseColorEnd;
        vImpactGlow = impactGlow;
        vImpactTint = impactTint;
        #ifdef USE_INSTANCING_COLOR
          vInstanceColor = instanceColor;
        #else
          vInstanceColor = vec3(0.18, 0.32, 0.72);
        #endif
        vec3 transformed = vec3(position.x * 0.68, position.y, position.z * 0.68);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(transformed, 1.0);
      }
    `,
    fragmentShader: `
      uniform float interiorLight;
      uniform vec3 coreColor;
      varying float vColumnY;
      varying float vPulseGlow;
      varying vec3 vPulseColorStart;
      varying vec3 vPulseColorEnd;
      varying float vImpactGlow;
      varying vec3 vImpactTint;
      varying vec3 vInstanceColor;
      void main() {
        float vertical = smoothstep(0.02, 0.98, vColumnY);
        vec3 pulseColor = mix(vPulseColorStart, vPulseColorEnd, vertical);
        float pulse = clamp(vPulseGlow, 0.0, 1.0);
        float brightness = min(${GLASS_LAYERS.innerGlowMax.toFixed(2)}, 0.18 + interiorLight * 0.32 + pulse * 0.34);
        vec3 color = mix(vInstanceColor, coreColor, 0.58) * brightness;
        color += pulseColor * pulse * ${VISUAL_RESPONSE.pulseEmissive.toFixed(2)} * (0.38 + vertical * 0.62);
        float impactTintMix = smoothstep(${IMPACT_TINT_RESPONSE.edgeStart.toFixed(2)}, ${IMPACT_TINT_RESPONSE.fullAt.toFixed(2)}, vImpactGlow)
          * ${IMPACT_TINT_RESPONSE.innerMix.toFixed(2)};
        vec3 impactInterior = vImpactTint * (0.55 + brightness * 0.45);
        color = mix(color, impactInterior, impactTintMix);
        color += vImpactTint * vImpactGlow * 0.22;
        float alpha = clamp(0.08 + interiorLight * 0.2 + pulse * 0.16 + impactTintMix * 0.06, 0.05, 0.38);
        gl_FragColor = vec4(color, alpha);
      }
    `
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

function createAtmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
    transparent: true,
    uniforms: {
      glowColor: { value: new THREE.Color(0x322060) },
      intensity: { value: 0.42 }
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;
      void main() {
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 glowColor;
      uniform float intensity;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;
      void main() {
        vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
        float fresnel = pow(1.0 - abs(dot(viewDirection, vWorldNormal)), 2.6);
        gl_FragColor = vec4(glowColor, fresnel * intensity);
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
