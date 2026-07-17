# Subtle Upward Horizon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current steep globe dome with the approved shallow upward horizon whose center rises about 3.5% of the visible width above its edges.

**Architecture:** Keep the existing spherical `InstancedMesh`, but derive its angular spans from a fixed 120×96 world-unit surface placed on a radius-430 sphere. Decouple normalized audio/map coordinates from the much smaller render angles so the visible biome and FFT response retain their current range.

**Tech Stack:** TypeScript, Three.js, React, Vitest, Vite

---

## File Structure

- Modify `src/visual/sphericalTerrain.ts`: shallow-cap geometry math, normalized patch coordinates, and map-coordinate conversion.
- Modify `src/visual/ParticleDirector.ts`: radius/group placement, matching core/atmosphere geometry, and low tangent camera.
- Modify `test/sphericalTerrain.test.ts`: curvature, span, coordinate, and finite-frame regression tests.
- Modify `test/particleDirector.test.ts`: shallow-horizon radius and camera constraints.

### Task 1: Add tested shallow-cap geometry math

**Files:**
- Modify: `src/visual/sphericalTerrain.ts`
- Test: `test/sphericalTerrain.test.ts`

- [ ] **Step 1: Write the failing curvature and coordinate tests**

Add imports for `getCircularSag`, `getHorizonPatchGeometry`, and `mapHorizonCoordinatesToNormal`, then add:

```ts
it('limits the approved horizon sag to about 3.5 percent of its width', () => {
  const geometry = getHorizonPatchGeometry(430);
  const sag = getCircularSag(geometry.radius, geometry.surfaceWidth);
  expect(sag / geometry.surfaceWidth).toBeCloseTo(0.035, 2);
  expect(geometry.azimuthSpan).toBeLessThan(0.3);
  expect(geometry.polarSpan).toBeLessThan(0.25);
});

it('keeps render angles shallow while preserving full map coordinates', () => {
  const frames = createHorizonPatchFrames(48, 430);
  expect(Math.max(...frames.map((frame) => frame.u))).toBeGreaterThan(0.98);
  expect(Math.max(...frames.map((frame) => frame.v))).toBeGreaterThan(0.98);
  expect(Math.min(...frames.map((frame) => frame.normal[1]))).toBeGreaterThan(0.97);
  const mapNormals = frames.map((frame) => mapHorizonCoordinatesToNormal(frame.u, frame.v));
  expect(mapNormals.some((normal) => normal[1] < 0.1)).toBe(true);
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- --run test/sphericalTerrain.test.ts`

Expected: FAIL because the three new pure functions are not exported and the existing patch still spans 120°×90°.

- [ ] **Step 3: Implement the minimal shallow geometry helpers**

Add these public contracts:

```ts
export type HorizonPatchGeometry = {
  readonly radius: number;
  readonly surfaceWidth: number;
  readonly surfaceDepth: number;
  readonly azimuthStart: number;
  readonly azimuthSpan: number;
  readonly polarSpan: number;
};

export function getCircularSag(radius: number, chordWidth: number): number {
  return radius - Math.sqrt(radius * radius - chordWidth * chordWidth / 4);
}

export function getHorizonPatchGeometry(radius: number): HorizonPatchGeometry {
  const surfaceWidth = 120;
  const surfaceDepth = 96;
  const azimuthSpan = surfaceWidth / radius;
  return {
    radius,
    surfaceWidth,
    surfaceDepth,
    azimuthStart: Math.PI / 2 - azimuthSpan / 2,
    azimuthSpan,
    polarSpan: surfaceDepth / radius
  };
}
```

Update `createHorizonPatchFrames` so render angles use this geometry, while stored `u` and `v` are local normalized coordinates `(index + 0.5) / gridSize`. Set `hotspotDistance` to `v * Math.PI / 2` to preserve the previous bass response range.

Add `mapHorizonCoordinatesToNormal(u, v)` using the legacy visual-map domain: azimuth `Math.PI / 6 + u * Math.PI * 2 / 3`, polar angle `v * Math.PI / 2`.

Update `getHorizonPatchCellDimensions` to recover physical polar angle with `Math.acos(frame.normal[1])`, use `geometry.azimuthSpan`, and keep depth spacing at `geometry.surfaceDepth / gridSize * 0.78`.

- [ ] **Step 4: Run focused and full tests**

Run: `npm test -- --run test/sphericalTerrain.test.ts && npm test -- --run`

Expected: focused file and all test files PASS.

- [ ] **Step 5: Commit geometry changes**

```powershell
git add src/visual/sphericalTerrain.ts test/sphericalTerrain.test.ts
git commit -m "feat: flatten planet into shallow horizon cap"
```

### Task 2: Reframe the Three.js scene around the shallow cap

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Test: `test/particleDirector.test.ts`

- [ ] **Step 1: Write the failing scene-configuration test**

Export `getPlanetSceneGeometry` and add:

```ts
it('uses the approved large-radius shallow horizon geometry', () => {
  const geometry = getPlanetSceneGeometry();
  expect(geometry.radius).toBe(430);
  expect(geometry.centerY).toBeCloseTo(-428, 8);
  expect(geometry.azimuthSpan).toBeLessThan(0.3);
  expect(geometry.polarSpan).toBeLessThan(0.25);
});
```

Keep the existing camera tests and tighten the quiet rig to `height < 28`, `lookAtY < 5`, and `radius > 60`.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: FAIL because `getPlanetSceneGeometry` does not exist and the radius is still 60.

- [ ] **Step 3: Implement the scene geometry and camera**

Set radius to 430 and center Y to `2 - radius`. Build one `HORIZON_GEOMETRY` with `getHorizonPatchGeometry(PLANET_RADIUS)` and reuse its start/spans for both `SphereGeometry` instances. In `rebuildTerrain`, sample biomes through:

```ts
const biome = sampleProceduralEarth(
  mapHorizonCoordinatesToNormal(frame.u, frame.v)
);
```

Use a low tangent camera baseline near `{ radius: 76, height: 23, lookAtY: 1 }`, retaining beat zoom, bass lift, and the existing small sinusoidal azimuth swing.

- [ ] **Step 4: Run focused tests and build**

Run: `npm test -- --run test/particleDirector.test.ts && npm run build`

Expected: tests PASS and Vite produces `dist/index.html` with no TypeScript errors.

- [ ] **Step 5: Commit scene changes**

```powershell
git add src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: reframe terrain as subtle sea horizon"
```

### Task 3: Verify and visually tune the approved result

**Files:**
- Modify only if visual validation requires it: `src/visual/ParticleDirector.ts`, `src/visual/sphericalTerrain.ts`

- [ ] **Step 1: Run complete automated verification**

Run: `npm test -- --run && npm run dist`

Expected: all tests PASS; `dist/index.html` and hashed CSS/JS assets are generated.

- [ ] **Step 2: Refresh the existing browser preview**

Build the root project, reload `http://127.0.0.1:4175/`, wait for WebGL rendering, and capture a screenshot.

- [ ] **Step 3: Compare against the approved visual acceptance criteria**

Verify the center of the horizon is slightly higher than both edges, the apparent rise is approximately 3.5% of the visible terrain width, the surface occupies the lower portion of the scene, and no strong globe dome is visible. Verify density options still read 48² / 72² / 96² and browser console errors are empty.

- [ ] **Step 4: Apply one bounded tuning pass if necessary**

Tune only radius in 400–460, group center as `2 - radius`, and the camera baseline. Do not alter audio, map, theme, settings, or layout code. Re-run Task 3 Steps 1–3 after tuning.

- [ ] **Step 5: Commit the verified tuning**

```powershell
git add src/visual/ParticleDirector.ts src/visual/sphericalTerrain.ts test/particleDirector.test.ts test/sphericalTerrain.test.ts
git commit -m "fix: tune subtle upward horizon curvature"
```
