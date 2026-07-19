# GPU Spherical Terrain Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore crisp rectangular columns on the spherical horizon and move terrain deformation/color animation from per-column CPU updates to GPU shaders.

**Architecture:** Generate a regular Cartesian grid clipped by a circular surface mask, write static instance transforms once, and drive height/glow from audio uniforms plus a compact impact-event texture. Apply viewport-aware density caps before the existing frame-time quality downgrade.

**Tech Stack:** TypeScript, Three.js, GLSL, React, Vitest, Vite.

---

### Task 1: Lock regular circular sampling and perceptual density

**Files:**
- Modify: `src/visual/sphericalTerrain.ts`
- Create: `src/visual/gpuTerrain.ts`
- Modify: `test/sphericalTerrain.test.ts`
- Create: `test/gpuTerrain.test.ts`

- [ ] Add failing tests proving center rows remain orthogonal, projected spacing is uniform, outside-disc cells have `surfaceMask = 0`, and the active boundary is circular.

```ts
const frames = createHorizonPatchFrames(40, 430);
expect(frames[20 * 40 + 20].surfaceMask).toBe(1);
expect(frames[0].surfaceMask).toBe(0);
const active = frames.filter((frame) => frame.surfaceMask === 1);
expect(new Set(active.slice(0, 20).map((frame) => frame.cellWidth?.toFixed(6))).size).toBe(1);
```
- [ ] Add failing tests proving viewport caps resolve high→low below 760 px, high→medium from 760–1099 px, and preserve high at 1100 px or wider.

```ts
expect(resolveViewportGridDensity('high', 650)).toBe('low');
expect(resolveViewportGridDensity('high', 900)).toBe('medium');
expect(resolveViewportGridDensity('high', 1100)).toBe('high');
```
- [ ] Run `npx vitest run test/sphericalTerrain.test.ts test/gpuTerrain.test.ts` and confirm failures are caused by missing regular sampling and LOD behavior.
- [ ] Implement `surfaceMask` on `SphereFrame`, replace the nonlinear disk mapping inside `createHorizonPatchFrames`, and add `resolveViewportGridDensity`.

```ts
export function resolveViewportGridDensity(requested: GridDensity, width: number): GridDensity;
// x/z come from a regular projected lattice; radius > projectedRadius sets surfaceMask to zero.
```
- [ ] Re-run the focused tests and commit with `feat: regularize circular sphere grid`.

### Task 2: Define the static GPU terrain contract

**Files:**
- Modify: `src/visual/gpuTerrain.ts`
- Modify: `test/gpuTerrain.test.ts`
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] Add failing tests for five static terrain attributes, static instance matrices, zero per-frame column loops, zero dynamic matrix/color bytes, and a 24-wave compact impact texture.

```ts
expect(getGpuTerrainRenderConfig()).toMatchObject({
  instanceMatrixUsage: 'static',
  perFrameColumnLoops: 0,
  perFrameMatrixBytes: 0,
  perFrameColorBytes: 0,
  impactWaveCapacity: 24
});
```
- [ ] Run focused tests and confirm the old dynamic contract fails.
- [ ] Implement typed GPU terrain constants/configuration and attach `gridUv`, `surfaceMask`, `motionSeed`, and `drumheadWeight` as static instanced attributes.

```ts
export const GPU_TERRAIN_IMPACT_WAVES = 24;
export const GPU_TERRAIN_IMPACT_TEXELS_PER_WAVE = 4;
geometry.setAttribute('gridUv', new THREE.InstancedBufferAttribute(gridUv, 2));
geometry.setAttribute('surfaceMask', new THREE.InstancedBufferAttribute(surfaceMask, 1));
geometry.setAttribute('motionSeed', new THREE.InstancedBufferAttribute(motionSeed, 3));
geometry.setAttribute('drumheadWeight', new THREE.InstancedBufferAttribute(drumheadWeight, 1));
```
- [ ] Set terrain instance matrices to `StaticDrawUsage`; remove per-frame instance matrix/color uploads.
- [ ] Re-run focused tests and commit with `perf: move terrain instances to static gpu buffers`.

### Task 3: Move music deformation into the vertex shader

**Files:**
- Modify: `src/visual/gpuTerrain.ts`
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/gpuTerrain.test.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] Add failing tests that the GPU uniform contract includes time, bass, mid, treble, beat, sensitivity, height and speed, and that the shader patch consumes static motion attributes.

```ts
expect(getGpuTerrainRenderConfig().audioUniforms).toEqual([
  'terrainTime', 'audioBass', 'audioMid', 'audioTreble', 'audioBeat',
  'terrainSensitivity', 'terrainHeightScale', 'terrainMotionSpeed'
]);
```
- [ ] Implement shared terrain uniforms and GLSL helpers for breathing, drumhead lift, sparse mid/treble pulses and capped height.

```glsl
float bandEnergy = mix(audioMid, audioTreble, motionSeed.z);
float localPulse = motionSeed.x * bandEnergy * (0.5 + 0.5 * sin(terrainTime * terrainMotionSpeed + motionSeed.y));
float gpuHeight = min(gridMaxHeight, gridBaseHeight + drumheadWeight * audioBass * 3.2 + localPulse * localStretch);
transformed.y *= gpuHeight * surfaceMask;
```
- [ ] Apply identical vertex deformation to the outer crystal shell and inner emissive layer.
- [ ] Replace full-grid CPU height/color loops with uniform updates and a bounded 24-candidate top-glow update.
- [ ] Re-run focused tests and commit with `perf: animate spherical columns in gpu shader`.

### Task 4: Move impact waves and color into a compact GPU texture

**Files:**
- Modify: `src/visual/gpuTerrain.ts`
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/gpuTerrain.test.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] Add failing tests for the impact texture layout, inactive-slot clearing, finite values, and gradient color encoding.

```ts
const data = createGpuImpactTextureData();
writeGpuImpactWave(data, 0, sampleWave);
expect(data).toHaveLength(24 * 4 * 4);
expect([...data].every(Number.isFinite)).toBe(true);
clearGpuImpactTextureData(data);
expect([...data].every((value) => value === 0)).toBe(true);
```
- [ ] Implement a 24×4 RGBA float texture updated from active impact slots/waves only.

```ts
const texture = new THREE.DataTexture(data, 4, GPU_TERRAIN_IMPACT_WAVES, THREE.RGBAFormat, THREE.FloatType);
texture.minFilter = THREE.NearestFilter;
texture.magFilter = THREE.NearestFilter;
texture.needsUpdate = true;
```
- [ ] Decode the texture in GLSL to compute irregular elliptical crest lift, core resonance, impact tint and emissive glow.
- [ ] Keep existing falling beams, point flashes and firework particles, but stop expanding waves into per-column CPU arrays.
- [ ] Re-run focused tests and commit with `perf: drive impact waves from gpu event texture`.

### Task 5: Integrate viewport LOD and visual tuning

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `src/visual/gridAppearance.ts`
- Modify: `src/components/InsightPanel.tsx`
- Modify: `test/gridAppearance.test.ts`
- Modify: `test/insightPanel.test.tsx`

- [ ] Add failing tests for visible column gap, stronger idle relief, and UI text explaining responsive effective density.

```ts
expect(GPU_TERRAIN_APPEARANCE.columnCoverage).toBeGreaterThanOrEqual(0.78);
expect(GPU_TERRAIN_APPEARANCE.columnCoverage).toBeLessThanOrEqual(0.84);
expect(GPU_TERRAIN_APPEARANCE.idleHeight).toBeGreaterThan(0.24);
expect(html).toContain('根据窗口自动控制实际密度');
```
- [ ] Apply viewport density resolution during construction, setting changes and meaningful resize bucket changes.
- [ ] Tune width coverage to 0.78–0.84 and idle height to preserve individually visible columns without excessive brightness.
- [ ] Add a concise responsive-density hint without changing persisted settings.
- [ ] Re-run focused tests and commit with `feat: preserve crisp columns with perceptual lod`.

### Task 6: Verify, review, merge and serve

**Files:**
- Verify: all changed source and test files

- [ ] Run `npm test`, `npm run build`, and `npm run dist` in the isolated worktree.
- [ ] Request independent code review for GPU correctness, resource disposal, visual-density behavior and regression risk.
- [ ] Fix all Critical and Important findings and repeat verification.
- [ ] Preserve the main workspace's existing dirty changes, merge the feature branch, and verify preserved hashes/markers.
- [ ] Repeat `npm test`, `npm run build`, and `npm run dist` in `E:\Code\Music-show`.
- [ ] Restart `http://127.0.0.1:4175/`, verify one canvas, music input, no console/WebGL errors, correct responsive density, and capture a final screenshot for visual inspection.
