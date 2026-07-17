# Continuous Bass Grid Wave Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace independent bass shock-ring geometry and map terrain with frequent bass-driven waves formed entirely by the terrain columns.

**Architecture:** Extend the pure bass impact engine with continuous 0.28-second retriggering and a reusable dual-wave sampler. Simplify `ParticleDirector` to a uniform shallow-arc grid, retain pooled gradient beams and lights, and drive height/color arrays directly from overlapping bass impacts.

**Tech Stack:** TypeScript, Vitest, Three.js InstancedMesh, ShaderMaterial, UnrealBloomPass, Vite.

---

### Task 1: Continuous bass gate

**Files:**
- Modify: `test/bassImpact.test.ts`
- Modify: `src/visual/bassImpact.ts`

- [ ] **Step 1: Change the gate test first**

Assert entry at `0.25`, no early repeat at `0.27` seconds, repeat at `0.28` seconds while Bass remains high, release at `0.18`, and no trigger below `0.25` after release.

```ts
const state = createBassImpactState();
expect(advanceBassImpact(state, 0.25, 1, true).trigger).toBe(true);
expect(advanceBassImpact(state, 0.8, 1.27, true).trigger).toBe(false);
expect(advanceBassImpact(state, 0.8, 1.28, true).trigger).toBe(true);
advanceBassImpact(state, 0.18, 1.4, true);
expect(advanceBassImpact(state, 0.24, 2, true).trigger).toBe(false);
```

- [ ] **Step 2: Verify RED**

Run: `npm test -- --run test/bassImpact.test.ts`

Expected: FAIL because the existing gate engages at `0.50` and requires release.

- [ ] **Step 3: Implement continuous retriggering**

Use `ENGAGE = 0.25`, `RELEASE = 0.18`, and `COOLDOWN = 0.28`. Keep an active/armed state after entering and trigger whenever the interval elapses while energy remains above release. Reset safely on disabled input or elapsed-time rollback.

- [ ] **Step 4: Verify GREEN and commit**

Run: `npm test -- --run test/bassImpact.test.ts`

Then: `git add src/visual/bassImpact.ts test/bassImpact.test.ts && git commit -m "feat: continuously trigger bass impacts"`

### Task 2: Pure dual grid-wave sampler

**Files:**
- Modify: `test/bassImpact.test.ts`
- Modify: `src/visual/bassImpact.ts`

- [ ] **Step 1: Write failing sampler tests**

Define this reusable API:

```ts
export type BassGridWaveSample = {
  lift: number;
  primary: number;
  secondary: number;
};

export function sampleBassGridWave(
  distance: number,
  gridSize: number,
  ringProgress: number,
  intensity: number,
  target?: BassGridWaveSample
): BassGridWaveSample;
```

Tests must assert that the primary wave reaches a nearer radius before the delayed secondary wave, wave-band cells receive positive lift/color weights, distant cells stay zero, outputs are finite and clamped, and the caller target is reused.

- [ ] **Step 2: Verify RED**

Run: `npm test -- --run test/bassImpact.test.ts`

Expected: FAIL because `sampleBassGridWave` is missing.

- [ ] **Step 3: Implement the sampler**

Use a primary radius of `ringProgress * gridSize * 0.30`, a secondary radius delayed by `0.09` normalized progress and scaled to `0.26 * gridSize`, and a band width of `max(1.6, gridSize * 0.018)`. Produce lift from the stronger wave and separate primary/secondary color weights without allocation when a target is supplied.

- [ ] **Step 4: Verify GREEN and commit**

Run: `npm test -- --run test/bassImpact.test.ts`

Then: `git add src/visual/bassImpact.ts test/bassImpact.test.ts && git commit -m "feat: sample dual bass grid waves"`

### Task 3: Remove map terrain and independent rings

**Files:**
- Modify: `test/particleDirector.test.ts`
- Modify: `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Change renderer contract tests first**

Remove `getBassImpactCapacity()` ring-pool expectations and add exported `getUniformGridBaseHeight(elapsed)` assertions: values remain finite, stay within 3% of the authored base, and do not accept biome inputs.

- [ ] **Step 2: Verify RED**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: FAIL because `getUniformGridBaseHeight` is missing.

- [ ] **Step 3: Implement uniform base height**

Export:

```ts
export function getUniformGridBaseHeight(elapsed: number): number {
  const time = Number.isFinite(elapsed) ? elapsed : 0;
  return 0.72 * (1 + Math.sin(time * 0.55) * 0.025);
}
```

In the frame loop, replace `mapBase`, biome-weighted audio height, and bass terrain sampling with the uniform base plus mid/treble response and typed-array bass lift.

- [ ] **Step 4: Remove map dependencies**

Remove `sampleProceduralEarth` imports and `landWeights`, `coastWeights`, `oceanDepthWeights`, and `bassImpactWeights`. Initialize impact selection weights uniformly to `1`, or update `selectBassImpactIndex` to accept the cell count and select uniformly while respecting active-center spacing.

- [ ] **Step 5: Remove all independent ring resources**

Delete `bassImpactRingGeometry`, `bassImpactRings`, `bassRingAxis`, `bassRingDummy`, `createBassImpactRings`, ring update blocks, and ring disposal. Keep beam geometry/materials and pooled PointLights.

- [ ] **Step 6: Drive height and color from the pure sampler**

Allocate `bassImpactLift`, `bassImpactPrimary`, and `bassImpactSecondary` typed arrays. For each active impact, visit a bounded square around its center, call `sampleBassGridWave`, retain the maximum lift, and store the strongest primary/secondary color. Add lift to each column target height and mix the two palette colors into its instance color.

- [ ] **Step 7: Focused verification and commit**

Run: `npm test -- --run test/bassImpact.test.ts test/particleDirector.test.ts && npm run build`

Expected: tests and build pass with no Bass Torus references.

Then: `git add src/visual/ParticleDirector.ts src/visual/bassImpact.ts test/particleDirector.test.ts test/bassImpact.test.ts && git commit -m "feat: replace bass rings with grid waves"`

### Task 4: Full and visual verification

**Files:**
- Modify only if verification reveals a defect.

- [ ] **Step 1: Run full tests and distribution build**

Run: `npm test -- --run && npm run dist`

Expected: all tests pass and Vite production build exits 0; the existing chunk-size advisory may remain.

- [ ] **Step 2: Run static and Bass-loop visual harnesses**

Confirm the static grid has no map outline and stays uniform on the shallow arc. In a Bass loop alternating `0.12 → 0.72`, confirm impacts repeat roughly every `0.28` seconds and all expanding circles are composed of lifted/colored columns rather than separate ring geometry.

- [ ] **Step 3: Browser product smoke test**

Confirm `http://127.0.0.1:4175/` and its hashed JavaScript asset return HTTP 200, density labels remain `68²/102²/136²`, the low-frequency toggle works, and the browser console has zero errors.

- [ ] **Step 4: Preserve user state**

Run: `git status --short` and confirm `sea-wave-preview.png` remains untracked and untouched.
