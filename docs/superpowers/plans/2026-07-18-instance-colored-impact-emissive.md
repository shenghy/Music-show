# Instance-Colored Impact Emissive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop bass-impact waves from turning white by sourcing their Emissive color from each affected column's dark-amethyst instance color.

**Architecture:** Preserve the existing CPU palette, impact buffers and Three.js instance-color path. Add a render-contract constant in `gridAppearance.ts`, expose it through the existing render-config getter, and replace the single theme-highlight expression in the terrain shell shader with `vColor`.

**Tech Stack:** TypeScript, Three.js shader customization, Vitest, Vite.

---

## File map

- Modify `src/visual/gridAppearance.ts`: declare the impact Emissive source contract.
- Modify `src/visual/ParticleDirector.ts`: expose the contract and use `vColor` in the impact Emissive expression.
- Modify `test/gridAppearance.test.ts`: validate the pure color-source contract.
- Modify `test/particleDirector.test.ts`: validate the renderer reports instance-colored impact Emissive.

### Task 1: Prove the renderer still uses the wrong impact color source

**Files:**
- Modify: `test/gridAppearance.test.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing color-source tests**

Add the expected production contract:

```ts
expect(IMPACT_EMISSIVE_COLOR_SOURCE).toEqual({
  source: 'instanceColor',
  usesThemeHighlight: false,
  extraGpuAttributes: 0
});
```

Extend `getGlassGridRenderConfig()` expectations with:

```ts
impactEmissiveColorSource: 'instanceColor',
impactUsesThemeHighlight: false
```

- [ ] **Step 2: Run focused tests and verify red state**

Run: `npx vitest run test/gridAppearance.test.ts test/particleDirector.test.ts`

Expected: FAIL because `IMPACT_EMISSIVE_COLOR_SOURCE` and the two renderer fields do not exist.

### Task 2: Replace only the impact Emissive color source

**Files:**
- Modify: `src/visual/gridAppearance.ts`
- Modify: `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Add the render contract**

Add to `gridAppearance.ts`:

```ts
export const IMPACT_EMISSIVE_COLOR_SOURCE = Object.freeze({
  source: 'instanceColor' as const,
  usesThemeHighlight: false,
  extraGpuAttributes: 0
});
```

Import it in `ParticleDirector.ts` and add these fields to `getGlassGridRenderConfig()`:

```ts
impactEmissiveColorSource: IMPACT_EMISSIVE_COLOR_SOURCE.source,
impactUsesThemeHighlight: IMPACT_EMISSIVE_COLOR_SOURCE.usesThemeHighlight,
```

- [ ] **Step 2: Change the single Shader expression**

Replace:

```glsl
+ mix(topColor, accentColor, fieldWave) * vImpactGlow * impactEmissive
```

with:

```glsl
+ vColor * vImpactGlow * impactEmissive
```

Do not modify the multiplier, Bloom, opacity, timing, geometry or height expressions.

- [ ] **Step 3: Run focused tests and build**

Run: `npx vitest run test/gridAppearance.test.ts test/particleDirector.test.ts`

Then: `npm run build`

Expected: focused tests PASS and build exits `0`.

- [ ] **Step 4: Audit and commit**

Run `git diff --word-diff=porcelain -- src/visual/gridAppearance.ts src/visual/ParticleDirector.ts` and `git diff --check`.

Expected: the production diff contains only the contract, getter fields and one Shader color-source replacement.

Commit:

```powershell
git add src/visual/gridAppearance.ts src/visual/ParticleDirector.ts test/gridAppearance.test.ts test/particleDirector.test.ts
git commit -m "fix: keep impact emissive on instance color"
```

### Task 3: Full verification and delivery

- [ ] **Step 1: Run all tests and browser build**

Run `npm test -- --exclude '.worktrees/**'` and `npm run dist`.

Expected: zero test failures and successful Vite output. Report the existing chunk-size warning if emitted.

- [ ] **Step 2: Preserve and merge**

Fast-forward the isolated branch to `master`. Preserve the current modified files `README.md`, `src/App.tsx`, `src/components/Playlist.tsx`, `src/styles.css`, `src/vite-env.d.ts` and untracked files `sea-wave-preview.png`, `src/playback/browserLibrary.ts`, `test/browserLibrary.test.ts` byte-for-byte.

- [ ] **Step 3: Restart and smoke-test**

Restart `http://127.0.0.1:4175/`. Confirm the page and hashed JavaScript asset return HTTP `200`, one Canvas and local music controls are present, and the browser reports zero console errors.
