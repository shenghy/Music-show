import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { AppSettings, AudioFeatures, GridDensity, ReactorTheme, SongInsight } from '../types';
import { dampTerrainValue } from './reactorTerrain';
import { mixThemeGradient, REACTOR_THEMES, resolveReactorTheme } from './reactorThemes';
import {
  createSphereFrames,
  mapSphericalTerrainSample,
  type SphereFrame
} from './sphericalTerrain';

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
const PLANET_RADIUS = 30;
const SURFACE_OFFSET = 0.035;
const UP = new THREE.Vector3(0, 1, 0);

export type HorizonCameraRig = {
  azimuth: number;
  radius: number;
  height: number;
  lookAtY: number;
};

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
    azimuth: rotation ? safeElapsed * 0.032 : 0,
    radius: 51 - beat * 4.8,
    height: 34 + bass * 4.5,
    lookAtY: 15 + volume * 2.4
  };
}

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
  private readonly planetCore: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  private readonly atmosphere: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly aurora: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private terrain!: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  private frames: SphereFrame[] = [];
  private heights = new Float32Array();
  private sparkleWeights = new Float32Array();
  private gridSize = 0;
  private settings: AppSettings;
  private currentTheme: ReactorTheme;
  private readonly dummy = new THREE.Object3D();
  private readonly normal = new THREE.Vector3();
  private readonly tangent = new THREE.Vector3();
  private readonly bitangent = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private readonly orientation = new THREE.Quaternion();
  private readonly color = new THREE.Color();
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
  private disposed = false;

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

    this.camera.position.set(0, 34, 51);
    this.camera.lookAt(0, 15, 0);
    this.scene.fog = new THREE.FogExp2(0x08041a, 0.011);
    this.scene.add(this.ambientLight, this.coreLight, this.rimLight);
    this.coreLight.position.set(0, 24, 8);
    this.rimLight.position.set(-34, 38, 28);

    this.planetCore = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_RADIUS - 0.42, 64, 32),
      new THREE.MeshStandardMaterial({
        color: 0x05030a,
        emissive: 0x090414,
        emissiveIntensity: 0.3,
        metalness: 0.64,
        roughness: 0.5
      })
    );
    this.atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_RADIUS + 1.25, 64, 32),
      createAtmosphereMaterial()
    );
    this.aurora = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_RADIUS + 0.68, 48, 24),
      new THREE.MeshBasicMaterial({
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.045,
        transparent: true,
        wireframe: true
      })
    );
    this.scene.add(this.planetCore, this.atmosphere, this.aurora);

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
    const cellWidth = Math.PI * 2 * PLANET_RADIUS / this.gridSize * 0.7;
    for (let index = 0; index < this.frames.length; index += 1) {
      const frame = this.frames[index];
      const sample = mapSphericalTerrainSample({
        u: frame.u,
        v: frame.v,
        normal: frame.normal,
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
      const targetHeight = 0.24 + sample.height * 7.8 * this.settings.terrainHeight;
      const height = dampTerrainValue(this.heights[index] ?? 0.24, targetHeight, delta);
      this.heights[index] = height;
      this.sparkleWeights[index] = sample.sparkle;

      this.normal.fromArray(frame.normal);
      this.orientation.setFromUnitVectors(UP, this.normal);
      this.dummy.position.fromArray(frame.position).addScaledVector(this.normal, SURFACE_OFFSET);
      this.dummy.quaternion.copy(this.orientation);
      this.dummy.scale.set(cellWidth, height, cellWidth);
      this.dummy.updateMatrix();
      this.terrain.setMatrixAt(index, this.dummy.matrix);

      const latitudeGlow = 1 - Math.abs(frame.normal[1]);
      const heightGlow = Math.min(1, height / 9);
      const colorAmount = clampFinite(
        0.08 + latitudeGlow * 0.22 + heightGlow * 0.48 + sample.sparkle * 0.42,
        0,
        1
      );
      this.color.setHex(mixThemeGradient(this.currentTheme, colorAmount));
      this.terrain.setColorAt(index, this.color);
    }

    this.terrain.instanceMatrix.needsUpdate = true;
    if (this.terrain.instanceColor) {
      this.terrain.instanceColor.needsUpdate = true;
    }
    this.updateSparks(features, delta, elapsedTime);

    const rig = getHorizonCameraRig(this.settings.cameraRotation, features, elapsedTime);
    this.camera.position.set(
      Math.sin(rig.azimuth) * rig.radius,
      rig.height,
      Math.cos(rig.azimuth) * rig.radius
    );
    this.camera.lookAt(0, rig.lookAtY, 0);
    this.coreLight.intensity = 7 + features.bassEnergy * 22 + features.beatPulse * 10;
    this.coreLight.position.y = 18 + features.bassEnergy * 13;
    this.aurora.rotation.y = elapsedTime * 0.012 * this.settings.motionSpeed;
    this.aurora.material.opacity = 0.035 + features.trebleEnergy * 0.07;
    this.atmosphere.material.uniforms.intensity.value = 0.42 + features.trebleEnergy * 0.18;
    this.bloomPass.strength = REACTOR_THEMES[this.currentTheme].bloom + features.trebleEnergy * 0.35;
    this.composer.render();
    this.updateAdaptiveQuality(performance.now() - frameStart);
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.terrain.geometry.dispose();
    this.terrain.material.dispose();
    this.planetCore.geometry.dispose();
    this.planetCore.material.dispose();
    this.atmosphere.geometry.dispose();
    this.atmosphere.material.dispose();
    this.aurora.geometry.dispose();
    this.aurora.material.dispose();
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
    this.frames = createSphereFrames(this.gridSize, PLANET_RADIUS);
    const count = this.frames.length;
    this.heights = new Float32Array(count);
    this.heights.fill(0.24);
    this.sparkleWeights = new Float32Array(count);
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.translate(0, 0.5, 0);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: REACTOR_THEMES[this.currentTheme].base,
      emissiveIntensity: 0.52,
      metalness: 0.58,
      roughness: 0.28
    });
    this.terrain = new THREE.InstancedMesh(geometry, material, count);
    this.terrain.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.terrain.frustumCulled = false;
    const cellWidth = Math.PI * 2 * PLANET_RADIUS / this.gridSize * 0.7;
    for (let index = 0; index < count; index += 1) {
      const frame = this.frames[index];
      this.normal.fromArray(frame.normal);
      this.orientation.setFromUnitVectors(UP, this.normal);
      this.dummy.position.fromArray(frame.position).addScaledVector(this.normal, SURFACE_OFFSET);
      this.dummy.quaternion.copy(this.orientation);
      this.dummy.scale.set(cellWidth, this.heights[index], cellWidth);
      this.dummy.updateMatrix();
      this.terrain.setMatrixAt(index, this.dummy.matrix);
      this.color.setHex(mixThemeGradient(this.currentTheme, 0.08));
      this.terrain.setColorAt(index, this.color);
    }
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
      const sparkIndex = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      const frameIndex = this.selectSparkFrame(sparkIndex, elapsed);
      const frame = this.frames[frameIndex];
      const offset = sparkIndex * 3;
      const height = this.heights[frameIndex] ?? 0.24;
      const tangentSpeed = (seeded(sparkIndex, 31) - 0.5) * 9;
      const bitangentSpeed = (seeded(sparkIndex, 47) - 0.5) * 9;
      const outwardSpeed = 5 + seeded(sparkIndex, 43) * 12 + features.trebleEnergy * 8;
      this.normal.fromArray(frame.normal);
      this.tangent.fromArray(frame.tangent);
      this.bitangent.fromArray(frame.bitangent);
      this.position.fromArray(frame.position).addScaledVector(this.normal, height + 0.18);
      this.sparkPositions[offset] = this.position.x;
      this.sparkPositions[offset + 1] = this.position.y;
      this.sparkPositions[offset + 2] = this.position.z;
      this.tangent.multiplyScalar(tangentSpeed)
        .addScaledVector(this.bitangent, bitangentSpeed)
        .addScaledVector(this.normal, outwardSpeed);
      this.sparkVelocities[offset] = this.tangent.x;
      this.sparkVelocities[offset + 1] = this.tangent.y;
      this.sparkVelocities[offset + 2] = this.tangent.z;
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
    this.planetCore.material.color.setHex(palette.background);
    this.planetCore.material.emissive.setHex(palette.fog);
    this.atmosphere.material.uniforms.glowColor.value.setHex(palette.atmosphere);
    this.aurora.material.color.setHex(palette.aurora);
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

function seeded(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
