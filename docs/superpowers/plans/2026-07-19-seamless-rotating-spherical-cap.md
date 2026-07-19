# Seamless Rotating Spherical Cap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the rotating rectangular terrain patch with an axisymmetric circular spherical cap while preserving the existing square simulation topology and audio behavior.

**Architecture:** `sphericalTerrain.ts` maps stable square `u/v` cells through a smooth square-to-disk transform before sphere projection, then derives each cell's orientation and dimensions from local neighbors. `ParticleDirector` reuses the simulation topology and replaces rectangular core/atmosphere meshes with matching subdivided disk geometry.

**Tech Stack:** TypeScript, Three.js, Vitest, React, Vite.

---

### Task 1: Define and test the smooth disk mapping

**Files:**
- Modify: `src/visual/sphericalTerrain.ts`
- Modify: `test/sphericalTerrain.test.ts`

- [ ] **Step 1: Write failing tests** for a new `mapSquareToCircularDisk(x, y)` export. Require `[0,0] → [0,0]`, axis preservation, all four corners on the unit circle, symmetry, finite invalid-input fallback, radius `<= 1`, and continuous derivatives across the diagonals.
- [ ] **Step 2: Run RED:** `npx vitest run test/sphericalTerrain.test.ts`; expect an import/export failure.
- [ ] **Step 3: Implement the Shirley–Chiu mapping:**

```ts
export function mapSquareToCircularDisk(x: number, y: number): Vec2Tuple {
  const a = clamp(finiteOr(x, 0), -1, 1);
  const b = clamp(finiteOr(y, 0), -1, 1);
  return [
    a * Math.sqrt(Math.max(0, 1 - b * b / 2)),
    b * Math.sqrt(Math.max(0, 1 - a * a / 2))
  ];
}
```

- [ ] **Step 4: Run GREEN:** `npx vitest run test/sphericalTerrain.test.ts`.
- [ ] **Step 5: Commit:** `feat: add concentric spherical cap mapping`.

### Task 2: Replace rectangular frames with circular cap frames

**Files:**
- Modify: `src/visual/sphericalTerrain.ts`
- Modify: `test/sphericalTerrain.test.ts`

- [ ] **Step 1: Write failing geometry tests.** Add `projectedRadius` to `HorizonPatchGeometry`; assert it exceeds the old half-diagonal, every frame lies on the sphere, projected radii stay within the cap, corner cells reach the circular edge, and `getHorizonPatchCellDimensions` returns equal positive dimensions that shrink at higher density.
- [ ] **Step 2: Run RED:** `npx vitest run test/sphericalTerrain.test.ts`; expect rectangular-frame assertions to fail.
- [ ] **Step 3: Update `getHorizonPatchGeometry`:** retain `surfaceWidth: 120` and `surfaceDepth: 96`, add `projectedRadius: 84` and derive the cap angle from `Math.asin(projectedRadius / radius)`.
- [ ] **Step 4: Update `createHorizonPatchFrames`:** map each cell center with `mapSquareToConcentricDisk`, scale by `projectedRadius`, project with `sqrt(radius²-x²-z²)`, and retain `u/v` plus the existing tangent frame.
- [ ] **Step 5: Update cell dimensions and orientation:** sample each cell's left/right and lower/upper sphere points, align its tangent with the horizontal neighbor delta, derive the orthogonal bitangent, and project both neighbor deltas onto those real instance axes. Store the projected `cellWidth` / `cellDepth` at 108%; the existing global `0.9` scale then yields about 97% coverage without shear overlap.

```ts
return {
  x: frame.cellWidth ?? fallbackCellSide,
  z: frame.cellDepth ?? fallbackCellSide
};
```

- [ ] **Step 6: Run GREEN:** `npx vitest run test/sphericalTerrain.test.ts`.
- [ ] **Step 7: Commit:** `feat: map terrain grid onto a circular sphere cap`.

### Task 3: Match the core and atmosphere to the circular cap

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing scene-contract tests.** Require `getPlanetSceneGeometry()` to expose `projectedRadius: 84`, `terrainShape: 'circular-cap'`, `backingShape: 'subdivided-disk'`, and `continuousRotationCoverage: true`.
- [ ] **Step 2: Run RED:** `npx vitest run test/particleDirector.test.ts`; expect missing contract fields.
- [ ] **Step 3: Replace `createCurvedPatchGeometry` with `createCurvedDiskGeometry(radius, projectedRadius, angularSegments, radialSegments)` using `THREE.RingGeometry(0, projectedRadius, angularSegments, radialSegments)`, rotate it into XZ, project Y onto the sphere, and recompute normals.
- [ ] **Step 4: Construct both `planetCore` and `atmosphere` with the new disk geometry; keep their materials, group membership, render order and disposal unchanged.
- [ ] **Step 5: Run focused GREEN:** `npx vitest run test/sphericalTerrain.test.ts test/particleDirector.test.ts`.
- [ ] **Step 6: Commit:** `fix: remove rectangular planet backing edges`.

### Task 4: Verify, review, merge and restart

**Files:**
- Verify all changed source and tests
- Preserve all pre-existing dirty files in `E:\Code\Music-show`

- [ ] **Step 1:** Run `npm test`, `npm run build`, and `npm run dist` in the isolated worktree.
- [ ] **Step 2:** Request independent review for geometry continuity, topology compatibility, rendering performance and resource disposal.
- [ ] **Step 3:** Hash and stash main-worktree user changes, fast-forward merge, restore the stash, and verify hashes plus overlapping `ParticleDirector` markers.
- [ ] **Step 4:** Run `npm test`, `npm run build`, and `npm run dist` in the merged main workspace.
- [ ] **Step 5:** Restart `127.0.0.1:4175`; verify page and hashed JS return 200, one canvas is present, and console errors are zero.
- [ ] **Step 6:** Remove only the owned feature worktree and merged branch.
