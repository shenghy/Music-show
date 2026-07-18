# Bass Impact Double-Layer Glow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a B3-style additive impact ring whose narrow bright core and broad same-color halo travel with every existing bass-impact wave.

**Architecture:** Keep `bassImpact.ts` as the source of wave timing and geometry. Add pure glow sampling in `impactGlowRing.ts`, then let `ParticleDirector` compact active waves into one fixed-capacity `InstancedMesh`; a single shader renders both glow layers and projects the quad vertices back onto the horizon sphere.

**Tech Stack:** TypeScript, Three.js `InstancedMesh`, GLSL `ShaderMaterial`, Vitest, Vite/Electron.

---

## File Structure

- Create `src/visual/impactGlowRing.ts`: constants, bounded sampling and core-color derivation.
- Create `test/impactGlowRing.test.ts`: unit coverage for color, strength, width and invalid inputs.
- Modify `src/visual/ParticleDirector.ts`: render contract, fixed glow pool, per-wave instance updates and disposal.
- Modify `test/particleDirector.test.ts`: render-capacity and material-contract coverage.

### Task 1: Pure Double-Layer Glow Sampling

**Files:**
- Create: `src/visual/impactGlowRing.ts`
- Create: `test/impactGlowRing.test.ts`

- [ ] **Step 1: Write the failing sampling tests**

```ts
import { describe, expect, it } from 'vitest';
import {
  IMPACT_GLOW_CORE_WHITE_MIX,
  mixImpactGlowCoreColor,
  sampleImpactGlowRing
} from '../src/visual/impactGlowRing';

describe('impact double-layer glow', () => {
  it('keeps the halo color and only warms the core toward white', () => {
    expect(mixImpactGlowCoreColor(0x6329b8, 0)).toBe(0x6329b8);
    expect(IMPACT_GLOW_CORE_WHITE_MIX).toBeGreaterThanOrEqual(0.2);
    expect(IMPACT_GLOW_CORE_WHITE_MIX).toBeLessThanOrEqual(0.3);
    expect(mixImpactGlowCoreColor(0x6329b8)).not.toBe(0xffffff);
  });

  it('makes strong bass brighter and wider without exceeding bounds', () => {
    const weak = sampleImpactGlowRing(0.7, 0.2, 0.45);
    const strong = sampleImpactGlowRing(0.7, 1, 0.45);
    expect(strong.coreOpacity).toBeGreaterThan(weak.coreOpacity);
    expect(strong.haloWidth).toBeGreaterThan(weak.haloWidth);
    expect(Object.values(strong).every(Number.isFinite)).toBe(true);
    expect(strong.coreOpacity).toBeLessThanOrEqual(1);
    expect(strong.haloOpacity).toBeLessThanOrEqual(1);
  });

  it('returns a hidden safe sample for invalid or inactive input', () => {
    expect(sampleImpactGlowRing(Number.NaN, Number.POSITIVE_INFINITY, -1)).toEqual({
      coreOpacity: 0,
      haloOpacity: 0,
      coreWidth: 0.035,
      haloWidth: 0.12
    });
  });
});
```

- [ ] **Step 2: Run the test and verify the red state**

Run: `npm test -- --run test/impactGlowRing.test.ts`

Expected: FAIL because `src/visual/impactGlowRing.ts` does not exist.

- [ ] **Step 3: Implement bounded sampling and color derivation**

```ts
export const IMPACT_GLOW_CORE_WHITE_MIX = 0.24;

export type ImpactGlowRingSample = {
  coreOpacity: number;
  haloOpacity: number;
  coreWidth: number;
  haloWidth: number;
};

export function sampleImpactGlowRing(
  surfaceWave: number,
  musicStrength: number,
  ringProgress: number,
  target?: ImpactGlowRingSample
): ImpactGlowRingSample {
  const result = target ?? { coreOpacity: 0, haloOpacity: 0, coreWidth: 0.035, haloWidth: 0.12 };
  const wave = clamp(surfaceWave);
  const strength = clamp(musicStrength);
  const progress = clamp(ringProgress);
  result.coreWidth = 0.035 + strength * 0.018;
  result.haloWidth = 0.12 + strength * 0.07;
  result.coreOpacity = clamp(wave * (0.5 + strength * 0.5) * (1 - progress * 0.18));
  result.haloOpacity = clamp(wave * (0.38 + strength * 0.42) * (1 - progress * 0.1));
  return result;
}

export function mixImpactGlowCoreColor(color: number, whiteMix = IMPACT_GLOW_CORE_WHITE_MIX): number {
  const amount = clamp(whiteMix);
  return mixChannel(color, amount, 16) << 16
    | mixChannel(color, amount, 8) << 8
    | mixChannel(color, amount, 0);
}
```

Include private `clamp` and `mixChannel` helpers that treat non-finite values as zero and mask the input color to 24 bits.

- [ ] **Step 4: Run the focused test and verify green**

Run: `npm test -- --run test/impactGlowRing.test.ts`

Expected: 3 tests pass.

- [ ] **Step 5: Commit the pure sampling unit**

```powershell
git add -- src/visual/impactGlowRing.ts test/impactGlowRing.test.ts
git commit -m "feat: add impact glow sampling"
```

### Task 2: Fixed-Capacity Additive Ring Renderer

**Files:**
- Modify: `test/particleDirector.test.ts`
- Modify: `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Write the failing render-contract test**

Add `getBassImpactGlowRenderConfig` to the imports and assert:

```ts
expect(getBassImpactGlowRenderConfig()).toEqual({
  instances: 24,
  drawCalls: 1,
  layers: 2,
  blending: 'additive',
  depthTest: true,
  depthWrite: false,
  toneMapped: false,
  colorSource: 'impactGradient',
  newPointLights: 0,
  surfaceProjection: 'horizonSphere',
  perFrameObjectCreation: 0
});
```

Update the existing glass-grid contract from `impactRingMeshes: 0` to `impactRingMeshes: 1`.

- [ ] **Step 2: Run the render-contract test and verify the red state**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: FAIL because `getBassImpactGlowRenderConfig` is missing and the ring mesh count is still zero.

- [ ] **Step 3: Add the fixed glow pool and material contract**

In `ParticleDirector.ts`:

```ts
const MAX_BASS_IMPACT_GLOWS = MAX_BASS_IMPACTS * BASS_IMPACT_MAX_WAVES;

export function getBassImpactGlowRenderConfig() {
  return {
    instances: MAX_BASS_IMPACT_GLOWS,
    drawCalls: 1,
    layers: 2,
    blending: 'additive' as const,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    colorSource: 'impactGradient' as const,
    newPointLights: 0,
    surfaceProjection: 'horizonSphere' as const,
    perFrameObjectCreation: 0
  };
}
```

Create one `PlaneGeometry(2, 2, 32, 1)`, attach a four-component `InstancedBufferAttribute` named `instanceGlow` plus a one-component `instanceHaloOpacity`, and create one `InstancedMesh` with capacity 24. `instanceGlow` stores target radius, core width, halo width and core opacity; the second attribute stores halo opacity. The shader must:

```glsl
float radial = length(vUv * 2.0 - 1.0);
float core = 1.0 - smoothstep(vTargetRadius - vCoreWidth, vTargetRadius + vCoreWidth, abs(radial - vTargetRadius));
float halo = 1.0 - smoothstep(vTargetRadius - vHaloWidth, vTargetRadius + vHaloWidth, abs(radial - vTargetRadius));
vec3 coreColor = mix(vImpactColor, vec3(1.0), 0.24);
vec3 color = vImpactColor * halo * vHaloOpacity + coreColor * core * vCoreOpacity;
gl_FragColor = vec4(color, max(halo * vHaloOpacity, core * vCoreOpacity));
```

The vertex shader must project each transformed plane vertex back to `PLANET_RADIUS` before the parent `planetGroup` transform:

```glsl
vec3 tangentPoint = (instanceMatrix * vec4(position, 1.0)).xyz;
vec3 projected = normalize(tangentPoint) * (planetRadius + surfaceOffset);
gl_Position = projectionMatrix * modelViewMatrix * vec4(projected, 1.0);
```

Use `AdditiveBlending`, `depthTest: true`, `depthWrite: false`, `transparent: true`, `toneMapped: false`, and add the mesh to `planetGroup` beside the terrain.

- [ ] **Step 4: Run the render-contract test and verify green**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: the updated render contracts pass.

- [ ] **Step 5: Commit the renderer shell**

```powershell
git add -- src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: add pooled bass impact glow renderer"
```

### Task 3: Drive Glow Instances from Existing Waves

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Add a failing lifecycle contract**

Extend the render contract with:

```ts
expect(getBassImpactGlowRenderConfig()).toMatchObject({
  lifecycleSource: 'bassImpactEnvelope',
  radiusSource: 'ringProgress',
  shapeSource: 'bassImpactWave',
  disposed: true
});
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: FAIL because the lifecycle fields are absent.

- [ ] **Step 3: Compact active waves into the pool each frame**

Add a class-level numeric `bassImpactGlowCount`. At the start of `updateBassImpacts`, reset it to zero. While `writeBassSurfaceWave` already iterates active waves, call a focused helper with the current frame, wave and envelope:

```ts
this.writeBassImpactGlow(
  this.bassImpactGlowCount,
  center,
  wave,
  this.bassImpactWaveEnvelope,
  musicStrength,
  waveColor
);
this.bassImpactGlowCount += 1;
```

`writeBassImpactGlow` must reuse class-level `Vector3`, `Quaternion`, `Matrix4`, `Color` and `ImpactGlowRingSample` objects. It should:

- choose the nearest offset grid frame from `offsetX`/`offsetY`;
- compute radius in world units from `ringProgress`, `gridSize`, `wave.radiusScale` and horizon cell dimensions;
- map `wave.axisY` to the local tangent scale and `wave.axisX` to bitangent scale;
- include `wave.rotation` in the tangent-plane quaternion;
- reserve enough quad extent for `haloWidth` and encode target radius/core width/halo width/opacity in instance attributes;
- call `setMatrixAt` and `setColorAt` using the current `waveColor`;
- skip non-finite, zero-radius or zero-opacity waves.

After all slots, assign `bassImpactGlows.count = bassImpactGlowCount` and mark `instanceMatrix`, `instanceColor`, `instanceGlow` and `instanceHaloOpacity` as needing updates only when active data changed. When ripples are cleared or disabled, set the count to zero.

- [ ] **Step 4: Dispose the new GPU resources**

In `dispose()` call:

```ts
this.bassImpactGlows.geometry.dispose();
this.bassImpactGlows.material.dispose();
```

Add `lifecycleSource`, `radiusSource`, `shapeSource` and `disposed` to `getBassImpactGlowRenderConfig`.

- [ ] **Step 5: Run focused and full automated verification**

Run:

```powershell
npm test -- --run test/impactGlowRing.test.ts test/particleDirector.test.ts
npm test -- --exclude '.worktrees/**'
npm run build
```

Expected: all tests pass, TypeScript compiles, and Vite emits the production bundle.

- [ ] **Step 6: Run packaging and visual smoke checks**

Run: `npm run dist`

Expected: Electron packaging completes and produces the Windows installer in `release/`.

Start the app or browser preview and verify: B3 rings use the configured gradient, the narrow core stays tinted rather than pure white, the broad halo follows each random ellipse, black and tech-green grid themes remain readable, disabling low-frequency ripples removes the rings, and overlapping waves do not persist after expiry.

- [ ] **Step 7: Commit the completed behavior**

```powershell
git add -- src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: drive impact glow from bass waves"
```
