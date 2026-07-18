# Night Core Stage Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refine the visualizer with softer impact bloom, visible interior glass transmission, a GPU night sky, five synchronized moonlights, and longer music-driven column motion.

**Architecture:** Keep all artistic limits in pure visual configuration modules and add a focused `nightSky.ts` module for deterministic star data. `ParticleDirector` owns the fixed Three.js resources, reuses the seven-light dust rig for five real SpotLights, and extends the existing instanced glass shader rather than adding per-column objects.

**Tech Stack:** TypeScript, Vitest, Three.js, GLSL, Vite, Web Audio FFT features.

---

### Task 1: Softer impact, interior transmission, and stronger local stretch configuration

**Files:**
- Modify: `src/visual/gridAppearance.ts`
- Modify: `test/gridAppearance.test.ts`

- [ ] **Step 1: Write failing visual tuning tests**

Import `VISUAL_RESPONSE` and `sampleInteriorTransmission`. Assert impact emissive is approximately `1.3`, Bloom contribution is `0.28`, local stretch is `4.5`, and stronger bass produces more bounded interior light.

```ts
expect(VISUAL_RESPONSE.impactEmissive).toBeCloseTo(1.3);
expect(VISUAL_RESPONSE.impactBloom).toBeCloseTo(0.28);
expect(VISUAL_RESPONSE.localStretch).toBeCloseTo(4.5);
expect(sampleInteriorTransmission(0.8, 0.7))
  .toBeGreaterThan(sampleInteriorTransmission(0.1, 0.1));
expect(sampleInteriorTransmission(4, Infinity)).toBeLessThanOrEqual(1);
```

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npx vitest run test/gridAppearance.test.ts`

Expected: FAIL because the response configuration and sampler do not exist.

- [ ] **Step 3: Implement bounded response configuration**

```ts
export const VISUAL_RESPONSE = Object.freeze({
  impactEmissive: 1.3,
  impactBloom: 0.28,
  localStretch: 4.5,
  interiorBase: 0.22,
  interiorBass: 0.48,
  interiorVolume: 0.22
});

export function sampleInteriorTransmission(bass: number, volume: number): number {
  const safeBass = clamp(bass);
  const safeVolume = clamp(volume);
  return clamp(
    VISUAL_RESPONSE.interiorBase
      + safeBass * VISUAL_RESPONSE.interiorBass
      + safeVolume * VISUAL_RESPONSE.interiorVolume
  );
}
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/gridAppearance.test.ts`

Expected: all grid appearance tests pass.

- [ ] **Step 5: Commit**

```powershell
git add src/visual/gridAppearance.ts test/gridAppearance.test.ts
git commit -m "feat: tune softer glow and stronger glass motion"
```

### Task 2: Deterministic GPU night sky data

**Files:**
- Create: `src/visual/nightSky.ts`
- Create: `test/nightSky.test.ts`

- [ ] **Step 1: Write failing star seed and twinkle tests**

```ts
expect(NIGHT_SKY_CAPACITY).toBe(900);
const seed = createNightStarSeed(14);
expect(seed).toEqual(createNightStarSeed(14));
expect(seed.x).toBeGreaterThanOrEqual(-1);
expect(seed.x).toBeLessThanOrEqual(1);
expect(seed.y).toBeGreaterThan(0);
expect(sampleStarTwinkle(seed, 2, 0.8)).toBeGreaterThanOrEqual(0);
expect(sampleStarTwinkle(seed, 2, 0.8)).toBeLessThanOrEqual(1);
```

Also assert at least 80% of 200 sampled stars use the cold-white palette branch and all values remain finite.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npx vitest run test/nightSky.test.ts`

Expected: FAIL because `nightSky.ts` is missing.

- [ ] **Step 3: Implement deterministic star data**

Create `NightStarSeed` with `x`, `y`, `z`, `size`, `phase`, `speed`, and `tint`. Use the existing sine-hash pattern, map positions to a sky volume above the horizon, and expose:

```ts
export const NIGHT_SKY_CAPACITY = 900;

export function sampleStarTwinkle(seed: NightStarSeed, elapsed: number, treble: number): number {
  const time = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const high = clamp(treble);
  const wave = 0.5 + 0.5 * Math.sin(time * seed.speed + seed.phase * Math.PI * 2);
  return clamp(0.28 + wave * 0.42 + high * (0.04 + seed.tint * 0.08));
}
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/nightSky.test.ts`

Expected: all night-sky tests pass.

- [ ] **Step 5: Commit**

```powershell
git add src/visual/nightSky.ts test/nightSky.test.ts
git commit -m "feat: add deterministic GPU night sky data"
```

### Task 3: Five bounded moonlight spotlights synchronized to dust paths

**Files:**
- Modify: `src/visual/stageDust.ts`
- Modify: `test/stageDust.test.ts`

- [ ] **Step 1: Write failing moonlight tests**

Import `MOONLIGHT_COUNT`, `MOONLIGHT_COLORS`, and `sampleMoonlightIntensity`. Assert exactly five lights, analogous colors, louder music increases intensity, and every result is finite and capped.

```ts
expect(MOONLIGHT_COUNT).toBe(5);
expect(MOONLIGHT_COLORS).toHaveLength(5);
expect(sampleMoonlightIntensity(0.9, 0.8, 0.7))
  .toBeGreaterThan(sampleMoonlightIntensity(0.1, 0.1, 0));
expect(sampleMoonlightIntensity(Infinity, 4, 4)).toBeLessThanOrEqual(18);
```

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npx vitest run test/stageDust.test.ts`

Expected: FAIL because moonlight configuration is missing.

- [ ] **Step 3: Implement bounded moonlight configuration**

```ts
export const MOONLIGHT_COUNT = 5;
export const MOONLIGHT_COLORS = [0x8ecbff, 0x61d8ff, 0x718cff, 0x9a7dff, 0x62bfff] as const;

export function sampleMoonlightIntensity(volume: number, mid: number, beat: number): number {
  return Math.min(18, 4.2 + clamp(volume) * 6.2 + clamp(mid) * 3.8 + clamp(beat) * 2.2);
}
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/stageDust.test.ts`

Expected: all stage-dust tests pass.

- [ ] **Step 5: Commit**

```powershell
git add src/visual/stageDust.ts test/stageDust.test.ts
git commit -m "feat: define five music-reactive moonlights"
```

### Task 4: Integrate night sky, interior glass light, moonlights, and refined response

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing integration contract tests**

Extend `getGlassGridRenderConfig()` and add `getNightStageRenderConfig()`:

```ts
expect(getGlassGridRenderConfig()).toMatchObject({
  impactEmissive: 1.3,
  impactBloom: 0.28,
  localStretch: 4.5
});
expect(getNightStageRenderConfig()).toEqual({
  starPoints: 900,
  starDrawCalls: 1,
  moonlights: 5,
  visibleLightCones: 0
});
```

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npx vitest run test/particleDirector.test.ts`

Expected: FAIL on the missing night-stage contract and response fields.

- [ ] **Step 3: Create and dispose the GPU night sky**

Create one `THREE.Points<BufferGeometry, ShaderMaterial>` using the 900 deterministic seeds. Add position, size, phase, speed, and tint attributes. The vertex shader keeps stars above the horizon; the fragment shader renders circular soft points. Uniforms are `time`, `treble`, and three cold palette colors. Add the Points to `scene` and dispose geometry/material in `dispose()`.

- [ ] **Step 4: Create and synchronize five real SpotLights**

Create five `THREE.SpotLight` objects plus five targets once in the constructor. Add both to the scene. In `updateStageDust`, map the first five eleven-float dust rig records to light positions and directions, set color from `MOONLIGHT_COLORS`, and calculate intensity with `sampleMoonlightIntensity`. Use angle `0.24`, penumbra `0.76`, distance `95`, decay `1.5`, and no visible geometry.

- [ ] **Step 5: Add interior light uniforms and soften impact**

Extend `GradientTerrainUniforms` with `interiorLight` and `coreColor`. Update `interiorLight` each frame with `sampleInteriorTransmission`. In the glass fragment shader, add stronger base illumination that fades toward the top and mix in rainbow at a higher but capped ratio. Replace the impact emissive multiplier with `VISUAL_RESPONSE.impactEmissive` and the Bloom term with `VISUAL_RESPONSE.impactBloom`.

```glsl
float interiorTransmission = interiorLight * (1.0 - smoothstep(0.08, 1.0, vColumnY));
columnGradient = mix(columnGradient, coreColor, interiorTransmission * 0.58);
columnGradient = mix(columnGradient, rainbow, iridescenceStrength * (0.26 + fresnel * 0.38));
```

- [ ] **Step 6: Increase local stretch and tune damping**

Replace the hard-coded local pulse height coefficient with `VISUAL_RESPONSE.localStretch`. Preserve `GRID_MAX_HEIGHT`. Use the existing damping function, but feed it a larger target so rise is visible without changing idle breathing or neighbor ratios.

- [ ] **Step 7: Update night sky and core light each frame**

Write `time` and `treble` uniforms without allocation. Increase `planetCore.material.emissiveIntensity` from the bounded interior transmission and gently pulse `coreLight`, keeping exposure unchanged.

- [ ] **Step 8: Run focused tests and build**

Run: `npx vitest run test/gridAppearance.test.ts test/nightSky.test.ts test/stageDust.test.ts test/particleDirector.test.ts`

Run: `npm run build`

Expected: all focused tests pass and the production build exits zero.

- [ ] **Step 9: Commit**

```powershell
git add src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: render interior-lit glass under a moonlit star sky"
```

### Task 5: Full verification and browser delivery

**Files:**
- Verify: `src/visual/*`
- Verify: `test/*`
- Preserve: `sea-wave-preview.png`

- [ ] **Step 1: Run fresh verification**

Run: `npx vitest run --exclude '.worktrees/**'`

Run: `npm run dist`

Run: `git diff --check`

Expected: all tests pass, TypeScript/Vite exit zero, and only the existing Vite chunk-size warning may remain.

- [ ] **Step 2: Run an isolated browser smoke test**

Start preview on `127.0.0.1:4176`; require HTTP 200 for the page and hashed JavaScript. Open the page in the browser, confirm one WebGL Canvas, no console errors, visible stars, softer idle glass illumination, and no visible cone geometry.

- [ ] **Step 3: Merge and reverify**

Fast-forward the verified branch to `master`, rerun full tests and `npm run dist`, restart `http://127.0.0.1:4175/`, and require HTTP 200 for page and hashed asset.

- [ ] **Step 4: Cleanup and report**

Remove only the owned worktree after resolving and verifying it is under `E:\Code\Music-show\.worktrees`. Delete the merged feature branch, preserve `sea-wave-preview.png`, keep the final browser page open, and report exact test/build/browser evidence.
