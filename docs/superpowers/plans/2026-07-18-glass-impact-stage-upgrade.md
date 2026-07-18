# Glass Impact Stage Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a denser near-seamless glass-column grid whose impact waves, expanding glow, neighborhood motion, iridescence, and seven-light dust stage respond visibly to live music.

**Architecture:** Keep `ParticleDirector` as the allocation-conscious Three.js orchestrator, while moving all new mapping rules into pure functions under `src/visual`. Add preallocated per-cell TypedArrays and one instanced glow attribute so the GPU shader can render glass and expanding bloom without extra ring meshes.

**Tech Stack:** TypeScript, Vitest, Three.js `InstancedMesh`, `MeshStandardMaterial.onBeforeCompile`, GLSL, Web Audio FFT features, Vite.

---

### Task 1: Music-linked impact height and expanding glow

**Files:**
- Modify: `src/visual/bassImpact.ts`
- Modify: `test/bassImpact.test.ts`

- [ ] **Step 1: Write failing tests for live music strength and glow**

Add tests that import `mixImpactMusicStrength` and assert strong live bass produces a larger result than weak bass, trigger energy contributes 40%, live energy contributes 60%, and invalid inputs stay finite. Extend grid-wave tests to assert `glow` peaks on the wave band and is zero far away.

```ts
expect(mixImpactMusicStrength(0.8, 0.9, 0.8))
  .toBeGreaterThan(mixImpactMusicStrength(0.8, 0.1, 0.1));
expect(sampleBassGridWave(15, 100, 0.5, 1).glow).toBeGreaterThan(0.7);
expect(sampleBassGridWave(45, 100, 0.5, 1).glow).toBe(0);
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run test/bassImpact.test.ts`

Expected: FAIL because `mixImpactMusicStrength` and `BassGridWaveSample.glow` do not exist.

- [ ] **Step 3: Implement bounded strength mixing and glow sampling**

Extend the sample type and function:

```ts
export type BassGridWaveSample = {
  lift: number;
  primary: number;
  secondary: number;
  glow: number;
};

export function mixImpactMusicStrength(
  triggerBass: number,
  liveBass: number,
  beatPulse: number
): number {
  const trigger = clampFinite(triggerBass, 0, 1);
  const live = clampFinite(liveBass, 0, 1);
  const beat = clampFinite(beatPulse, 0, 1);
  return clampFinite(trigger * 0.4 + (live * 0.8 + beat * 0.2) * 0.6, 0, 1);
}
```

Reset `glow` with the other fields and compute it from the brighter primary/secondary band multiplied by `0.55 + strength * 0.75`, clamped to one.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/bassImpact.test.ts`

Expected: all bass-impact tests pass.

- [ ] **Step 5: Commit**

```powershell
git add src/visual/bassImpact.ts test/bassImpact.test.ts
git commit -m "feat: link impact lift and glow to live music"
```

### Task 2: Neighborhood ripple for sparse local motion

**Files:**
- Modify: `src/visual/musicGridMotion.ts`
- Modify: `test/musicGridMotion.test.ts`

- [ ] **Step 1: Write failing neighborhood propagation tests**

Add tests for `writeLocalPulseNeighborhood`. Use a `7 x 7` source with only the center set to one. Assert center remains one, the first ring is near `0.35`, the second ring is near `0.12`, distant cells stay zero, target reuse works, and a corner source never writes outside the array.

```ts
const source = new Float32Array(49);
source[24] = 1;
const target = writeLocalPulseNeighborhood(source, 7, 0, new Float32Array(49));
expect(target[24]).toBeCloseTo(1);
expect(target[25]).toBeCloseTo(0.35);
expect(target[26]).toBeCloseTo(0.12);
expect(target[0]).toBe(0);
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: FAIL because `writeLocalPulseNeighborhood` is missing.

- [ ] **Step 3: Implement allocation-free two-ring propagation**

```ts
export function writeLocalPulseNeighborhood(
  source: ArrayLike<number>,
  gridSize: number,
  elapsed: number,
  target: Float32Array
): Float32Array {
  target.fill(0);
  if (!Number.isInteger(gridSize) || gridSize <= 0) return target;
  const time = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const count = Math.min(source.length, target.length, gridSize * gridSize);
  for (let index = 0; index < count; index += 1) {
    const pulse = clampFinite(source[index], 0, 1);
    if (pulse <= 0) continue;
    const row = Math.floor(index / gridSize);
    const column = index % gridSize;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nextRow = row + dy;
        const nextColumn = column + dx;
        if (nextRow < 0 || nextRow >= gridSize || nextColumn < 0 || nextColumn >= gridSize) continue;
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        const weight = ring === 0 ? 1 : ring === 1 ? 0.35 : 0.12;
        const delayed = pulse * weight * (0.9 + 0.1 * Math.sin(time * 5 - ring * 0.65));
        const targetIndex = nextRow * gridSize + nextColumn;
        target[targetIndex] = Math.max(target[targetIndex], delayed);
      }
    }
  }
  return target;
}
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: all grid-motion tests pass.

- [ ] **Step 5: Commit**

```powershell
git add src/visual/musicGridMotion.ts test/musicGridMotion.test.ts
git commit -m "feat: ripple sparse motion into neighboring cells"
```

### Task 3: High-density near-seamless glass configuration

**Files:**
- Modify: `src/visual/gridAppearance.ts`
- Modify: `test/gridAppearance.test.ts`
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing density and glass-boundary tests**

Assert the grid sizes are `92 / 138 / 184`, width scale is `0.9`, and exported `GLASS_APPEARANCE` values remain bounded.

```ts
expect(getGridSizeForDensity('low')).toBe(92);
expect(getGridSizeForDensity('medium')).toBe(138);
expect(getGridSizeForDensity('high')).toBe(184);
expect(GRID_COLUMN_WIDTH_SCALE).toBe(0.9);
expect(GLASS_APPEARANCE.fresnelStrength).toBeGreaterThan(0);
expect(GLASS_APPEARANCE.iridescenceStrength).toBeLessThanOrEqual(1);
```

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npx vitest run test/gridAppearance.test.ts test/particleDirector.test.ts`

Expected: FAIL on the old density and width values and missing glass configuration.

- [ ] **Step 3: Implement confirmed density and glass constants**

Set `GRID_COLUMN_WIDTH_SCALE = 0.9`, update `GRID_SIZES` in `ParticleDirector`, and add:

```ts
export const GLASS_APPEARANCE = Object.freeze({
  opacity: 0.86,
  fresnelStrength: 0.72,
  topGlow: 0.58,
  iridescenceStrength: 0.68,
  flowSpeed: 0.22
});
```

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/gridAppearance.test.ts test/particleDirector.test.ts`

Expected: both test files pass.

- [ ] **Step 5: Commit**

```powershell
git add src/visual/gridAppearance.ts test/gridAppearance.test.ts src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: densify near-seamless glass grid"
```

### Task 4: Music-reactive seven-light dust stage

**Files:**
- Modify: `src/visual/stageDust.ts`
- Modify: `test/stageDust.test.ts`

- [ ] **Step 1: Write failing light-energy tests**

Extend `writeStageLightRig` calls with a stage-energy object. Assert a loud sample produces higher summed strengths than a quiet sample, directions stay normalized, all seven lights remain present, and colors stay within the analogous palette.

```ts
const quiet = writeStageLightRig(2, 0.6, { volume: 0, mid: 0, treble: 0 }, quietTarget);
const loud = writeStageLightRig(2, 0.6, { volume: 0.9, mid: 0.7, treble: 0.8 }, loudTarget);
expect(sumStrengths(loud)).toBeGreaterThan(sumStrengths(quiet));
```

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npx vitest run test/stageDust.test.ts`

Expected: FAIL because the energy argument is unsupported and strengths do not react to it.

- [ ] **Step 3: Implement bounded stage energy**

Add `StageLightEnergy`, sanitize its three fields, and multiply each light strength by `0.75 + volume * 0.65 + mid * 0.25 + treble * 0.35`, clamped to `1.45`. Preserve target reuse and the eleven-float stride.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npx vitest run test/stageDust.test.ts`

Expected: all stage-dust tests pass.

- [ ] **Step 5: Commit**

```powershell
git add src/visual/stageDust.ts test/stageDust.test.ts
git commit -m "feat: strengthen the tempo-reactive dust stage"
```

### Task 5: Integrate per-cell glow, glass shader, neighborhood motion, and stage light

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing integration-contract tests**

Export and test `getGlassGridRenderConfig()` so the contract proves one instanced terrain mesh, one dynamic glow attribute, no new ring meshes, seven dust lights, and the confirmed glass settings.

```ts
expect(getGlassGridRenderConfig()).toMatchObject({
  terrainMeshes: 1,
  dynamicGlowAttributes: 1,
  impactRingMeshes: 0,
  stageLights: 7,
  widthScale: 0.9
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run test/particleDirector.test.ts`

Expected: FAIL because the render config and dynamic glow contract do not exist.

- [ ] **Step 3: Add preallocated local and impact arrays**

Add `localPulseSource`, `localPulseNeighborhood`, `impactGlow`, and `bassImpactTriggerBass` TypedArrays. Reallocate cell-sized arrays only inside `rebuildTerrain`; reset slot-sized trigger values in `clearBassImpacts` and `retireBassImpact`.

- [ ] **Step 4: Integrate live impact energy and neighborhood motion**

Before the terrain matrix loop, fill `localPulseSource`, call `writeLocalPulseNeighborhood`, and use the propagated value for height. When creating an impact, store `features.bassEnergy`; for each live impact calculate `mixImpactMusicStrength(storedBass, features.bassEnergy, features.beatPulse)` and pass it into `sampleBassGridWave`. Write the maximum wave `glow` into the per-cell `impactGlow` array.

- [ ] **Step 5: Add one instanced glow attribute and glass shader**

Attach `new THREE.InstancedBufferAttribute(this.impactGlow, 1)` as `impactGlow` to the box geometry. Extend the existing shader with `vImpactGlow`, Fresnel edge brightness, top-face milk glow, position-based rainbow flow, and emissive impact energy. Update the attribute once per frame with `needsUpdate = true`; do not add any ring mesh.

Use the confirmed uniforms:

```glsl
float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.2);
float rainbowPhase = vGridPosition.x * 0.08 + vGridPosition.y * 0.05 - time * flowSpeed;
vec3 rainbow = 0.5 + 0.5 * cos(rainbowPhase + vec3(0.0, 2.094, 4.188));
columnGradient = mix(columnGradient, rainbow, iridescenceStrength * (0.18 + fresnel * 0.34));
totalEmissiveRadiance += mix(topColor, accentColor, fieldWave) * vImpactGlow * 2.4;
```

- [ ] **Step 6: Strengthen stage lighting without visible cones**

Pass volume, mid, and treble to `writeStageLightRig`. Increase top/rim light response and animate their positions slowly with tempo. Increase dust point alpha and illumination falloff while preserving the seven-light loop and no visible cone geometry.

- [ ] **Step 7: Make Bloom follow the expanding glow**

Track the maximum per-cell impact glow during the terrain loop and add it to Bloom strength, clamped to the existing performance-safe ceiling. Keep treble and flash contributions.

- [ ] **Step 8: Run focused tests and production build**

Run: `npx vitest run test/particleDirector.test.ts test/bassImpact.test.ts test/musicGridMotion.test.ts test/stageDust.test.ts test/gridAppearance.test.ts`

Run: `npm run build`

Expected: all focused tests pass; TypeScript and Vite build exit zero.

- [ ] **Step 9: Commit**

```powershell
git add src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: render glass columns with music-reactive impact glow"
```

### Task 6: Full verification and browser delivery

**Files:**
- Verify: all `src/visual/*` changes
- Verify: all `test/*` changes
- Preserve: `sea-wave-preview.png`

- [ ] **Step 1: Run full automated verification**

Run: `npx vitest run --exclude '.worktrees/**'`

Run: `npm run dist`

Run: `git diff --check`

Expected: all tests pass, dist build exits zero, and diff check prints no errors. The existing Vite chunk-size warning may remain and must be reported accurately.

- [ ] **Step 2: Start an isolated preview and verify HTTP assets**

Start Vite preview on `127.0.0.1:4176`, request `/` and the generated hashed JavaScript asset, and require HTTP 200 for both.

- [ ] **Step 3: Verify the visual result in the browser**

Open the isolated preview, confirm one WebGL canvas and no console errors, then load a local music file manually if available. Verify visible strong/weak impact height changes, a full glowing expanding wave, richer glass columns, stronger stage dust light, near-seamless density, and neighbor-cell motion.

- [ ] **Step 4: Merge locally and reverify the root preview**

Fast-forward the verified branch to `master`, rerun the full test and dist commands from `E:\Code\Music-show`, restart `http://127.0.0.1:4175/`, and verify page plus hashed asset HTTP 200.

- [ ] **Step 5: Cleanup and report**

Remove only the owned worktree after confirming its resolved path is under `E:\Code\Music-show\.worktrees`. Delete the merged feature branch, preserve `sea-wave-preview.png`, and report the exact URL, dist path, test count, build output, and remaining warnings.
