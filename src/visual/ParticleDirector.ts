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
import { IMPACT_TINT_RESPONSE } from './impactTint';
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
  createHorizonPatchFrames,
  getHorizonPatchCellDimensions,
  getHorizonPatchGeometry,
  type SphereFrame
} from './sphericalTerrain';
import {
  GPU_TERRAIN_APPEARANCE,
  GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE,
  GPU_TERRAIN_IMPACT_WAVES,
  accumulateImpactSurfaceGlow,
  capGridDensity,
  clearGpuImpactTextureData,
  createGpuImpactTextureData,
  getGpuTerrainRenderConfig,
  getNewestFirstImpactSlot,
  resolveViewportGridDensity,
  sampleGpuColumnHeight,
  writeGpuImpactWave
} from './gpuTerrain';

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
  impactColors: { value: THREE.Color[] };
  impactData: { value: THREE.DataTexture };
  impactWaveCount: { value: number };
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
const PLANET_RADIUS = 430;
const PLANET_CENTER_Y = 2 - PLANET_RADIUS;
const HORIZON_GEOMETRY = getHorizonPatchGeometry(PLANET_RADIUS);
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
    pulseColorSource: ['pulseColorStart', 'pulseColorEnd'],
    pulseColorAttributeComponents: 6,
    pulseColorUpdate: 'settingsOrTerrainRebuild',
    perFramePulseColorAllocations: 0,
    impactLiftMultiplier: 2,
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
    this.gpuImpactTexture.minFilter = THREE.NearestFilter;
    this.gpuImpactTexture.magFilter = THREE.NearestFilter;
    this.gpuImpactTexture.generateMipmaps = false;
    this.gpuImpactTexture.needsUpdate = true;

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
  }

  update(features: AudioFeatures, elapsedTime: number, insight: SongInsight): void {
    const frameStart = performance.now();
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
    this.updateTreblePeaks(features, elapsedTime);
    const bassImpactFlash = this.updateBassImpacts(features, elapsedTime);
    const maxPulseGlow = this.updateGpuPulseTopGlows(features, elapsedTime, sensitivity);
    const maxImpactGlow = this.gpuImpactSurfaceGlow;
    this.updateTrebleHalos(elapsedTime, features);
    this.updateSparks(features, delta, elapsedTime);
    this.updateFireworkParticles(delta);
    this.updateStageLights(elapsedTime, features);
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
    const gridUv = new Float32Array(count * 2);
    const surfaceMask = new Float32Array(count);
    const motionSeedAttributes = new Float32Array(count * 3);
    const drumheadWeightAttributes = new Float32Array(count);
    this.heights = new Float32Array(count);
    this.heights.fill(GRID_BASE_HEIGHT);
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
    this.writePulseColors(geometry);
    this.gpuTerrainUniforms = createGpuTerrainUniforms(this.gpuImpactTexture);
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
      this.dummy.scale.set(
        this.cellWidthsX[index] * frame.surfaceMask,
        1,
        this.cellWidthsZ[index] * frame.surfaceMask
      );
      this.dummy.updateMatrix();
      this.terrain.setMatrixAt(index, this.dummy.matrix);
      this.color.setHex(mixThemeGradient(
        this.currentGridTheme,
        0.24
      ));
      this.terrain.setColorAt(index, this.color);
    }
    this.terrain.instanceMatrix.needsUpdate = true;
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
    clearGpuImpactTextureData(this.gpuImpactData);
    this.gpuImpactSurfaceGlow = 0;
    let gpuWaveCount = 0;
    let maxFlash = 0;
    let maxSurfaceGlow = 0;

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

      const height = this.sampleSparseGpuHeight(
        center,
        features,
        elapsed,
        this.bassImpactEnvelope.surfaceWave
      );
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
      gpuWaveCount = this.writeGpuImpactWaves(
        slot,
        impactAge,
        musicStrength,
        gpuWaveCount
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
    const minimumDistance = Math.max(5, this.gridSize * 0.12);
    for (let candidate = 0; candidate < 64; candidate += 1) {
      const u = 0.2 + seeded(candidate, seed + 17) * 0.6;
      const v = 0.48 + seeded(candidate, seed + 29) * 0.24;
      const column = Math.min(this.gridSize - 1, Math.floor(u * this.gridSize));
      const row = Math.min(this.gridSize - 1, Math.floor(v * this.gridSize));
      const index = row * this.gridSize + column;
      const frame = this.frames[index];
      if (!frame || frame.surfaceMask === 0) continue;
      let separated = true;
      for (let slot = 0; slot < MAX_BASS_IMPACTS; slot += 1) {
        const other = this.bassImpactCenters[slot];
        if (other < 0) continue;
        const otherRow = Math.floor(other / this.gridSize);
        const otherColumn = other % this.gridSize;
        if (Math.hypot(row - otherRow, column - otherColumn) < minimumDistance) {
          separated = false;
          break;
        }
      }
      if (separated) return index;
    }
    return -1;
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
        heightSeed: wave.heightSeed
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
      const height = Math.min(
        GRID_MAX_HEIGHT,
        getUniformGridBaseHeight(elapsed)
          + this.drumheadWeights[index] * features.bassEnergy * 3.2 * this.settings.terrainHeight
          + glow * VISUAL_RESPONSE.localStretch * this.settings.terrainHeight
      );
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
      this.settings.sparksEnabled,
      this.treblePulseDecision
    );
    if (!decision.trigger) {
      return;
    }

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
    }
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
    this.treblePeakCursor = 0;
    this.trebleHalos.count = 0;
    this.trebleHalos.visible = false;
  }

  private retireTreblePeak(slot: number): void {
    this.treblePeakCenters[slot] = -1;
    this.treblePeakStartTimes[slot] = -1;
    this.treblePeakEnergies[slot] = 0;
  }

  private sampleSparseGpuHeight(
    frameIndex: number,
    features: AudioFeatures,
    elapsed: number,
    impactLift = 0
  ): number {
    const frame = this.frames[frameIndex];
    if (!frame || frame.surfaceMask === 0) return GPU_TERRAIN_APPEARANCE.idleHeight;
    return sampleGpuColumnHeight({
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
      impactLift
    });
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
    impactColors: {
      value: Array.from(
        { length: GPU_TERRAIN_IMPACT_WAVES },
        () => new THREE.Color(0x24105e)
      )
    },
    impactData: { value: impactTexture },
    impactWaveCount: { value: 0 }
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
  uniform vec3 impactColors[${GPU_TERRAIN_IMPACT_WAVES}];
  uniform sampler2D impactData;
  uniform float impactWaveCount;

  float gpuTerrainHash(vec2 coordinate, float seed) {
    return fract(sin(dot(coordinate, vec2(127.1, 311.7)) + seed * 0.013) * 43758.5453);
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
    out vec3 impactTintValue
  ) {
    float safeSensitivity = clamp(terrainSensitivity, 0.2, 3.0);
    float radialDistance = length(gridUv - vec2(0.5));
    float responseEdge = mix(0.24, 0.72, clamp((terrainResponseRadius - 0.3) / 1.2, 0.0, 1.0));
    float localResponse = 1.0 - smoothstep(responseEdge * 0.68, responseEdge, radialDistance);
    float bandEnergy = clamp(mix(audioMid, audioTreble, motionSeed.z) * safeSensitivity, 0.0, 1.5);
    float pulseWave = 0.5 + 0.5 * sin(
      terrainTime * terrainMotionSpeed * (1.35 + motionSeed.z * 1.15)
      + motionSeed.y
      + gridUv.x * 17.0
      - gridUv.y * 11.0
    );
    pulseGlow = surfaceMask * localResponse * clamp(
      motionSeed.x * bandEnergy * (0.32 + pulseWave * 1.18),
      0.0,
      1.0
    );
    float breathing = ${GRID_BASE_HEIGHT.toFixed(3)} * (1.0 + sin(terrainTime * 0.55) * 0.025);
    float drumLift = drumheadWeight * clamp(audioBass * safeSensitivity, 0.0, 1.0)
      * (2.75 + audioBeat * 1.15) * terrainHeightScale;
    float localLift = pulseGlow * ${VISUAL_RESPONSE.localStretch.toFixed(3)} * terrainHeightScale;
    float impactLift = 0.0;
    impactGlowValue = 0.0;
    impactTintValue = vec3(0.0);

    for (int waveIndex = 0; waveIndex < ${GPU_TERRAIN_IMPACT_WAVES}; waveIndex += 1) {
      if (float(waveIndex) >= impactWaveCount) break;
      vec4 placement = readImpactTexel(waveIndex, 0);
      vec4 shape = readImpactTexel(waveIndex, 1);
      if (shape.w < 0.5) continue;
      vec2 delta = gridUv - placement.xy;
      float axisX = mix(0.78, 1.42, gpuTerrainHash(vec2(shape.z, 0.17), 11.0));
      float axisY = mix(0.78, 1.42, gpuTerrainHash(vec2(shape.z, 0.63), 29.0));
      float rotation = gpuTerrainHash(vec2(shape.z, 0.91), 47.0) * 6.2831853;
      vec2 rotationVector = vec2(cos(rotation), sin(rotation));
      vec2 rotated = vec2(
        delta.x * rotationVector.x + delta.y * rotationVector.y,
        -delta.x * rotationVector.y + delta.y * rotationVector.x
      );
      float distanceToCenter = length(rotated / vec2(axisX, axisY));
      float radius = placement.z * shape.x;
      float band = max(0.006, 0.018 * shape.y);
      float crest = (1.0 - smoothstep(band, band * 2.1, abs(distanceToCenter - radius)))
        * placement.w;
      float variation = mix(0.62, 1.28, gpuTerrainHash(gridUv * 521.0, shape.z));
      impactLift = max(impactLift, crest * variation);
      if (crest > impactGlowValue) {
        impactGlowValue = crest;
        impactTintValue = impactColors[waveIndex];
      }
      float coreRadius = max(0.02, shape.x * 0.5);
      float core = 1.0 - smoothstep(0.0, coreRadius, distanceToCenter);
      float resonance = core * mix(audioMid, audioTreble, 0.45) * placement.w
        * (0.72 + 0.28 * sin(terrainTime * terrainMotionSpeed * 4.0 + shape.z));
      impactLift = max(impactLift, resonance * 1.35);
      pulseGlow = max(pulseGlow, resonance * 0.9);
    }

    columnHeight = surfaceMask * min(
      ${GRID_MAX_HEIGHT.toFixed(3)},
      breathing + drumLift + localLift + impactLift * 2.0 * terrainHeightScale
    );
  }
`;

const GPU_TERRAIN_VERTEX_SAMPLE = `
  float gpuColumnHeight = 0.0;
  float gpuPulseGlow = 0.0;
  float gpuImpactGlow = 0.0;
  vec3 gpuImpactTint = vec3(0.0);
  sampleGpuTerrain(gpuColumnHeight, gpuPulseGlow, gpuImpactGlow, gpuImpactTint);
  transformed.y *= gpuColumnHeight;
`;

function createGradientTerrainMaterial(
  theme: GridTheme,
  gpuUniforms: GpuTerrainUniforms
): THREE.MeshStandardMaterial {
  const palette = GRID_THEMES[theme];
  const uniforms: GradientTerrainUniforms = {
    ...gpuUniforms,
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
        `#include <common>
         ${GPU_TERRAIN_VERTEX_DECLARATIONS}
         attribute vec3 pulseColorStart;
         attribute vec3 pulseColorEnd;
         varying float vColumnY;
         varying vec2 vGridPosition;
         varying float vImpactGlow;
         varying vec3 vImpactTint;
         varying float vPulseGlow;
         varying vec3 vPulseColorStart;
         varying vec3 vPulseColorEnd;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         ${GPU_TERRAIN_VERTEX_SAMPLE}
         vColumnY = position.y;
         vGridPosition = gridUv * 2.0 - 1.0;
         vImpactGlow = gpuImpactGlow;
         vImpactTint = gpuImpactTint;
         vPulseGlow = gpuPulseGlow;
         vPulseColorStart = pulseColorStart;
         vPulseColorEnd = pulseColorEnd;`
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
  material.customProgramCacheKey = () => 'music-show-gpu-terrain-v1';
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
      varying float vColumnY;
      varying float vPulseGlow;
      varying vec3 vPulseColorStart;
      varying vec3 vPulseColorEnd;
      varying float vImpactGlow;
      varying vec3 vImpactTint;
      varying vec3 vInstanceColor;
      void main() {
        vec3 transformed = vec3(position.x * 0.68, position.y, position.z * 0.68);
        ${GPU_TERRAIN_VERTEX_SAMPLE}
        vColumnY = position.y;
        vPulseGlow = gpuPulseGlow;
        vPulseColorStart = pulseColorStart;
        vPulseColorEnd = pulseColorEnd;
        vImpactGlow = gpuImpactGlow;
        vImpactTint = gpuImpactTint;
        #ifdef USE_INSTANCING_COLOR
          vInstanceColor = instanceColor;
        #else
          vInstanceColor = vec3(0.18, 0.32, 0.72);
        #endif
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
