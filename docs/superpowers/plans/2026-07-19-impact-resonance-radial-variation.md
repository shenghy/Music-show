# Impact Resonance Radial Variation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the current uniform inside-ellipse resonance gain into a smooth center-to-edge dome with deterministic per-column height variation.

**Architecture:** Add pure dome and irregular-gain functions to `musicGridMotion.ts`. `ParticleDirector` will cache one radial base multiplier per grid cell when the latest impact ellipse is captured, then combine that typed-array value with existing stable motion seeds, phases, music time, and the four-beat envelope each frame.

**Tech Stack:** TypeScript, Three.js instanced rendering, typed arrays, Vitest, Vite.

---

## File map

- Modify `src/visual/musicGridMotion.ts`: bounded radial dome and deterministic time-varying irregular multiplier.
- Modify `test/musicGridMotion.test.ts`: endpoint, monotonicity, seed variance, deterministic behavior, edge floor, fade, and invalid-input tests.
- Modify `src/visual/ParticleDirector.ts`: allocate/fill/clear the radial multiplier array and use it before existing neighbor propagation.
- Modify `test/particleDirector.test.ts`: render integration and allocation contract.

### Task 1: Pure radial and irregular response

**Files:**
- Modify: `src/visual/musicGridMotion.ts`
- Test: `test/musicGridMotion.test.ts`

- [ ] **Step 1: Write failing radial-dome tests**

Import `sampleResonanceDomeMultiplier` and assert:

```ts
expect(sampleResonanceDomeMultiplier(0)).toBeCloseTo(2);
expect(sampleResonanceDomeMultiplier(0.5)).toBeGreaterThan(1.5);
expect(sampleResonanceDomeMultiplier(0.5)).toBeLessThan(1.8);
expect(sampleResonanceDomeMultiplier(1)).toBeCloseTo(1.25);
expect(sampleResonanceDomeMultiplier(1.01)).toBe(1);
```

Sample distances from `0` through `1` and require the sequence to be monotonically non-increasing.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: FAIL because `sampleResonanceDomeMultiplier` does not exist.

- [ ] **Step 3: Implement the smooth dome**

Add:

```ts
export function sampleResonanceDomeMultiplier(normalizedDistance: number): number {
  const distance = clampFinite(normalizedDistance, 0, Number.MAX_SAFE_INTEGER);
  if (distance > 1) return 1;
  const centerWeight = 1 - smoothstep(0, 1, distance);
  return 1.25 + centerWeight * 0.75;
}
```

Invalid distances must return a finite safe value and outside cells must return exactly `1`.

- [ ] **Step 4: Write failing irregular-gain tests**

Add tests for `sampleResonanceIrregularMultiplier(base, seed, phase, elapsed, envelope, musicEnergy)`:

```ts
const low = sampleResonanceIrregularMultiplier(2, 0, 0, 0, 1, 0);
const high = sampleResonanceIrregularMultiplier(2, 1, 1, 1, 1, 1);
expect(low).toBeGreaterThanOrEqual(1.65);
expect(high).toBeLessThanOrEqual(2.15);
expect(sampleResonanceIrregularMultiplier(1.25, 0, 0, 0, 1, 0)).toBeGreaterThan(1);
expect(sampleResonanceIrregularMultiplier(2, 0.4, 0.3, 2, 0, 1)).toBe(1);
```

At one distance, compare at least three seed/phase pairs and require distinct results. Repeat identical inputs and require identical output.

- [ ] **Step 5: Implement deterministic irregular gain**

Use a bounded factor:

```ts
const dynamicWave = 0.5 + 0.5 * Math.sin(
  safeElapsed * (3.4 + safeMusicEnergy * 3.6) + safePhase * Math.PI * 2
);
const irregular = 0.65 + safeSeed * 0.30 + dynamicWave * 0.20;
return 1 + (safeBase - 1) * irregular * safeEnvelope;
```

Clamp base to `1..2`, seed/phase/music/envelope to `0..1`, and elapsed to a finite non-negative value. This guarantees the edge stays above outside while allowing local ordering differences.

- [ ] **Step 6: Run tests and commit**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: PASS.

Commit:

```powershell
git add src/visual/musicGridMotion.ts test/musicGridMotion.test.ts
git commit -m "feat: define irregular radial resonance"
```

### Task 2: Typed radial field integration

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write a failing integration-contract test**

Extend `getGlassGridRenderConfig()` expectations:

```ts
resonanceRadialProfile: 'smoothDomeWithSeededVariation',
resonanceCenterMultiplier: 2,
resonanceEdgeMultiplier: 1.25,
resonanceOutsideMultiplier: 1,
resonanceRadialUpdate: 'latestImpactOrTerrainRebuild',
perFrameRadialAllocations: 0
```

- [ ] **Step 2: Run the contract test and verify RED**

Run: `npx vitest run test/particleDirector.test.ts`

Expected: FAIL because the radial integration contract is absent.

- [ ] **Step 3: Add the reusable radial field**

Add `private resonanceRadialMultiplier = new Float32Array()`. Allocate and fill it with `1` in `rebuildTerrain`. Fill it with `1` in `clearBassImpacts`; density rebuild ends any active focus exactly as the current inside mask does.

- [ ] **Step 4: Write the dome during impact capture**

In `captureImpactResonance`, reuse the already computed elliptical `distance` and `radius`:

```ts
const normalizedDistance = radius > 0 ? distance / radius : Number.POSITIVE_INFINITY;
this.resonanceRadialMultiplier[index] = sampleResonanceDomeMultiplier(normalizedDistance);
```

This loop already runs only on a new impact and already overwrites every cell, so the latest impact replaces the old field without an additional pass.

- [ ] **Step 5: Apply irregular response before neighbor propagation**

Replace the uniform `sampleResonanceAmplitude` call with:

```ts
const resonanceAmplitude = sampleResonanceIrregularMultiplier(
  this.resonanceRadialMultiplier[index],
  this.localMotionWeights[index],
  this.localMotionPhases[index],
  elapsedTime * this.settings.motionSpeed,
  resonanceEnvelope,
  resonanceMusicEnergy
);
```

Pass this amplitude to `sampleLocalGridPulse` exactly where the current uniform amplitude is passed. Keep `writeLocalPulseNeighborhood` unchanged so peaks still drive two weaker neighbor rings.

- [ ] **Step 6: Remove the superseded uniform helper**

Delete `sampleResonanceAmplitude` and its old uniform-amplitude assertions after the new tests are green. Confirm no remaining source or test references with `rg "sampleResonanceAmplitude" src test`.

- [ ] **Step 7: Run focused verification and commit**

Run:

```powershell
npx vitest run test/musicGridMotion.test.ts test/particleDirector.test.ts test/bassImpact.test.ts
npm run build
git diff --check
```

Expected: 0 failures; build succeeds with only the existing chunk-size warning; diff-check prints nothing.

Commit:

```powershell
git add src/visual/ParticleDirector.ts src/visual/musicGridMotion.ts test/particleDirector.test.ts test/musicGridMotion.test.ts
git commit -m "feat: layer radial variation into impact resonance"
```

### Task 3: Review, merge, and live verification

**Files:**
- Verify: `dist/index.html`

- [ ] **Step 1: Run full verification**

Run:

```powershell
npm test
npm run build
npm run dist
git diff --check
```

Expected: all tests pass; builds succeed; only the known Vite chunk-size warning is accepted.

- [ ] **Step 2: Review scope and performance**

Require that the feature diff changes only the four planned source/test files. Confirm the new typed array is allocated only in `rebuildTerrain`, written on impact capture or clear, and only read per frame. Confirm impact height, 80/20 activation, four-beat envelope, colors, wave profile, fireworks, camera, playback, settings, and React files are unchanged.

- [ ] **Step 3: Merge while preserving user changes**

Record SHA-256 hashes of existing modified and untracked user files, fast-forward the feature branch into `master`, repeat the hashes, and require exact matches before cleanup.

- [ ] **Step 4: Restart and smoke-test the webpage**

Restart `http://127.0.0.1:4175/`. Require page and hashed JavaScript HTTP 200, one WebGL canvas, and zero browser console errors. Leave the player tab open for the user.
