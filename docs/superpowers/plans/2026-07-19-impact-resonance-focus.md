# Impact Resonance Focus Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Double the impact-wave lift contribution and focus ordinary music pulses inside the newest impact ellipse for four beats with an 80/20 inside/outside core distribution.

**Architecture:** Add allocation-free resonance math to `musicGridMotion.ts`, then let `ParticleDirector` cache one newest-impact ellipse as a typed-array mask. Each frame samples one four-beat envelope and uses it to bias the existing sparse pulse activation and amplitude without React updates or per-frame object creation.

**Tech Stack:** TypeScript, Three.js instanced rendering, Vitest, Vite.

---

## File map

- Modify `src/visual/musicGridMotion.ts`: pure four-beat envelope, deterministic 80/20 activation weight, inside amplitude, and doubled impact-lift scaling.
- Modify `test/musicGridMotion.test.ts`: exact behavior, safety, determinism, and distribution tests.
- Modify `src/visual/ParticleDirector.ts`: cache/update/clear the latest impact ellipse mask and apply the focus to existing pulse samples.
- Modify `test/particleDirector.test.ts`: expose and verify the render integration contract without WebGL test setup.

### Task 1: Pure resonance math

**Files:**
- Modify: `src/visual/musicGridMotion.ts`
- Test: `test/musicGridMotion.test.ts`

- [ ] **Step 1: Write failing tests for the four-beat envelope and doubled impact lift**

Add imports and tests equivalent to:

```ts
expect(sampleImpactResonanceEnvelope(0, 0.5)).toBe(1);
expect(sampleImpactResonanceEnvelope(0.5, 0.5)).toBe(1);
expect(sampleImpactResonanceEnvelope(1.5, 0.5)).toBeGreaterThan(0);
expect(sampleImpactResonanceEnvelope(2, 0.5)).toBe(0);
expect(scaleImpactLift(0.5, 1)).toBeCloseTo(5.8);
expect(scaleImpactLift(1, 1)).toBeCloseTo(11.6);
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: FAIL because the resonance exports do not exist.

- [ ] **Step 3: Implement bounded pure helpers**

Add constants and functions with these signatures:

```ts
export const IMPACT_LIFT_HEIGHT_SCALE = 11.6;

export function sampleImpactResonanceEnvelope(age: number, beatInterval: number): number;
export function isInsideImpactResonance(distance: number, radius: number): boolean;
export function sampleResonanceSparseWeight(
  seedWeight: number,
  inside: boolean,
  insideFraction: number,
  envelope: number
): number;
export function sampleResonanceAmplitude(
  inside: boolean,
  envelope: number,
  musicEnergy: number
): number;
export function scaleImpactLift(lift: number, terrainHeight: number): number;
```

The envelope remains `1` through beat one and uses smoothstep decay to `0` at beat four. At full focus, derive inside/outside activation probabilities from a 16% total core budget so expected active cores are 80% inside and 20% outside. Inside amplitude ranges from `1.8` to `2.0`; outside amplitude remains `1`.

- [ ] **Step 4: Add deterministic distribution and invalid-input tests**

For 10,000 deterministic seeds with a 25% inside mask, count weights greater than `0.02` at envelope `1` and assert the inside share is within `0.78..0.82`. Assert all invalid-input results are finite and bounded.

- [ ] **Step 5: Run tests and commit**

Run: `npx vitest run test/musicGridMotion.test.ts`

Expected: PASS.

Commit:

```powershell
git add src/visual/musicGridMotion.ts test/musicGridMotion.test.ts
git commit -m "feat: define impact resonance focus math"
```

### Task 2: Latest-impact focus integration

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write a failing render-contract test**

Extend `getGlassGridRenderConfig()` expectations with:

```ts
impactLiftMultiplier: 2,
resonanceFocusDistribution: [0.8, 0.2],
resonanceDurationBeats: 4,
resonanceFocusLifetime: 'latestImpactOnly',
perFrameResonanceAllocations: 0
```

- [ ] **Step 2: Run the contract test and verify RED**

Run: `npx vitest run test/particleDirector.test.ts`

Expected: FAIL because the integration contract is absent.

- [ ] **Step 3: Add reusable latest-impact state**

Add scalar fields for resonance start time, beat interval, and inside-cell fraction plus `Uint8Array resonanceInside`. Allocate the mask only in `rebuildTerrain`; reset it in `clearBassImpacts` and disposal paths.

- [ ] **Step 4: Capture the newest main ellipse when an impact triggers**

After `writeBassImpactWaves`, read wave zero and fill `resonanceInside` using the existing allocation-free `sampleEllipticalDistance`. The final ellipse radius is `gridSize * wave.radiusScale`; cache the inside-cell count divided by grid cell count. Store `elapsed` and `decision.beatInterval`. A later impact overwrites these fields and the mask.

- [ ] **Step 5: Bias existing local music pulses**

Compute the resonance envelope once before the terrain loop. For every cell:

```ts
const inside = this.resonanceInside[index] === 1;
const sparseWeight = sampleResonanceSparseWeight(
  this.localMotionWeights[index], inside, this.resonanceInsideFraction, resonanceEnvelope
);
const amplitude = sampleResonanceAmplitude(
  inside, resonanceEnvelope, Math.max(features.midEnergy, features.trebleEnergy)
);
```

Extend `sampleLocalGridPulse` with optional `sparseWeightOverride` and `amplitude` scalar arguments. Preserve the old output exactly when they are omitted. The existing neighborhood propagation then continues to make adjacent columns move at smaller amplitudes.

- [ ] **Step 6: Double only the impact lift contribution**

Replace the inline `bassImpactLift * 5.8 * terrainHeight` expression with `scaleImpactLift(bassImpactLift, terrainHeight)`. Keep the existing final `GRID_MAX_HEIGHT` clamp.

- [ ] **Step 7: Run focused tests and build**

Run:

```powershell
npx vitest run test/musicGridMotion.test.ts test/particleDirector.test.ts test/bassImpact.test.ts
npm run build
```

Expected: all focused tests PASS; TypeScript and Vite build succeed with only the existing chunk-size warning.

- [ ] **Step 8: Commit**

```powershell
git add src/visual/ParticleDirector.ts src/visual/musicGridMotion.ts test/particleDirector.test.ts test/musicGridMotion.test.ts
git commit -m "feat: focus post-impact music resonance"
```

### Task 3: Full verification and live preview

**Files:**
- Verify: `dist/index.html`

- [ ] **Step 1: Run the complete automated verification**

Run:

```powershell
npm test
npm run build
npm run dist
git diff --check
```

Expected: all tests PASS; both builds succeed; `git diff --check` prints nothing. The known Vite chunk-size warning is acceptable.

- [ ] **Step 2: Review the implementation against the spec**

Check that impact colors, ellipse count/speed, fireworks, camera, themes, playback, and settings files are unchanged. Confirm the feature branch diff contains only the four planned source/test files plus this plan.

- [ ] **Step 3: Merge while preserving user changes**

Record SHA-256 hashes of the existing modified/untracked user files before merging. Fast-forward the feature branch into `master`, then repeat the hashes and require exact matches.

- [ ] **Step 4: Restart and smoke-test the webpage**

Restart the static preview at `http://127.0.0.1:4175/`. Verify the page and hashed JS asset return HTTP 200, one WebGL canvas exists, and browser console error count is zero. Leave the player page open for the user.
