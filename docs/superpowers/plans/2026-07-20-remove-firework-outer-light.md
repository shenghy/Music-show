# Remove Firework Outer Light Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the large-area firework sky light while preserving the crystal-cube firework unchanged.

**Architecture:** Disable the impact-sky layer at the ParticleDirector integration boundary. Keep the cube material and particle lifecycle untouched; report the disabled state through the existing render-contract helper and prevent the overlay, event start, and per-frame star response from entering the render path.

**Tech Stack:** TypeScript, Three.js, Vitest, Vite

---

### Task 1: Lock the disabled outer-light contract

**Files:**
- Modify: `test/particleDirector.test.ts`
- Modify: `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Write the failing contract test**

Change the impact-sky expectation to require `enabled: false`, `drawCalls: 0`, `maximumStrength: 0`, `starResponse: false`, and zero motion/lifetime values while leaving the crystal-cube render assertions unchanged.

- [ ] **Step 2: Verify the contract test fails**

Run: `npx vitest run test/particleDirector.test.ts`

Expected: FAIL because the current render config still advertises the active sky overlay.

- [ ] **Step 3: Disable the integration path**

Update `getImpactSkyLightRenderConfig()` to describe a disabled layer. In the constructor, add only `nightSky` to the scene, not `impactSkyLight`. Remove the `startImpactSkyLight(...)` call from impact emission and remove `updateImpactSkyLights(elapsedTime)` from the frame loop. Do not change `createImpactParticleMaterial()`, `emitImpactFireworks()`, or `updateFireworkParticles()`.

- [ ] **Step 4: Verify focused behavior**

Run: `npx vitest run test/particleDirector.test.ts test/crystalCubeFirework.test.ts test/fireworkParticles.test.ts`

Expected: all focused tests pass, including the unchanged cube shader and motion tests.

### Task 2: Verify the webpage

**Files:**
- Verify: `src/visual/ParticleDirector.ts`
- Verify: `dist/index.html`

- [ ] **Step 1: Run complete verification**

Run: `npm test -- --run`

Expected: all tests pass.

Run: `npm run build`

Expected: TypeScript and Vite build pass; the existing chunk-size warning is acceptable.

- [ ] **Step 2: Verify the running web build**

Reload `http://127.0.0.1:4175/`, confirm the player and visual controls render, and inspect browser error/warning logs.

Expected: HTTP 200, visible player/control UI, and no browser error or warning logs.
