# User-Configured Impact Gradient Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add two persistent color controls that let users define the center-to-edge gradient used by every new bass-impact expansion.

**Architecture:** Extend the existing normalized `AppSettings` object with two canonical hexadecimal strings and render them through native color inputs in `InsightPanel`. Capture the selected pair into the existing fixed impact-slot arrays when an impact triggers, then use a pure RGB interpolation helper with each wave's existing `ringProgress` before writing the dedicated GPU `impactTint`.

**Tech Stack:** React 19, TypeScript, Three.js, Web Audio-driven impact state, Vitest, Vite, browser `localStorage`.

---

### Task 1: Add persistent, validated impact colors

**Files:**
- Modify: `src/types.ts`
- Modify: `src/settings/defaultSettings.ts`
- Modify: `src/settings/visualizerSettings.ts`
- Modify: `test/visualizerSettings.test.ts`
- Modify: `test/browserSettings.test.ts`

- [ ] **Step 1: Write failing settings tests**

Extend the default, normalization, migration, and browser-persistence assertions with the following behavior:

```ts
expect(defaultSettings).toMatchObject({
  impactColorStart: '#24105e',
  impactColorEnd: '#6329b8'
});

expect(normalizeSettings({
  ...defaultSettings,
  impactColorStart: '#12ABef',
  impactColorEnd: '#fedcba'
})).toMatchObject({
  impactColorStart: '#12abef',
  impactColorEnd: '#fedcba'
});

expect(normalizeSettings({
  ...defaultSettings,
  impactColorStart: 'purple',
  impactColorEnd: '#ffff'
})).toMatchObject({
  impactColorStart: defaultSettings.impactColorStart,
  impactColorEnd: defaultSettings.impactColorEnd
});
```

Update the browser storage round-trip test to save non-default valid colors and expect the same normalized pair after loading.

- [ ] **Step 2: Run the focused tests and verify RED**

Run:

```powershell
npm test -- test/visualizerSettings.test.ts test/browserSettings.test.ts
```

Expected: FAIL because `AppSettings` and `defaultSettings` do not expose the two color fields.

- [ ] **Step 3: Add the settings fields and defaults**

Add to `AppSettings`:

```ts
impactColorStart: string;
impactColorEnd: string;
```

Add to `defaultSettings`:

```ts
impactColorStart: '#24105e',
impactColorEnd: '#6329b8',
```

- [ ] **Step 4: Normalize hexadecimal colors independently**

Add both fields to `normalizeSettings()`:

```ts
impactColorStart: hexColorOr(source.impactColorStart, defaultSettings.impactColorStart),
impactColorEnd: hexColorOr(source.impactColorEnd, defaultSettings.impactColorEnd),
```

Add the canonical validator:

```ts
function hexColorOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}
```

- [ ] **Step 5: Run the focused tests and verify GREEN**

Run:

```powershell
npm test -- test/visualizerSettings.test.ts test/browserSettings.test.ts
```

Expected: both test files pass, including malformed and legacy settings fallback.

- [ ] **Step 6: Commit the settings slice**

```powershell
git add -- src/types.ts src/settings/defaultSettings.ts src/settings/visualizerSettings.ts test/visualizerSettings.test.ts test/browserSettings.test.ts
git commit -m "feat: persist impact gradient colors"
```

### Task 2: Add pure center-to-edge color interpolation

**Files:**
- Modify: `src/visual/bassImpact.ts`
- Modify: `test/bassImpact.test.ts`

- [ ] **Step 1: Write a failing interpolation test**

Import `mixBassImpactColor` and add:

```ts
it('interpolates the configured impact color from center to edge', () => {
  expect(mixBassImpactColor(0x24105e, 0x6329b8, 0)).toBe(0x24105e);
  expect(mixBassImpactColor(0x24105e, 0x6329b8, 1)).toBe(0x6329b8);
  expect(mixBassImpactColor(0x000000, 0xffffff, 0.5)).toBe(0x808080);
  expect(mixBassImpactColor(0x24105e, 0x6329b8, -2)).toBe(0x24105e);
  expect(mixBassImpactColor(0x24105e, 0x6329b8, 8)).toBe(0x6329b8);
  expect(mixBassImpactColor(0x24105e, 0x6329b8, Number.NaN)).toBe(0x24105e);
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npm test -- test/bassImpact.test.ts
```

Expected: FAIL because `mixBassImpactColor` is not exported.

- [ ] **Step 3: Implement allocation-free RGB interpolation**

Add to `bassImpact.ts`:

```ts
export function mixBassImpactColor(start: number, end: number, progress: number): number {
  const amount = clampFinite(progress, 0, 1);
  const red = mixColorChannel(start, end, amount, 16);
  const green = mixColorChannel(start, end, amount, 8);
  const blue = mixColorChannel(start, end, amount, 0);
  return red << 16 | green << 8 | blue;
}

function mixColorChannel(start: number, end: number, amount: number, shift: number): number {
  const from = start >> shift & 0xff;
  const to = end >> shift & 0xff;
  return Math.round(from + (to - from) * amount);
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run:

```powershell
npm test -- test/bassImpact.test.ts
```

Expected: all bass-impact tests pass without changing trigger or wave sampling assertions.

- [ ] **Step 5: Commit the interpolation slice**

```powershell
git add -- src/visual/bassImpact.ts test/bassImpact.test.ts
git commit -m "feat: interpolate impact gradient colors"
```

### Task 3: Add the two color controls to the existing console

**Files:**
- Modify: `src/components/InsightPanel.tsx`
- Create: `test/insightPanel.test.tsx`

- [ ] **Step 1: Write a failing server-rendered UI test**

Use React's server renderer so the test does not require a browser DOM:

```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InsightPanel } from '../src/components/InsightPanel';
import { defaultSettings } from '../src/settings/defaultSettings';

it('renders persistent center and edge impact color controls', () => {
  const html = renderToStaticMarkup(
    <InsightPanel
      insight={{
        title: '', artist: '', lyrics: '', summary: '', theme: 'abstract',
        confidence: 0, source: 'fallback'
      }}
      settings={{
        ...defaultSettings,
        impactColorStart: '#123456',
        impactColorEnd: '#abcdef'
      }}
      onSettingsChange={() => undefined}
      onResetSettings={() => undefined}
    />
  );

  expect(html).toContain('aria-label="冲击中心颜色"');
  expect(html).toContain('value="#123456"');
  expect(html).toContain('aria-label="扩散边缘颜色"');
  expect(html).toContain('value="#abcdef"');
});
```

- [ ] **Step 2: Run the UI test and verify RED**

Run:

```powershell
npm test -- test/insightPanel.test.tsx
```

Expected: FAIL because the labels and color inputs do not exist.

- [ ] **Step 3: Add a focused color-control component**

Add this helper inside `InsightPanel.tsx`:

```tsx
function ColorControl({
  label,
  value,
  onChange
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}): ReactElement {
  return (
    <div className="control-section compact-control">
      <label>
        <span>{label}</span>
        <input
          aria-label={label}
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    </div>
  );
}
```

Render the controls immediately before the reactor-theme palette:

```tsx
<ColorControl
  label="冲击中心颜色"
  value={settings.impactColorStart}
  onChange={(impactColorStart) => onSettingsChange({ impactColorStart })}
/>
<ColorControl
  label="扩散边缘颜色"
  value={settings.impactColorEnd}
  onChange={(impactColorEnd) => onSettingsChange({ impactColorEnd })}
/>
```

Reuse existing control classes and native inputs; do not modify `src/styles.css`, which contains user work.

- [ ] **Step 4: Run the UI test and verify GREEN**

Run:

```powershell
npm test -- test/insightPanel.test.tsx
```

Expected: the rendered markup contains both labels and selected color values.

- [ ] **Step 5: Commit the console slice**

```powershell
git add -- src/components/InsightPanel.tsx test/insightPanel.test.tsx
git commit -m "feat: add impact gradient controls"
```

### Task 4: Feed configured colors into new impacts

**Files:**
- Modify: `src/visual/ParticleDirector.ts`
- Modify: `test/particleDirector.test.ts`

- [ ] **Step 1: Write a failing render-contract test**

Export `getBassImpactGradientConfig()` from `ParticleDirector.ts` and first require this behavior:

```ts
expect(getBassImpactGradientConfig()).toEqual({
  startSetting: 'impactColorStart',
  endSetting: 'impactColorEnd',
  capturedPerImpact: true,
  progressSource: 'ringProgress',
  tintPath: 'impactTint'
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npm test -- test/particleDirector.test.ts
```

Expected: FAIL because `getBassImpactGradientConfig()` is not exported.

- [ ] **Step 3: Add the contract and configured color parsing**

Add the getter exactly as asserted and this private parsing helper near other scalar helpers:

```ts
function parseSettingsColor(value: string): number {
  return Number.parseInt(value.slice(1), 16) & 0xffffff;
}
```

Import `mixBassImpactColor`. Remove only the runtime call to `selectBassImpactPalette`; retain the existing palette utility and tests as stable fallback knowledge.

- [ ] **Step 4: Capture the selected pair at impact trigger time**

Inside `decision.trigger`, replace the theme-selected palette with:

```ts
const startColor = parseSettingsColor(this.settings.impactColorStart);
const endColor = parseSettingsColor(this.settings.impactColorEnd);
const ringColor = mixBassImpactColor(startColor, endColor, 0.62);

this.bassImpactStartColors[slot] = startColor;
this.bassImpactEndColors[slot] = endColor;
beamMaterial.uniforms.startColor.value.setHex(startColor);
beamMaterial.uniforms.endColor.value.setHex(endColor);
this.bassImpactLights[slot].color.setHex(ringColor);
```

Because the slot arrays already persist for the event lifetime, changing a setting affects only later impacts.

- [ ] **Step 5: Replace wave alternation with continuous expansion progress**

In `writeBassSurfaceWave()`, replace the even/odd `waveColor` selection with:

```ts
const waveColor = mixBassImpactColor(
  this.bassImpactStartColors[slot],
  this.bassImpactEndColors[slot],
  this.bassImpactWaveEnvelope.ringProgress
);
```

Keep the existing primary/secondary influence comparisons so overlapping waves still choose the strongest affected column without allocating objects.

- [ ] **Step 6: Run focused integration tests and build**

Run:

```powershell
npm test -- test/particleDirector.test.ts test/bassImpact.test.ts test/impactTint.test.ts test/visualizerSettings.test.ts test/browserSettings.test.ts test/insightPanel.test.tsx
npm run build
```

Expected: all focused tests pass and TypeScript/Vite build succeeds.

- [ ] **Step 7: Commit the renderer slice**

```powershell
git add -- src/visual/ParticleDirector.ts test/particleDirector.test.ts
git commit -m "feat: drive impacts with user gradient"
```

### Task 5: Verify, merge, and restart the website

**Files:**
- Verify: all changed source, tests, docs, and generated `dist/`

- [ ] **Step 1: Audit scope and whitespace**

Run:

```powershell
git diff --check master...HEAD
git diff --name-only master...HEAD
```

Confirm the implementation does not modify `src/App.tsx`, `src/styles.css`, impact timing, wave geometry, column height, Bloom, or firework expressions.

- [ ] **Step 2: Run the complete isolated test suite and production distribution build**

Run:

```powershell
npm test -- --exclude '.worktrees/**'
npm run dist
```

Expected: all tests pass and `dist/index.html` plus hashed assets are generated.

- [ ] **Step 3: Perform a WebGL runtime smoke test**

Start the isolated production preview on port 4176. Verify HTTP 200 for the page and hashed JavaScript, one canvas, both color labels, the sound-terrain console, and zero browser console errors.

- [ ] **Step 4: Merge without disturbing user work**

Hash the existing modified/untracked user files, fast-forward merge the feature branch into `master`, and compare hashes. The existing user files must remain byte-identical.

- [ ] **Step 5: Verify the merged workspace**

Run from `E:\Code\Music-show`:

```powershell
npm test -- --exclude '.worktrees/**'
npm run dist
git diff --check
```

Expected: the root workspace, including user-owned browser-library changes, passes all tests and build checks.

- [ ] **Step 6: Restart the delivered preview**

Restart `http://127.0.0.1:4175/`, verify the new hashed asset returns HTTP 200, check one Three.js canvas, both color controls, and zero browser console errors, then preserve the final preview tab for the user.
