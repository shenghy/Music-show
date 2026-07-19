# Compact Core Resonance Accumulation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Limit post-impact music amplification to the inner half of the latest ellipse and accumulate per-column resonance energy up to a bounded three-times multiplier with a two-to-three-beat release.

**Architecture:** Pure functions in `musicGridMotion.ts` define compact radial weighting, bounded energy integration, and accumulated height gain. `ParticleDirector` owns preallocated per-cell core-weight and energy arrays, updates them from the existing local pulse signal, and resets them whenever the latest impact or terrain lifecycle changes.

**Tech Stack:** TypeScript, Three.js instanced rendering, Vitest, Vite.

---

### Task 1: Define compact core and energy math

**Files:**
- Modify: `test/musicGridMotion.test.ts`
- Modify: `src/visual/musicGridMotion.ts`

- [ ] **Step 1: Write failing tests for compact radial weight**

Add assertions that `sampleCompactResonanceWeight(0) === 1`, the value decreases monotonically through the core, `sampleCompactResonanceWeight(0.5) === 0`, and all values beyond `0.5` equal zero.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: FAIL because `sampleCompactResonanceWeight` is not exported.

- [ ] **Step 3: Implement compact radial weighting**

Add a finite-safe pure function using a smoothstep falloff over normalized distance `0..0.5`; return zero outside that interval.

- [ ] **Step 4: Write failing tests for accumulation and release**

Test `advanceCompactResonanceEnergy` with repeated strong pulses to prove energy increases from its current value, remains within `0..1`, and releases to near zero over approximately `2.5` beat intervals when pulse input stops. Test invalid inputs remain finite.

- [ ] **Step 5: Run the focused test and verify RED**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: FAIL because `advanceCompactResonanceEnergy` is not exported.

- [ ] **Step 6: Implement bounded energy integration**

Add `advanceCompactResonanceEnergy(current, coreWeight, pulse, delta, beatInterval)` using delta-scaled injection and a `2.5 * beatInterval` release duration. Clamp all inputs and output to safe ranges.

- [ ] **Step 7: Write failing tests for accumulated multiplier**

Test `sampleAccumulatedResonanceMultiplier` for a baseline of one at zero energy, deterministic differences between seeds/phases, monotonic growth with energy for fixed inputs, and an absolute maximum of three.

- [ ] **Step 8: Run the focused test and verify RED**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: FAIL because `sampleAccumulatedResonanceMultiplier` is not exported.

- [ ] **Step 9: Implement accumulated multiplier and verify GREEN**

Add a finite-safe multiplier derived from energy, stable seed, music-driven phase, and a per-cell cap in `2.7..3.0`; clamp the result to `1..3`.

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: all focused tests pass.

- [ ] **Step 10: Commit pure math**

```powershell
git add src/visual/musicGridMotion.ts test/musicGridMotion.test.ts
git commit -m "feat: add accumulating core resonance math"
```

### Task 2: Integrate preallocated per-cell energy

**Files:**
- Modify: `test/particleDirector.test.ts`
- Modify: `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Write a failing renderer contract test**

Extend `getGlassGridRenderConfig()` expectations with compact radius `0.5`, maximum multiplier `3`, release duration `2.5` beats, latest-impact reset behavior, two preallocated radial arrays, and zero per-frame accumulation allocations.

- [ ] **Step 2: Run the renderer test and verify RED**

Run: `npx vitest run test/particleDirector.test.ts`

Expected: FAIL because the compact accumulation contract is absent.

- [ ] **Step 3: Replace the full-ellipse radial multiplier with compact core state**

Rename the cached radial field to `resonanceCoreWeight`, add `resonanceEnergy`, allocate both as `Float32Array` during terrain rebuild, and fill them with zero.

- [ ] **Step 4: Capture only the inner-half core**

During `captureImpactResonance`, retain the existing full-ellipse inside mask for the 80/20 distribution, but write `sampleCompactResonanceWeight(distance / radius)` to the independent core-weight array. Reset all accumulated energy when a new impact is captured.

- [ ] **Step 5: Accumulate and apply energy in the frame loop**

Compute the existing focused sparse weight and a unit-amplitude local pulse first. Advance each cell's energy with the preallocated state, current delta, beat interval, core weight, resonance envelope, and local pulse. Convert energy to a bounded multiplier and write the final local pulse without creating per-frame arrays or objects.

- [ ] **Step 6: Reset lifecycle state**

Clear both core-weight and energy arrays in `clearBassImpacts`; terrain rebuild already replaces them with zero-filled arrays.

- [ ] **Step 7: Verify focused behavior**

Run: `npx vitest run test/musicGridMotion.test.ts test/particleDirector.test.ts`

Expected: both files pass.

- [ ] **Step 8: Commit renderer integration**

```powershell
git add src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: accumulate music energy in compact impact core"
```

### Task 3: Verify, review, merge, and restart web preview

**Files:**
- Verify: `src/visual/musicGridMotion.ts`
- Verify: `src/visual/ParticleDirector.ts`
- Verify: user-owned dirty files in the main worktree

- [ ] **Step 1: Run full verification in the feature worktree**

Run `npm test`, `npm run build`, and `npm run dist`. All commands must exit zero; retain the existing Vite chunk-size warning as a non-blocking known warning.

- [ ] **Step 2: Request independent code review**

Review the feature commits for radial boundaries, accumulation stability, maximum height, release timing, per-frame allocations, resets, and preservation of full-ellipse impact behavior. Resolve all Critical and Important findings.

- [ ] **Step 3: Preserve and merge main-worktree changes**

Hash every dirty file, temporarily stash tracked and untracked changes, fast-forward merge the feature branch, restore the stash, and verify all non-overlapping file hashes plus both sets of markers in overlapping `ParticleDirector.ts`.

- [ ] **Step 4: Verify the merged real workspace**

Run `npm test`, `npm run build`, and `npm run dist` from `E:\Code\Music-show`. All must exit zero.

- [ ] **Step 5: Restart and smoke-test the web app**

Restart Vite preview on `127.0.0.1:4175`, verify the page and hashed JS asset return HTTP 200, then reload the in-app browser and confirm one canvas and zero console errors.

- [ ] **Step 6: Clean only the feature worktree**

Remove the owned `.worktrees/compact-core-resonance` worktree, prune registrations, and delete only its merged feature branch. Leave all pre-existing worktrees and user changes untouched.
