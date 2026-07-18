# Impact Color Trail Implementation Plan

> **For Codex:** REQUIRED SUB-SKILL: Use `executing-plans` to implement this plan task-by-task.

**Goal:** Make every impact-displaced grid column retain the configured impact gradient until that column has settled back to its normal height.

**Architecture:** Keep a compact per-instance trail-strength buffer inside `ParticleDirector`. A pure helper derives retained strength from the current wave glow, the column's impact displacement, and frame delta. Existing `impactTint` RGB storage becomes the retained color state: a newer wave replaces it, descent fades its strength, and only a settled column clears it.

**Tech Stack:** TypeScript, Three.js instancing/shaders, Vitest.

---

### Task 1: Add the pure retained-strength model

**Files:**
- Create: `src/visual/impactColorTrail.ts`
- Create: `test/impactColorTrail.test.ts`

1. Write failing tests for wave capture, displacement retention, smooth release, eventual clearing, and invalid-input bounds.
2. Run `npm test -- --run test/impactColorTrail.test.ts` and confirm the missing module/red tests.
3. Implement clamped displacement mapping and delta-based release with no allocations.
4. Re-run the focused test and confirm it passes.
5. Commit the pure model and tests.

### Task 2: Retain impact tint in the instanced terrain

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

1. Add failing render-contract assertions for settle-bound color lifetime and zero per-frame trail allocations.
2. Run the focused test and confirm failure.
3. Add one retained-strength typed array, allocate it with the terrain, and clear it on impact reset/rebuild/disposal paths.
4. Separate normal target height from impact target height, derive per-column impact displacement, and advance retained strength each frame.
5. Replace retained color only when a current wave supplies a color; preserve it during descent; clear it only after retained strength reaches zero.
6. Feed retained strength through the existing instanced glow/tint shader attributes and update the render contract.
7. Re-run focused tests and commit the integration.

### Task 3: Verify behavior and preserve scope

**Files:**
- Verify only; no unrelated edits.

1. Run `npm test`.
2. Run `npm run build` and `npm run dist`.
3. Start an isolated preview, verify HTTP response, WebGL canvas, controls, and browser console.
4. Confirm the diff does not change impact timing, ellipse geometry, wave count/speed/radius/height, user colors, Bloom, fireworks, camera, or unrelated dirty files.
5. Integrate the feature, repeat root verification, restart the existing `127.0.0.1:4175` service, and inspect the live page.
