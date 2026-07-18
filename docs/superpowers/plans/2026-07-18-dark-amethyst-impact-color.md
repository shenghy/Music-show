# Dark Amethyst Impact Color Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace only the bass-impact color values and white beam core with the approved dark-amethyst palette while preserving all existing behavior and light intensity values.

**Architecture:** Keep palette selection and rendering flow unchanged. Add one exported beam-core color constant beside the existing impact palettes, consume it in the existing beam shader uniform, and validate both palette and render contracts with pure tests.

**Tech Stack:** TypeScript, Three.js, Vitest, Vite.

---

## File map

- Modify `src/visual/bassImpact.ts`: dark-amethyst palette values and beam-core color constant.
- Modify `src/visual/ParticleDirector.ts`: replace the hard-coded white beam core with the exported amethyst color uniform and expose the existing-style render contract.
- Modify `test/bassImpact.test.ts`: palette saturation and color-family boundaries.
- Modify `test/particleDirector.test.ts`: beam-core render contract.

### Task 1: Lock the dark-amethyst color contract

**Files:**
- Modify: `test/bassImpact.test.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write failing palette tests**

Import `BASS_IMPACT_BEAM_CORE` from `bassImpact.ts`. For every theme and twelve consecutive pulses, assert every `start`, `end` and `ring` color has `blue > red`, `blue > green`, maximum channel below `210`, and channel spread above `45`. Assert `BASS_IMPACT_BEAM_CORE` follows the same constraints.

```ts
const isDarkAmethyst = (color: number) => {
  const red = color >> 16 & 0xff;
  const green = color >> 8 & 0xff;
  const blue = color & 0xff;
  return blue > red && blue > green
    && Math.max(red, green, blue) < 210
    && Math.max(red, green, blue) - Math.min(red, green, blue) > 45;
};
```

- [ ] **Step 2: Write the failing beam render-contract test**

Import `getBassImpactBeamColorConfig` from `ParticleDirector.ts` and assert:

```ts
expect(getBassImpactBeamColorConfig()).toEqual({
  core: BASS_IMPACT_BEAM_CORE,
  usesWhiteCore: false
});
```

- [ ] **Step 3: Run focused tests and verify red state**

Run: `npx vitest run test/bassImpact.test.ts test/particleDirector.test.ts`

Expected: FAIL because `BASS_IMPACT_BEAM_CORE` and `getBassImpactBeamColorConfig` do not exist, and current palettes include bright cyan values.

### Task 2: Apply only the approved colors

**Files:**
- Modify: `src/visual/bassImpact.ts`
- Modify: `src/visual/ParticleDirector.ts`

- [ ] **Step 1: Replace impact palette literals**

Use these four color triplets without changing `THEME_PALETTE_OFFSETS`, `selectBassImpactPalette`, timing or geometry:

```ts
export const BASS_IMPACT_BEAM_CORE = 0x6b2bc0;

const IMPACT_PALETTES = [
  { start: 0x24105e, end: 0x6329b8, ring: 0x4a24a8 },
  { start: 0x171052, end: 0x5528bd, ring: 0x7131c6 },
  { start: 0x25146f, end: 0x7a31c4, ring: 0x5c2bb8 },
  { start: 0x10175c, end: 0x4b2aae, ring: 0x8534c7 }
] as const;
```

- [ ] **Step 2: Replace the white beam core**

Add a `coreColor` shader uniform initialized from `BASS_IMPACT_BEAM_CORE`, declare it in the fragment shader, and change:

```glsl
vec3 color = mix(gradient, vec3(1.0), core * 0.82);
```

to:

```glsl
vec3 color = mix(gradient, coreColor, core * 0.82);
```

Add `getBassImpactBeamColorConfig()` returning the constant and `usesWhiteCore: false`. Do not change opacity, light intensity, Bloom, tone mapping or any animation value.

- [ ] **Step 3: Run focused tests and build**

Run: `npx vitest run test/bassImpact.test.ts test/particleDirector.test.ts`

Then run: `npm run build`

Expected: focused tests PASS and build exits `0`.

- [ ] **Step 4: Confirm the change is color-only**

Run:

```powershell
git diff --word-diff=porcelain -- src/visual/bassImpact.ts src/visual/ParticleDirector.ts
git diff --check
```

Expected: production changes consist only of color literals, the beam color uniform and render-contract export. No timing, geometry, height, Bloom or intensity expression changes.

- [ ] **Step 5: Commit implementation**

```powershell
git add src/visual/bassImpact.ts src/visual/ParticleDirector.ts test/bassImpact.test.ts test/particleDirector.test.ts
git commit -m "fix: keep impact light dark amethyst"
```

### Task 3: Full verification and delivery

- [ ] **Step 1: Run all tests**

Run: `npm test -- --exclude '.worktrees/**'`

Expected: all tests pass with zero failures.

- [ ] **Step 2: Build the browser distribution**

Run: `npm run dist`

Expected: exit `0`; retain and report the existing Vite chunk-size warning if emitted.

- [ ] **Step 3: Merge without touching user work**

Fast-forward the isolated feature branch to `master`. Preserve the existing modified files `README.md`, `src/App.tsx`, `src/components/Playlist.tsx`, `src/styles.css`, `src/vite-env.d.ts` and untracked files `sea-wave-preview.png`, `src/playback/browserLibrary.ts`, `test/browserLibrary.test.ts` byte-for-byte.

- [ ] **Step 4: Restart and smoke-test the webpage**

Restart `http://127.0.0.1:4175/`. Verify the page and hashed JavaScript asset return HTTP `200`, the page has one Canvas and local-music controls, and the browser reports zero console errors.
