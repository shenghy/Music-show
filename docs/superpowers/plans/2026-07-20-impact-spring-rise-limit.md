# Impact Spring Rise Limit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Slow and cap impact-area pillar growth while preserving stronger inside motion and the existing musical pulse behavior.

**Architecture:** Extend the existing `GPU_HEIGHT_MEMORY` policy with impact-only ceiling and rise-rate constants. Apply the same pure height-state formula in TypeScript and the GPU state shader, leaving spatial impact sampling and normal music motion unchanged.

**Tech Stack:** TypeScript, Three.js GLSL, Vitest, Vite

---

### Task 1: Lock the impact-only motion contract

**Files:**
- Modify: `test/gpuTerrain.test.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing pure-function tests**

Add tests proving impact motion is capped at 34, its one-frame rise respects 48–70 units/second, fast tempo rises faster than slow tempo, and normal motion remains capped at 40.

- [ ] **Step 2: Verify RED**

Run: `npx vitest run test/gpuTerrain.test.ts test/particleDirector.test.ts`

Expected: FAIL because impact-specific ceiling and rise-rate policy do not exist.

### Task 2: Implement CPU and GPU parity

**Files:**
- Modify: `src/visual/gpuTerrain.ts`
- Modify: `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Add the motion policy**

Add impact attack range `[0.11, 0.17]`, impact ceiling `34`, impact rise-speed range `[48, 70]`, and a reduced impact impulse gain. Limit only positive impact movement after the existing pulse target is calculated.

- [ ] **Step 2: Mirror the policy in GLSL**

Use `stateBeatInterval` to calculate the same rise-speed interpolation and clamp `nextHeight` to `previousHeight + riseSpeed * safeDelta`, then apply the impact-only ceiling.

- [ ] **Step 3: Verify GREEN**

Run: `npx vitest run test/gpuTerrain.test.ts test/particleDirector.test.ts`

Expected: all targeted tests pass.

### Task 3: Full verification

**Files:**
- Verify: `src/visual/gpuTerrain.ts`
- Verify: `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Run all tests**

Run: `npm test`

Expected: zero failures.

- [ ] **Step 2: Build the browser distribution**

Run: `npm run dist`

Expected: TypeScript and Vite build successfully.

- [ ] **Step 3: Browser smoke test**

Reload `http://127.0.0.1:4175/` and verify the WebGL canvas renders with no console warning or error.

