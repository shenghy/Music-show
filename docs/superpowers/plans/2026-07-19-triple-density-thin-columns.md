# Triple-Density Thin Columns Implementation Plan

> **For Codex:** REQUIRED SUB-SKILL: Use executing-plans to implement this plan task by task.

**Goal:** Increase every grid-density level to approximately three times as many spherical-cap columns while making each column naturally thinner.

**Architecture:** Keep the existing instanced spherical terrain pipeline. Change only the density lookup and matching UI labels; existing neighbor-derived cell dimensions automatically reduce absolute column width.

**Tech Stack:** TypeScript, React, Three.js, Vitest, Vite.

### Task 1: Lock the density contract with tests

**Files:**
- Modify: `test/particleDirector.test.ts`
- Modify: `test/sphericalTerrain.test.ts`
- Modify: `test/insightPanel.test.tsx`

1. Assert grid sides `160`, `239`, and `319` and total-count ratios near 3x versus `92`, `138`, and `184`.
2. Assert a corresponding spherical cell becomes approximately `1 / sqrt(3)` as wide at the denser resolution.
3. Assert the parameter panel displays `160²`, `239²`, and `319²` and no stale density labels.
4. Run focused tests and confirm the density and label assertions fail for the expected old values.

### Task 2: Implement the minimal density change

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `src/components/InsightPanel.tsx`

1. Set `GRID_SIZES` to `160`, `239`, and `319`.
2. Update the three user-facing option labels to the same exact values.
3. Do not change column width, height, spherical coverage, music mapping, impacts, colors, or adaptive downgrade logic.
4. Run focused tests and confirm they pass.

### Task 3: Verify and integrate safely

1. Run `npm test`, `npm run build`, and `npm run dist` in the isolated worktree.
2. Review the exact diff for count math, UI consistency, and performance safeguards.
3. Merge while preserving all pre-existing dirty files.
4. Repeat tests/build/dist in the main workspace, restart the web preview, and smoke-test one canvas, updated labels, and no console errors.
