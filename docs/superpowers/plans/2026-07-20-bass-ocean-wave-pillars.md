# Bass Ocean-Wave Pillars Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make low-frequency expanding ripples visibly raise and release grid pillars like an irregular ocean wave.

**Architecture:** Add one pure ocean-wave profile that converts signed crest distance into leading swell, main crest, rebound, and bounded height variation. Reuse it in CPU impact sampling and mirror its constants in the GPU terrain shader; then let active impact targets continuously drive the remembered-height buffer while preserving its release and 40-unit ceiling.

**Tech Stack:** TypeScript, GLSL embedded in Three.js ShaderMaterial, Vitest, Vite

---

### Task 1: Pure ocean-wave profile

**Files:**
- Create: `src/visual/impactOceanWave.ts`
- Create: `test/impactOceanWave.test.ts`

- [ ] **Step 1: Write failing pure-function tests**

Cover these concrete contracts for `sampleImpactOceanWave(...)`:

- a point ahead of the crest has `leadingSwell > 0` and no rebound;
- the crest is the dominant phase and uses `crestGain: 1.8`;
- a point behind the crest has a rebound near `35%` of the main crest;
- all phases decay outside their authored bands;
- doubling strength doubles the raw phase amplitudes;
- stable height variation stays in `[0.7, 1]`;
- invalid inputs return finite non-negative values.

- [ ] **Step 2: Run the new test and verify RED**

Run: `npx vitest run test/impactOceanWave.test.ts`

Expected: FAIL because `impactOceanWave.ts` does not exist.

- [ ] **Step 3: Implement the pure profile**

Export immutable constants for `leadingGain: 0.2`, `crestGain: 1.8`, `reboundGain: 0.35`, `heightVariation: [0.7, 1]`, the spatial band multipliers, and `motionFloor: 0.72`. Implement a target-reusing sampler that receives signed distance, band width, strength, gap mask, and stable height noise and returns `leadingSwell`, `mainCrest`, `rebound`, `heightVariation`, `lift`, and `motion` without allocations when a target is supplied.

- [ ] **Step 4: Run the pure tests and verify GREEN**

Run: `npx vitest run test/impactOceanWave.test.ts`

Expected: all ocean-wave tests pass.

### Task 2: Integrate the ocean wave into CPU and GPU impact sampling

**Files:**
- Modify: `src/visual/impactExplosion.ts`
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/impactExplosion.test.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing integration and shader-contract tests**

Require `ImpactExplosionSample` to expose `leadingSwell`, `mainCrest`, `rebound`, and `oceanMotion`. Assert crest dominance, non-zero trailing rebound, and stable finite output. In the GPU shader source assert the matching identifiers `leadingSwell`, `mainOceanCrest`, `oceanRebound`, `impactOceanMotion`, and `oceanWaveMotionFloor`.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npx vitest run test/impactExplosion.test.ts test/particleDirector.test.ts`

Expected: FAIL because the new sample fields and shader terms are absent.

- [ ] **Step 3: Integrate the profile**

Call `sampleImpactOceanWave` from `sampleImpactExplosionField` using `warpedDistance - radius`, the existing band, strength, gap mask, and stable height noise. Include its lift in the existing maximum with splash and resonance, without changing glow or heat formulas. Mirror the same constants and equations in the GLSL impact loop, aggregate `impactOceanMotion`, and raise only the active wave band selection with `oceanWaveMotionFloor`; keep surrounding activity probabilities unchanged.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/impactOceanWave.test.ts test/impactExplosion.test.ts test/gpuTerrain.test.ts test/particleDirector.test.ts`

Expected: all focused tests pass.

### Task 3: Make remembered pillar height follow the passing wave

**Files:**
- Modify: `src/visual/gpuTerrain.ts`
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/gpuTerrain.test.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing height-memory tests**

Add a CPU state test showing that an active impact target above the current height continues rising across consecutive frames even after the onset envelope is already high. Assert that the rise remains bounded by `impactRiseSpeedRange`, never exceeds the existing `40` unit ceiling, and falls through the existing release path when the impact becomes inactive. Add a shader contract assertion for `continuousImpactTarget` and `continuousImpactBlend`.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npx vitest run test/gpuTerrain.test.ts test/particleDirector.test.ts`

Expected: FAIL because impact rise currently depends on onset only.

- [ ] **Step 3: Implement continuous impact pursuit**

In `advanceGpuColumnHeightState`, when `impactActive`, not in peak release, and `target > current`, mix toward `min(target, impactMaximumHeight)` using the existing impact attack time, then apply the existing tempo-derived rise-speed cap. Mirror this exact branch in `getGpuHeightStateShaderSource()`. Leave inactive release, peak release, retriggering, encoding, and all normal-motion paths unchanged.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/gpuTerrain.test.ts test/particleDirector.test.ts`

Expected: both suites pass.

### Task 4: Complete verification

**Files:**
- Verify: `src/visual/impactOceanWave.ts`
- Verify: `src/visual/impactExplosion.ts`
- Verify: `src/visual/gpuTerrain.ts`
- Verify: `src/visual/ParticleDirector.ts`
- Verify: `dist/index.html`

- [ ] **Step 1: Run all automated checks**

Run: `npm test -- --run`

Expected: all tests pass.

Run: `npm run build`

Expected: TypeScript and Vite build pass; the existing chunk-size warning is acceptable.

Run: `git diff --check`

Expected: no whitespace errors.

- [ ] **Step 2: Verify the webpage**

Reload `http://127.0.0.1:4175/`, verify HTTP 200 for the page and built JS asset, confirm the player and controls render, and inspect browser error/warning logs.

Expected: HTTP 200 and no browser errors or warnings.
