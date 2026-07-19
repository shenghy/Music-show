# Music-Driven Planet Rotation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace optional camera orbit with smooth one-direction planet rotation that accelerates from a 90-second idle revolution to a 7-second fast-tempo revolution.

**Architecture:** A focused `planetRotation.ts` module maps beat interval and audio activity to bounded angular speed and advances speed/angle without allocations. `ParticleDirector` stores two numeric state fields, applies the result to `planetGroup.rotation.y`, and keeps the camera azimuth fixed.

**Tech Stack:** TypeScript, Three.js, Vitest, React, Vite.

---

### Task 1: Implement rotation math with TDD

**Files:**
- Create: `src/visual/planetRotation.ts`
- Create: `test/planetRotation.test.ts`

- [ ] **Step 1: Write failing speed-mapping tests**

Test disabled speed `0`, silent speed `2π/90`, slow active speed near `2π/30`, fast active speed near `2π/7`, monotonic interval mapping, and finite bounded invalid inputs.

- [ ] **Step 2: Verify RED**

Run `npx vitest run test/planetRotation.test.ts`; expect module/import failure.

- [ ] **Step 3: Implement target angular speed**

Add `samplePlanetTargetAngularSpeed(enabled, beatInterval, volume, beatPulse)` using clamped tempo and activity smoothsteps. Return radians per second within `0..2π/7`.

- [ ] **Step 4: Write failing inertia and angle tests**

Test that `dampPlanetAngularSpeed` approaches a higher target faster than it approaches zero, never overshoots, and is stable across frame rates. Test `advancePlanetRotationAngle` moves only forward and wraps to `0..2π`.

- [ ] **Step 5: Implement inertia and angle advancement**

Use exponential damping with separate acceleration/deceleration time constants and finite delta clamping. Advance angle from the smoothed speed and normalize by `2π`.

- [ ] **Step 6: Verify and commit**

Run `npx vitest run test/planetRotation.test.ts`, then commit the new module and tests with `feat: add music-driven planet rotation math`.

### Task 2: Integrate the planet group and setting

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`
- Modify: `src/components/InsightPanel.tsx`
- Modify: `test/insightPanel.test.tsx`

- [ ] **Step 1: Write failing integration contract tests**

Assert that camera azimuth is zero whether `cameraRotation` is true or false, expose a render contract describing `planetGroup` Y rotation with two scalar fields and zero per-frame allocations, and require the panel label “球体随音乐旋转”.

- [ ] **Step 2: Verify RED**

Run `npx vitest run test/particleDirector.test.ts test/insightPanel.test.tsx`; expect old camera rotation and label assertions to fail.

- [ ] **Step 3: Integrate rotation state**

Add numeric `planetRotationAngle` and `planetRotationSpeed` fields. Every frame, derive target speed from `tempoState.beatInterval`, volume and beat pulse, damp speed using the existing frame delta, advance the angle, and assign `planetGroup.rotation.y`.

- [ ] **Step 4: Decouple tempo tracking from ripple visibility**

Always advance `tempoState`, but create a bass impact only when `ripplesEnabled` is true. This preserves tempo-driven rotation when ripple visuals are disabled.

- [ ] **Step 5: Fix the camera and update the label**

Return camera azimuth `0` for either setting state, keep all other rig values unchanged, and change only the UI label to “球体随音乐旋转”. Keep the persistence field `cameraRotation` unchanged.

- [ ] **Step 6: Verify and commit**

Run `npx vitest run test/planetRotation.test.ts test/particleDirector.test.ts test/insightPanel.test.tsx`, then commit with `feat: rotate the planet with music tempo`.

### Task 3: Verify, review, merge, and restart

**Files:**
- Verify: all changed source and tests
- Preserve: existing dirty files in `E:\Code\Music-show`

- [ ] **Step 1: Run `npm test`, `npm run build`, and `npm run dist` in the feature worktree.**
- [ ] **Step 2: Request independent review for timing, setting compatibility, group membership, no allocations, and ripple-off tempo behavior.**
- [ ] **Step 3: Hash and stash all main-worktree dirty files, fast-forward merge, restore, and verify hashes plus overlapping markers.**
- [ ] **Step 4: Run `npm test`, `npm run build`, and `npm run dist` in the merged main workspace.**
- [ ] **Step 5: Restart `127.0.0.1:4175`; verify page and hashed JS HTTP 200, one canvas, and zero console errors.**
- [ ] **Step 6: Remove only the owned feature worktree and its merged branch.**
