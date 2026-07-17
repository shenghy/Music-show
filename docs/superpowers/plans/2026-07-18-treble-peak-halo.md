# Treble Peak Halo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add continuously retriggered 2–4 point treble peaks that punch upward, emit expanding GPU halo rings at their apex, and fall back without threshold flicker.

**Architecture:** Put all timing, hysteresis, envelope, deterministic hotspot selection, and local-neighborhood lift math in a new allocation-free pure module. `ParticleDirector` owns fixed typed-array peak pools plus one 16-instance ring mesh, advances the pure state each frame, adds local peak lift to terrain height, and updates halo instances without React state.

**Tech Stack:** TypeScript, Three.js, Vitest, Vite

---

## File Structure

- Create `src/visual/treblePulse.ts`: pure gate, envelope, selection, and grid-lift functions.
- Create `test/treblePulse.test.ts`: deterministic unit tests for every pure behavior.
- Modify `src/visual/ParticleDirector.ts`: fixed peak pool, ring instancing, scene update and resource cleanup.
- Modify `test/particleDirector.test.ts`: fixed halo capacity and settings-level integration contract.

### Task 1: Implement the pure treble pulse engine with TDD

**Files:**
- Create: `src/visual/treblePulse.ts`
- Create: `test/treblePulse.test.ts`

- [ ] **Step 1: Write failing gate and peak-count tests**

Create tests importing `advanceTreblePulse` and `createTreblePulseState`:

```ts
it('triggers on entry and repeats every 0.45 seconds while armed', () => {
  const initial = createTreblePulseState();
  const entered = advanceTreblePulse(initial, 0.7, 1, true);
  expect(entered.trigger).toBe(true);
  expect(entered.peakCount).toBe(3);
  expect(advanceTreblePulse(entered.state, 0.7, 1.3, true).trigger).toBe(false);
  expect(advanceTreblePulse(entered.state, 0.7, 1.45, true).trigger).toBe(true);
});

it('uses hysteresis and rearms only below the release threshold', () => {
  const entered = advanceTreblePulse(createTreblePulseState(), 0.8, 1, true);
  const held = advanceTreblePulse(entered.state, 0.4, 1.45, true);
  expect(held.trigger).toBe(true);
  const released = advanceTreblePulse(held.state, 0.3, 1.6, true);
  expect(released.state.active).toBe(false);
  expect(advanceTreblePulse(released.state, 0.51, 2.2, true).trigger).toBe(false);
});
```

Also assert peak counts are 2 at 0.52, 3 at 0.7, and 4 at 0.9, and disabling the effect produces no trigger.

- [ ] **Step 2: Run the new test and verify RED**

Run: `npm test -- --run test/treblePulse.test.ts`

Expected: FAIL because `src/visual/treblePulse.ts` does not exist.

- [ ] **Step 3: Implement the gate state machine**

Create these public contracts and constants:

```ts
export type TreblePulseState = {
  active: boolean;
  lastTriggerAt: number;
  pulseIndex: number;
};

export type TreblePulseDecision = {
  state: TreblePulseState;
  trigger: boolean;
  peakCount: number;
};

export const TREBLE_ATTACK = 0.15;
export const TREBLE_HOLD = 0.06;
export const TREBLE_DECAY = 0.7;
export const TREBLE_HALO_DURATION = 0.5;
```

`advanceTreblePulse` clamps non-finite energy/time, uses engage 0.52, release 0.32 and cooldown 0.45, immediately triggers on inactive-to-active transition, and increments `pulseIndex` only on trigger. It accepts an optional reusable `TreblePulseDecision` target; production always supplies the target so the frame loop does not allocate objects.

- [ ] **Step 4: Write failing envelope, selection, and lift tests**

Add tests for:

```ts
expect(sampleTreblePeakEnvelope(0).lift).toBe(0);
expect(sampleTreblePeakEnvelope(0.15).lift).toBeCloseTo(1, 6);
expect(sampleTreblePeakEnvelope(0.22).halo).toBeGreaterThan(0);
expect(sampleTreblePeakEnvelope(0.92).alive).toBe(false);

const weights = Float32Array.from({ length: 12 * 12 }, (_, index) => index / 143);
const target = new Int32Array(4);
const count = selectTreblePeakIndices(weights, 3, 12, 7, target);
expect(count).toBe(3);
expect(new Set([...target.slice(0, count)]).size).toBe(3);
const selectedAgain = new Int32Array(4);
selectTreblePeakIndices(weights, 3, 12, 7, selectedAgain);
expect(target.slice(0, count)).toEqual(selectedAgain.slice(0, count));

const lift = new Float32Array(12 * 12);
applyTreblePeakLift(lift, 12, 6 * 12 + 6, 1, 9);
expect(lift[6 * 12 + 6]).toBeCloseTo(9, 5);
expect(lift[6 * 12 + 7]).toBeGreaterThan(0);
expect(lift[0]).toBe(0);
```

- [ ] **Step 5: Run focused tests and verify RED**

Run: `npm test -- --run test/treblePulse.test.ts`

Expected: gate tests PASS; envelope/selection/lift tests FAIL because those exports are missing.

- [ ] **Step 6: Implement envelope, deterministic selection, and neighborhood lift**

Implement:

- `sampleTreblePeakEnvelope(age)` with 0.15 attack, 0.06 hold, 0.70 smooth decay; halo starts at age 0.15, expands from scale 0.4 to 3.2, and fades over 0.50 seconds.
- `selectTreblePeakIndices(weights, count, gridSize, seed, target)` that samples deterministic candidates, prefers higher weights, rejects duplicates and centers closer than `gridSize * 0.12`, and writes into the provided `Int32Array`.
- `applyTreblePeakLift(buffer, gridSize, centerIndex, envelope, amplitude)` that updates only a radius `max(2, round(gridSize * 0.04))` bounding box with smooth radial falloff and maximum blending.

Do not allocate arrays inside these functions.

- [ ] **Step 7: Run focused and full tests, then commit**

Run: `npm test -- --run test/treblePulse.test.ts && npm test -- --run`

Expected: all tests PASS.

```powershell
git add src/visual/treblePulse.ts test/treblePulse.test.ts
git commit -m "feat: add treble pulse state engine"
```

### Task 2: Integrate peak lift and GPU halo instances

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write the failing scene-capacity contract test**

Import `getTrebleHaloCapacity` and add:

```ts
it('uses a fixed halo pool large enough for overlapping peak pulses', () => {
  expect(getTrebleHaloCapacity()).toBe(16);
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- --run test/particleDirector.test.ts`

Expected: FAIL because `getTrebleHaloCapacity` is not exported.

- [ ] **Step 3: Add fixed peak and halo resources**

In `ParticleDirector`:

- Export `getTrebleHaloCapacity(): 16` and define `MAX_TREBLE_PEAKS = 16`.
- Add typed arrays for center indices, start times, energies, selected indices, and per-cell pulse lift; initialize inactive start times to `-1`.
- Add one `InstancedMesh<RingGeometry, MeshBasicMaterial>` using additive blending, transparency, `depthWrite: false`, `vertexColors: true`, and `frustumCulled: false`.
- Parent the ring mesh to `planetGroup`, set `count = 0`, and reuse an object/quaternion/color for instance updates.

- [ ] **Step 4: Integrate triggering and local terrain lift**

Before the terrain loop:

1. Advance `advanceTreblePulse` with `features.trebleEnergy`, `elapsedTime`, and `settings.sparksEnabled`.
2. On trigger, combine `sparkleWeights * 0.55 + coastWeights * 0.3 + min(1, heights / 9) * 0.15` into a reusable weight buffer, select 2–4 centers, and write peak records into circular pool slots.
3. Clear `treblePeakLift`, sample every active peak envelope, retire expired peaks, and call `applyTreblePeakLift` for active records using amplitude `7 + energy * 3`.
4. Add `treblePeakLift[index]` to `targetHeight` before damping.

On density rebuild, resize buffers and clear all peak records. When `sparksEnabled` changes from true to false, call one `clearTreblePeaks()` path alongside `clearSparks()`.

- [ ] **Step 5: Update halo matrices and theme colors**

After terrain matrices are updated, iterate active peak records whose envelope halo is positive:

- Position each ring at `frame.position + frame.normal * (SURFACE_OFFSET + heights[center] + 0.08)`.
- Orient ring Z axis to the frame normal.
- Scale it uniformly by envelope `haloScale`.
- Set instance color to the current theme `aurora` color multiplied by halo intensity.
- Set mesh `count` to the number written and mark matrix/color attributes dirty.

Hide all instances when disabled or no halos are active. Dispose halo geometry/material in `dispose()`.

- [ ] **Step 6: Run focused, full, and build verification**

Run: `npm test -- --run test/particleDirector.test.ts test/treblePulse.test.ts && npm test -- --run && npm run build`

Expected: all tests PASS and Vite build succeeds.

- [ ] **Step 7: Commit integration**

```powershell
git add src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: render treble peaks with expanding halos"
```

### Task 3: Browser validation and final production build

**Files:**
- Modify only when bounded visual tuning is necessary: `src/visual/treblePulse.ts`, `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Run fresh production verification**

Run: `npm test -- --run && npm run dist`

Expected: all tests PASS and `dist/index.html` plus hashed CSS/JS assets are generated.

- [ ] **Step 2: Refresh the existing preview**

Serve the feature build at `http://127.0.0.1:4175/`, reload the existing browser tab, and inspect a wide viewport screenshot plus console logs.

- [ ] **Step 3: Verify the animation acceptance criteria**

With high-frequency audio playing, confirm that each pulse creates 2–4 spatially separated local peaks, subsequent pulses relocate them, peaks reach maximum before rings appear, halos expand and fade, and the shallow upward horizon remains unchanged. Disable “高频火花流星” and confirm both sparks and peak halos stop.

- [ ] **Step 4: Apply at most one bounded tuning pass**

Tune only engage/release thresholds, cooldown, peak amplitude, envelope durations, neighborhood radius, or halo scale. Do not change horizon curvature, map generation, themes, player controls, or settings schema. Re-run Task 3 Steps 1–3 after tuning.

- [ ] **Step 5: Commit tuning if source changed**

```powershell
git add src/visual/treblePulse.ts src/visual/ParticleDirector.ts test/treblePulse.test.ts test/particleDirector.test.ts
git commit -m "fix: tune treble peak pulse timing"
```
