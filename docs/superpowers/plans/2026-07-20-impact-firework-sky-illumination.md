# Impact Firework Sky Illumination Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a seed-rich three-layer firework and bounded local sky illumination to the instant when an existing meteor impact reaches the disc.

**Architecture:** Extend the existing fixed firework particle pool with a deterministic `seed`/`shard`/`dust` profile and screen-velocity attributes. Add a small pure `impactSkyIllumination` module for envelopes and bounded overlap, then feed at most three active impact slots to one reusable background glow shader and the existing night-star shader. Keep the current bass-impact event lifecycle as the sole trigger source.

**Tech Stack:** TypeScript, Three.js, GLSL, Vitest, Vite

---

## File structure

- Modify `src/visual/fireworkParticles.ts`: deterministic three-population counts, launch profile and brightness curve.
- Create `src/visual/impactSkyIllumination.ts`: pure local-sky envelope, radius and bounded overlap rules.
- Modify `src/visual/ParticleDirector.ts`: pooled particle attributes, one sky-glow mesh, impact-slot uniforms, star response and disposal.
- Modify `test/fireworkParticles.test.ts`: three-layer population and upward-seed behavior.
- Create `test/impactSkyIllumination.test.ts`: temporal/spatial sky-light constraints.
- Modify `test/particleDirector.test.ts`: render-resource, shader, trigger and cleanup contracts.

### Task 1: Define the three-layer pooled firework

**Files:**
- Modify: `src/visual/fireworkParticles.ts`
- Modify: `test/fireworkParticles.test.ts`

- [ ] **Step 1: Write failing population and motion tests**

Add tests that require `160`, `185`, and `210` particles at energy `0`, `0.5`, and `1`; classify normalized indices below `0.65` as `seed`, the next `0.22` as `shard`, and the final `0.13` as `dust`; and assert seeds have greater vertical scale and longer life than shards while dust remains shortest and widest.

```ts
expect(getImpactBurstParticleCount(0)).toBe(160);
expect(getImpactBurstParticleCount(0.5)).toBe(185);
expect(getImpactBurstParticleCount(1)).toBe(210);
expect(createImpactParticleProfile(0.2, 0.8).kind).toBe('seed');
expect(createImpactParticleProfile(0.7, 0.8).kind).toBe('shard');
expect(createImpactParticleProfile(0.94, 0.8).kind).toBe('dust');
```

- [ ] **Step 2: Run the tests and verify RED**

Run: `npx vitest run test/fireworkParticles.test.ts`

Expected: fail because the count is still `110–170` and `ImpactParticleProfile.kind` has no `seed` member.

- [ ] **Step 3: Implement the minimal deterministic profile**

Change the profile contract to:

```ts
export type ImpactParticleProfile = {
  kind: 'seed' | 'shard' | 'dust';
  life: number;
  outwardScale: number;
  tangentScale: number;
  sizeScale: number;
  brightnessScale: number;
  stretchScale: number;
};

export function getImpactBurstParticleCount(energy: number): number {
  return Math.round(160 + clampFinite(energy, 0, 1) * 50);
}
```

Use deterministic variation. Seed profiles use approximately `0.82–1.18s` life, `1.08–1.30` outward scale, `0.48–0.82` tangent scale, `1.0–1.35` brightness and `1.5–2.4` stretch. Shards use shorter life and wider tangential spread; dust stays shortest, slowest and largest.

- [ ] **Step 4: Run the tests and verify GREEN**

Run: `npx vitest run test/fireworkParticles.test.ts`

Expected: all firework tests pass.

### Task 2: Define bounded local sky illumination

**Files:**
- Create: `src/visual/impactSkyIllumination.ts`
- Create: `test/impactSkyIllumination.test.ts`

- [ ] **Step 1: Write failing sky-envelope tests**

```ts
expect(sampleImpactSkyEnvelope(0)).toBe(0);
expect(sampleImpactSkyEnvelope(0.08)).toBeGreaterThan(0.7);
expect(sampleImpactSkyEnvelope(0.45)).toBeLessThan(sampleImpactSkyEnvelope(0.16));
expect(sampleImpactSkyEnvelope(0.7)).toBe(0);
expect(sampleImpactSkyRadius(0.08)).toBeLessThan(sampleImpactSkyRadius(0.5));
expect(combineImpactSkyStrength([1, 1, 1])).toBeLessThanOrEqual(1);
expect(sampleImpactSkySpatialFalloff(0)).toBe(1);
expect(sampleImpactSkySpatialFalloff(1.1)).toBe(0);
```

- [ ] **Step 2: Run the tests and verify RED**

Run: `npx vitest run test/impactSkyIllumination.test.ts`

Expected: fail because the new module does not exist.

- [ ] **Step 3: Implement the pure bounded sampler**

Create:

```ts
export const IMPACT_SKY_LIGHT = Object.freeze({
  capacity: 3,
  duration: 0.68,
  attackEnd: 0.08,
  holdEnd: 0.16,
  startRadius: 0.12,
  endRadius: 0.34,
  maximumStrength: 0.32,
  starBrightnessGain: 0.28,
  starSizeGain: 0.18
});
```

Implement finite, clamped functions using `smoothstep`-equivalent interpolation. The envelope rises quickly, holds briefly, then decays with a cubic ease. Overlap combines as `1 - product(1 - strength)` and clamps to one.

- [ ] **Step 4: Run the tests and verify GREEN**

Run: `npx vitest run test/impactSkyIllumination.test.ts`

Expected: all sky illumination tests pass.

### Task 3: Integrate pooled light seeds and the shared sky glow

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing render-contract tests**

Require the particle render config to report one 720-capacity pool, three populations, velocity/stretch attributes and no per-impact creation. Require a sky-light config with one mesh, three uniform slots, no React state updates, current impact colors, and explicit disposal. Assert the particle vertex/fragment shader contains velocity-directed stretch and soft bounded radiance, while the night-star shader contains local light centers, radii, colors and strengths.

- [ ] **Step 2: Run the tests and verify RED**

Run: `npx vitest run test/particleDirector.test.ts test/fireworkParticles.test.ts test/impactSkyIllumination.test.ts`

Expected: fail because the render contract and sky-glow resource are absent.

- [ ] **Step 3: Extend the existing particle buffers**

Add fixed `Float32Array` attributes for velocity direction, stretch and per-particle brightness. In `emitImpactFireworks`, use profile kind to select narrow high seed trajectories, wider shards or soft dust. Keep `fireworkCursor` as the only allocator and update existing attributes in place.

The point shader projects the velocity direction to view space and shapes `gl_PointCoord` into a short oriented ellipse. Cap output alpha and radiance so the head is bright but the trail remains translucent.

- [ ] **Step 4: Add one reusable background sky-glow mesh**

Create one camera-facing plane/clip-space shader with fixed arrays:

```glsl
uniform vec2 impactSkyCenters[3];
uniform vec3 impactSkyColors[3];
uniform float impactSkyRadii[3];
uniform float impactSkyStrengths[3];
```

For each active light, compute an upward-biased elliptical distance and add `color * falloff * strength`, then compress the combined peak before output. Render behind stars and terrain with additive blending, `depthWrite: false`, `depthTest: false`, and `toneMapped: false`.

- [ ] **Step 5: Synchronize nearby stars**

Pass the same three local light slots to the night-star material. Project star positions, sample the local elliptical falloff in the vertex shader, and apply bounded brightness/size gains. Preserve the existing treble twinkle outside illuminated regions.

- [ ] **Step 6: Drive the light from the impact lifecycle**

When `bassImpactFireworkEmitted[slot]` changes from zero to one, emit particles and start the light from that same impact slot. On each frame, select at most the three strongest active envelopes, project their current impact positions, and update preallocated uniform values. Clearing impacts or disabling the existing particle/meteor setting clears all strengths immediately.

- [ ] **Step 7: Dispose resources**

Dispose the new sky-glow geometry and shader material in `dispose()`. Ensure clear paths zero particle life, new typed arrays and light strengths without allocating replacements.

- [ ] **Step 8: Run targeted tests and verify GREEN**

Run: `npx vitest run test/fireworkParticles.test.ts test/impactSkyIllumination.test.ts test/nightSky.test.ts test/particleDirector.test.ts`

Expected: all targeted tests pass.

### Task 4: Full verification and browser smoke test

**Files:**
- Verify: `src/visual/fireworkParticles.ts`
- Verify: `src/visual/impactSkyIllumination.ts`
- Verify: `src/visual/ParticleDirector.ts`
- Verify: associated tests and production output

- [ ] **Step 1: Run the full test suite**

Run: `npm test`

Expected: all tests pass with zero failures.

- [ ] **Step 2: Build the static website**

Run: `npm run build`

Expected: TypeScript and Vite exit zero and write `dist/index.html` plus hashed assets.

- [ ] **Step 3: Produce the final web distribution**

Run: `npm run dist`

Expected: exit zero; this project intentionally produces a static web build, not an EXE installer.

- [ ] **Step 4: Browser smoke test**

Reload `http://127.0.0.1:4175/`. Verify the current hashed JS asset loads, one WebGL canvas renders, local music controls remain available, and browser logs contain no GLSL, WebGL or JavaScript errors. Leave the verified page open.

- [ ] **Step 5: Inspect only the scoped diff**

Run:

```powershell
git diff --check -- src/visual/fireworkParticles.ts src/visual/impactSkyIllumination.ts src/visual/ParticleDirector.ts test/fireworkParticles.test.ts test/impactSkyIllumination.test.ts test/particleDirector.test.ts
```

Confirm no trigger-frequency, impact-position, wave-height, pillar-highlight, playback, settings or unrelated UI logic changed.
