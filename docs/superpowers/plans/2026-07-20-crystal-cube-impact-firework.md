# Crystal Cube Impact Firework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the circular impact Point sprites with glowing instanced crystal cubes that reach the screen-top disappearance band and carry a bounded local glow upward through the night sky.

**Architecture:** Add a focused pure cube-motion module for target height, launch speed, fade and rotation. Replace the existing Points firework with one 720-capacity InstancedMesh and a faceted emissive shader, while reusing the current impact event slots, position/velocity arrays and local sky-light resource. Extend the sky envelope so its center follows the cube plume rather than remaining near the impact.

**Tech Stack:** TypeScript, Three.js InstancedMesh, GLSL, Vitest, Vite

---

## File structure

- Create `src/visual/crystalCubeFirework.ts`: pure launch-target, speed, fade, scale and rotation rules.
- Create `test/crystalCubeFirework.test.ts`: numerical behavior and invalid-input coverage.
- Modify `src/visual/fireworkParticles.ts`: update population naming and long-range cube lifetimes.
- Modify `test/fireworkParticles.test.ts`: cube population ratios and limits.
- Modify `src/visual/impactSkyIllumination.ts`: longer plume envelope, vertical travel and trailing decay.
- Modify `test/impactSkyIllumination.test.ts`: moving sky-light behavior.
- Modify `src/visual/ParticleDirector.ts`: replace Points with InstancedMesh, cube shader, screen-top distance solving and sky synchronization.
- Modify `test/particleDirector.test.ts`: render and resource contracts.

### Task 1: Define screen-top cube motion

**Files:**
- Create: `src/visual/crystalCubeFirework.ts`
- Create: `test/crystalCubeFirework.test.ts`

- [ ] **Step 1: Write failing pure-function tests**

```ts
expect(CRYSTAL_CUBE_FIREWORK.capacity).toBe(720);
expect(CRYSTAL_CUBE_FIREWORK.fadeStart).toBe(0.85);
expect(sampleCubeScreenTarget(1)).toBeGreaterThanOrEqual(0.85);
expect(sampleCubeScreenTarget(1)).toBeLessThanOrEqual(1.05);
expect(solveCubeUpwardSpeed(60, 1.6, 6.8)).toBeGreaterThan(0);
expect(sampleCubeVisibility(0.84)).toEqual({ opacity: 1, scale: 1 });
expect(sampleCubeVisibility(1)).toEqual({ opacity: 0, scale: 0 });
expect(Object.values(createCubeRotation(5)).every(Number.isFinite)).toBe(true);
```

- [ ] **Step 2: Run and verify RED**

Run: `npx vitest run test/crystalCubeFirework.test.ts`

Expected: fail because `crystalCubeFirework.ts` does not exist.

- [ ] **Step 3: Implement the bounded pure module**

Export:

```ts
export const CRYSTAL_CUBE_FIREWORK = Object.freeze({
  capacity: 720,
  screenTargetRange: [0.85, 1.05] as const,
  fadeStart: 0.85,
  minimumTravelDistance: 42,
  maximumTravelDistance: 88,
  gravity: 6.8,
  lifetimeRange: [1.45, 1.9] as const
});
```

Implement deterministic `sampleCubeScreenTarget(seed)`, `sampleCubeLifetime(seed, energy)`, `solveCubeUpwardSpeed(distance, life, gravity)`, `sampleCubeVisibility(progress, target?)` and `createCubeRotation(seed, target?)`. Clamp all invalid input and reuse caller targets where supplied.

- [ ] **Step 4: Run and verify GREEN**

Run: `npx vitest run test/crystalCubeFirework.test.ts`

Expected: all cube-motion tests pass.

### Task 2: Update cube populations and moving sky light

**Files:**
- Modify: `src/visual/fireworkParticles.ts`
- Modify: `test/fireworkParticles.test.ts`
- Modify: `src/visual/impactSkyIllumination.ts`
- Modify: `test/impactSkyIllumination.test.ts`

- [ ] **Step 1: Write failing population and sky-travel tests**

Require population kinds `rise`, `burst`, `debris` at ratios `0.70 / 0.20 / 0.10`; rise instances have the longest life and narrowest tangent spread. Require the sky light to remain active for the cube plume plus a `0.4s` tail, and require `sampleImpactSkyVerticalTravel(age)` to increase from zero toward the top band.

```ts
expect(createImpactParticleProfile(0.2, 0.8).kind).toBe('rise');
expect(createImpactParticleProfile(0.75, 0.8).kind).toBe('burst');
expect(createImpactParticleProfile(0.95, 0.8).kind).toBe('debris');
expect(IMPACT_SKY_LIGHT.duration).toBeGreaterThanOrEqual(2.1);
expect(sampleImpactSkyVerticalTravel(1.5)).toBeGreaterThan(sampleImpactSkyVerticalTravel(0.2));
```

- [ ] **Step 2: Run and verify RED**

Run: `npx vitest run test/fireworkParticles.test.ts test/impactSkyIllumination.test.ts`

Expected: fail against the current seed/shard/dust kinds and stationary `0.68s` sky envelope.

- [ ] **Step 3: Implement minimal population and sky updates**

Use the same deterministic profile API but rename kinds and set rise life from `CRYSTAL_CUBE_FIREWORK.lifetimeRange`. Keep total emission `160–210`. Set the sky duration to `2.3s`, plume end near `1.9s`, and release tail to `0.4s`. Add `sampleImpactSkyVerticalTravel(age)` returning a smooth clamped `0–0.62` UV offset and keep strength capped at `0.32`.

- [ ] **Step 4: Run and verify GREEN**

Run: `npx vitest run test/fireworkParticles.test.ts test/impactSkyIllumination.test.ts test/crystalCubeFirework.test.ts`

Expected: all pure tests pass.

### Task 3: Replace Points with a crystal cube InstancedMesh

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing render-contract tests**

Require `getImpactParticleRenderConfig()` to report `geometry: 'BoxGeometry'`, `renderObject: 'InstancedMesh'`, one draw call, 720 instances, no `gl_PointCoord`, and per-instance matrix/color/opacity/brightness attributes. Require the material shader to include `instanceMatrix`, `instanceColor`, faceted normal lighting and a bounded radiance expression.

- [ ] **Step 2: Run and verify RED**

Run: `npx vitest run test/particleDirector.test.ts test/crystalCubeFirework.test.ts`

Expected: fail because the current render object remains Points and uses `gl_PointCoord`.

- [ ] **Step 3: Implement the shared cube geometry and material**

Create one `BoxGeometry(1, 1, 1)` and one transparent ShaderMaterial using normal blending, `depthTest: true`, `depthWrite: false`, `toneMapped: false`, vertex colors and instancing. The vertex shader transforms positions/normals through `instanceMatrix`; the fragment shader combines a dark face floor, one authored key direction and a Fresnel edge, then clamps peak radiance to `1.35`.

- [ ] **Step 4: Replace particle state transport**

Keep the existing fixed arrays for position, velocity, life and colors. Add fixed arrays for rotation axis, angular speed, base size, opacity and brightness. Attach opacity and brightness as `InstancedBufferAttribute`; update only active cube matrices/colors, and set inactive instance scale to zero. Reuse the class dummy Object3D, Vector3, Quaternion and Color instances.

- [ ] **Step 5: Solve launch speed from the screen-top target**

At impact emission, project the impact position and binary-search one local normal travel distance whose projected Y reaches the top disappearance band. Clamp it to `42–88`. Each rise cube multiplies this base distance by its deterministic `0.85–1.05` target and computes:

```ts
initialSpeed = (distance + 0.5 * gravity * life * life) / life;
```

Burst and debris cubes keep shorter distances. The update loop applies rotation and calls `sampleCubeVisibility(progress)` so shrink/fade begins only after `0.85` progress.

- [ ] **Step 6: Move the sky light with the plume**

In `updateImpactSkyLights`, add `sampleImpactSkyVerticalTravel(age)` to the projected center Y, retain the existing radius/strength caps and impact-gradient color, and continue feeding the same uniforms to nearby stars.

- [ ] **Step 7: Update clear and dispose paths**

Clear all new typed arrays, set instance count/state to inactive, clear sky strengths, and dispose the cube geometry/material exactly once. Remove obsolete Point-only velocity/stretch shader attributes and `gl_PointCoord` paths.

- [ ] **Step 8: Run and verify GREEN**

Run: `npx vitest run test/crystalCubeFirework.test.ts test/fireworkParticles.test.ts test/impactSkyIllumination.test.ts test/nightSky.test.ts test/particleDirector.test.ts`

Expected: all targeted tests pass.

### Task 4: Full web verification

**Files:**
- Verify all files above and `dist/`

- [ ] **Step 1: Run the complete suite**

Run: `npm test`

Expected: zero failures.

- [ ] **Step 2: Build and package the static website**

Run: `npm run build` followed by `npm run dist`.

Expected: both commands exit zero and generate a hashed JavaScript asset under `dist/assets/`.

- [ ] **Step 3: Run scoped diff validation**

```powershell
git diff --check -- src/visual/crystalCubeFirework.ts src/visual/fireworkParticles.ts src/visual/impactSkyIllumination.ts src/visual/ParticleDirector.ts test/crystalCubeFirework.test.ts test/fireworkParticles.test.ts test/impactSkyIllumination.test.ts test/particleDirector.test.ts
```

Expected: exit zero. Confirm no music playback, impact frequency, pillar motion, camera or settings code changed.

- [ ] **Step 4: Browser smoke test**

Reload `http://127.0.0.1:4175/`. Verify one WebGL canvas, the local music button, the newest hashed production asset and zero browser log errors. Leave the verified page open.
