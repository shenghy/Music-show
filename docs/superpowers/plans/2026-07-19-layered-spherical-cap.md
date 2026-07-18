# Layered Spherical Cap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the visible rectangular curved patch with a true `20°` spherical cap while preserving the current shallow central grid and adding a lower-density offscreen guard ring.

**Architecture:** Keep the current `120 × 96` square simulation grid as the central music-reactive layer so all row/column neighborhood algorithms remain stable. Add a focused spherical-cap layout module that generates a dense `12°` extension outside the central rectangle and a `12–20°` guard annulus; `ParticleDirector` renders both with preallocated instanced layers and samples guard waves by great-circle distance. Replace the rectangular core and atmosphere geometry with true spherical-cap geometry.

**Tech Stack:** TypeScript, Three.js `InstancedMesh`/`SphereGeometry`, GLSL material hooks, Vitest, Vite.

---

### Task 1: Define Deterministic Spherical-Cap Layouts

**Files:**
- Create: `src/visual/sphericalCap.ts`
- Create: `test/sphericalCap.test.ts`

- [ ] **Step 1: Write failing geometry and blend tests**

Add tests that import the API below and verify radius, zone limits, exclusion of the central rectangle, deterministic output, overlap weights, outer fade, invalid arguments, and per-tier budgets:

```ts
const layout = createLayeredSphericalCap({
  radius: 430,
  baseGridSize: 92,
  centralWidth: 120,
  centralDepth: 96,
  mainAngle: degreesToRadians(12),
  guardAngle: degreesToRadians(20)
});

expect(layout.mainExtension.every((frame) =>
  frame.angle <= degreesToRadians(12) + 1e-10
)).toBe(true);
expect(layout.guard.every((frame) =>
  frame.angle >= degreesToRadians(11.5) - 1e-10
  && frame.angle <= degreesToRadians(20) + 1e-10
)).toBe(true);
expect(layout.mainExtension.every((frame) =>
  Math.abs(frame.position[0]) > 60 || Math.abs(frame.position[2]) > 48
)).toBe(true);
expect(getSphericalCapInstanceBudget('low').total).toBeLessThanOrEqual(30_000);
expect(getSphericalCapInstanceBudget('medium').total).toBeLessThanOrEqual(66_000);
expect(getSphericalCapInstanceBudget('high').total).toBeLessThanOrEqual(116_000);
```

- [ ] **Step 2: Run the focused test and confirm RED**

Run: `npm test -- --run test/sphericalCap.test.ts`

Expected: FAIL because `src/visual/sphericalCap.ts` does not exist.

- [ ] **Step 3: Implement the layout module**

Define the following focused API:

```ts
export const SPHERICAL_CAP_MAIN_ANGLE = degreesToRadians(12);
export const SPHERICAL_CAP_GUARD_START = degreesToRadians(11.5);
export const SPHERICAL_CAP_GUARD_ANGLE = degreesToRadians(20);
export const SPHERICAL_CAP_FADE_START = degreesToRadians(19);

export type SphericalCapZone = 'mainExtension' | 'guard';

export type SphericalCapFrame = SphereFrame & {
  readonly angle: number;
  readonly blend: number;
  readonly zone: SphericalCapZone;
};

export type LayeredSphericalCap = {
  readonly mainExtension: readonly SphericalCapFrame[];
  readonly guard: readonly SphericalCapFrame[];
};

export function createLayeredSphericalCap(input: {
  radius: number;
  baseGridSize: number;
  centralWidth: number;
  centralDepth: number;
  mainAngle?: number;
  guardAngle?: number;
}): LayeredSphericalCap;

export function getSphericalCapInstanceBudget(
  density: GridDensity
): { mainExtension: number; guard: number; total: number };
```

Generate each layer from a deterministic tangent-plane lattice, project `(x, z)` onto the upper sphere with `y = sqrt(radius² - x² - z²)`, derive the orthonormal frame, and filter by `acos(normal.y)`. Use approximately `1.68 × baseGridSize` samples per side for the `12°` extension and `1.35 × baseGridSize` for the guard lattice. Exclude the current central rectangle from `mainExtension`. Set complementary smoothstep blend weights across `11.5–12.5°` and fade guard weight to zero from `19–20°`.

- [ ] **Step 4: Run the geometry tests and confirm GREEN**

Run: `npm test -- --run test/sphericalCap.test.ts test/sphericalTerrain.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit the layout unit**

```powershell
git add -- src/visual/sphericalCap.ts test/sphericalCap.test.ts
git commit -m "feat: define layered spherical cap layout"
```

### Task 2: Sample Safety-Ring Music Response in Spherical Space

**Files:**
- Modify: `src/visual/sphericalCap.ts`
- Modify: `test/sphericalCap.test.ts`

- [ ] **Step 1: Write failing safety-wave tests**

Add a caller-owned result type and tests showing that equal angular distance produces equal wave output on the main edge and guard ring, values remain finite for invalid normals, and the overlap weights remain complementary:

```ts
const target = { lift: 0, glow: 0, progress: 0 };
const result = sampleSphericalGuardWave({
  frameNormal: normalAtDegrees(16, 0),
  impactNormal: normalAtDegrees(14, 0),
  ringAngle: degreesToRadians(2),
  bandAngle: degreesToRadians(0.8),
  strength: 0.9
}, target);

expect(result).toBe(target);
expect(result.glow).toBeGreaterThan(0);
expect(Object.values(result).every(Number.isFinite)).toBe(true);
```

- [ ] **Step 2: Run the focused test and confirm RED**

Run: `npm test -- --run test/sphericalCap.test.ts`

Expected: FAIL because `sampleSphericalGuardWave` is missing.

- [ ] **Step 3: Implement allocation-free angular sampling**

Add:

```ts
export type SphericalGuardWaveSample = {
  lift: number;
  glow: number;
  progress: number;
};

export function sampleSphericalGuardWave(
  input: {
    frameNormal: Vec3Tuple;
    impactNormal: Vec3Tuple;
    ringAngle: number;
    bandAngle: number;
    strength: number;
  },
  target: SphericalGuardWaveSample
): SphericalGuardWaveSample;
```

Compute angular distance with the existing stable `greatCircleDistance`, measure the absolute distance from `ringAngle`, apply a bounded smooth band envelope, and write `lift`, `glow`, and normalized progress into `target` without allocating.

- [ ] **Step 4: Run focused tests and confirm GREEN**

Run: `npm test -- --run test/sphericalCap.test.ts test/bassImpact.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit spherical wave sampling**

```powershell
git add -- src/visual/sphericalCap.ts test/sphericalCap.test.ts
git commit -m "feat: sample guard waves on spherical distance"
```

### Task 3: Replace Rectangular Core and Atmosphere with True Cap Geometry

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing render-contract tests**

Extend the render contract with explicit cap geometry:

```ts
expect(getPlanetSceneGeometry()).toMatchObject({
  radius: 430,
  centerY: -428,
  mainAngleDegrees: 12,
  guardAngleDegrees: 20,
  coreGeometry: 'sphericalCap',
  atmosphereGeometry: 'sphericalCap'
});
```

Also assert that the existing central surface width, depth, and camera rig values remain unchanged.

- [ ] **Step 2: Run the contract test and confirm RED**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: FAIL because the render contract still reports the rectangular patch.

- [ ] **Step 3: Implement cap core and atmosphere geometry**

Import the approved cap constants. Replace both `createCurvedPatchGeometry(...)` calls with a focused helper:

```ts
function createSphericalCapGeometry(radius: number, angle: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(radius, 96, 40, 0, Math.PI * 2, 0, angle);
}
```

Keep `PLANET_RADIUS`, `PLANET_CENTER_Y`, the current camera rig, core materials, atmosphere shader, group transform, and disposal path unchanged. Update `getPlanetSceneGeometry()` with the cap metadata without removing current shallow-geometry fields used by tests.

- [ ] **Step 4: Run contract and geometry tests and confirm GREEN**

Run: `npm test -- --run test/particleDirector.test.ts test/sphericalCap.test.ts test/sphericalTerrain.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit true cap shell geometry**

```powershell
git add -- src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: render spherical cap core and atmosphere"
```

### Task 4: Render Dense Main Extension and Guard Ring

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing layered-grid contract tests**

Add a public contract:

```ts
expect(getSphericalCapRenderConfig()).toEqual({
  centralTerrainPasses: 2,
  mainExtensionPasses: 2,
  guardPasses: 2,
  mainAngleDegrees: 12,
  guardAngleDegrees: 20,
  guardLinearDensity: 0.55,
  guardUpdateStride: 2,
  extraParticlePools: 0,
  extraLights: 0,
  sharedTheme: true
});
```

Add source-contract assertions that all new instance buffers are fixed-capacity, reuse dynamic attributes, and are disposed.

- [ ] **Step 2: Run the contract test and confirm RED**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: FAIL because `getSphericalCapRenderConfig` and layered meshes are missing.

- [ ] **Step 3: Add focused layer state and builders**

Define a private `CapTerrainLayer` structure holding frames, heights, widths, matrices, colors, impact attributes, shell mesh, and inner mesh. Add `createCapTerrainLayer(...)`, `disposeCapTerrainLayer(...)`, and `updateCapTerrainLayer(...)` methods instead of duplicating the central terrain loop.

During `rebuildTerrain`:

```ts
const cap = createLayeredSphericalCap({
  radius: PLANET_RADIUS,
  baseGridSize: this.gridSize,
  centralWidth: HORIZON_GEOMETRY.surfaceWidth,
  centralDepth: HORIZON_GEOMETRY.surfaceDepth
});
this.mainExtensionLayer = this.createCapTerrainLayer(cap.mainExtension);
this.guardLayer = this.createCapTerrainLayer(cap.guard);
```

Use the existing gradient and inner materials so theme changes and custom colors apply to every layer. Multiply instance width, height, and emissive contribution by each frame's blend weight. Do not create new sparks, halos, beams, lights, React state, or per-frame arrays.

- [ ] **Step 4: Drive extension and guard response**

Update the main extension every frame with the existing base terrain sampler and current audio features. Update the guard only when `frameCount % 2 === 0`; retain damped values between updates. For every active bass wave, sample guard lift/glow from the stored impact-center normal with `sampleSphericalGuardWave`. Main extension and guard use the same impact gradient captured for the central wave.

- [ ] **Step 5: Integrate theme changes and cleanup**

Update `applyTheme`, density rebuild, adaptive downgrade, and `dispose` so both new layer pairs receive current palette uniforms and release geometries, materials, attributes, and instance buffers exactly once. Build replacement layers before removing working layers; if layout generation throws, retain the current terrain.

- [ ] **Step 6: Run focused tests and confirm GREEN**

Run: `npm test -- --run test/particleDirector.test.ts test/sphericalCap.test.ts test/bassImpact.test.ts test/treblePulse.test.ts test/musicGridMotion.test.ts`

Expected: PASS.

- [ ] **Step 7: Commit layered terrain rendering**

```powershell
git add -- src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: render layered spherical cap terrain"
```

### Task 5: Full Regression and Browser Visual Verification

**Files:**
- Modify only if bounded tuning is required: `src/visual/sphericalCap.ts`
- Modify only if bounded tuning is required: `src/visual/ParticleDirector.ts`
- Modify only when a discovered contract gap requires it: `test/sphericalCap.test.ts`
- Modify only when a discovered contract gap requires it: `test/particleDirector.test.ts`

- [ ] **Step 1: Run the complete automated suite**

Run: `npm test -- --run`

Expected: all tests PASS.

- [ ] **Step 2: Run the production build**

Run: `npm run build`

Expected: TypeScript and Vite build successfully with no missing imports or shader errors.

- [ ] **Step 3: Start a bounded local preview**

Run: `npm run preview -- --host 127.0.0.1 --port 4175`

Expected: `/` and the hashed JavaScript asset return HTTP 200.

- [ ] **Step 4: Inspect the rendered result**

Verify in the browser:

- the center sag and shallow curvature remain visually unchanged;
- no rectangular corners or curved-carpet silhouette remain;
- quiet and music-driven states both show a continuous sphere;
- camera rotation exposes no holes or hard cap edge;
- the `11.5–12.5°` overlap has no crack, density step, double brightness, or broken bass wave;
- low, medium, and high density settings rebuild safely;
- black, tech-green, and semantic themes plus custom impact/pulse colors remain readable;
- browser console has zero errors.

- [ ] **Step 5: Apply only evidence-backed tuning**

If visual inspection finds a seam, tune only overlap blend bounds or guard column width. If frame timing regresses, reduce guard density/update cadence while preserving the `20°` outer angle. Re-run the focused tests after every single tuning change.

- [ ] **Step 6: Re-run final verification**

Run: `npm test -- --run && npm run build`

Expected: all tests PASS and build succeeds after final tuning.

- [ ] **Step 7: Review scope and commit verification fixes**

Run: `git status --short` and `git diff --check`.

Confirm the diff does not alter the user's existing README, playlist, browser-library, style, Vite-env, or preview-image changes. Commit only spherical-cap implementation and tests:

```powershell
git add -- src/visual/sphericalCap.ts src/visual/ParticleDirector.ts test/sphericalCap.test.ts test/particleDirector.test.ts
git commit -m "feat: complete layered spherical cap"
```
