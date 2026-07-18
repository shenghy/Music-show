# Custom Pulse Glow Gradient Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add two persistent user colors that drive ordinary music-pulse column glow without affecting impact or theme colors.

**Architecture:** Extend `AppSettings` with normalized start/end pulse colors. Replace the fixed four-way `pulseHue` GPU selector with allocation-free instanced RGB start/end attributes consumed by both glass shaders, and use the same settings for bounded CPU top glows.

**Tech Stack:** React, TypeScript, Three.js instancing/GLSL, Vitest.

---

### Task 1: Persist the pulse gradient settings

**Files:**
- Modify: `src/types.ts`
- Modify: `src/settings/defaultSettings.ts`
- Modify: `src/settings/visualizerSettings.ts`
- Modify: `test/visualizerSettings.test.ts`
- Modify: `test/browserSettings.test.ts`

- [ ] Add failing assertions for defaults `#4f7dff` and `#9b5cff`, normalized valid values, independent invalid fallback, and browser storage round-trip.
- [ ] Run `npm test -- --run test/visualizerSettings.test.ts test/browserSettings.test.ts`; expect missing setting failures.
- [ ] Add `pulseColorStart` and `pulseColorEnd` to `AppSettings`, defaults, and `hexColorOr` normalization.
- [ ] Re-run the focused tests and expect all assertions to pass.
- [ ] Commit with `feat: persist pulse glow gradient`.

### Task 2: Drive all ordinary pulse glow from the configured gradient

**Files:**
- Modify: `src/visual/gridAppearance.ts`
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/gridAppearance.test.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] Add failing pure tests for configured color interpolation and a render-contract assertion requiring two settings-backed RGB instanced attributes with zero per-frame allocations.
- [ ] Run `npm test -- --run test/gridAppearance.test.ts test/particleDirector.test.ts`; expect missing API/contract failures.
- [ ] Replace `pulseHue` with `pulseColorStart` and `pulseColorEnd` typed RGB arrays and dynamic instanced attributes.
- [ ] Add a color-buffer writer that parses both settings once, fills the arrays without per-frame allocations, and runs on terrain rebuild or color-setting changes.
- [ ] Replace fixed GLSL pulse palettes in the shell and inner materials with interpolation between the two RGB attributes.
- [ ] Update bounded top-glow colors by interpolating the reusable `THREE.Color` instances loaded from settings; preserve height, intensity, capacity, and Bloom constants.
- [ ] Re-run focused tests and commit with `feat: drive pulse glow from user gradient`.

### Task 3: Add the two color controls

**Files:**
- Modify: `src/components/InsightPanel.tsx`
- Modify: `test/insightPanel.test.tsx`

- [ ] Add a failing render test for labels `律动发光起始色` and `律动发光结束色` with the configured values.
- [ ] Run `npm test -- --run test/insightPanel.test.tsx`; expect the labels/values to be absent.
- [ ] Reuse `ColorControl` to add both settings controls next to the existing impact controls.
- [ ] Re-run the focused test and commit with `feat: add pulse glow color controls`.

### Task 4: Verify and deliver

**Files:**
- Verify only.

- [ ] Run `npm test -- --exclude ".worktrees/**"`.
- [ ] Run `npm run build` and `npm run dist`.
- [ ] Confirm the diff does not alter pulse height, timing, intensity, Bloom, impact, theme, particles, or user-owned dirty changes.
- [ ] Restart `http://127.0.0.1:4175/`; verify HTTP 200 assets, both controls, selection persistence, one WebGL canvas, and zero browser console errors.
