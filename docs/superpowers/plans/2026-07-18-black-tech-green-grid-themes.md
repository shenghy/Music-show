# Black And Tech Green Grid Themes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add persistent black and tech-green grid-only themes without changing scene lighting or animation behavior.

**Architecture:** Separate full-scene `ReactorTheme` resolution from a new `GridTheme` palette layer. Track both in `ParticleDirector`, applying scene fields from the existing reactor palette and column surface/interior fields from the new grid palette.

**Tech Stack:** React, TypeScript, Three.js, CSS, Vitest.

---

### Task 1: Define and persist the two grid themes

**Files:**
- Modify: `src/types.ts`
- Modify: `src/visual/reactorThemes.ts`
- Modify: `src/settings/visualizerSettings.ts`
- Modify: `test/reactorThemes.test.ts`
- Modify: `test/visualizerSettings.test.ts`

- [ ] Write failing tests for the five grid palettes, exact black/green gradients, manual grid resolution, semantic scene fallback, persistence, and invalid fallback.
- [ ] Run `npm test -- --run test/reactorThemes.test.ts test/visualizerSettings.test.ts` and confirm expected failures.
- [ ] Add `GridTheme`, `GRID_THEMES`, `resolveGridTheme`, and the two persisted setting members.
- [ ] Re-run the focused tests and confirm they pass.
- [ ] Commit the model and persistence changes.

### Task 2: Separate scene and grid application in Three.js

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] Add a failing render-contract test requiring independent scene/grid theme resolution and grid-only material updates.
- [ ] Run the focused test and confirm failure.
- [ ] Track `currentSceneTheme` and `currentGridTheme` separately.
- [ ] Keep background, fog, lights, Bloom, sparks, particles, impacts, and halos on the resolved scene theme.
- [ ] Drive instance gradients, shell material uniforms, and inner core color from the resolved grid theme.
- [ ] Re-run focused tests and commit the renderer integration.

### Task 3: Add the two selector buttons

**Files:**
- Modify: `src/components/InsightPanel.tsx`
- Modify: `src/styles.css`
- Modify or create: relevant component/source contract test.

- [ ] Write a failing test that requires labels “黑色” and “科技绿” and the two selection values.
- [ ] Run the focused test and confirm failure.
- [ ] Add both entries and their graphite/green indicator styles while retaining the two-column layout.
- [ ] Re-run the focused test and commit the UI changes.

### Task 4: Verify and deliver

**Files:**
- Verify only.

- [ ] Run `npm test -- --exclude ".worktrees/**"`.
- [ ] Run `npm run build` and `npm run dist`.
- [ ] Confirm user-owned dirty files are byte-identical and the feature diff does not change animation/effect constants.
- [ ] Restart `http://127.0.0.1:4175/` and verify HTTP 200, one WebGL canvas, both visible theme options, settings UI, and zero browser console errors.
