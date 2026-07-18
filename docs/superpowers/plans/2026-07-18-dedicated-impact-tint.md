# Dedicated Impact Tint Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make bass-impact waves visibly recolor affected glass columns with their exact dark blue-purple palette.

**Architecture:** Add a dedicated `impactTint` instanced attribute instead of reusing the normal theme instance color. A small pure module selects the active palette color and shapes the visibility mix; both shell and inner shaders consume the shared tint while the existing `impactGlow` controls its lifetime.

**Tech Stack:** TypeScript, Three.js instanced buffers and GLSL shader injection, Vitest, Vite.

---

### Task 1: Define and test the impact-tint response

**Files:**
- Create: `src/visual/impactTint.ts`
- Create: `test/impactTint.test.ts`

- [ ] **Step 1: Write the failing tests**

Test that the stronger wave returns its exact palette color, zero influence returns no tint, ordinary influence produces a clearly visible bounded mix, and invalid inputs stay bounded.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- test/impactTint.test.ts`

Expected: FAIL because `src/visual/impactTint.ts` does not exist.

- [ ] **Step 3: Implement the pure response module**

Define immutable response constants plus `selectImpactTintColor()` and `sampleImpactTintMix()`. Use a smoothstep curve from a low edge threshold to full visible strength and return no color when neither wave is active.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npm test -- test/impactTint.test.ts`

Expected: the new test file passes.

### Task 2: Lock the render contract before shader changes

**Files:**
- Modify: `test/particleDirector.test.ts`
- Modify: `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Extend the render-contract test**

Require `impactTintComponents: 3`, `impactTintSurfaceStage: 'afterBaseColor'`, `innerImpactTint: true`, and `baseInstanceColorPreserved: true`.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- test/particleDirector.test.ts`

Expected: FAIL because the render configuration lacks the new contract.

- [ ] **Step 3: Add the minimal contract fields**

Return the four properties from `getGlassGridRenderConfig()` without changing existing intensity or geometry fields.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npm test -- test/particleDirector.test.ts`

Expected: the focused test passes.

### Task 3: Wire the dedicated tint through both GPU passes

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Test: `test/impactTint.test.ts`
- Test: `test/particleDirector.test.ts`

- [ ] **Step 1: Add the dynamic attribute**

Allocate `count * 3` floats during terrain rebuild, attach them as the shared `impactTint` instanced buffer attribute, and mark the attribute dirty after the existing per-column update.

- [ ] **Step 2: Write exact per-column impact colors**

Keep the normal `instanceColor` theme-only. Select the strongest primary or secondary wave using `selectImpactTintColor()` and write the chosen color into `impactTint`; write zero when inactive.

- [ ] **Step 3: Apply tint after normal shell color**

Inject the tint immediately after Three.js `color_fragment`, mix the completed surface toward the exact tint with the tested visibility curve, and use the tint rather than `vColor` for impact emissive.

- [ ] **Step 4: Apply the same tint to inner glass**

Pass `impactTint` and `impactGlow` through the inner shader, mix the inner color toward the tint with a controlled strength, and keep alpha and brightness bounded.

- [ ] **Step 5: Run focused tests**

Run: `npm test -- test/impactTint.test.ts test/particleDirector.test.ts test/bassImpact.test.ts`

Expected: all focused tests pass.

### Task 4: Verify and deliver

**Files:**
- Verify: all changed source, tests, and docs

- [ ] **Step 1: Audit the diff**

Run: `git diff --check` and inspect `git diff`. Confirm no timing, radius, height, Bloom, firework, or UI expressions changed.

- [ ] **Step 2: Run the complete test suite**

Run: `npm test -- --exclude '.worktrees/**'`

Expected: all tests pass.

- [ ] **Step 3: Build the website**

Run: `npm run dist`

Expected: TypeScript and Vite production build succeed.

- [ ] **Step 4: Commit, merge, and verify the running preview**

Commit only the owned files, fast-forward merge to `master`, rerun root tests/build, restart `http://127.0.0.1:4175/`, and verify the page and built asset return HTTP 200 with no browser console errors.
