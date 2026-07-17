# Bass Gradient Impact Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Double the terrain column count and add bright, theme-aware, two-color bass impact beams with expanding shock rings.

**Architecture:** Keep trigger timing, palette selection, location choice, and animation envelopes in a pure `bassImpact` module. Integrate fixed-capacity shader beams, instanced rings, surface color waves, pooled lights, and bounded Bloom changes in `ParticleDirector` without React frame updates or per-frame array allocation.

**Tech Stack:** TypeScript, Vitest, Three.js InstancedMesh, ShaderMaterial, UnrealBloomPass, Vite.

---

### Task 1: Bass impact state engine

**Files:**
- Create: `src/visual/bassImpact.ts`
- Create: `test/bassImpact.test.ts`

- [ ] **Step 1: Write failing gate and envelope tests**

Define tests that import `createBassImpactState`, `advanceBassImpact`, and `sampleBassImpactEnvelope`. Assert that a crossing at `0.50` triggers once, sustained energy does not retrigger, energy below `0.32` rearms, non-finite energy is safe, and the envelope transitions through falling, flash, rings, and expiry by `0.9` seconds.

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- --run test/bassImpact.test.ts`

Expected: FAIL because `src/visual/bassImpact.ts` does not exist.

- [ ] **Step 3: Implement the minimal state and envelope API**

Create these public types and functions:

```ts
export type BassImpactState = { armed: boolean; lastTriggerAt: number; pulseIndex: number };
export type BassImpactDecision = { state: BassImpactState; trigger: boolean };
export type BassImpactEnvelope = {
  alive: boolean;
  beamProgress: number;
  beamOpacity: number;
  flash: number;
  ringProgress: number;
  ringOpacity: number;
  surfaceWave: number;
};
export function createBassImpactState(): BassImpactState;
export function advanceBassImpact(
  state: BassImpactState,
  bassEnergy: number,
  elapsed: number,
  enabled: boolean,
  target?: BassImpactDecision
): BassImpactDecision;
export function sampleBassImpactEnvelope(age: number, target?: BassImpactEnvelope): BassImpactEnvelope;
```

Use engage `0.50`, release `0.32`, minimum retrigger interval `0.45`, beam impact at `0.18`, flash through `0.26`, and expiry at `0.90`.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- --run test/bassImpact.test.ts`

Expected: all focused tests pass.

- [ ] **Step 5: Commit the state engine**

Run: `git add src/visual/bassImpact.ts test/bassImpact.test.ts && git commit -m "feat: add bass impact state engine"`

### Task 2: Gradient palettes and weighted locations

**Files:**
- Modify: `src/visual/bassImpact.ts`
- Modify: `test/bassImpact.test.ts`

- [ ] **Step 1: Write failing palette and location tests**

Add tests for:

```ts
selectBassImpactPalette(theme, pulseIndex)
selectBassImpactIndex(weights, gridSize, seed, excluded, minimumDistance)
```

Assert every palette returns distinct `start`, `end`, and `ring` colors; identical inputs are deterministic; successive pulse indices rotate palettes; selected indices have positive weight and respect exclusions and minimum grid distance when alternatives exist.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npm test -- --run test/bassImpact.test.ts`

Expected: FAIL because palette and location functions are missing.

- [ ] **Step 3: Implement palette rotation and weighted candidate search**

Export four authored pairs: blue→violet, orange→violet, teal→ice, magenta→gold. Reorder the pair sequence per reactor theme while preserving cross-theme random variation. Evaluate a bounded deterministic candidate set and prefer positive land/coast weights while rejecting active centers inside the minimum distance.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- --run test/bassImpact.test.ts`

Expected: all focused tests pass.

- [ ] **Step 5: Commit palette and location logic**

Run: `git add src/visual/bassImpact.ts test/bassImpact.test.ts && git commit -m "feat: select gradient bass impact targets"`

### Task 3: Double terrain instances safely

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`
- Modify: `src/components/InsightPanel.tsx`

- [ ] **Step 1: Change density expectations first**

Update the density test to expect `68`, `102`, and `136`, and add an assertion that each new squared count is within 3% of twice the old squared count.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: FAIL because the production density map still returns `48`, `72`, and `96`.

- [ ] **Step 3: Update production density values and labels**

Change `GRID_SIZES` to `{ low: 68, medium: 102, high: 136 }`. Change visible labels to `68²`, `102²`, and `136²`. Keep `lowerGridDensity` and pixel-ratio caps unchanged so automatic fallback remains active.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: all focused tests pass.

- [ ] **Step 5: Commit density changes**

Run: `git add src/visual/ParticleDirector.ts src/components/InsightPanel.tsx test/particleDirector.test.ts && git commit -m "feat: double terrain column density"`

### Task 4: Render pooled gradient impacts

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Add failing pool-capacity tests**

Export and test `getBassImpactCapacity()` with an expected fixed capacity of `6`, enough for overlapping 0.9-second effects without unbounded allocation.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: FAIL because the capacity export is missing.

- [ ] **Step 3: Add fixed render resources**

In `ParticleDirector`, allocate once:

- six beam meshes using one shared cylinder geometry and one ShaderMaterial with start/end color uniforms and a white core;
- twelve ring instances using one RingGeometry and additive MeshBasicMaterial with instance colors;
- six PointLights reused by slot;
- typed arrays for centers, start times, palette colors, and surface-wave intensity.

Trigger from `advanceBassImpact` only when `ripplesEnabled` is true. Select a weighted location, store its theme-aware palette, then update beam position along the surface normal, ring scale/opacity/color, point-light intensity, and surface-wave weights from `sampleBassImpactEnvelope`. Clear all slots immediately when ripples are disabled.

- [ ] **Step 4: Integrate brightness without clipping**

Raise tone-mapping exposure from `1.05` to about `1.18`, increase hemisphere and rim light intensity, raise each theme Bloom baseline by roughly `0.18`, and add a bounded `maxFlash` contribution from active impacts. Limit the combined Bloom strength to a finite authored maximum.

- [ ] **Step 5: Blend the impact into terrain colors**

For each instance, compute ring distance in grid coordinates using the active center and envelope. Mix the base theme gradient toward the active start/end palette based on the traveling ring band, and add a bounded emissive-looking highlight without changing material allocation.

- [ ] **Step 6: Dispose and rebuild safely**

On density rebuild, resize typed arrays and clear impact slots. In `dispose()`, release the shared beam geometry/materials and ring geometry/material. Remove pooled lights and meshes with the group disposal path.

- [ ] **Step 7: Run focused tests and production build**

Run: `npm test -- --run test/bassImpact.test.ts test/particleDirector.test.ts && npm run build`

Expected: focused tests and TypeScript/Vite build pass.

- [ ] **Step 8: Commit rendering integration**

Run: `git add src/visual/ParticleDirector.ts test/particleDirector.test.ts && git commit -m "feat: render gradient bass impact strikes"`

### Task 5: Full verification and browser smoke test

**Files:**
- Modify only if verification exposes a defect.

- [ ] **Step 1: Run all automated tests**

Run: `npm test -- --run`

Expected: all test files and tests pass with zero failures.

- [ ] **Step 2: Build the browser distribution**

Run: `npm run dist`

Expected: TypeScript compilation and Vite production build exit with code 0; only the existing large-chunk advisory may remain.

- [ ] **Step 3: Start or refresh the production preview**

Run: `npm run preview -- --host 127.0.0.1 --port 4175`

Expected: `http://127.0.0.1:4175/` returns HTTP 200 and its hashed JavaScript asset returns HTTP 200.

- [ ] **Step 4: Browser smoke test**

Verify the page title, music loader, `68²/102²/136²` density labels, and low-frequency toggle. Confirm the browser console contains no errors. Load a bass-heavy local track manually if browser security prevents automated file injection, and report that limitation rather than claiming visual audio validation.

- [ ] **Step 5: Preserve existing user files**

Run: `git status --short`

Expected: `sea-wave-preview.png` remains untracked and untouched; only intentional commits are present.
