# Irregular Impact Explosion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the smooth bubble-like bass impact with a GPU-driven irregular surface explosion, restrained broken crest lighting, a short soft-white heat flash, and a clearly visible pooled particle burst.

**Architecture:** Add one pure deterministic explosion-field sampler and mirror its bounded formulas in the existing terrain shader. Extend the compact impact texture without increasing its size by packing heat intensity into the existing active float, then upgrade the existing fixed particle pool with energy-scaled emission and a soft point-sprite shader. Keep all full-grid height and lighting work on the GPU; CPU sampling remains limited to sparse overlays.

**Tech Stack:** TypeScript, Three.js, GLSL injected through `onBeforeCompile`, Vitest, Vite.

**Safety note:** The root worktree already contains user-owned uncommitted changes, including `ParticleDirector.ts`. Implementation steps must preserve those changes and must not create implementation commits that would accidentally capture unrelated work. Use focused diffs and `git diff --check` as checkpoints.

---

## File map

- Create `src/visual/impactExplosion.ts`: pure deterministic explosion-field math and shared numeric constants.
- Create `test/impactExplosion.test.ts`: distribution, determinism, heat lifetime, glow bounds, and decay tests.
- Modify `src/visual/gpuTerrain.ts`: compact heat packing and CPU sparse-overlay sampling through the new explosion sampler.
- Modify `test/gpuTerrain.test.ts`: compact texture contract and aggregate lift regression tests.
- Modify `src/visual/ParticleDirector.ts`: GLSL mirror, new heat varying, restrained emissive light, full-wave integration, and upgraded particle rendering.
- Modify `src/visual/fireworkParticles.ts`: bounded burst-count and shard/dust profile helpers.
- Modify `test/fireworkParticles.test.ts`: particle-count and two-population bounds.
- Modify `test/particleDirector.test.ts`: shader/resource/per-frame performance contracts.

### Task 1: Pure irregular explosion field

**Files:**
- Create: `src/visual/impactExplosion.ts`
- Create: `test/impactExplosion.test.ts`

- [ ] **Step 1: Write failing deterministic-distribution tests**

Create tests that sample at least 64 cells at the same nominal radial distance:

```ts
const base = {
  centerU: 0.5, centerV: 0.5, progress: 0.55, strength: 0.8,
  radiusScale: 0.32, bandScale: 1, seed: 41,
  mid: 0.6, treble: 0.45
};
const first = sampleImpactExplosionField({ ...base, gridU: 0.5, gridV: 0.66 });
expect(sampleImpactExplosionField({ ...base, gridU: 0.5, gridV: 0.66 })).toEqual(first);
expect(new Set(samples.map((sample) => sample.heightFactor.toFixed(3))).size).toBeGreaterThan(12);
expect(samples.some((sample) => sample.heightFactor >= 1.4)).toBe(true);
expect(samples.some((sample) => sample.heightFactor <= 0.45)).toBe(true);
expect(samples.some((sample) => sample.gapMask < 0.35)).toBe(true);
expect(samples.some((sample) => sample.gapMask > 0.8)).toBe(true);
```

- [ ] **Step 2: Run the new test and verify RED**

Run: `npm test -- --run test/impactExplosion.test.ts`

Expected: FAIL because `impactExplosion.ts` and `sampleImpactExplosionField` do not exist.

- [ ] **Step 3: Implement the stable pure sampler**

Define:

```ts
export const IMPACT_EXPLOSION = {
  angularWarpA: 0.014,
  angularWarpB: 0.008,
  cellJitter: 0.025,
  minimumGap: 0.12,
  maximumHeightFactor: 2,
  crestGlowLimit: 1.35,
  heatProgressEnd: 0.16
} as const;

export type ImpactExplosionSample = {
  lift: number;
  crest: number;
  wake: number;
  glow: number;
  heat: number;
  gapMask: number;
  heightFactor: number;
  brightnessFactor: number;
};

export function stableImpactNoise(x: number, y: number, seed: number): number {
  return 0.5 + 0.5 * Math.sin(x * 1.37 + y * 2.11 + seed * 0.173);
}

export function sampleImpactExplosionField(input: ImpactExplosionInput): ImpactExplosionSample {
  // ellipse axes and rotation use stableImpactNoise
  // warpedDistance = ellipseDistance + angularWarp + cellJitter
  // crest = gaussian-like band * strength * gapMask
  // lift = max(crest * heightFactor, wake * heightFactor * 0.55, coreResonance)
  // glow uses an independent brightness seed and is clamped to crestGlowLimit
  // heat uses the separately supplied heatStrength and the compact spatial core
}
```

Use separate salts for height, brightness, gap, decay, and hot-tip masks. Sanitize every input and reuse one target object when supplied.

- [ ] **Step 4: Add heat and decay tests**

Assert:

```ts
expect(early.heat).toBeGreaterThan(0);
expect(late.heat).toBe(0);
expect(afterFront.wake).toBeGreaterThan(farBehind.wake);
expect(samples.every((sample) => sample.glow >= 0 && sample.glow <= 1.35)).toBe(true);
expect(correlation(heightFactors, brightnessFactors)).toBeLessThan(0.9);
```

- [ ] **Step 5: Run focused tests and verify GREEN**

Run: `npm test -- --run test/impactExplosion.test.ts`

Expected: all new explosion-field tests pass.

### Task 2: Compact heat transport and CPU/GPU shared sampling

**Files:**
- Modify: `src/visual/gpuTerrain.ts`
- Modify: `test/gpuTerrain.test.ts`

- [ ] **Step 1: Write failing compact-packing tests**

Extend the impact input with `heat: number` and assert the second texel alpha packs `1 + heat`:

```ts
writeGpuImpactWave(data, 0, { ...wave, heat: 0.65 });
expect(data[7]).toBeCloseTo(1.65);
expect(readPackedImpactHeat(data[7])).toBeCloseTo(0.65);
```

Also assert zero heat still leaves the wave active with an alpha value of `1`.

- [ ] **Step 2: Run the compact test and verify RED**

Run: `npm test -- --run test/gpuTerrain.test.ts`

Expected: FAIL because heat is not encoded or decoded.

- [ ] **Step 3: Implement compact heat packing**

Add `heat?: number` to `GpuImpactWaveInput`, store `1 + clamp01(heat)`, and decode with:

```ts
export function readPackedImpactHeat(packedActiveHeat: number): number {
  return clamp01(finiteOr(packedActiveHeat, 0) - 1);
}
```

Keep `GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE === 2`; no texture allocation grows.

- [ ] **Step 4: Delegate aggregate lift to the new sampler**

Replace the duplicated ellipse/crest logic inside `sampleGpuImpactLift` with `sampleImpactExplosionField`. For each active wave, decode heat, sample the field, and retain the maximum lift. Extend tests to compare a direct single-wave field result against the packed aggregate result.

- [ ] **Step 5: Run terrain tests and verify GREEN**

Run: `npm test -- --run test/impactExplosion.test.ts test/gpuTerrain.test.ts`

Expected: both files pass and the render config still reports zero full-grid CPU loops and zero per-frame matrix/color bytes.

### Task 3: Mirror the explosion field in the GPU shader

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing shader-contract tests**

Assert the source contains:

```ts
expect(source).toContain('out float impactHeatValue');
expect(source).toContain('float angularWarp');
expect(source).toContain('float gapMask');
expect(source).toContain('float heightFactor');
expect(source).toContain('float wake');
expect(source).toContain('vImpactHeat');
expect(source).not.toContain('for (const frame of this.frames)');
```

Also assert `writeGpuImpactWave` receives a `heat` value derived from the wave-local flash envelope.

- [ ] **Step 2: Run contract tests and verify RED**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: FAIL on the missing irregular-field and heat declarations.

- [ ] **Step 3: Implement the GLSL irregular field**

Inside the existing fixed four-wave loop:

```glsl
float heatStrength = clamp(shape.w - 1.0, 0.0, 1.0);
float theta = atan(rotated.y, rotated.x);
float angularWarp = sin(theta * 7.0 + shape.z * 0.031) * 0.014
  + sin(theta * 13.0 - shape.z * 0.017) * 0.008;
float cellJitter = (gpuTerrainStableNoise(gridUv * vec2(17.0, 23.0), shape.z) - 0.5) * 0.025;
float warpedDistance = max(0.0, distanceToCenter + angularWarp + cellJitter);
float gapNoise = gpuTerrainStableNoise(gridUv * vec2(7.0, 9.0), shape.z + 53.0);
float gapMask = mix(0.12, 1.0, smoothstep(0.22, 0.46, gapNoise));
```

Compute independent height, brightness, decay and hot-tip noises with the same salts used by the pure sampler. Replace uniform crest lift with the maximum of random crest lift, bounded wake, and existing core resonance.

- [ ] **Step 4: Add heat and crest-light varyings**

Extend `sampleGpuTerrain` with `impactHeatValue`, pass it to outer and inner materials as `vImpactHeat`, and add bounded emissive terms:

```glsl
vec3 restrainedHeat = vec3(0.72, 0.82, 1.0) * min(vImpactHeat, 0.82);
totalEmissiveRadiance += restrainedHeat;
```

Keep the user-selected `vImpactTint` for the broken crest. Do not replace it with white.

- [ ] **Step 5: Pack per-wave flash heat**

When calling `writeGpuImpactWave`, pass:

```ts
heat: this.bassImpactWaveEnvelope.flash * musicStrength
```

This uses each delayed wave's own flash window and does not change trigger frequency or duration.

- [ ] **Step 6: Run focused tests and build**

Run: `npm test -- --run test/impactExplosion.test.ts test/gpuTerrain.test.ts test/particleDirector.test.ts && npm run build`

Expected: tests pass; TypeScript and GLSL string construction compile; Vite may retain its existing non-blocking chunk-size warning.

### Task 4: Restore a visible pooled particle explosion

**Files:**
- Modify: `src/visual/fireworkParticles.ts`
- Modify: `test/fireworkParticles.test.ts`
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing burst-profile tests**

Add and test:

```ts
expect(getImpactBurstParticleCount(0)).toBe(110);
expect(getImpactBurstParticleCount(1)).toBe(170);
expect(createImpactParticleProfile(0, 0.8).kind).toBe('shard');
expect(createImpactParticleProfile(0.85, 0.8).kind).toBe('dust');
expect(dust.life).toBeLessThan(shard.life);
expect(dust.outwardScale).toBeLessThan(shard.outwardScale);
```

- [ ] **Step 2: Run particle tests and verify RED**

Run: `npm test -- --run test/fireworkParticles.test.ts`

Expected: FAIL because the burst helpers do not exist.

- [ ] **Step 3: Implement bounded shard/dust profiles**

Use 70% shards and 30% dust. Clamp total emission to `110–170`, shard lifetime to `0.48–0.92s`, dust lifetime to `0.22–0.52s`, and keep both within the existing 720-slot pool.

- [ ] **Step 4: Add per-particle size and soft point-sprite rendering**

Allocate one fixed `Float32Array(MAX_FIREWORK_PARTICLES)` named `fireworkSizes`, add it as a static/dynamic buffer attribute, and replace `PointsMaterial` with a `ShaderMaterial` whose fragment shader draws a soft circular point:

```glsl
vec2 point = gl_PointCoord - vec2(0.5);
float alpha = smoothstep(0.5, 0.12, length(point));
gl_FragColor = vec4(vColor, alpha);
```

The vertex shader uses the size attribute with perspective attenuation. Clear size to zero when a particle dies.

- [ ] **Step 5: Emit the two particle populations**

Use `getImpactBurstParticleCount(energy)`. Shards keep high outward speed and narrower points; dust uses lower outward speed, wider tangent spread, larger soft points, and shorter life. Continue launching from `sampleSparseGpuHeight` so particles emerge from the true GPU-aligned column top.

- [ ] **Step 6: Verify resource and bounded-update contracts**

Assert the particle pool remains 720, no impact creates new geometry/material, the size buffer is reused and disposed with the particle geometry/material, and only the fixed particle buffers receive `needsUpdate`.

- [ ] **Step 7: Run focused tests and build**

Run: `npm test -- --run test/fireworkParticles.test.ts test/particleDirector.test.ts && npm run build`

Expected: all focused tests pass and build succeeds.

### Task 5: Full verification and browser smoke test

**Files:**
- Verify all modified files above.

- [ ] **Step 1: Run all automated tests**

Run: `npm test`

Expected: every Vitest file passes.

- [ ] **Step 2: Build production output**

Run: `npm run build && npm run dist`

Expected: both commands succeed; only the known chunk-size warning is permitted.

- [ ] **Step 3: Check formatting and scope**

Run: `git diff --check` and inspect focused diffs for `impactExplosion`, `gpuTerrain`, `fireworkParticles`, and `ParticleDirector`. Confirm no player, theme, trigger threshold, camera, density, or unrelated user change was altered.

- [ ] **Step 4: Verify the live web app**

Refresh `http://127.0.0.1:4175/` and confirm:

- one WebGL canvas renders;
- local music loading remains present;
- density labels remain `160² / 239² / 319²`;
- no shader compilation or browser console error appears;
- static sphere horizon and idle breathing remain intact.

- [ ] **Step 5: Verify the explosion with music**

Load a bass-forward local WAV/MP3 and confirm the visual sequence: falling beam, 70–100ms restrained white-blue core, visible particle spray, irregular broken crest with varied column heights, restrained purple-blue crest light, staggered decay, and return to ordinary music motion. Confirm no continuous white ring or synchronized bubble-like ellipse remains.

- [ ] **Step 6: Request independent review**

Review GPU/CPU formula parity, compact heat packing, shader loop bounds, particle resource disposal, absence of per-frame full-grid CPU work, and regression risk. Resolve all Critical or Important findings before completion.
