# Glass Pulse Light Ribbon Stage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add bounded color-following local pulse lights, a genuinely translucent two-layer frosted-glass grid, and seven music-reactive flowing light ribbons without breaking the browser music player or its performance protections.

**Architecture:** Keep all numeric response rules in small pure modules and let `ParticleDirector` only own reusable Three.js resources and per-frame buffer updates. Render the grid as a translucent outer shell plus a shared-transform additive inner core, then render seven instanced ribbon planes whose vertex and fragment shaders use the existing stage-light rig and audio uniforms.

**Tech Stack:** TypeScript, Three.js, Web Audio FFT features, Vitest, Vite, React 19.

---

## File map

- Modify `src/visual/gridAppearance.ts`: bounded pulse-light, glass-alpha and brightness rules.
- Create `src/visual/stageRibbons.ts`: ribbon count, palette, deterministic seeds and audio response sampling.
- Modify `src/visual/ParticleDirector.ts`: instance attributes, shared grid passes, top glows, ribbon mesh, uniforms, updates and disposal.
- Modify `test/gridAppearance.test.ts`: pulse decay, stable color and glass bounds.
- Create `test/stageRibbons.test.ts`: ribbon seed and audio response tests.
- Modify `test/particleDirector.test.ts`: rendering contracts for two grid passes, seven ribbons and fixed resource reuse.

### Task 1: Define bounded pulse-light and frosted-glass rules

**Files:**
- Modify: `src/visual/gridAppearance.ts`
- Modify: `test/gridAppearance.test.ts`

- [ ] **Step 1: Write failing pulse and glass tests**

Add these assertions to focused test cases:

```ts
expect(samplePulseLight(1)).toMatchObject({ center: 1, neighbor: 0.3, outer: 0.1 });
expect(samplePulseLight(9).center).toBeLessThanOrEqual(1);
expect(selectPulseColorPair(17)).toEqual(selectPulseColorPair(17));
expect(selectPulseColorPair(17)).not.toEqual(selectPulseColorPair(18));
expect(sampleGlassOpacity(0)).toBeCloseTo(0.4);
expect(sampleGlassOpacity(1)).toBeCloseTo(0.65);
expect(sampleGlassOpacity(Number.NaN)).toBeGreaterThanOrEqual(0.4);
```

- [ ] **Step 2: Run the focused test and verify red state**

Run: `npx vitest run test/gridAppearance.test.ts`

Expected: FAIL because `samplePulseLight`, `selectPulseColorPair`, and `sampleGlassOpacity` do not exist.

- [ ] **Step 3: Implement minimal bounded rules**

Add immutable configuration and pure functions with these contracts:

```ts
export const PULSE_LIGHT_RESPONSE = Object.freeze({
  center: 1,
  neighbor: 0.3,
  outer: 0.1,
  topGlowMax: 0.82,
  bloomContribution: 0.12
});

export const GLASS_LAYERS = Object.freeze({
  faceOpacity: 0.4,
  edgeOpacity: 0.65,
  innerGlowMax: 0.72
});

export function samplePulseLight(value: number): PulseLightSample;
export function selectPulseColorPair(seed: number): readonly [number, number];
export function sampleGlassOpacity(fresnel: number): number;
```

Use the existing finite clamp pattern. Define four theme-compatible color pairs: blue-purple, cyan-blue, orange-purple and magenta-blue.

- [ ] **Step 4: Run the focused test and verify green state**

Run: `npx vitest run test/gridAppearance.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit the pure visual rules**

```powershell
git add src/visual/gridAppearance.ts test/gridAppearance.test.ts
git commit -m "feat: define bounded glass pulse lighting"
```

### Task 2: Define deterministic music-reactive ribbon data

**Files:**
- Create: `src/visual/stageRibbons.ts`
- Create: `test/stageRibbons.test.ts`

- [ ] **Step 1: Write failing ribbon tests**

Create the following focused assertions:

```ts
expect(STAGE_RIBBON_COUNT).toBe(7);
expect(createStageRibbonSeed(3)).toEqual(createStageRibbonSeed(3));
expect(createStageRibbonSeed(3)).not.toEqual(createStageRibbonSeed(4));

const idle = sampleStageRibbonResponse(0, 0, 0, 0);
const bass = sampleStageRibbonResponse(1, 0, 0, 0);
const mid = sampleStageRibbonResponse(0, 1, 0, 0);
const treble = sampleStageRibbonResponse(0, 0, 1, 0);
expect(bass.width).toBeGreaterThan(idle.width);
expect(mid.speed).toBeGreaterThan(idle.speed);
expect(treble.shimmer).toBeGreaterThan(idle.shimmer);
for (const value of Object.values(sampleStageRibbonResponse(9, 9, 9, 9))) {
  expect(Number.isFinite(value)).toBe(true);
}
```

- [ ] **Step 2: Run the new test and verify red state**

Run: `npx vitest run test/stageRibbons.test.ts`

Expected: FAIL because `src/visual/stageRibbons.ts` does not exist.

- [ ] **Step 3: Implement ribbon seeds and response sampling**

Create:

```ts
export const STAGE_RIBBON_COUNT = 7;
export const STAGE_RIBBON_SEGMENTS = 24;

export type StageRibbonResponse = {
  width: number;
  speed: number;
  bend: number;
  shimmer: number;
  opacity: number;
};

export function createStageRibbonSeed(index: number): StageRibbonSeed;
export function sampleStageRibbonResponse(
  bass: number,
  mid: number,
  treble: number,
  beat: number
): StageRibbonResponse;
```

Use bounded ranges: width `0.72..1.28`, speed `0.08..0.72`, bend `0.08..0.42`, shimmer `0.08..0.48`, opacity `0.12..0.42`. Reuse the existing ice-blue, cyan, blue-purple palette with one muted orange-purple accent.

- [ ] **Step 4: Run the ribbon test and verify green state**

Run: `npx vitest run test/stageRibbons.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit the ribbon model**

```powershell
git add src/visual/stageRibbons.ts test/stageRibbons.test.ts
git commit -m "feat: model music-reactive stage ribbons"
```

### Task 3: Connect pulse light attributes and pooled top glows

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing rendering-contract tests**

Add assertions that exported render configuration reports fixed reusable resources:

```ts
expect(getPulseLightRenderConfig()).toEqual({
  instanceAttributes: 2,
  maxTopGlows: 24,
  perFrameObjectCreation: 0
});
```

- [ ] **Step 2: Run the contract test and verify red state**

Run: `npx vitest run test/particleDirector.test.ts`

Expected: FAIL because `getPulseLightRenderConfig` does not exist.

- [ ] **Step 3: Add fixed pulse-light buffers and render config**

In `ParticleDirector`, add preallocated arrays for `pulseGlow` and `pulseHue`, attach them as dynamic instanced attributes, and export:

```ts
export function getPulseLightRenderConfig() {
  return { instanceAttributes: 2, maxTopGlows: 24, perFrameObjectCreation: 0 } as const;
}
```

Create a fixed-capacity instanced top-glow mesh or point pool once in the constructor and release it in `dispose()`.

- [ ] **Step 4: Drive pulse buffers from the existing neighborhood**

During the existing grid loop:

```ts
const pulse = clampFinite(this.localPulseNeighborhood[index], 0, 1);
this.pulseGlow[index] = pulse;
this.pulseHue[index] = stablePulseHue(index);
```

Update both attributes once per frame. Populate at most 24 top glows from the strongest active centers, reusing matrices and colors. Center glows use the full bounded value, while neighborhood lighting remains inside the terrain shader.

- [ ] **Step 5: Extend the terrain shader**

Read `pulseGlow` and `pulseHue` in the shader, interpolate the selected two-color pair along column height, and add bounded emissive light strongest near the column center and top. Do not add raw pulse values directly to Bloom.

- [ ] **Step 6: Run focused tests**

Run: `npx vitest run test/gridAppearance.test.ts test/particleDirector.test.ts`

Expected: PASS.

- [ ] **Step 7: Commit pulse-light rendering**

```powershell
git add src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: illuminate local grid pulses"
```

### Task 4: Replace the opaque-looking grid with shared two-layer glass

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Add a failing two-pass contract test**

Add:

```ts
expect(getGlassGridRenderConfig()).toMatchObject({
  passes: 2,
  shellDepthWrite: false,
  sharedInstanceTransforms: true,
  faceOpacity: 0.4,
  edgeOpacity: 0.65
});
```

- [ ] **Step 2: Run the focused test and verify red state**

Run: `npx vitest run test/particleDirector.test.ts`

Expected: FAIL because the current render config and material only describe one grid pass.

- [ ] **Step 3: Create the inner glow pass**

Keep the existing terrain as the outer shell and create one second `InstancedMesh` using the same box geometry and shared instance transform/color attributes. The inner material must use additive blending, `depthWrite: false`, bounded alpha and a slightly smaller cross-section so light reads from within rather than as a duplicate surface.

- [ ] **Step 4: Convert the outer material to angle-dependent alpha**

Replace the constant visual opacity with shader alpha derived from `sampleGlassOpacity` constants:

```glsl
float shellAlpha = mix(0.40, 0.65, fresnel);
shellAlpha *= 0.82 + frostedNoise * 0.18;
vec4 diffuseColor = vec4(diffuse * columnGradient, shellAlpha);
```

Set the shell to `transparent: true`, `depthWrite: false`, premultiplied or normal alpha blending, and keep depth testing enabled. Keep edge and top highlights below white.

- [ ] **Step 5: Share updates and dispose exactly once**

Update instance transforms and colors through shared dynamic attributes, add both passes to the planet group, and ensure `dispose()` releases each distinct material while disposing shared geometry only once.

- [ ] **Step 6: Run focused tests and build**

Run: `npx vitest run test/gridAppearance.test.ts test/particleDirector.test.ts && npm run build`

Expected: tests PASS and Vite build succeeds.

- [ ] **Step 7: Commit the glass rendering change**

```powershell
git add src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: render translucent two-layer glass grid"
```

### Task 5: Render seven flowing light ribbons and synchronized grid pools

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `src/visual/stageDust.ts`
- Modify: `test/particleDirector.test.ts`
- Modify: `test/stageDust.test.ts`

- [ ] **Step 1: Write failing ribbon-render contracts**

Add these rendering-contract assertions:

```ts
expect(getStageRibbonRenderConfig()).toEqual({
  ribbons: 7,
  ribbonDrawCalls: 1,
  solidCones: 0,
  dustRole: 'ambient'
});
expect(getNightStageRenderConfig()).toMatchObject({ visibleLightCones: 0 });
```

Reduce the expected dust visual contribution in `test/stageDust.test.ts` while keeping deterministic seed and fixed capacity behavior.

- [ ] **Step 2: Run ribbon rendering tests and verify red state**

Run: `npx vitest run test/stageRibbons.test.ts test/stageDust.test.ts test/particleDirector.test.ts`

Expected: FAIL because `getStageRibbonRenderConfig` and ribbon resources do not exist.

- [ ] **Step 3: Create the instanced ribbon geometry and shader once**

Create one subdivided vertical plane geometry and one `InstancedMesh` with seven instances. Add per-instance seed and color attributes. The vertex shader bends and twists the plane from `time`, `speed`, `bend` and seed; the fragment shader combines horizontal soft-edge falloff, vertical fade and slow noise. Use additive blending, `depthWrite: false`, `toneMapped: false`, and bounded opacity.

- [ ] **Step 4: Synchronize ribbons with the existing stage-light rig**

For each ribbon, reuse the origin, direction, color and strength already written by `writeStageLightRig`. Update one matrix per ribbon and pass the sampled global width, speed, bend, shimmer and opacity through uniforms. Keep the five real SpotLights for glass highlights, but let the ribbons define the visible path.

- [ ] **Step 5: Add bounded grid landing light**

Pass seven target points and colors into the terrain shader. Compute a soft elliptical distance around each target and add a bounded reflection contribution to the glass shell and inner core. Low frequency may expand the ellipse slightly; overlapping pools use a capped combination.

- [ ] **Step 6: Reduce dust to an ambient role**

Lower base dust alpha and light contribution so roughly 15% of the former particles remain visibly prominent. Keep the existing fixed buffer and one draw call; do not create new dust systems.

- [ ] **Step 7: Dispose ribbon resources and verify focused tests**

Remove the ribbon mesh in `dispose()`, dispose its geometry and material, then run:

`npx vitest run test/stageRibbons.test.ts test/stageDust.test.ts test/particleDirector.test.ts`

Expected: PASS.

- [ ] **Step 8: Commit the light-ribbon stage**

```powershell
git add src/visual/ParticleDirector.ts src/visual/stageDust.ts test/particleDirector.test.ts test/stageDust.test.ts
git commit -m "feat: add flowing ribbon stage lights"
```

### Task 6: Full verification, browser smoke test and delivery

**Files:**
- Verify only; modify code only if a reproduced failure requires a focused fix and regression test.

- [ ] **Step 1: Run all unit tests without nested worktrees**

Run: `npm test -- --exclude '.worktrees/**'`

Expected: all test files and tests pass with zero failures.

- [ ] **Step 2: Run production build and distribution build**

Run: `npm run build` and `npm run dist`.

Expected: both commands exit `0`; report any non-fatal Vite chunk-size warning accurately.

- [ ] **Step 3: Check repository whitespace and scope**

Run: `git diff --check` and `git status --short`.

Expected: no whitespace errors; the user-owned `sea-wave-preview.png` remains untouched.

- [ ] **Step 4: Start the built browser preview**

Restart the exact listener on `127.0.0.1:4175`, then run HTTP checks for `/` and the hashed JavaScript asset.

Expected: both return HTTP `200`.

- [ ] **Step 5: Perform browser smoke and visual checks**

Verify title `Music Show · 声音地形`, exactly one Canvas, visible “添加音乐”, and zero console errors. Inspect idle breathing, transparent glass, visible internal core, flowing ribbons, restrained dust and bounded brightness. If a local audio file is unavailable, report that music-reactive motion was validated through pure-function and render-contract tests rather than claiming a live audio check.

- [ ] **Step 6: Merge verified work locally and report delivery**

Fast-forward the verified feature branch to `master`, rerun tests on the merged root, clean up the owned `.worktrees` directory entry, restart port `4175`, and report the exact `dist/index.html` path and final commit.
