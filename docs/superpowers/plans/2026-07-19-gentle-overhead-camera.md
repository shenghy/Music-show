# Gentle Overhead Camera Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Raise the baseline horizon camera from 23 to 27 units to add a subtle overhead angle without changing zoom, target, rotation, or music response.

**Architecture:** Keep the existing `getHorizonCameraRig` pure function and change only its height baseline. Lock the new baseline and unchanged camera contracts with Vitest before rebuilding the web preview.

**Tech Stack:** TypeScript, Three.js, Vitest, Vite.

---

### Task 1: Raise the camera baseline

**Files:**
- Modify: `test/particleDirector.test.ts`
- Modify: `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Write the failing camera test**

Assert that quiet camera height is exactly `27`, active bass height remains greater, quiet radius remains `76`, and quiet `lookAtY` remains `1`.

- [ ] **Step 2: Verify RED**

Run `npx vitest run test/particleDirector.test.ts` and confirm the height assertion receives `23` instead of `27`.

- [ ] **Step 3: Apply the minimal height change**

Change `height: 23 + bass * 3.4` to `height: 27 + bass * 3.4` in `getHorizonCameraRig`. Do not change radius, look-at target, beat zoom, or azimuth.

- [ ] **Step 4: Verify GREEN and commit**

Run `npx vitest run test/particleDirector.test.ts`, then commit only the camera source and test with `feat: add gentle overhead camera angle`.

### Task 2: Verify and publish the web preview

**Files:**
- Verify: `src/visual/ParticleDirector.ts`
- Verify: existing dirty files in `E:\Code\Music-show`

- [ ] **Step 1: Run feature-worktree verification**

Run `npm test`, `npm run build`, and `npm run dist`; all commands must exit zero.

- [ ] **Step 2: Review and merge**

Review the diff for camera-only scope, preserve all main-worktree dirty files with hashes and stash restoration, then fast-forward merge to `master`.

- [ ] **Step 3: Verify the merged workspace**

Run `npm test`, `npm run build`, and `npm run dist` from `E:\Code\Music-show`.

- [ ] **Step 4: Restart and smoke-test**

Restart `127.0.0.1:4175`, verify the page and hashed JS return HTTP 200, reload the browser, and confirm one canvas with zero console errors.
