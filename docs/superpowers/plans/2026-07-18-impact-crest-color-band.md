# Impact Crest Color Band Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restrict impact color to a moving two-to-four-column crest band without changing the existing impact height animation.

**Architecture:** Preserve `sampleBassGridWave` for all lift calculations and add a separate allocation-free crest color sampler. Remove displacement-based tint retention so only the current wave crest writes `impactGlow` and `impactTint`.

**Tech Stack:** TypeScript, Three.js instancing/shaders, Vitest.

---

### Task 1: Add a narrow crest color sampler

**Files:**
- Modify: `src/visual/bassImpact.ts`
- Modify: `test/bassImpact.test.ts`

- [ ] **Step 1: Write failing tests**

Add tests that sample the center of a crest, cells two grid steps across the crest, and cells outside that band. Assert the color sample is active only across a two-to-four-column total width while `sampleBassGridWave` still produces lift in its existing wider band.

- [ ] **Step 2: Verify the tests fail**

Run `npm test -- --run test/bassImpact.test.ts`; expect failure because `sampleBassGridColorCrest` does not exist.

- [ ] **Step 3: Implement the sampler**

Add `sampleBassGridColorCrest(distance, gridSize, ringProgress, intensity, profileOrTarget?, target?)`. Reuse the primary and secondary radii from `sampleBassGridWave`, use a fixed `1.6`-cell half-band, sanitize inputs, and reuse an optional caller target.

- [ ] **Step 4: Verify green**

Run `npm test -- --run test/bassImpact.test.ts`; expect all tests to pass.

### Task 2: Separate height and color data paths

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`
- Delete: `src/visual/impactColorTrail.ts`
- Delete: `test/impactColorTrail.test.ts`

- [ ] **Step 1: Write the failing render-contract test**

Expect `impactColorLifetime: 'currentCrestOnly'`, `retainedImpactTint: false`, `colorBandColumns: [2, 4]`, and `heightSamplingUnchanged: true`.

- [ ] **Step 2: Verify the test fails**

Run `npm test -- --run test/particleDirector.test.ts`; expect the old retained-trail contract.

- [ ] **Step 3: Remove retained color state**

Remove `impactTrailGlow`, `advanceImpactTrailStrength`, displacement-based glow advancement, and the obsolete helper/tests. Restore unconditional clearing of `impactTint` when the current crest supplies no color.

- [ ] **Step 4: Wire the separate crest sampler**

Reuse a `BassGridWaveSample` target for `sampleBassGridColorCrest`. Continue writing lift only from `sampleBassGridWave`; write glow and primary/secondary tint only from the crest sample.

- [ ] **Step 5: Verify focused tests**

Run `npm test -- --run test/bassImpact.test.ts test/particleDirector.test.ts`; expect all focused tests to pass.

### Task 3: Complete verification and live delivery

**Files:**
- Verify only.

- [ ] Run `npm test -- --exclude ".worktrees/**"`.
- [ ] Run `npm run build` and `npm run dist`.
- [ ] Verify the root diff does not alter height constants, impact timing, ellipse geometry, configured colors, Bloom, fireworks, camera, or user-owned dirty files.
- [ ] Restart `http://127.0.0.1:4175/` and confirm one WebGL canvas, working player/settings UI, HTTP 200 assets, and zero browser console errors.
