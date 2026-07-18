# Rhythmic Elliptical Impact Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove visible sky lighting, replace circular bass ripples with 1-4 beat-spaced random elliptical grid waves, keep impact colors cool and non-white, vary every affected column height, and brighten ordinary music pulses within existing exposure limits.

**Architecture:** Extend `bassImpact.ts` with deterministic fixed-buffer wave generation and elliptical sampling pure functions. `ParticleDirector` stores at most four waves per each of six impact slots in preallocated TypedArrays, removes ribbon/dust render resources, and reuses the existing grid attributes, impact beams, fireworks and five invisible SpotLights.

**Tech Stack:** TypeScript, Three.js, Vitest, Vite, Web Audio feature data.

---

## File map

- Modify `src/visual/bassImpact.ts`: fixed-stride elliptical wave generation, distance, beat delays, height variation and cool palette.
- Modify `src/visual/gridAppearance.ts`: brighter bounded local pulse constants.
- Modify `src/visual/stageDust.ts`: narrow the file to invisible SpotLight rig and intensity rules.
- Delete `src/visual/stageRibbons.ts`: visible sky ribbons are removed.
- Modify `src/visual/ParticleDirector.ts`: remove sky ribbons/dust and integrate fixed multi-wave impact buffers.
- Modify `test/bassImpact.test.ts`, `test/gridAppearance.test.ts`, `test/stageDust.test.ts`, `test/particleDirector.test.ts`.
- Delete `test/stageRibbons.test.ts`.

### Task 1: Model deterministic beat-spaced elliptical waves

**Files:**
- Modify: `src/visual/bassImpact.ts`
- Modify: `test/bassImpact.test.ts`

- [ ] **Step 1: Add failing wave-generation tests**

Add focused assertions using these exports:

```ts
expect(BASS_IMPACT_MAX_WAVES).toBe(4);
expect(BASS_IMPACT_WAVE_STRIDE).toBe(9);

const first = new Float32Array(BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE);
const repeated = new Float32Array(first.length);
const count = writeBassImpactWaves(31, 0.5, first);
expect(count).toBeGreaterThanOrEqual(1);
expect(count).toBeLessThanOrEqual(4);
expect(writeBassImpactWaves(31, 0.5, repeated)).toBe(count);
expect(Array.from(repeated)).toEqual(Array.from(first));
expect(readBassImpactWave(first, 0).delay).toBe(0);
for (let index = 1; index < count; index += 1) {
  expect(readBassImpactWave(first, index).delay)
    .toBeGreaterThan(readBassImpactWave(first, index - 1).delay);
}
```

Validate every wave has a finite axis ratio in `1.15..1.85`, finite rotation, bounded center offset, positive radius and positive band width.

- [ ] **Step 2: Run the focused test and verify red state**

Run: `npx vitest run test/bassImpact.test.ts`

Expected: FAIL because the wave constants and functions do not exist.

- [ ] **Step 3: Implement the fixed wave buffer contract**

Add:

```ts
export const BASS_IMPACT_MAX_WAVES = 4;
export const BASS_IMPACT_WAVE_STRIDE = 9;

export type BassImpactWave = {
  axisX: number;
  axisY: number;
  rotation: number;
  offsetX: number;
  offsetY: number;
  delay: number;
  radiusScale: number;
  bandScale: number;
  heightSeed: number;
};

export function writeBassImpactWaves(
  seed: number,
  beatInterval: number,
  target: Float32Array,
  targetOffset = 0
): number;

export function readBassImpactWave(
  source: Float32Array,
  waveIndex: number,
  sourceOffset = 0,
  target?: BassImpactWave
): BassImpactWave;
```

Generate `waveCount = 1 + floor(seeded(seed, 71) * 4)`. Store first-wave delay `0`; later delays use `waveIndex * beatInterval * (0.94 + seeded(...) * 0.12)`. Generate axes so their ratio is `1.15..1.85`, rotation in `0..2 * Math.PI`, offsets within 4% of grid size after later scaling, radius `0.18..0.34`, band `0.85..1.25`, and a finite height seed.

- [ ] **Step 4: Run focused tests and verify green state**

Run: `npx vitest run test/bassImpact.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit wave generation**

```powershell
git add src/visual/bassImpact.ts test/bassImpact.test.ts
git commit -m "feat: model rhythmic elliptical impact waves"
```

### Task 2: Add elliptical distance, irregular heights and cool impact colors

**Files:**
- Modify: `src/visual/bassImpact.ts`
- Modify: `test/bassImpact.test.ts`

- [ ] **Step 1: Write failing geometry and color tests**

Add:

```ts
const wave = {
  axisX: 1.6, axisY: 1, rotation: 0,
  offsetX: 0, offsetY: 0, delay: 0,
  radiusScale: 0.3, bandScale: 1, heightSeed: 9
};
expect(sampleEllipticalDistance(16, 0, wave))
  .toBeCloseTo(sampleEllipticalDistance(0, 10, wave), 5);
expect(sampleEllipticalDistance(12, 4, { ...wave, rotation: Math.PI / 2 }))
  .not.toBe(sampleEllipticalDistance(12, 4, wave));

const variation = sampleImpactHeightVariation(100, 9, 1.2);
expect(variation).toBeGreaterThanOrEqual(0.6);
expect(variation).toBeLessThanOrEqual(1.4);
expect(variation).toBe(sampleImpactHeightVariation(100, 9, 1.2));
expect(variation).not.toBe(sampleImpactHeightVariation(101, 9, 1.2));

for (let pulse = 1; pulse <= 12; pulse += 1) {
  const palette = selectBassImpactPalette('abyss', pulse);
  for (const color of [palette.start, palette.end, palette.ring]) {
    const red = color >> 16 & 0xff;
    const green = color >> 8 & 0xff;
    const blue = color & 0xff;
    expect(Math.min(red, green, blue)).toBeLessThan(245);
    expect(blue).toBeGreaterThan(red);
  }
}
```

- [ ] **Step 2: Run tests and verify red state**

Run: `npx vitest run test/bassImpact.test.ts`

Expected: FAIL because elliptical distance and height variation do not exist and the current palette includes warm/near-white colors.

- [ ] **Step 3: Implement pure elliptical sampling**

Add `sampleEllipticalDistance(deltaRow, deltaColumn, wave)` that rotates the deltas, divides them by `axisX` and `axisY`, and returns the normalized `hypot`. Add `sampleImpactHeightVariation(cellIndex, heightSeed, angle)` returning a deterministic clamped value in `0.6..1.4` using cell hash plus a low-amplitude angular sine term.

Replace `IMPACT_PALETTES` with four cool combinations: light-blue/lavender, cyan-blue/blue-purple, ice-blue/soft-purple, and lavender/deep-ocean-blue. No channel triplet may be near pure white.

- [ ] **Step 4: Run focused tests and verify green state**

Run: `npx vitest run test/bassImpact.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit geometry and color behavior**

```powershell
git add src/visual/bassImpact.ts test/bassImpact.test.ts
git commit -m "feat: shape cool irregular elliptical impacts"
```

### Task 3: Remove visible sky lighting while retaining grid illumination

**Files:**
- Delete: `src/visual/stageRibbons.ts`
- Delete: `test/stageRibbons.test.ts`
- Modify: `src/visual/stageDust.ts`
- Modify: `test/stageDust.test.ts`
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing render-contract tests**

Update contracts to assert:

```ts
expect(getNightStageRenderConfig()).toEqual({
  starPoints: 900,
  starDrawCalls: 1,
  moonlights: 5,
  visibleLightCones: 0,
  visibleSkyRibbons: 0,
  visibleSkyDustPoints: 0
});
expect(getGlassGridRenderConfig()).not.toHaveProperty('stageLights');
```

Update `stageDust.test.ts` to test only five SpotLight colors, bounded intensity and finite normalized rig directions. Remove all expectations for `STAGE_DUST_CAPACITY` and `createStageDustSeed`.

- [ ] **Step 2: Run focused tests and verify red state**

Run: `npx vitest run test/stageDust.test.ts test/particleDirector.test.ts`

Expected: FAIL because visible ribbon/dust resources and old render contracts still exist.

- [ ] **Step 3: Delete visible sky resources**

Delete `stageRibbons.ts` and its test. In `ParticleDirector`, remove `mergeGeometries`, ribbon imports, `stageRibbons`, `stageDust`, ribbon response data, their constructors, their scene additions, per-frame updates, Geometry/Material disposal and ribbon update methods.

- [ ] **Step 4: Remove ribbon landing-light shader data**

Remove `ribbonTargets`, `ribbonColors`, `ribbonStrengths`, `ribbonPoolWidth` from `GradientTerrainUniforms`, material initialization and fragment Shader. Keep five SpotLights synchronized from the narrowed stage-light rig.

- [ ] **Step 5: Narrow `stageDust.ts` without renaming it**

Set `STAGE_LIGHT_COUNT` to `5`, remove dust capacity/seed exports and retain `STAGE_LIGHT_STRIDE`, `MOONLIGHT_COUNT`, `MOONLIGHT_COLORS`, `sampleMoonlightIntensity` and `writeStageLightRig`. Ensure all five directions remain normalized and finite.

- [ ] **Step 6: Run focused tests and build**

Run: `npx vitest run test/stageDust.test.ts test/particleDirector.test.ts`

Then run: `npm run build`

Expected: tests PASS and Vite build succeeds.

- [ ] **Step 7: Commit sky cleanup**

```powershell
git add -A src/visual/stageRibbons.ts test/stageRibbons.test.ts src/visual/stageDust.ts test/stageDust.test.ts src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: remove visible sky stage lighting"
```

### Task 4: Integrate fixed multi-wave impacts and brighter local pulses

**Files:**
- Modify: `src/visual/gridAppearance.ts`
- Modify: `test/gridAppearance.test.ts`
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing pulse and fixed-buffer tests**

Assert:

```ts
expect(PULSE_LIGHT_RESPONSE.topGlowMax).toBeCloseTo(0.98);
expect(PULSE_LIGHT_RESPONSE.bloomContribution).toBeCloseTo(0.18);
expect(VISUAL_RESPONSE.pulseEmissive).toBeCloseTo(0.92);
expect(getBassImpactWaveCapacity()).toEqual({ slots: 6, wavesPerSlot: 4, stride: 9 });
```

- [ ] **Step 2: Run focused tests and verify red state**

Run: `npx vitest run test/gridAppearance.test.ts test/particleDirector.test.ts`

Expected: FAIL because the brighter constants and fixed multi-wave render capacity do not exist.

- [ ] **Step 3: Add fixed wave storage**

In `ParticleDirector`, preallocate:

```ts
private readonly bassImpactWaveCounts = new Uint8Array(MAX_BASS_IMPACTS);
private readonly bassImpactWaves = new Float32Array(
  MAX_BASS_IMPACTS * BASS_IMPACT_MAX_WAVES * BASS_IMPACT_WAVE_STRIDE
);
private readonly bassImpactWaveSample: BassImpactWave = {
  axisX: 1, axisY: 1, rotation: 0,
  offsetX: 0, offsetY: 0, delay: 0,
  radiusScale: 0.3, bandScale: 1, heightSeed: 0
};
```

At impact trigger, call `writeBassImpactWaves` into the slot offset. Store the mapped per-wave duration separately from total event duration; total duration equals last delay plus wave duration.

- [ ] **Step 4: Sample every active elliptical wave**

Change the surface-wave updater to receive event age. For each configured wave whose delay has elapsed, sample its envelope, rotate/scale cell distance with `sampleEllipticalDistance`, sample the existing band wave, and multiply lift by `sampleImpactHeightVariation`. Merge overlapping waves with bounded max values and write each wave's cool start/end colors.

- [ ] **Step 5: Brighten ordinary pulse light within limits**

Set `topGlowMax` to `0.98`, `bloomContribution` to `0.18`, and add `VISUAL_RESPONSE.pulseEmissive = 0.92`. Use `pulseEmissive` in both shell and inner-core Shader additions. Increase top-glow color multiplier by 20% without changing the global Bloom cap.

- [ ] **Step 6: Clear buffers and preserve no-music behavior**

Reset wave counts and wave buffers in `clearBassImpacts` and `retireBassImpact`. Do not generate waves or pulse glows when their existing feature toggles are disabled or audio values are zero.

- [ ] **Step 7: Run focused tests and full build**

Run: `npx vitest run test/bassImpact.test.ts test/gridAppearance.test.ts test/particleDirector.test.ts`

Then run: `npm run build`

Expected: focused tests PASS and build succeeds.

- [ ] **Step 8: Commit integration**

```powershell
git add src/visual/bassImpact.ts src/visual/gridAppearance.ts src/visual/ParticleDirector.ts test/bassImpact.test.ts test/gridAppearance.test.ts test/particleDirector.test.ts
git commit -m "feat: animate bright irregular elliptical impacts"
```

### Task 5: Full verification and delivery

**Files:**
- Verify the implementation; only add a regression test when a reproduced failure requires a code fix.

- [ ] **Step 1: Run the clean test suite**

Run: `npm test -- --exclude '.worktrees/**'`

Expected: all tests pass with zero failures.

- [ ] **Step 2: Build browser distribution**

Run: `npm run build` and `npm run dist`.

Expected: both exit `0`; report the Vite chunk-size warning if present.

- [ ] **Step 3: Verify scope and whitespace**

Run: `git diff --check` and `git status --short`.

Expected: no whitespace errors and no unrelated files in the feature branch.

- [ ] **Step 4: Browser smoke test**

Start the isolated preview on `127.0.0.1:4176`. Verify the current `Music Show` page title, one WebGL canvas, a visible local-music load control, zero console errors, a clean star-only sky, no light ribbons/dust and stable idle breathing.

- [ ] **Step 5: Merge locally without overwriting user work**

Fast-forward the verified branch to `master`. The root currently contains user changes in `README.md`, `src/App.tsx`, `src/components/Playlist.tsx`, `src/styles.css`, `src/vite-env.d.ts`, `src/playback/browserLibrary.ts`, `test/browserLibrary.test.ts` and `sea-wave-preview.png`; do not stage, reset, overwrite or delete them.

- [ ] **Step 6: Reverify merged root and restart service**

Run clean tests and `npm run dist` from the merged root, restart port `4175`, verify the page and hashed asset return HTTP `200`, then open the final page in the in-app browser.
