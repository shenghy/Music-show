# Spherical Horizon Terrain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat reactor grid with a GPU-instanced spherical horizon whose terrain, continuous color gradient, atmosphere, and aurora sparks respond independently to bass, mids, and treble.

**Architecture:** Keep React, browser playback, Web Audio analysis, settings persistence, and the `ParticleDirector` lifecycle unchanged. Add pure spherical sampling and color-mapping modules, then make `ParticleDirector` consume precomputed sphere frames to orient one `InstancedMesh` and a fixed-capacity spark pool without per-frame React updates.

**Tech Stack:** TypeScript, React, Three.js `InstancedMesh`, Web Audio FFT, Vitest, Vite.

---

## File Structure

- Create `src/visual/sphericalTerrain.ts`: pure sphere-frame generation, spherical audio mapping, tangent emission direction, and stable density counts.
- Create `test/sphericalTerrain.test.ts`: radius, normal, tangent, density, bass ripple, mid direction, and idle breathing tests.
- Modify `src/visual/reactorThemes.ts`: four-stop authored palettes, atmosphere parameters, and pure gradient interpolation.
- Modify `test/reactorThemes.test.ts`: palette boundaries, distinct themes, and interpolation tests.
- Modify `src/visual/ParticleDirector.ts`: replace plane terrain/floor with sphere-oriented instances, planet core, atmosphere shell, horizon camera, and tangent aurora sparks.
- Modify `test/particleDirector.test.ts`: verify the exported horizon camera rig remains close to the planet and reacts to bass/beat input.
- Modify `src/components/VisualizerStage.tsx`: change the abstract scene heading from flat “声音地形” wording to “声音星球”.
- Modify `README.md`: describe the spherical horizon visual and unchanged browser workflow.

### Task 1: Pure Spherical Sampling

**Files:**
- Create: `src/visual/sphericalTerrain.ts`
- Create: `test/sphericalTerrain.test.ts`

- [ ] **Step 1: Write failing sphere-frame tests**

```ts
import { describe, expect, it } from 'vitest';
import { createSphereFrames } from '../src/visual/sphericalTerrain';

describe('spherical terrain frames', () => {
  it('places samples on the requested radius with orthonormal directions', () => {
    const frames = createSphereFrames(8, 24);
    expect(frames).toHaveLength(64);
    for (const frame of frames) {
      expect(Math.hypot(...frame.position)).toBeCloseTo(24, 5);
      expect(Math.hypot(...frame.normal)).toBeCloseTo(1, 5);
      expect(dot(frame.position, frame.normal)).toBeGreaterThan(23.99);
      expect(Math.abs(dot(frame.normal, frame.tangent))).toBeLessThan(1e-5);
    }
  });
});

function dot(a: readonly number[], b: readonly number[]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- test/sphericalTerrain.test.ts`

Expected: FAIL because `src/visual/sphericalTerrain.ts` does not exist.

- [ ] **Step 3: Implement stable staggered latitude-longitude frames**

```ts
export type Vec3Tuple = readonly [number, number, number];
export type SphereFrame = {
  position: Vec3Tuple;
  normal: Vec3Tuple;
  tangent: Vec3Tuple;
  bitangent: Vec3Tuple;
  u: number;
  v: number;
};

export function createSphereFrames(gridSize: number, radius: number): SphereFrame[] {
  const frames: SphereFrame[] = [];
  for (let row = 0; row < gridSize; row += 1) {
    const v = (row + 0.5) / gridSize;
    const latitude = (v - 0.5) * Math.PI;
    const ringRadius = Math.cos(latitude);
    for (let column = 0; column < gridSize; column += 1) {
      const u = (column + 0.5 + (row % 2) * 0.5) / gridSize;
      const longitude = u * Math.PI * 2;
      const normal: Vec3Tuple = [ringRadius * Math.cos(longitude), Math.sin(latitude), ringRadius * Math.sin(longitude)];
      const tangent: Vec3Tuple = [-Math.sin(longitude), 0, Math.cos(longitude)];
      const bitangent = cross(normal, tangent);
      frames.push({ position: scale(normal, radius), normal, tangent, bitangent, u, v });
    }
  }
  return frames;
}

function scale(value: Vec3Tuple, amount: number): Vec3Tuple {
  return [value[0] * amount, value[1] * amount, value[2] * amount];
}

function cross(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- test/sphericalTerrain.test.ts`

Expected: sphere-frame tests PASS.

- [ ] **Step 5: Commit the pure sampling unit**

```powershell
git add src/visual/sphericalTerrain.ts test/sphericalTerrain.test.ts
git commit -m "feat: add spherical terrain sampling"
```

### Task 2: Spherical FFT Mapping

**Files:**
- Modify: `src/visual/sphericalTerrain.ts`
- Modify: `test/sphericalTerrain.test.ts`

- [ ] **Step 1: Write failing bass, mid, treble, and idle tests**

```ts
it('concentrates bass near the hotspot and propagates a great-circle ripple', () => {
  const hotspot = mapSphericalTerrainSample(baseInput({ u: 0.5, v: 0.58, bass: 1 }));
  const farSide = mapSphericalTerrainSample(baseInput({ u: 0, v: 0.15, bass: 1 }));
  expect(hotspot.bassLift).toBeGreaterThan(farSide.bassLift);
  expect(hotspot.height).toBeGreaterThan(farSide.height);
});

it('keeps silence breathing and makes treble sparkle local', () => {
  const idle = mapSphericalTerrainSample(baseInput({ bass: 0, mid: 0, treble: 0 }));
  const bright = mapSphericalTerrainSample(baseInput({ treble: 1, spectrum: [0, 0, 1, 1] }));
  expect(idle.height).toBeGreaterThan(0);
  expect(idle.height).toBeLessThan(0.2);
  expect(bright.sparkle).toBeGreaterThan(0.3);
});

function baseInput(overrides: Partial<SphericalTerrainInput>): SphericalTerrainInput {
  const normal: Vec3Tuple = [0, 1, 0];
  return {
    u: 0.5,
    v: 0.5,
    normal,
    elapsed: 1,
    bass: 0,
    mid: 0,
    treble: 0,
    spectrum: [],
    sensitivity: 1,
    responseRadius: 0.85,
    motionSpeed: 1,
    ripplesEnabled: true,
    ...overrides
  };
}
```

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npm test -- test/sphericalTerrain.test.ts`

Expected: FAIL because `mapSphericalTerrainSample` is not exported.

- [ ] **Step 3: Implement great-circle bass, directional mids, and local treble**

```ts
export function mapSphericalTerrainSample(input: SphericalTerrainInput): TerrainSample {
  const hotspotDistance = greatCircleDistance(input.normal, input.hotspotNormal ?? DEFAULT_HOTSPOT);
  const bassEnvelope = Math.exp(-hotspotDistance * hotspotDistance * (2.1 + input.responseRadius * 2.2));
  const bassLift = input.bass * bassEnvelope * 1.18;
  const spectrumEnergy = sampleFrequencyRange(input.spectrum, 0.18 + input.u * 0.5 - 0.035, 0.18 + input.u * 0.5 + 0.035);
  const direction = 0.5 + 0.5 * Math.sin(input.u * Math.PI * 8 + input.v * Math.PI * 5 + input.elapsed * input.motionSpeed * 1.6);
  const midLift = input.mid * (0.14 + spectrumEnergy) * (0.35 + direction * 0.65);
  const ripple = input.ripplesEnabled ? input.bass * Math.max(0, 1 - hotspotDistance / Math.PI) * (0.05 + 0.13 * wave(hotspotDistance, input.elapsed, input.motionSpeed)) : 0;
  const breathing = 0.055 + Math.sin(input.elapsed * 0.72 * input.motionSpeed + input.u * 5 + input.v * 3) * 0.018;
  return { height: Math.max(0.02, breathing + (bassLift + midLift + ripple) * input.sensitivity), bassLift, midLift, sparkle: clamp(input.treble * (0.32 + spectrumEnergy * 0.68), 0, 1) };
}
```

- [ ] **Step 4: Run focused and legacy terrain tests**

Run: `npm test -- test/sphericalTerrain.test.ts test/reactorTerrain.test.ts`

Expected: both files PASS; attack/decay behavior remains unchanged.

- [ ] **Step 5: Commit the spherical frequency mapping**

```powershell
git add src/visual/sphericalTerrain.ts test/sphericalTerrain.test.ts
git commit -m "feat: map fft energy across planet surface"
```

### Task 3: Continuous Theme Gradients

**Files:**
- Modify: `src/visual/reactorThemes.ts`
- Modify: `test/reactorThemes.test.ts`

- [ ] **Step 1: Write failing four-stop palette tests**

```ts
it('interpolates authored surface colors without hard thresholds', () => {
  expect(REACTOR_THEMES.violet.gradient).toHaveLength(4);
  expect(mixThemeGradient('violet', 0)).toBe(REACTOR_THEMES.violet.gradient[0]);
  expect(mixThemeGradient('violet', 1)).toBe(REACTOR_THEMES.violet.gradient[3]);
  expect(mixThemeGradient('violet', 0.5)).not.toBe(REACTOR_THEMES.violet.gradient[0]);
});

it('gives every theme atmosphere and aurora colors', () => {
  for (const theme of Object.values(REACTOR_THEMES)) {
    expect(theme.atmosphere).toBeGreaterThan(0);
    expect(theme.aurora).toBeGreaterThan(0);
  }
});
```

- [ ] **Step 2: Run theme tests and verify RED**

Run: `npm test -- test/reactorThemes.test.ts`

Expected: FAIL because `gradient`, `atmosphere`, `aurora`, and `mixThemeGradient` are missing.

- [ ] **Step 3: Add authored palettes and pure interpolation**

```ts
export type ReactorThemeConfig = {
  background: number;
  fog: number;
  gradient: readonly [number, number, number, number];
  atmosphere: number;
  aurora: number;
  light: number;
  bloom: number;
};

export function mixThemeGradient(theme: ReactorTheme, amount: number): number {
  const colors = REACTOR_THEMES[theme].gradient;
  const scaled = clamp(amount, 0, 1) * (colors.length - 1);
  const start = Math.min(colors.length - 2, Math.floor(scaled));
  return mixHex(colors[start], colors[start + 1], scaled - start);
}

function mixHex(from: number, to: number, amount: number): number {
  const channel = (shift: number) => Math.round(((from >> shift) & 0xff) + (((to >> shift) & 0xff) - ((from >> shift) & 0xff)) * amount);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
```

- [ ] **Step 4: Run theme tests and verify GREEN**

Run: `npm test -- test/reactorThemes.test.ts`

Expected: all theme tests PASS with violet, abyss, and magma remaining distinct.

- [ ] **Step 5: Commit gradient themes**

```powershell
git add src/visual/reactorThemes.ts test/reactorThemes.test.ts
git commit -m "feat: add continuous planetary gradients"
```

### Task 4: Replace the Flat Scene with a Planet Horizon

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write a failing horizon camera-rig test**

```ts
it('frames a close planetary horizon and reacts to bass', () => {
  const calm = getHorizonCameraRig(false, features({ bassEnergy: 0, beatPulse: 0 }), 0);
  const loud = getHorizonCameraRig(false, features({ bassEnergy: 1, beatPulse: 1 }), 0);
  expect(calm.radius).toBeGreaterThan(45);
  expect(calm.lookAtY).toBeGreaterThan(10);
  expect(loud.radius).toBeLessThan(calm.radius);
  expect(loud.height).toBeGreaterThan(calm.height);
});

function features(overrides: Partial<AudioFeatures>): AudioFeatures {
  return { bassEnergy: 0, midEnergy: 0, trebleEnergy: 0, volume: 0, beatPulse: 0, frequencyBins: [], ...overrides };
}
```

- [ ] **Step 2: Run the camera test and verify RED**

Run: `npm test -- test/particleDirector.test.ts`

Expected: FAIL because `getHorizonCameraRig` does not exist.

- [ ] **Step 3: Export the pure horizon camera calculation**

```ts
export function getHorizonCameraRig(rotation: boolean, features: AudioFeatures, elapsed: number) {
  return {
    azimuth: rotation ? elapsed * 0.045 : 0,
    radius: 72 - features.beatPulse * 3.5,
    height: 39 + features.bassEnergy * 2.4,
    lookAtY: PLANET_RADIUS * 0.46 + features.volume * 2.5
  };
}
```

- [ ] **Step 4: Replace plane fields and construction**

Remove `floor`, planar `TERRAIN_SPAN`, nested X/Z positioning, and flat spark emission. Add:

```ts
private readonly planetCore: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
private readonly atmosphere: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
private frames: SphereFrame[] = [];
private readonly up = new THREE.Vector3(0, 1, 0);
private readonly normal = new THREE.Vector3();
private readonly quaternion = new THREE.Quaternion();
```

In `rebuildTerrain`, call `createSphereFrames(gridSize, PLANET_RADIUS)`, allocate one height per frame, create translated box geometry, and preserve `DynamicDrawUsage`.

- [ ] **Step 5: Orient and color every instance along its sphere normal**

For each precomputed frame in `update`:

```ts
this.normal.fromArray(frame.normal);
this.quaternion.setFromUnitVectors(this.up, this.normal);
this.dummy.position.fromArray(frame.position).addScaledVector(this.normal, 0.08);
this.dummy.quaternion.copy(this.quaternion);
this.dummy.scale.set(cellWidth, height, cellWidth);
this.dummy.updateMatrix();
this.terrain.setMatrixAt(index, this.dummy.matrix);
this.color.setHex(mixThemeGradient(this.currentTheme, colorAmount));
this.terrain.setColorAt(index, this.color);
```

- [ ] **Step 6: Move sparks to the planet surface and tangent direction**

Select bright frames deterministically, spawn at `position + normal * height`, and combine the frame tangent, bitangent, and outward normal for velocity. Keep `MAX_SPARKS`, typed arrays, cursor reuse, and `sparksEnabled` behavior.

- [ ] **Step 7: Apply atmosphere, theme, camera, and disposal**

Set the core color from the first gradient stop, atmosphere/aurora colors from the theme, camera values from `getHorizonCameraRig`, and dispose core/atmosphere geometry and material in `dispose`. Preserve adaptive pixel ratio and composer disposal.

- [ ] **Step 8: Run visual-unit tests and the full suite**

Run: `npm test -- test/particleDirector.test.ts test/sphericalTerrain.test.ts test/reactorThemes.test.ts`

Expected: focused tests PASS.

Run: `npm test`

Expected: all existing and new test files PASS.

- [ ] **Step 9: Commit the planet scene replacement**

```powershell
git add src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: replace flat terrain with planet horizon"
```

### Task 5: Copy and Documentation

**Files:**
- Modify: `src/components/VisualizerStage.tsx`
- Modify: `README.md`

- [ ] **Step 1: Update the visual heading**

Change the abstract theme label from `声音地形` to `声音星球`; keep semantic titles for sea, duet, landscape, and city unchanged.

- [ ] **Step 2: Document the spherical browser experience**

Update the README feature list to state that local music drives a spherical horizon with bass plate uplift, directional mid ridges, treble aurora sparks, continuous theme gradients, and idle breathing.

- [ ] **Step 3: Run the full suite**

Run: `npm test`

Expected: all tests PASS.

- [ ] **Step 4: Commit copy changes**

```powershell
git add src/components/VisualizerStage.tsx README.md
git commit -m "docs: describe spherical sound planet"
```

### Task 6: Build and Browser Verification

**Files:**
- Verify: `dist/index.html`

- [ ] **Step 1: Run production checks**

Run: `npm test`

Expected: all tests PASS.

Run: `npm run build`

Expected: TypeScript and Vite build succeed; a bundle-size warning is acceptable if no error is emitted.

Run: `npm run dist`

Expected: web files are regenerated under `dist/` and no EXE is created there.

- [ ] **Step 2: Start the production preview and verify HTTP responses**

Run: `npm run preview -- --port 4173`

Verify `http://127.0.0.1:4173/` and its hashed JavaScript asset both return HTTP 200.

- [ ] **Step 3: Perform browser smoke checks**

Confirm in a real browser:

- the planet horizon appears while idle and breathes subtly;
- the local file picker opens from both empty-state and playlist buttons;
- playback drives surface height and meters;
- switching violet, abyss, and magma changes the full continuous gradient;
- low, medium, and high density rebuild without errors;
- camera rotation, ripples, and aurora sparks switches work;
- no uncaught console errors occur after repeated density/theme changes.

- [ ] **Step 4: Record exact output and remaining warning**

Report test totals, build output names and sizes, HTTP status, browser result, and any Vite chunk-size warning. Do not claim the automated browser selected a local file if native file-dialog security prevents injection.
