# Built-in Visual Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the five Chrome-derived visual presets as immutable webpage presets while preserving editable, browser-local personal presets.

**Architecture:** Add a dedicated read-only built-in preset catalog, then expose a merged option model that identifies each item as `builtin` or `user`. Keep the existing version-1 localStorage document and personal CRUD functions; only extend selected-ID validation to accept stable built-in IDs and make the hook/UI enforce built-in permissions.

**Tech Stack:** TypeScript, React 19, Vitest, React DOM server rendering, Vite

---

### Task 1: Add the immutable built-in catalog

**Files:**
- Create: `src/settings/builtInVisualPresets.ts`
- Create: `test/builtInVisualPresets.test.ts`

- [ ] **Step 1: Write the failing catalog test**

Create `test/builtInVisualPresets.test.ts` with assertions for the ordered IDs and every setting in all five presets:

```ts
import { describe, expect, it } from 'vitest';
import { BUILT_IN_VISUAL_PRESETS, findBuiltInVisualPreset } from '../src/settings/builtInVisualPresets';

describe('built-in visual presets', () => {
  it('ships the five browser-derived presets in a stable order', () => {
    expect(BUILT_IN_VISUAL_PRESETS.map(({ id, name }) => ({ id, name }))).toEqual([
      { id: 'builtin:black-green-tech', name: '黑绿科技' },
      { id: 'builtin:black-purple-cool', name: '黑紫酷炫' },
      { id: 'builtin:blue-ocean', name: '蓝色大海' },
      { id: 'builtin:black-gold-rhythm', name: '黑金律动' },
      { id: 'builtin:black-white-forest', name: '黑白森林' }
    ]);
  });

  it('keeps every extracted setting in the black-purple preset', () => {
    expect(findBuiltInVisualPreset('builtin:black-purple-cool')?.settings).toEqual({
      visualIntensity: 0.85, particleQuality: 'medium', sensitivity: 1.3,
      terrainHeight: 0.95, motionSpeed: 1.3, responseRadius: 0.75,
      cameraRotation: true, gridDensity: 'high', ripplesEnabled: true,
      sparksEnabled: true, reactorTheme: 'black', impactColorStart: '#b830f8',
      impactColorEnd: '#bf03b9', pulseColorStart: '#da90ee',
      pulseColorEnd: '#ff6beb', trebleHighlightColor: '#c601ac',
      trebleHighlightThreshold: 0.55
    });
  });
});
```

Add one table assertion for the other four complete setting objects:

```ts
expect(BUILT_IN_VISUAL_PRESETS.filter((preset) => preset.id !== 'builtin:black-purple-cool'))
  .toMatchObject([
    { id: 'builtin:black-green-tech', settings: {
      visualIntensity: 0.85, particleQuality: 'medium', sensitivity: 1.1,
      terrainHeight: 0.9, motionSpeed: 1.2, responseRadius: 0.9,
      cameraRotation: true, gridDensity: 'high', ripplesEnabled: true,
      sparksEnabled: true, reactorTheme: 'techGreen', impactColorStart: '#06e03c',
      impactColorEnd: '#008a3c', pulseColorStart: '#65c88b',
      pulseColorEnd: '#056b19', trebleHighlightColor: '#23a432',
      trebleHighlightThreshold: 0.7
    } },
    { id: 'builtin:blue-ocean', settings: {
      visualIntensity: 0.85, particleQuality: 'medium', sensitivity: 1.5,
      terrainHeight: 1.15, motionSpeed: 1.7, responseRadius: 0.65,
      cameraRotation: true, gridDensity: 'high', ripplesEnabled: true,
      sparksEnabled: true, reactorTheme: 'abyss', impactColorStart: '#b4d2f8',
      impactColorEnd: '#0010f0', pulseColorStart: '#ffffff',
      pulseColorEnd: '#788cf2', trebleHighlightColor: '#77b1fd',
      trebleHighlightThreshold: 0.57
    } },
    { id: 'builtin:black-gold-rhythm', settings: {
      visualIntensity: 0.85, particleQuality: 'medium', sensitivity: 1.2,
      terrainHeight: 1, motionSpeed: 0.8, responseRadius: 0.75,
      cameraRotation: true, gridDensity: 'high', ripplesEnabled: true,
      sparksEnabled: true, reactorTheme: 'black', impactColorStart: '#ff9238',
      impactColorEnd: '#ff830f', pulseColorStart: '#ecbb09',
      pulseColorEnd: '#916403', trebleHighlightColor: '#ffa305',
      trebleHighlightThreshold: 0.7
    } },
    { id: 'builtin:black-white-forest', settings: {
      visualIntensity: 0.85, particleQuality: 'medium', sensitivity: 1.5,
      terrainHeight: 0.95, motionSpeed: 1, responseRadius: 0.55,
      cameraRotation: true, gridDensity: 'medium', ripplesEnabled: true,
      sparksEnabled: true, reactorTheme: 'ricePaper', impactColorStart: '#aaaaac',
      impactColorEnd: '#87858a', pulseColorStart: '#1a1a1a',
      pulseColorEnd: '#fafafa', trebleHighlightColor: '#666666',
      trebleHighlightThreshold: 0.63
    } }
  ]);
```

- [ ] **Step 2: Run the catalog test and verify RED**

Run: `npm test -- test/builtInVisualPresets.test.ts`

Expected: FAIL because `src/settings/builtInVisualPresets.ts` does not exist.

- [ ] **Step 3: Implement the catalog**

Create `src/settings/builtInVisualPresets.ts` with:

```ts
import type { VisualPresetSettings } from './visualPresets.js';

export type BuiltInVisualPreset = Readonly<{
  id: `builtin:${string}`;
  name: string;
  settings: Readonly<VisualPresetSettings>;
}>;

export const BUILT_IN_VISUAL_PRESETS = [
  {
    id: 'builtin:black-green-tech', name: '黑绿科技', settings: {
      visualIntensity: 0.85, particleQuality: 'medium', sensitivity: 1.1,
      terrainHeight: 0.9, motionSpeed: 1.2, responseRadius: 0.9,
      cameraRotation: true, gridDensity: 'high', ripplesEnabled: true,
      sparksEnabled: true, reactorTheme: 'techGreen', impactColorStart: '#06e03c',
      impactColorEnd: '#008a3c', pulseColorStart: '#65c88b', pulseColorEnd: '#056b19',
      trebleHighlightColor: '#23a432', trebleHighlightThreshold: 0.7
    }
  },
  {
    id: 'builtin:black-purple-cool', name: '黑紫酷炫', settings: {
      visualIntensity: 0.85, particleQuality: 'medium', sensitivity: 1.3,
      terrainHeight: 0.95, motionSpeed: 1.3, responseRadius: 0.75,
      cameraRotation: true, gridDensity: 'high', ripplesEnabled: true,
      sparksEnabled: true, reactorTheme: 'black', impactColorStart: '#b830f8',
      impactColorEnd: '#bf03b9', pulseColorStart: '#da90ee', pulseColorEnd: '#ff6beb',
      trebleHighlightColor: '#c601ac', trebleHighlightThreshold: 0.55
    }
  },
  {
    id: 'builtin:blue-ocean', name: '蓝色大海', settings: {
      visualIntensity: 0.85, particleQuality: 'medium', sensitivity: 1.5,
      terrainHeight: 1.15, motionSpeed: 1.7, responseRadius: 0.65,
      cameraRotation: true, gridDensity: 'high', ripplesEnabled: true,
      sparksEnabled: true, reactorTheme: 'abyss', impactColorStart: '#b4d2f8',
      impactColorEnd: '#0010f0', pulseColorStart: '#ffffff', pulseColorEnd: '#788cf2',
      trebleHighlightColor: '#77b1fd', trebleHighlightThreshold: 0.57
    }
  },
  {
    id: 'builtin:black-gold-rhythm', name: '黑金律动', settings: {
      visualIntensity: 0.85, particleQuality: 'medium', sensitivity: 1.2,
      terrainHeight: 1, motionSpeed: 0.8, responseRadius: 0.75,
      cameraRotation: true, gridDensity: 'high', ripplesEnabled: true,
      sparksEnabled: true, reactorTheme: 'black', impactColorStart: '#ff9238',
      impactColorEnd: '#ff830f', pulseColorStart: '#ecbb09', pulseColorEnd: '#916403',
      trebleHighlightColor: '#ffa305', trebleHighlightThreshold: 0.7
    }
  },
  {
    id: 'builtin:black-white-forest', name: '黑白森林', settings: {
      visualIntensity: 0.85, particleQuality: 'medium', sensitivity: 1.5,
      terrainHeight: 0.95, motionSpeed: 1, responseRadius: 0.55,
      cameraRotation: true, gridDensity: 'medium', ripplesEnabled: true,
      sparksEnabled: true, reactorTheme: 'ricePaper', impactColorStart: '#aaaaac',
      impactColorEnd: '#87858a', pulseColorStart: '#1a1a1a', pulseColorEnd: '#fafafa',
      trebleHighlightColor: '#666666', trebleHighlightThreshold: 0.63
    }
  }
] as const satisfies readonly BuiltInVisualPreset[];

export function findBuiltInVisualPreset(id: string): BuiltInVisualPreset | undefined {
  return BUILT_IN_VISUAL_PRESETS.find((preset) => preset.id === id);
}

export function isBuiltInVisualPresetId(id: string): boolean {
  return findBuiltInVisualPreset(id) !== undefined;
}
```

Use the exact values in `docs/superpowers/specs/2026-07-20-built-in-visual-presets-design.md`; do not derive them from mutable defaults.

- [ ] **Step 4: Run the catalog test and verify GREEN**

Run: `npm test -- test/builtInVisualPresets.test.ts`

Expected: PASS with all five exact data rows.

### Task 2: Merge built-in and personal presets with compatibility rules

**Files:**
- Modify: `src/settings/visualPresets.ts`
- Modify: `test/visualPresets.test.ts`

- [ ] **Step 1: Write failing pure-function tests**

Add tests that demand this public model and behavior:

```ts
import { createVisualPresetOptions, selectVisualPreset } from '../src/settings/visualPresets';

it('groups built-ins before personal presets and marks their origins', () => {
  const personal = addVisualPreset(emptyVisualPresetDocument(), '我的舞台', defaultSettings, 'user-1', createdAt);
  const options = createVisualPresetOptions(personal.presets);
  expect(options.slice(0, 5).every((option) => option.origin === 'builtin')).toBe(true);
  expect(options.at(-1)).toMatchObject({ id: 'user-1', displayName: '我的舞台', origin: 'user' });
});

it('hides an identical same-name personal copy without deleting it', () => {
  const builtIn = BUILT_IN_VISUAL_PRESETS[0];
  const personal = addVisualPreset(emptyVisualPresetDocument(), `  ${builtIn.name}  `, builtIn.settings, 'user-1', createdAt);
  const options = createVisualPresetOptions(personal.presets);
  expect(options.filter((option) => option.name === builtIn.name)).toHaveLength(1);
  expect(personal.presets).toHaveLength(1);
});

it('labels a changed same-name personal preset as personal', () => {
  const builtIn = BUILT_IN_VISUAL_PRESETS[0];
  const personal = addVisualPreset(emptyVisualPresetDocument(), builtIn.name, {
    ...builtIn.settings,
    sensitivity: builtIn.settings.sensitivity + 0.1
  }, 'user-1', createdAt);
  expect(createVisualPresetOptions(personal.presets).at(-1)?.displayName).toBe('黑绿科技（个人）');
});

it('persists a valid built-in selected id', () => {
  const selected = selectVisualPreset(emptyVisualPresetDocument(), 'builtin:black-purple-cool');
  expect(selected.selectedPresetId).toBe('builtin:black-purple-cool');
});
```

Extend the storage-loading test so a serialized `selectedPresetId: 'builtin:black-purple-cool'` survives normalization, while an unknown `builtin:` ID becomes `null`.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- test/visualPresets.test.ts`

Expected: FAIL because `createVisualPresetOptions` is missing and built-in IDs are rejected.

- [ ] **Step 3: Implement option merging and built-in ID validation**

Add this public type and functions to `visualPresets.ts`:

```ts
export type VisualPresetOption = {
  id: string;
  name: string;
  displayName: string;
  settings: VisualPresetSettings;
  origin: 'builtin' | 'user';
};

export function visualPresetSettingsEqual(left: VisualPresetSettings, right: VisualPresetSettings): boolean {
  const normalizedLeft = normalizeVisualPresetSettings(left);
  const normalizedRight = normalizeVisualPresetSettings(right);
  return VISUAL_PRESET_FIELDS.every((field) => normalizedLeft[field] === normalizedRight[field]);
}

export function createVisualPresetOptions(personalPresets: readonly VisualPreset[]): VisualPresetOption[] {
  const builtIns = BUILT_IN_VISUAL_PRESETS.map((preset) => ({
    ...preset,
    settings: normalizeVisualPresetSettings(preset.settings),
    displayName: preset.name,
    origin: 'builtin' as const
  }));
  const users = personalPresets.flatMap((preset) => {
    const sameName = BUILT_IN_VISUAL_PRESETS.find((entry) => normalizedNameKey(entry.name) === normalizedNameKey(preset.name));
    if (sameName && visualPresetSettingsEqual(sameName.settings, preset.settings)) return [];
    return [{
      id: preset.id,
      name: preset.name,
      displayName: sameName ? `${preset.name}（个人）` : preset.name,
      settings: preset.settings,
      origin: 'user' as const
    }];
  });
  return [...builtIns, ...users];
}
```

Use `name.trim().toLocaleLowerCase()` for `normalizedNameKey`. Update `selectVisualPreset` and `normalizeVisualPresetDocument` to accept IDs found by `isBuiltInVisualPresetId`, without storing built-ins in `document.presets`.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- test/builtInVisualPresets.test.ts test/visualPresets.test.ts`

Expected: PASS.

### Task 3: Apply immutable built-ins through the hook and grouped UI

**Files:**
- Modify: `src/settings/useVisualPresets.ts`
- Modify: `src/components/PresetControls.tsx`
- Modify: `test/presetControls.test.tsx`

- [ ] **Step 1: Write failing grouped-control tests**

Change the fixture type to `VisualPresetOption[]` and add:

```tsx
it('renders separate built-in and personal groups', () => {
  const html = renderToStaticMarkup(
    <PresetControls {...callbacks} message={null} modified={false}
      presets={options} selectedPresetId="builtin:black-purple-cool" />
  );
  expect(html).toContain('<optgroup label="内置预设">');
  expect(html).toContain('<optgroup label="我的预设">');
});

it('only allows management actions for a selected personal preset', () => {
  const builtInHtml = renderToStaticMarkup(
    <PresetControls {...callbacks} message={null} modified={false}
      presets={options} selectedPresetId="builtin:black-purple-cool" />
  );
  expect(builtInHtml.match(/disabled=""/g)).toHaveLength(3);

  const userHtml = renderToStaticMarkup(
    <PresetControls {...callbacks} message={null} modified={false}
      presets={options} selectedPresetId="user-1" />
  );
  expect(userHtml).not.toContain('disabled=""');
});
```

- [ ] **Step 2: Run component tests and verify RED**

Run: `npm test -- test/presetControls.test.tsx`

Expected: FAIL because the component has no grouped origin model and enables management for every selection.

- [ ] **Step 3: Implement hook option resolution**

In `useVisualPresets.ts`:

```ts
const presets = useMemo(() => createVisualPresetOptions(document.presets), [document.presets]);
const selectedPreset = useMemo(
  () => presets.find((preset) => preset.id === document.selectedPresetId) ?? null,
  [document.selectedPresetId, presets]
);
const selectedPersonalPreset = selectedPreset?.origin === 'user'
  ? document.presets.find((preset) => preset.id === selectedPreset.id) ?? null
  : null;
```

Use `presets` for selection/application. Keep save-as operating on the personal document. Require `selectedPersonalPreset` in overwrite, rename, and delete callbacks so built-ins cannot be mutated even if callbacks are invoked programmatically. Return the merged `presets` array.

- [ ] **Step 4: Implement grouped UI and permissions**

In `PresetControls.tsx`, accept `VisualPresetOption[]`, split by `origin`, render two `<optgroup>` elements, and compute:

```ts
const selectedPreset = presets.find((preset) => preset.id === selectedPresetId);
const canManage = selectedPreset?.origin === 'user';
```

Keep “保存为” always enabled and disable “覆盖”“重命名”“删除” when `!canManage`. Preserve the current modified badge and status message.

- [ ] **Step 5: Run component and preset tests and verify GREEN**

Run: `npm test -- test/presetControls.test.tsx test/visualPresets.test.ts test/insightPanel.test.tsx`

Expected: PASS.

### Task 4: Verify the complete webpage behavior

**Files:**
- Modify only if required by failures: preset-related source and tests listed above

- [ ] **Step 1: Run the full automated test suite**

Run: `npm test`

Expected: all test files and tests pass with no failures.

- [ ] **Step 2: Run the production build**

Run: `npm run build`

Expected: TypeScript succeeds and Vite writes `dist/`. The repository's existing large-chunk warning may remain, but no build error is allowed.

- [ ] **Step 3: Verify browser behavior with clean storage**

Open the production preview in a clean browser context, confirm all five items appear under “内置预设”, select each one, and verify settings update without console errors. Confirm no personal preset is required for the built-ins to appear.

- [ ] **Step 4: Verify compatibility with the existing Chrome localStorage**

Open `http://127.0.0.1:4175/` in the existing Chrome profile. Confirm identical same-name copies are hidden, changed same-name copies show “（个人）”, built-ins cannot be overwritten/renamed/deleted, and “保存为” creates an editable personal copy.

- [ ] **Step 5: Review the final diff**

Run: `git diff --check` and `git diff -- src/settings/builtInVisualPresets.ts src/settings/visualPresets.ts src/settings/useVisualPresets.ts src/components/PresetControls.tsx test/builtInVisualPresets.test.ts test/visualPresets.test.ts test/presetControls.test.tsx`

Expected: no whitespace errors and no changes to playback, FFT, or Three.js behavior.
