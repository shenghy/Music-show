# Octant Earth Horizon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the oversized full-sphere view with a dense one-eighth planetary horizon whose procedural continents, oceans, and coasts remain readable while reacting to music.

**Architecture:** Add pure octant sampling and deterministic biome functions beside the existing spherical math, then cache biome weights in `ParticleDirector` during density rebuilds. Move the large planet group below the viewport so the camera sees only a horizon arc, while retaining the existing FFT, theme, adaptive-quality, particle-pool, and cleanup paths.

**Tech Stack:** TypeScript, Three.js `InstancedMesh`, React, Web Audio FFT, Vitest, Vite.

---

### Task 1: Octant Sampling and Procedural Map

**Files:**
- Modify: `src/visual/sphericalTerrain.ts`
- Modify: `test/sphericalTerrain.test.ts`

- [ ] **Step 1: Write failing octant and biome tests**

```ts
it('generates only the north-front octant', () => {
  const frames = createHorizonPatchFrames(12, 60);
  expect(frames).toHaveLength(144);
  for (const frame of frames) {
    expect(frame.normal[1]).toBeGreaterThan(0);
    expect(frame.u).toBeGreaterThanOrEqual(0.125);
    expect(frame.u).toBeLessThanOrEqual(0.375);
  }
});

it('creates deterministic oceans, land and coast', () => {
  const biomes = createHorizonPatchFrames(48, 60).map((frame) => sampleProceduralEarth(frame.normal));
  expect(biomes.some((value) => value.land < 0.15)).toBe(true);
  expect(biomes.some((value) => value.land > 0.85)).toBe(true);
  expect(biomes.some((value) => value.coast > 0.7)).toBe(true);
  expect(sampleProceduralEarth([0.4, 0.7, 0.5])).toEqual(sampleProceduralEarth([0.4, 0.7, 0.5]));
});
```

- [ ] **Step 2: Run RED**

Run: `npm test -- test/sphericalTerrain.test.ts`

Expected: FAIL because `createHorizonPatchFrames` and `sampleProceduralEarth` do not exist.

- [ ] **Step 3: Implement the octant patch**

```ts
export function createHorizonPatchFrames(gridSize: number, radius: number): SphereFrame[] {
  validateSphereArguments(gridSize, radius);
  const frames: SphereFrame[] = [];
  for (let row = 0; row < gridSize; row += 1) {
    const polar = ((row + 0.5) / gridSize) * Math.PI / 2;
    for (let column = 0; column < gridSize; column += 1) {
      const azimuth = Math.PI / 4 + ((column + 0.5) / gridSize) * Math.PI / 2;
      frames.push(createSphereFrame(polar, azimuth, radius));
    }
  }
  return frames;
}

function validateSphereArguments(gridSize: number, radius: number): void {
  if (!Number.isFinite(gridSize) || !Number.isInteger(gridSize) || gridSize <= 0) throw new RangeError('gridSize');
  if (!Number.isFinite(radius) || radius <= 0) throw new RangeError('radius');
}

function createSphereFrame(polar: number, azimuth: number, radius: number): SphereFrame {
  const sinPolar = Math.sin(polar);
  const normal: Vec3Tuple = [sinPolar * Math.cos(azimuth), Math.cos(polar), sinPolar * Math.sin(azimuth)];
  const tangent: Vec3Tuple = [-Math.sin(azimuth), 0, Math.cos(azimuth)];
  const bitangent: Vec3Tuple = [Math.cos(polar) * Math.cos(azimuth), -sinPolar, Math.cos(polar) * Math.sin(azimuth)];
  return { position: [normal[0] * radius, normal[1] * radius, normal[2] * radius], normal, tangent, bitangent, u: azimuth / (Math.PI * 2), v: polar / Math.PI, hotspotDistance: polar };
}
```

- [ ] **Step 4: Implement deterministic biome weights**

```ts
export type PlanetBiome = { readonly land: number; readonly coast: number; readonly oceanDepth: number };

export function sampleProceduralEarth(normal: Vec3Tuple): PlanetBiome {
  const [x, y, z] = normal;
  const field = Math.sin(x * 3.1 + z * 1.7) * 0.38
    + Math.sin(y * 5.3 - x * 3.7) * 0.26
    + Math.cos(z * 7.1 + y * 2.5) * 0.2
    + Math.sin((x + z) * 12.3) * 0.12 - 0.04;
  const land = smoothstep(-0.1, 0.16, field);
  return {
    land,
    coast: 1 - smoothstep(0.015, 0.13, Math.abs(field)),
    oceanDepth: (1 - land) * smoothstep(0, 0.32, -field)
  };
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const amount = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return amount * amount * (3 - 2 * amount);
}
```

- [ ] **Step 5: Add patch cell dimensions and verify GREEN**

Add `getHorizonPatchCellDimensions(frame, gridSize, radius)` using `π/2` longitude and latitude spans with a `0.78` gap factor. Run `npm test -- test/sphericalTerrain.test.ts`; expected PASS.

### Task 2: Dense Map Horizon Scene

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing density and horizon-rig tests**

```ts
expect(getGridSizeForDensity('low')).toBe(48);
expect(getGridSizeForDensity('medium')).toBe(72);
expect(getGridSizeForDensity('high')).toBe(96);

const rig = getHorizonCameraRig(false, quietFeatures, 0);
expect(rig.height).toBeLessThan(30);
expect(rig.lookAtY).toBeLessThan(10);
expect(rig.radius).toBeGreaterThan(60);
```

- [ ] **Step 2: Run RED**

Run: `npm test -- test/particleDirector.test.ts`

Expected: FAIL because the old density and full-sphere camera values remain.

- [ ] **Step 3: Increase density and switch the rebuild path**

```ts
const GRID_SIZES = { low: 48, medium: 72, high: 96 } as const;
const PLANET_RADIUS = 60;
const PLANET_CENTER_Y = -50;

export function getGridSizeForDensity(density: GridDensity): number {
  return GRID_SIZES[density];
}
```

Use `createHorizonPatchFrames`, `getHorizonPatchCellDimensions`, and `sampleProceduralEarth` in `rebuildTerrain`. Cache `land`, `coast`, and `oceanDepth` in three `Float32Array` instances.

- [ ] **Step 4: Move the planet into a horizon composition**

Create one `THREE.Group`, set `group.position.y = PLANET_CENTER_Y`, and parent the core, atmosphere, terrain, and sparks to it. Keep all particle positions local to the planet so tangent/outward velocity remains correct.

Use a radius near `66`, height near `25`, and `lookAtY` near `4` in `getHorizonCameraRig`, with existing bass/beat variations and optional azimuth rotation.

- [ ] **Step 5: Apply biome height and color weights**

```ts
const mapBase = 0.1 + land * 0.42 + coast * 0.08;
const audioWeight = 0.32 + land * 0.78 + coast * 0.22;
const targetHeight = mapBase + sample.height * 6.2 * settings.terrainHeight * audioWeight;
const colorAmount = clampFinite(0.04 + land * 0.24 + coast * 0.3 + heightGlow * 0.3 + sample.sparkle * 0.32, 0, 1);
sparkleWeights[index] = sample.sparkle * (0.18 + land * 0.4 + coast * 0.9);
```

Ocean remains low/dark, land remains readable without music, and coasts receive the brightest local accents.

- [ ] **Step 6: Verify focused and full tests**

Run: `npm test -- test/sphericalTerrain.test.ts test/particleDirector.test.ts`

Expected: focused tests PASS.

Run: `npm test`

Expected: all tests PASS.

### Task 3: Production and Visual Verification

**Files:**
- Verify: `dist/index.html`

- [ ] **Step 1: Run production builds**

Run: `npm run build` and `npm run dist`.

Expected: both exit 0; `dist` contains HTML/CSS/JS and zero EXE files.

- [ ] **Step 2: Restart preview and verify HTTP**

Restart `npm run preview -- --port 4174`. Verify the page and hashed JS return HTTP 200.

- [ ] **Step 3: Inspect the real browser result**

Confirm one dense curved horizon occupies the visualization, no complete globe is visible, procedural land/ocean/coast regions are readable while idle, all three themes preserve the map, density controls rebuild, and browser console error count is zero.
