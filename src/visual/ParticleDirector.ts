import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { AppSettings, AudioFeatures, GridDensity, ReactorTheme, SongInsight } from '../types';
import {
  advanceBassImpact,
  createBassImpactState,
  sampleBassImpactEnvelope,
  selectBassImpactIndex,
  selectBassImpactPalette,
  type BassImpactDecision,
  type BassImpactEnvelope
} from './bassImpact';
import { dampTerrainValue, type TerrainSample } from './reactorTerrain';
import { mixThemeGradient, REACTOR_THEMES, resolveReactorTheme } from './reactorThemes';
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
  mapHorizonCoordinatesToNormal,
  mapSphericalTerrainSample,
  sampleProceduralEarth,
  type SphereFrame,
  type SphericalTerrainInput
} from './sphericalTerrain';

type ParticleDirectorOptions = {
  mount: HTMLElement;
  settings: AppSettings;
};

const GRID_SIZES: Record<GridDensity, number> = {
  low: 68,
  medium: 102,
  high: 136
};

const MAX_SPARKS = 360;
const MAX_TREBLE_PEAKS = 16;
const MAX_BASS_IMPACTS = 6;
const PLANET_RADIUS = 430;
const PLANET_CENTER_Y = 2 - PLANET_RADIUS;
const HORIZON_GEOMETRY = getHorizonPatchGeometry(PLANET_RADIUS);
const SURFACE_OFFSET = 0.035;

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
  return { ...HORIZON_GEOMETRY, centerY: PLANET_CENTER_Y };
}

export function getTrebleHaloCapacity(): number {
  return MAX_TREBLE_PEAKS;
}

export function getBassImpactCapacity(): number {
  return MAX_BASS_IMPACTS;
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
  rotation: boolean,
  features: AudioFeatures,
  elapsed: number
): HorizonCameraRig {
  const safeElapsed = Number.isFinite(elapsed) ? elapsed : 0;
  const beat = clampFinite(features.beatPulse, 0, 1);
  const bass = clampFinite(features.bassEnergy, 0, 1);
  const volume = clampFinite(features.volume, 0, 1);
  return {
    azimuth: rotation ? Math.sin(safeElapsed * 0.08) * 0.12 : 0,
    radius: 76 - beat * 4.8,
    height: 23 + bass * 3.4,
    lookAtY: 1 + volume * 1.4
  };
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
  private readonly planetGroup = new THREE.Group();
  private readonly planetCore: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly atmosphere: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private terrain!: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  private frames: SphereFrame[] = [];
  private heights = new Float32Array();
  private sparkleWeights = new Float32Array();
  private landWeights = new Float32Array();
  private coastWeights = new Float32Array();
  private oceanDepthWeights = new Float32Array();
  private cellWidthsX = new Float32Array();
  private cellWidthsZ = new Float32Array();
  private orientations = new Float32Array();
  private gridSize = 0;
  private effectiveDensity: GridDensity;
  private settings: AppSettings;
  private currentTheme: ReactorTheme;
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
  private readonly trebleHalos: THREE.InstancedMesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly sparkPositions = new Float32Array(MAX_SPARKS * 3);
  private readonly sparkVelocities = new Float32Array(MAX_SPARKS * 3);
  private readonly sparkLife = new Float32Array(MAX_SPARKS);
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
  private readonly bassImpactState = createBassImpactState();
  private readonly bassImpactDecision: BassImpactDecision = {
    state: this.bassImpactState,
    trigger: false
  };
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
  private readonly bassImpactRingColors = new Uint32Array(MAX_BASS_IMPACTS);
  private readonly bassImpactBeamGeometry: THREE.CylinderGeometry;
  private readonly bassImpactBeams: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>[];
  private readonly bassImpactRingGeometry: THREE.TorusGeometry;
  private readonly bassImpactRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[];
  private readonly bassImpactLights: THREE.PointLight[];
  private bassImpactWeights = new Float32Array();
  private bassImpactSurface = new Float32Array();
  private bassImpactSurfaceColors = new Uint32Array();
  private readonly bassBeamAxis = new THREE.Vector3(0, 1, 0);
  private readonly bassRingAxis = new THREE.Vector3(0, 0, 1);
  private readonly bassImpactNormal = new THREE.Vector3();
  private readonly bassRingDummy = new THREE.Object3D();
  private readonly bassImpactColor = new THREE.Color();
  private sparkCursor = 0;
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
    this.currentTheme = resolveReactorTheme(settings.reactorTheme, settings.defaultTheme);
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
    this.scene.fog = new THREE.FogExp2(0x08041a, 0.011);
    this.scene.add(this.ambientLight, this.coreLight, this.rimLight);
    this.coreLight.position.set(0, 14, 20);
    this.rimLight.position.set(-34, 38, 28);

    this.planetCore = new THREE.Mesh(
      createCurvedPatchGeometry(
        PLANET_RADIUS - 0.42,
        HORIZON_GEOMETRY.surfaceWidth,
        HORIZON_GEOMETRY.surfaceDepth,
        64,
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
      createCurvedPatchGeometry(
        PLANET_RADIUS + 1.25,
        HORIZON_GEOMETRY.surfaceWidth,
        HORIZON_GEOMETRY.surfaceDepth,
        64,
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
    this.trebleHalos = this.createTrebleHalos();
    this.bassImpactBeamGeometry = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
    this.bassImpactBeams = this.createBassImpactBeams();
    this.bassImpactRingGeometry = new THREE.TorusGeometry(1, 0.045, 8, 64);
    this.bassImpactRings = this.createBassImpactRings();
    this.bassImpactLights = this.createBassImpactLights();
    this.planetGroup.add(
      this.sparks,
      this.trebleHalos,
      ...this.bassImpactBeams,
      ...this.bassImpactRings,
      ...this.bassImpactLights
    );
    this.rebuildTerrain(this.effectiveDensity);
    this.applyTheme(this.currentTheme);

    this.mount.appendChild(this.renderer.domElement);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.mount);
    this.resize();
  }

  updateSettings(settings: AppSettings): void {
    const densityChanged = settings.gridDensity !== this.settings.gridDensity;
    const sparksDisabled = this.settings.sparksEnabled && !settings.sparksEnabled;
    const ripplesDisabled = this.settings.ripplesEnabled && !settings.ripplesEnabled;
    this.settings = settings;
    if (sparksDisabled) {
      this.clearSparks();
      this.clearTreblePeaks();
    }
    if (ripplesDisabled) {
      this.clearBassImpacts();
    }
    if (densityChanged) {
      this.effectiveDensity = settings.gridDensity;
      this.pixelRatio = Math.min(this.pixelRatio, this.targetPixelRatio());
      this.rebuildTerrain(this.effectiveDensity);
      this.resize();
    }
  }

  update(features: AudioFeatures, elapsedTime: number, insight: SongInsight): void {
    const frameStart = performance.now();
    const delta = Math.min(0.05, Math.max(1 / 240, elapsedTime - this.lastElapsed || 1 / 60));
    this.lastElapsed = elapsedTime;
    const requestedTheme = resolveReactorTheme(this.settings.reactorTheme, insight.theme);
    if (requestedTheme !== this.currentTheme) {
      this.currentTheme = requestedTheme;
      this.applyTheme(requestedTheme);
    }

    const sensitivity = this.settings.sensitivity * this.settings.visualIntensity;
    this.sampleInput.elapsed = elapsedTime;
    this.sampleInput.bass = features.bassEnergy;
    this.sampleInput.mid = features.midEnergy;
    this.sampleInput.treble = features.trebleEnergy;
    this.sampleInput.spectrum = features.frequencyBins;
    this.sampleInput.sensitivity = sensitivity;
    this.sampleInput.responseRadius = this.settings.responseRadius;
    this.sampleInput.motionSpeed = this.settings.motionSpeed;
    this.sampleInput.ripplesEnabled = this.settings.ripplesEnabled;
    this.updateTreblePeaks(features, elapsedTime);
    const bassImpactFlash = this.updateBassImpacts(features, elapsedTime);
    for (let index = 0; index < this.frames.length; index += 1) {
      const frame = this.frames[index];
      this.sampleInput.u = frame.u;
      this.sampleInput.v = frame.v;
      this.sampleInput.normal = frame.normal;
      this.sampleInput.precomputedHotspotDistance = frame.hotspotDistance;
      mapSphericalTerrainSample(this.sampleInput, this.sample);
      const land = this.landWeights[index];
      const coast = this.coastWeights[index];
      const oceanDepth = this.oceanDepthWeights[index];
      const mapBase = 0.1 + land * 1.15 + coast * 0.52 - oceanDepth * 0.04;
      const audioWeight = 0.24 + land * 0.82 + coast * 0.28;
      const targetHeight = mapBase
        + this.sample.height * 6.4 * this.settings.terrainHeight * audioWeight
        + this.treblePeakLift[index];
      const height = dampTerrainValue(this.heights[index] ?? 0.24, targetHeight, delta);
      this.heights[index] = height;
      this.sparkleWeights[index] = clampFinite(
        this.sample.sparkle * (0.12 + land * 0.46 + coast * 1.05),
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
        0.08
          + land * 0.46
          + coast * 0.56
          - oceanDepth * 0.02
          + heightGlow * 0.29
          + this.sparkleWeights[index] * 0.32,
        0,
        1
      );
      this.color.setHex(mixThemeGradient(this.currentTheme, colorAmount));
      const impactAmount = this.bassImpactSurface[index];
      if (impactAmount > 0) {
        this.bassImpactColor.setHex(this.bassImpactSurfaceColors[index]);
        this.color.lerp(this.bassImpactColor, Math.min(0.92, impactAmount));
        this.color.multiplyScalar(1 + impactAmount * 0.42);
      }
      this.terrain.setColorAt(index, this.color);
    }

    this.terrain.instanceMatrix.needsUpdate = true;
    if (this.terrain.instanceColor) {
      this.terrain.instanceColor.needsUpdate = true;
    }
    this.updateTrebleHalos(elapsedTime);
    this.updateSparks(features, delta, elapsedTime);

    const rig = getHorizonCameraRig(this.settings.cameraRotation, features, elapsedTime);
    this.camera.position.set(
      Math.sin(rig.azimuth) * rig.radius,
      rig.height,
      Math.cos(rig.azimuth) * rig.radius
    );
    this.camera.lookAt(0, rig.lookAtY, 0);
    this.coreLight.intensity = 9 + features.bassEnergy * 24 + features.beatPulse * 11;
    this.coreLight.position.y = 18 + features.bassEnergy * 13;
    this.atmosphere.material.uniforms.intensity.value = 0.42 + features.trebleEnergy * 0.18;
    this.bloomPass.strength = Math.min(
      1.7,
      REACTOR_THEMES[this.currentTheme].bloom + features.trebleEnergy * 0.3 + bassImpactFlash * 0.48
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
    this.terrain.geometry.dispose();
    this.terrain.material.dispose();
    this.planetCore.geometry.dispose();
    this.planetCore.material.dispose();
    this.atmosphere.geometry.dispose();
    this.atmosphere.material.dispose();
    this.sparks.geometry.dispose();
    this.sparks.material.dispose();
    this.trebleHalos.geometry.dispose();
    this.trebleHalos.material.dispose();
    this.bassImpactBeamGeometry.dispose();
    for (const beam of this.bassImpactBeams) {
      beam.material.dispose();
    }
    this.bassImpactRingGeometry.dispose();
    for (const ring of this.bassImpactRings) {
      ring.material.dispose();
    }
    this.bloomPass.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private rebuildTerrain(density: GridDensity): void {
    if (this.terrain) {
      this.planetGroup.remove(this.terrain);
      this.terrain.dispose();
      this.terrain.geometry.dispose();
      this.terrain.material.dispose();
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
    this.bassImpactSurface = new Float32Array(count);
    this.bassImpactSurfaceColors = new Uint32Array(count);
    this.landWeights = new Float32Array(count);
    this.coastWeights = new Float32Array(count);
    this.oceanDepthWeights = new Float32Array(count);
    this.cellWidthsX = new Float32Array(count);
    this.cellWidthsZ = new Float32Array(count);
    this.orientations = new Float32Array(count * 4);
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.translate(0, 0.5, 0);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: REACTOR_THEMES[this.currentTheme].base,
      emissiveIntensity: 0.72,
      metalness: 0.58,
      roughness: 0.28
    });
    this.terrain = new THREE.InstancedMesh(geometry, material, count);
    this.terrain.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.terrain.frustumCulled = false;
    for (let index = 0; index < count; index += 1) {
      const frame = this.frames[index];
      const dimensions = getHorizonPatchCellDimensions(frame, this.gridSize, PLANET_RADIUS);
      const biome = sampleProceduralEarth(
        mapHorizonCoordinatesToNormal(frame.u, frame.v)
      );
      this.landWeights[index] = biome.land;
      this.coastWeights[index] = biome.coast;
      this.oceanDepthWeights[index] = biome.oceanDepth;
      this.bassImpactWeights[index] = clampFinite(
        (biome.land * 0.78 + biome.coast * 0.58 + (1 - biome.oceanDepth) * 0.08)
          * (0.45 + frame.v * 0.55),
        0,
        1
      );
      this.cellWidthsX[index] = dimensions.x;
      this.cellWidthsZ[index] = dimensions.z;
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
        this.currentTheme,
        0.08 + biome.land * 0.46 + biome.coast * 0.56
      ));
      this.terrain.setColorAt(index, this.color);
    }
    this.planetGroup.add(this.terrain);
    this.clearTreblePeaks();
    this.clearBassImpacts();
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

  private createBassImpactRings(): THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] {
    return Array.from({ length: MAX_BASS_IMPACTS * 2 }, () => {
      const material = new THREE.MeshBasicMaterial({
        blending: THREE.AdditiveBlending,
        color: 0xffffff,
        depthTest: false,
        depthWrite: false,
        opacity: 0,
        side: THREE.DoubleSide,
        toneMapped: false,
        transparent: true
      });
      const ring = new THREE.Mesh(this.bassImpactRingGeometry, material);
      ring.frustumCulled = false;
      ring.renderOrder = 3;
      ring.visible = false;
      return ring;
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
    this.bassImpactSurface.fill(0);
    let maxFlash = 0;
    for (const ring of this.bassImpactRings) {
      ring.visible = false;
      ring.material.opacity = 0;
    }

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
      sampleBassImpactEnvelope(elapsed - startTime, this.bassImpactEnvelope);
      if (!this.bassImpactEnvelope.alive) {
        this.retireBassImpact(slot);
        continue;
      }
      const center = this.bassImpactCenters[slot];
      const frame = this.frames[center];
      if (!frame) {
        this.retireBassImpact(slot);
        continue;
      }

      const height = this.heights[center] ?? 0.2;
      const surfaceDistance = SURFACE_OFFSET + height + 0.1;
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
      light.intensity = this.bassImpactEnvelope.flash * 34
        + this.bassImpactEnvelope.ringOpacity * 4.5;
      light.visible = light.intensity > 0.02;
      maxFlash = Math.max(maxFlash, this.bassImpactEnvelope.flash);

      if (this.bassImpactEnvelope.ringOpacity > 0) {
        const ringProgress = this.bassImpactEnvelope.ringProgress;
        const firstRing = this.bassImpactRings[slot * 2];
        const secondRing = this.bassImpactRings[slot * 2 + 1];
        this.bassRingDummy.position.set(
          frame.position[0] + frame.normal[0] * (surfaceDistance + 2.4),
          frame.position[1] + frame.normal[1] * (surfaceDistance + 2.4),
          frame.position[2] + frame.normal[2] * (surfaceDistance + 2.4)
        );
        this.bassRingDummy.quaternion.setFromUnitVectors(this.bassRingAxis, this.bassImpactNormal);
        this.bassRingDummy.scale.setScalar(1.4 + ringProgress * 16);
        firstRing.position.copy(this.bassRingDummy.position);
        firstRing.quaternion.copy(this.bassRingDummy.quaternion);
        firstRing.scale.copy(this.bassRingDummy.scale);
        firstRing.material.color.setHex(this.bassImpactStartColors[slot]);
        firstRing.material.opacity = this.bassImpactEnvelope.ringOpacity;
        firstRing.visible = true;

        this.bassRingDummy.scale.setScalar(2.1 + ringProgress * 23);
        secondRing.position.copy(this.bassRingDummy.position);
        secondRing.quaternion.copy(this.bassRingDummy.quaternion);
        secondRing.scale.copy(this.bassRingDummy.scale);
        secondRing.material.color.setHex(this.bassImpactEndColors[slot]);
        secondRing.material.opacity = this.bassImpactEnvelope.ringOpacity * 0.82;
        secondRing.visible = true;
      }
      this.writeBassSurfaceWave(slot);
    }

    const decision = advanceBassImpact(
      this.bassImpactState,
      features.bassEnergy,
      elapsed,
      this.settings.ripplesEnabled,
      this.bassImpactDecision
    );
    if (decision.trigger) {
      const center = selectBassImpactIndex(
        this.bassImpactWeights,
        this.gridSize,
        decision.state.pulseIndex * 37,
        this.bassImpactCenters,
        Math.max(5, this.gridSize * 0.16)
      );
      if (center >= 0) {
        const slot = this.bassImpactCursor;
        this.bassImpactCursor = (this.bassImpactCursor + 1) % MAX_BASS_IMPACTS;
        const palette = selectBassImpactPalette(this.currentTheme, decision.state.pulseIndex);
        this.bassImpactCenters[slot] = center;
        this.bassImpactStartTimes[slot] = elapsed;
        this.bassImpactStartColors[slot] = palette.start;
        this.bassImpactEndColors[slot] = palette.end;
        this.bassImpactRingColors[slot] = palette.ring;
        const beamMaterial = this.bassImpactBeams[slot].material;
        beamMaterial.uniforms.startColor.value.setHex(palette.start);
        beamMaterial.uniforms.endColor.value.setHex(palette.end);
        this.bassImpactLights[slot].color.setHex(palette.ring);
      }
    }
    return maxFlash;
  }

  private writeBassSurfaceWave(slot: number): void {
    if (this.bassImpactEnvelope.surfaceWave <= 0 || this.gridSize <= 0) {
      return;
    }
    const center = this.bassImpactCenters[slot];
    if (center < 0) {
      return;
    }
    const centerRow = Math.floor(center / this.gridSize);
    const centerColumn = center % this.gridSize;
    const radius = this.bassImpactEnvelope.ringProgress * this.gridSize * 0.3;
    const band = Math.max(1.6, this.gridSize * 0.018);
    const extent = Math.ceil(radius + band);
    const rowStart = Math.max(0, centerRow - extent);
    const rowEnd = Math.min(this.gridSize - 1, centerRow + extent);
    const columnStart = Math.max(0, centerColumn - extent);
    const columnEnd = Math.min(this.gridSize - 1, centerColumn + extent);
    const waveColor = mixHexColors(
      this.bassImpactStartColors[slot],
      this.bassImpactEndColors[slot],
      this.bassImpactEnvelope.ringProgress
    );

    for (let row = rowStart; row <= rowEnd; row += 1) {
      for (let column = columnStart; column <= columnEnd; column += 1) {
        const distance = Math.hypot(row - centerRow, column - centerColumn);
        const bandDistance = Math.abs(distance - radius);
        if (bandDistance > band) {
          continue;
        }
        const influence = (1 - bandDistance / band) * this.bassImpactEnvelope.surfaceWave;
        const index = row * this.gridSize + column;
        if (influence > this.bassImpactSurface[index]) {
          this.bassImpactSurface[index] = influence;
          this.bassImpactSurfaceColors[index] = waveColor;
        }
      }
    }
  }

  private clearBassImpacts(): void {
    this.bassImpactState.armed = true;
    this.bassImpactState.lastTriggerAt = -0.45;
    this.bassImpactState.pulseIndex = 0;
    this.bassImpactCenters.fill(-1);
    this.bassImpactStartTimes.fill(-1);
    this.bassImpactStartColors.fill(0);
    this.bassImpactEndColors.fill(0);
    this.bassImpactRingColors.fill(0);
    this.bassImpactSurface.fill(0);
    this.bassImpactSurfaceColors.fill(0);
    this.bassImpactCursor = 0;
    for (let slot = 0; slot < MAX_BASS_IMPACTS; slot += 1) {
      this.bassImpactBeams[slot].visible = false;
      this.bassImpactLights[slot].visible = false;
      this.bassImpactLights[slot].intensity = 0;
    }
    for (const ring of this.bassImpactRings) {
      ring.visible = false;
      ring.material.opacity = 0;
    }
  }

  private retireBassImpact(slot: number): void {
    this.bassImpactCenters[slot] = -1;
    this.bassImpactStartTimes[slot] = -1;
    this.bassImpactBeams[slot].visible = false;
    this.bassImpactLights[slot].visible = false;
    this.bassImpactLights[slot].intensity = 0;
    this.bassImpactRings[slot * 2].visible = false;
    this.bassImpactRings[slot * 2 + 1].visible = false;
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
        this.sparkleWeights[index] * 0.55
          + this.coastWeights[index] * 0.3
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
    const haloHex = REACTOR_THEMES[this.currentTheme].aurora;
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

  private applyTheme(theme: ReactorTheme): void {
    const palette = REACTOR_THEMES[theme];
    this.scene.background = new THREE.Color(palette.background);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.setHex(palette.fog);
    this.ambientLight.color.setHex(palette.light);
    this.ambientLight.groundColor.setHex(palette.background);
    this.coreLight.color.setHex(palette.light);
    this.rimLight.color.setHex(palette.core);
    this.planetCore.material.color.setHex(palette.gradient[0]);
    this.planetCore.material.emissive.setHex(palette.fog);
    this.atmosphere.material.uniforms.glowColor.value.setHex(palette.atmosphere);
    this.sparks.material.color.setHex(palette.aurora);
    this.terrain.material.emissive.setHex(palette.base);
    this.bloomPass.strength = palette.bloom;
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

function createCurvedPatchGeometry(
  radius: number,
  width: number,
  depth: number,
  widthSegments: number,
  depthSegments: number
): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(width, depth, widthSegments, depthSegments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    positions.setY(index, Math.sqrt(Math.max(0, radius * radius - x * x - z * z)));
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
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
      uniform float opacity;
      varying vec2 vUv;
      void main() {
        float edge = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.78, 1.0, vUv.y));
        float core = pow(max(0.0, sin(vUv.x * 3.14159265)), 14.0);
        vec3 gradient = mix(endColor, startColor, vUv.y);
        vec3 color = mix(gradient, vec3(1.0), core * 0.82);
        gl_FragColor = vec4(color, opacity * edge * (0.52 + core * 0.48));
      }
    `
  });
}

function mixHexColors(start: number, end: number, amount: number): number {
  const t = clampFinite(amount, 0, 1);
  const mixChannel = (shift: number) => Math.round(
    ((start >> shift) & 0xff) + (((end >> shift) & 0xff) - ((start >> shift) & 0xff)) * t
  );
  return (mixChannel(16) << 16) | (mixChannel(8) << 8) | mixChannel(0);
}

function seeded(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
