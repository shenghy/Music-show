# Latched Impact Highlight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a deterministic 70% meteor-event highlight that persists per pillar until it fully returns to rest.

**Architecture:** Reuse the existing impact seed for event eligibility, extend the pure height state with an impact-highlight latch, and bit-pack envelope, highlight, and peak-release state into the existing alpha byte. Compose a restrained body tint plus a brighter top-only emissive after the existing impact tint.

**Tech Stack:** TypeScript, Three.js GLSL, Vitest, Vite

---

### Task 1: Define probability and latch behavior

**Files:**
- Modify: `test/gpuTerrain.test.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] Write failing tests for approximately 70% deterministic event eligibility, alpha-byte round trips, latch persistence above rest, retrigger brightening, and clearing at rest.
- [ ] Run `npx vitest run test/gpuTerrain.test.ts test/particleDirector.test.ts` and confirm the tests fail for missing behavior.

### Task 2: Implement shared CPU state

**Files:**
- Modify: `src/visual/gpuTerrain.ts`
- Modify: `src/visual/ParticleDirector.ts`

- [ ] Add deterministic event eligibility and impact highlight trigger sampling.
- [ ] Extend remembered height state and sparse CPU state with the highlight latch.
- [ ] Add alpha-byte packing helpers using 6 envelope bits, 1 highlight bit, and 1 peak-release bit.
- [ ] Run targeted tests and confirm they pass.

### Task 3: Implement GPU highlight persistence and top light

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `src/visual/gridAppearance.ts`
- Modify: `test/gridAppearance.test.ts`

- [ ] Decode and encode the packed alpha state in the height-state shader.
- [ ] Latch event highlights until remembered height returns to the baseline.
- [ ] Carry the latched value into outer and inner terrain shaders.
- [ ] Preserve ordinary highlight composition while adding restrained body color and stronger top-only emissive.
- [ ] Run focused shader and appearance tests.

### Task 4: Verify

**Files:**
- Verify: `src/visual/gpuTerrain.ts`
- Verify: `src/visual/ParticleDirector.ts`

- [ ] Run `npm test` and require zero failures.
- [ ] Run `npm run dist` and require a successful browser build.
- [ ] Reload `http://127.0.0.1:4175/` and verify the WebGL canvas with no console warnings or errors.

