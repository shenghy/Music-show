# Default Demo Track Buffer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a removable bundled demo song with a playlist-row buffering indicator while preserving browser-local playlists.

**Architecture:** Vite copies `public/test.mp3` to the deployed site root. Pure playback helpers own demo-track insertion and `HTMLMediaElement.buffered` calculations; `App.tsx` coordinates media events, persistence and deletion, while `Playlist.tsx` renders the selected B-style row progress UI.

**Tech Stack:** TypeScript, React 19, Vite, HTMLMediaElement, Web Audio API, Vitest

---

### Task 1: Default demo track domain logic

**Files:**
- Create: `src/playback/defaultTrack.ts`
- Create: `test/defaultTrack.test.ts`

- [ ] **Step 1: Write failing tests**

Cover the fixed demo metadata, URL resolution, first-visit insertion, hidden-marker behavior, restored-selection preservation and duplicate prevention.

- [ ] **Step 2: Verify RED**

Run: `npm test -- test/defaultTrack.test.ts`

Expected: FAIL because `src/playback/defaultTrack.ts` does not exist.

- [ ] **Step 3: Implement the minimum helpers**

Export `DEFAULT_DEMO_TRACK_ID`, `createDefaultDemoTrack()`, `mergeDefaultDemoTrack()`, `isDefaultDemoTrackHidden()` and `hideDefaultDemoTrack()` using the versioned localStorage key `music-show:default-track-hidden:v1`.

- [ ] **Step 4: Verify GREEN**

Run: `npm test -- test/defaultTrack.test.ts`

Expected: all default-track tests pass.

### Task 2: Media buffering calculation

**Files:**
- Create: `src/playback/mediaBuffer.ts`
- Create: `test/mediaBuffer.test.ts`

- [ ] **Step 1: Write failing tests**

Test invalid duration, empty ranges, partial ranges, multiple ranges, clamping, ready/waiting/error labels and 100 percent completion.

- [ ] **Step 2: Verify RED**

Run: `npm test -- test/mediaBuffer.test.ts`

Expected: FAIL because the buffering module does not exist.

- [ ] **Step 3: Implement the pure buffer model**

Export `MediaBufferState`, `idleMediaBufferState`, `bufferedPercent()` and `mediaBufferLabel()`. Compute percent from the furthest normalized buffered end divided by finite positive duration.

- [ ] **Step 4: Verify GREEN**

Run: `npm test -- test/mediaBuffer.test.ts`

Expected: all buffer model tests pass.

### Task 3: Playlist row deletion and B-style progress UI

**Files:**
- Modify: `src/components/Playlist.tsx`
- Modify: `src/styles.css`
- Create: `test/playlist.test.tsx`

- [ ] **Step 1: Write failing component tests**

Render the playlist to static markup and assert a separate accessible delete button plus the default row's loading, percentage, ready, complete, waiting and error content. Assert local tracks do not receive the remote progress bar.

- [ ] **Step 2: Verify RED**

Run: `npm test -- test/playlist.test.tsx`

Expected: FAIL because Playlist has no removal or buffering props.

- [ ] **Step 3: Refactor the row and add styles**

Use a non-button row container with one selection button and one delete button. Render `role="progressbar"`, `aria-valuenow` and an inline fill only for the demo track when its phase is not idle.

- [ ] **Step 4: Verify GREEN**

Run: `npm test -- test/playlist.test.tsx`

Expected: all playlist UI tests pass.

### Task 4: App integration and deletion semantics

**Files:**
- Modify: `src/App.tsx`
- Create: `test/defaultTrackIntegration.test.ts`

- [ ] **Step 1: Write failing integration-contract tests**

Assert that App initializes and merges the demo queue, subscribes to the required media events, sets `preload="metadata"`, passes buffer/removal props to Playlist, hides the demo on removal and removes local handles/Blob URLs.

- [ ] **Step 2: Verify RED**

Run: `npm test -- test/defaultTrackIntegration.test.ts`

Expected: FAIL because App has no demo-track integration.

- [ ] **Step 3: Integrate state and events**

Initialize the demo immediately, merge restored IndexedDB tracks, activate buffering only when the demo is played, update phases from media events, and reset playback when the selected track is removed.

- [ ] **Step 4: Verify GREEN**

Run: `npm test -- test/defaultTrackIntegration.test.ts test/defaultTrack.test.ts test/mediaBuffer.test.ts test/playlist.test.tsx`

Expected: all focused tests pass.

### Task 5: Move the audio asset and update documentation

**Files:**
- Move: `test.mp3` to `public/test.mp3`
- Modify: `README.md`

- [ ] **Step 1: Move the verified MP3 into Vite public assets**

Create `public/` if needed and move the exact 9,240,540-byte source file without transcoding. Verify its SHA256 remains `AC7E28F0CDD6C607DF199C759F34CA66CFEBD881EA61C26473FB4CECEBE64FA8`.

- [ ] **Step 2: Document first-visit, deletion and buffering behavior**

Explain that the default song is same-origin, not autoplayed, removable per browser, and that its progress represents current-session buffering rather than permanent offline caching.

### Task 6: Verify, serve and package

**Files:**
- Verify: `dist/**`
- Regenerate: `Music Show Web 0.1.0.zip`

- [ ] **Step 1: Run all tests**

Run: `npm test`

Expected: every test passes.

- [ ] **Step 2: Build production assets**

Run: `npm run build`

Expected: `dist/test.mp3` exists with the source hash and Vite completes successfully.

- [ ] **Step 3: Verify real HTTP media behavior**

Request the page, JS, CSS and MP3. Verify MP3 `Content-Type` is `audio/mpeg`; send `Range: bytes=0-1023` and require HTTP 206 with 1,024 bytes.

- [ ] **Step 4: Verify browser UI**

Open the local site, confirm the demo row is present, click play, observe the row buffer state, delete the demo, reload and confirm it stays hidden. Clear only the demo hidden key after the check so the delivered first-visit experience remains intact.

- [ ] **Step 5: Rebuild the Linux-compatible ZIP**

Create forward-slash ZIP entries rooted at `index.html`, `assets/` and `test.mp3`; extract to a temporary directory and require HTTP 200/206 for all relevant resources.

- [ ] **Step 6: Report residual limitations**

State that buffering is current-session only, autoplay is intentionally disabled, and the user-provided audio must be licensed for public distribution. Do not commit mixed program changes because the current working tree contains user-owned uncommitted work.
