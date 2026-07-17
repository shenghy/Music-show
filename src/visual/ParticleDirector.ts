import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { AppSettings, AudioFeatures, GridDensity, ReactorTheme, SongInsight, VisualTheme } from '../types';
import { dampTerrainValue, mapTerrainSample } from './reactorTerrain';
import { REACTOR_THEMES, resolveReactorTheme } from './reactorThemes';

type ParticleDirectorOptions = {
  mount: HTMLElement;
  settings: AppSettings;
};

const GRID_SIZES: Record<GridDensity, number> = {
  low: 28,
  medium: 42,
  high: 56
};

const MAX_SPARKS = 360;
const TERRAIN_SPAN = 58;

export class ParticleDirector {
  private readonly mount: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(47, 1, 0.1, 260);
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly ambientLight = new THREE.HemisphereLight(0x8ab6ff, 0x09020c, 0.42);
  private readonly coreLight = new THREE.PointLight(0x9f45ff, 8, 105, 1.7);
  private readonly rimLight = new THREE.DirectionalLight(0x246dff, 1.2);
  private readonly floor: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private terrain!: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  private heights = new Float32Array();
  private gridSize = 0;
  private settings: AppSettings;
  private currentTheme: ReactorTheme;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly baseColor = new THREE.Color();
  private readonly coreColor = new THREE.Color();
  private readonly resizeObserver: ResizeObserver;
  private readonly sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly sparkPositions = new Float32Array(MAX_SPARKS * 3);
  private readonly sparkVelocities = new Float32Array(MAX_SPARKS * 3);
  private readonly sparkLife = new Float32Array(MAX_SPARKS);
  private sparkCursor = 0;
  private lastElapsed = 0;
  private frameAverageMs = 16.7;
  private frameCount = 0;
  private pixelRatio = 1;

  constructor({ mount, settings }: ParticleDirectorOptions) {
    this.mount = mount;
    this.settings = settings;
    this.currentTheme = resolveReactorTheme(settings.reactorTheme, settings.defaultTheme);
    this.renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = false;

    const renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.9, 0.55, 0.22);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(renderPass);
    this.composer.addPass(this.bloomPass);

    this.camera.position.set(0, 44, 70);
    this.camera.lookAt(0, 4, 0);
    this.scene.fog = new THREE.FogExp2(0x08041a, 0.011);
    this.scene.add(this.ambientLight, this.coreLight, this.rimLight);
    this.coreLight.position.set(0, 20, 0);
    this.rimLight.position.set(-34, 38, 28);

    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({
        color: 0x05030a,
        metalness: 0.82,
        roughness: 0.36
      })
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -0.08;
    this.scene.add(this.floor);

    this.sparks = this.createSparks();
    this.scene.add(this.sparks);
    this.rebuildTerrain(settings.gridDensity);
    this.applyTheme(this.currentTheme);

    this.mount.appendChild(this.renderer.domElement);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.mount);
    this.resize();
  }

  updateSettings(settings: AppSettings): void {
    const densityChanged = settings.gridDensity !== this.settings.gridDensity;
    this.settings = settings;
    if (densityChanged) {
      this.rebuildTerrain(settings.gridDensity);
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
    const spacing = TERRAIN_SPAN / this.gridSize;
    const half = (this.gridSize - 1) / 2;
    const colorMixBoost = 0.42 + features.trebleEnergy * 0.32;

    for (let row = 0; row < this.gridSize; row += 1) {
      for (let column = 0; column < this.gridSize; column += 1) {
        const index = row * this.gridSize + column;
        const normalizedX = (column - half) / Math.max(1, half);
        const normalizedZ = (row - half) / Math.max(1, half);
        const sample = mapTerrainSample({
          x: normalizedX,
          z: normalizedZ,
          elapsed: elapsedTime,
          bass: features.bassEnergy,
          mid: features.midEnergy,
          treble: features.trebleEnergy,
          spectrum: features.frequencyBins,
          sensitivity,
          responseRadius: this.settings.responseRadius,
          motionSpeed: this.settings.motionSpeed,
          ripplesEnabled: this.settings.ripplesEnabled
        });
        const targetHeight = 0.34 + sample.height * 16 * this.settings.terrainHeight;
        const height = dampTerrainValue(this.heights[index] ?? 0.34, targetHeight, delta);
        this.heights[index] = height;

        this.dummy.position.set((column - half) * spacing, 0, (row - half) * spacing);
        this.dummy.scale.set(spacing * 0.7, height, spacing * 0.7);
        this.dummy.updateMatrix();
        this.terrain.setMatrixAt(index, this.dummy.matrix);

        const colorMix = Math.min(1, height / 15 * colorMixBoost + sample.sparkle * 0.48);
        this.color.copy(this.baseColor).lerp(this.coreColor, colorMix);
        this.terrain.setColorAt(index, this.color);
      }
    }

    this.terrain.instanceMatrix.needsUpdate = true;
    if (this.terrain.instanceColor) {
      this.terrain.instanceColor.needsUpdate = true;
    }
    this.updateSparks(features, delta, elapsedTime);

    const orbit = this.settings.cameraRotation ? elapsedTime * 0.055 * this.settings.motionSpeed : 0;
    const orbitRadius = 70 - features.beatPulse * 3.5;
    this.camera.position.x = Math.sin(orbit) * orbitRadius;
    this.camera.position.z = Math.cos(orbit) * orbitRadius;
    this.camera.position.y = 43 + Math.sin(elapsedTime * 0.18) * 1.3 + features.bassEnergy * 2.2;
    this.camera.lookAt(0, 3.8 + features.volume * 3, 0);
    this.coreLight.intensity = 7 + features.bassEnergy * 22 + features.beatPulse * 10;
    this.coreLight.position.y = 13 + features.bassEnergy * 15;
    this.bloomPass.strength = REACTOR_THEMES[this.currentTheme].bloom + features.trebleEnergy * 0.35;
    this.composer.render();
    this.updateAdaptiveQuality(performance.now() - frameStart);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.terrain.geometry.dispose();
    this.terrain.material.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.sparks.geometry.dispose();
    this.sparks.material.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private rebuildTerrain(density: GridDensity): void {
    if (this.terrain) {
      this.scene.remove(this.terrain);
      this.terrain.geometry.dispose();
      this.terrain.material.dispose();
    }
    this.gridSize = GRID_SIZES[density];
    const count = this.gridSize * this.gridSize;
    this.heights = new Float32Array(count);
    this.heights.fill(0.34);
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.translate(0, 0.5, 0);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x190725,
      emissiveIntensity: 0.58,
      metalness: 0.58,
      roughness: 0.28
    });
    this.terrain = new THREE.InstancedMesh(geometry, material, count);
    this.terrain.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.terrain.frustumCulled = false;
    this.scene.add(this.terrain);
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
      const index = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      const offset = index * 3;
      const angle = seeded(index, Math.floor(elapsed * 8)) * Math.PI * 2;
      const radius = 4 + seeded(index, 17) * 24;
      this.sparkPositions[offset] = Math.cos(angle) * radius;
      this.sparkPositions[offset + 1] = 2 + features.trebleEnergy * 9 + seeded(index, 29) * 8;
      this.sparkPositions[offset + 2] = Math.sin(angle) * radius;
      this.sparkVelocities[offset] = Math.cos(angle) * (2 + seeded(index, 31) * 5);
      this.sparkVelocities[offset + 1] = 8 + seeded(index, 43) * 18 + features.trebleEnergy * 12;
      this.sparkVelocities[offset + 2] = Math.sin(angle) * (2 + seeded(index, 47) * 5);
      this.sparkLife[index] = 0.65 + seeded(index, 53) * 0.9;
    }

    for (let index = 0; index < MAX_SPARKS; index += 1) {
      if (this.sparkLife[index] <= 0) {
        continue;
      }
      const offset = index * 3;
      this.sparkLife[index] -= delta;
      this.sparkVelocities[offset + 1] -= delta * 7.5;
      this.sparkPositions[offset] += this.sparkVelocities[offset] * delta;
      this.sparkPositions[offset + 1] += this.sparkVelocities[offset + 1] * delta;
      this.sparkPositions[offset + 2] += this.sparkVelocities[offset + 2] * delta;
      if (this.sparkLife[index] <= 0) {
        this.sparkPositions[offset + 1] = -999;
      }
    }
    (this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  private applyTheme(theme: ReactorTheme): void {
    const palette = REACTOR_THEMES[theme];
    this.scene.background = new THREE.Color(palette.background);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.setHex(palette.fog);
    this.baseColor.setHex(palette.base);
    this.coreColor.setHex(palette.core);
    this.coreLight.color.setHex(palette.light);
    this.rimLight.color.setHex(palette.core);
    this.sparks.material.color.setHex(palette.spark);
    this.floor.material.color.setHex(palette.background);
    this.floor.material.emissive.setHex(palette.fog);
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
    } else if (this.frameAverageMs < 14 && this.pixelRatio < targetRatio) {
      this.pixelRatio = Math.min(targetRatio, this.pixelRatio + 0.08);
      this.resize();
    }
  }

  private targetPixelRatio(): number {
    const cap: Record<GridDensity, number> = { low: 1, medium: 1.35, high: 1.7 };
    return Math.min(window.devicePixelRatio || 1, cap[this.settings.gridDensity]);
  }

  private resize(): void {
    const width = this.mount.clientWidth || 1;
    const height = this.mount.clientHeight || 1;
    if (this.pixelRatio === 1) {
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

function seeded(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

export function getCameraRig(theme: VisualTheme, idle: boolean, features: AudioFeatures): {
  x: number;
  y: number;
  z: number;
  lookAtX: number;
  lookAtY: number;
  lookAtZ: number;
  orbit: number;
  float: number;
  bassLift: number;
  beatZoom: number;
  rotationX: number;
  rotationY: number;
} {
  const bassWeight = theme === 'sea' ? 1.25 : 1;
  return {
    x: 0,
    y: theme === 'sea' ? 44 : 40,
    z: theme === 'city' ? 76 : 70,
    lookAtX: 0,
    lookAtY: idle ? 2 : 4 + features.volume * 4,
    lookAtZ: 0,
    orbit: idle ? 1 : 4,
    float: idle ? 0.5 : 1.5,
    bassLift: 2.5 * bassWeight,
    beatZoom: 7 * bassWeight,
    rotationX: 0,
    rotationY: 0
  };
}
