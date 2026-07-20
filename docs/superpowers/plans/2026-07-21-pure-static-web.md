# Music Show Pure Static Web Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove every Electron runtime, build, type and test path while preserving the current browser-only music player and historical documents.

**Architecture:** Collapse the dual Electron/browser branches into one browser runtime. Local music comes from File System Access API or `<input type="file">`, persistence remains in IndexedDB/localStorage, and Vite emits the only deployable artifact under `dist/`.

**Tech Stack:** TypeScript, React, Vite, Three.js, Web Audio API, Vitest

---

### Task 1: Add a pure-static repository contract

**Files:**
- Modify: `test/semanticRemoval.test.ts`

- [ ] **Step 1: Replace the Electron IPC history test with a failing static-runtime contract**

Add assertions that `electron/` and `tsconfig.electron.json` do not exist, `package.json` contains no desktop entry/scripts/build config/dependencies, and `src/App.tsx` plus `src/vite-env.d.ts` contain no `musicShow` bridge.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- test/semanticRemoval.test.ts`

Expected: FAIL because the Electron directory/configuration and browser compatibility branches still exist.

### Task 2: Collapse the application to the browser runtime

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/vite-env.d.ts`
- Delete: `electron/main.ts`
- Delete: `electron/preload.ts`
- Delete: `electron/mediaServer.ts`
- Delete: `tsconfig.electron.json`
- Delete: `test/mediaServer.test.ts`

- [ ] **Step 1: Remove the Electron-specific files**

Delete the main process, preload bridge, media server, Electron TypeScript configuration and media-server-only tests.

- [ ] **Step 2: Make settings browser-only**

In `src/App.tsx`, always load from and save to `window.localStorage`; remove all `window.musicShow` guards and IPC calls.

- [ ] **Step 3: Make file selection browser-only**

Keep `showOpenFilePicker` with IndexedDB handle persistence and `<input type="file">` fallback; remove the desktop `pickFiles()` IPC branch.

- [ ] **Step 4: Remove the Electron global type**

In `src/vite-env.d.ts`, remove `MusicShowApi` and `Window.musicShow` while keeping the browser picker type.

- [ ] **Step 5: Run the focused test and verify GREEN**

Run: `npm test -- test/semanticRemoval.test.ts`

Expected: the pure-static contract passes.

### Task 3: Remove the desktop toolchain

**Files:**
- Modify: `package.json`
- Regenerate: `package-lock.json`

- [ ] **Step 1: Remove desktop package metadata**

Delete `main`, Electron scripts, Electron Builder configuration, `electron`, `electron-builder`, `electron-store`, `music-metadata`, `concurrently` and `wait-on`. Retain the Vite development/build/preview/test scripts and browser dependencies.

- [ ] **Step 2: Regenerate installed dependency state**

Run: `npm install`

Expected: `package-lock.json` is regenerated and unused desktop packages are pruned.

- [ ] **Step 3: Verify desktop packages are absent**

Run: `npm ls electron electron-builder electron-store music-metadata concurrently wait-on --depth=0`

Expected: no listed dependency is installed at project depth zero.

### Task 4: Update current documentation without changing history

**Files:**
- Modify: `README.md`
- Preserve: `docs/superpowers/**` except this new migration spec and plan

- [ ] **Step 1: Remove current Electron usage instructions**

Describe only browser development, build, preview, static HTTPS deployment, local file privacy and browser permission limitations.

- [ ] **Step 2: Scan active code and configuration**

Run `rg` excluding `docs/superpowers`, `.worktrees`, generated directories, dependencies and Git metadata.

Expected: no Electron, IPC, `musicShow`, `dist-electron` or desktop-package references in active program files.

### Task 5: Full verification

**Files:**
- Verify: `dist/**`

- [ ] **Step 1: Run all automated tests**

Run: `npm test`

Expected: all test files and assertions pass.

- [ ] **Step 2: Build the production website**

Run: `npm run build`

Expected: TypeScript and Vite finish successfully; `dist/` contains only static assets.

- [ ] **Step 3: Verify static serving**

Start Vite preview on a temporary local port, request `/` and the emitted JavaScript asset, then stop the exact spawned process.

Expected: both requests return HTTP 200 and no verification process remains running.

- [ ] **Step 4: Report scope and residual limitations**

Report deleted files, removed packages, verification counts, build size and the remaining manual browser audio-selection test limitation. Do not commit combined implementation files because the working tree already contains user-owned uncommitted changes.
