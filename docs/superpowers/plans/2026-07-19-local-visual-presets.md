# Local Visual Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add named, browser-local visual presets while preserving the existing automatically saved working settings and excluding online search, music, playlists, and file permissions.

**Architecture:** Add one pure preset domain/storage module and one focused React control component. `App` owns the selected preset and delegates existing setting application to `updateSettings`; the preset document is independently persisted under `music-show:presets:v1`. All preset values pass through the existing settings normalizer, while an explicit field picker prevents `onlineSearch` from entering a preset.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, browser `localStorage`

---

## File structure

- Create `src/settings/visualPresets.ts`: preset types, visual-field extraction, normalization, comparison, immutable document operations, and guarded browser storage.
- Create `src/components/PresetControls.tsx`: presentational preset selector and management buttons.
- Modify `src/App.tsx`: load preset metadata, apply presets through the existing settings path, and coordinate prompt/confirm/error behavior.
- Modify `src/components/InsightPanel.tsx`: mount the preset controls above the settings scroll area and pass preset props through.
- Modify `src/styles.css`: compact styling for the preset area, status, selector, and action buttons.
- Create `test/visualPresets.test.ts`: pure domain and persistence tests.
- Create `test/presetControls.test.tsx`: server-rendered component contract tests.
- Modify `test/insightPanel.test.tsx`: verify the panel exposes the preset UI without changing existing controls.

### Task 1: Define and normalize visual preset data

**Files:**
- Create: `src/settings/visualPresets.ts`
- Create: `test/visualPresets.test.ts`

- [ ] **Step 1: Write failing tests for the visual field boundary and comparison**

Add tests that call the wished-for API:

```ts
import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../src/settings/defaultSettings';
import {
  extractVisualPresetSettings,
  normalizeVisualPresetSettings,
  visualPresetMatchesSettings
} from '../src/settings/visualPresets';

describe('visual preset settings', () => {
  it('extracts every visual field and excludes online search', () => {
    const preset = extractVisualPresetSettings({ ...defaultSettings, onlineSearch: false });
    expect(preset).not.toHaveProperty('onlineSearch');
    expect(preset).toMatchObject({
      sensitivity: defaultSettings.sensitivity,
      pulseColorStart: defaultSettings.pulseColorStart,
      pulseColorEnd: defaultSettings.pulseColorEnd
    });
    expect(Object.keys(preset)).toHaveLength(16);
  });

  it('normalizes invalid and missing preset fields with visual defaults', () => {
    expect(normalizeVisualPresetSettings({
      sensitivity: 99,
      impactColorStart: 'purple'
    })).toMatchObject({
      sensitivity: 2,
      impactColorStart: defaultSettings.impactColorStart,
      pulseColorStart: defaultSettings.pulseColorStart
    });
  });

  it('compares only normalized visual settings', () => {
    const preset = extractVisualPresetSettings(defaultSettings);
    expect(visualPresetMatchesSettings(preset, { ...defaultSettings, onlineSearch: false })).toBe(true);
    expect(visualPresetMatchesSettings(preset, { ...defaultSettings, terrainHeight: 1.4 })).toBe(false);
  });
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run test/visualPresets.test.ts`

Expected: FAIL because `src/settings/visualPresets.ts` does not exist.

- [ ] **Step 3: Implement the explicit visual settings boundary**

Create `VisualPresetSettings` as a `Pick<AppSettings, ...>` containing exactly these 16 keys:

```ts
export const VISUAL_PRESET_FIELDS = [
  'visualIntensity', 'particleQuality', 'defaultTheme', 'sensitivity',
  'terrainHeight', 'motionSpeed', 'responseRadius', 'cameraRotation',
  'gridDensity', 'ripplesEnabled', 'sparksEnabled', 'reactorTheme',
  'impactColorStart', 'impactColorEnd', 'pulseColorStart', 'pulseColorEnd'
] as const;
```

Implement extraction by assigning every named field, normalize by merging the candidate into `defaultSettings`, calling `normalizeSettings`, then extracting, and compare the 16 normalized values with `every`.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npx vitest run test/visualPresets.test.ts`

Expected: PASS with 3 tests.

- [ ] **Step 5: Commit the pure field boundary**

```powershell
git add src/settings/visualPresets.ts test/visualPresets.test.ts
git commit -m "feat: define visual preset settings"
```

### Task 2: Implement versioned preset document persistence

**Files:**
- Modify: `src/settings/visualPresets.ts`
- Modify: `test/visualPresets.test.ts`

- [ ] **Step 1: Add failing document-operation and storage tests**

Test the following public API with deterministic IDs and timestamps:

```ts
const first = addVisualPreset(emptyVisualPresetDocument(), '  深海紫光  ', defaultSettings, 'preset-1', '2026-07-19T00:00:00.000Z');
expect(first.presets[0]).toMatchObject({ id: 'preset-1', name: '深海紫光' });
expect(first.selectedPresetId).toBe('preset-1');

const overwritten = overwriteVisualPreset(first, 'preset-1', { ...defaultSettings, terrainHeight: 1.5 }, '2026-07-19T01:00:00.000Z');
expect(overwritten.presets[0].createdAt).toBe('2026-07-19T00:00:00.000Z');
expect(overwritten.presets[0].updatedAt).toBe('2026-07-19T01:00:00.000Z');

const renamed = renameVisualPreset(overwritten, 'preset-1', '  夜航  ', '2026-07-19T02:00:00.000Z');
expect(renamed.presets[0].name).toBe('夜航');

const removed = deleteVisualPreset(renamed, 'preset-1');
expect(removed).toEqual(emptyVisualPresetDocument());
```

Also test:

- empty and over-30-character names throw `VisualPresetError` with code `invalid-name`;
- adding preset 51 throws code `limit-reached`;
- `findVisualPresetByName` trims input and matches exact normalized names;
- malformed JSON returns an empty document;
- invalid individual entries are skipped while valid entries survive;
- missing visual fields receive defaults and unknown fields are ignored;
- `saveVisualPresetDocument` writes `music-show:presets:v1` and lets storage write errors propagate;
- selecting a missing ID normalizes to `null`.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npx vitest run test/visualPresets.test.ts`

Expected: FAIL because document types and operations are not exported yet.

- [ ] **Step 3: Implement the versioned document API**

Add:

```ts
export const BROWSER_VISUAL_PRESETS_KEY = 'music-show:presets:v1';
export const MAX_VISUAL_PRESETS = 50;

export type VisualPreset = {
  id: string;
  name: string;
  settings: VisualPresetSettings;
  createdAt: string;
  updatedAt: string;
};

export type VisualPresetDocument = {
  version: 1;
  selectedPresetId: string | null;
  presets: VisualPreset[];
};
```

Implement immutable `addVisualPreset`, `overwriteVisualPreset`, `renameVisualPreset`, `deleteVisualPreset`, `selectVisualPreset`, and `findVisualPresetByName`. Validate names in one `normalizePresetName` function. Implement `loadVisualPresetDocument(storage)` with `try/catch`, per-entry validation, duplicate-ID rejection, and selected-ID cleanup. Implement `saveVisualPresetDocument(storage, document)` without swallowing `setItem` failures so the UI can report them.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npx vitest run test/visualPresets.test.ts`

Expected: PASS with all domain and persistence cases.

- [ ] **Step 5: Commit the preset repository**

```powershell
git add src/settings/visualPresets.ts test/visualPresets.test.ts
git commit -m "feat: persist named visual presets"
```

### Task 3: Add the preset management controls

**Files:**
- Create: `src/components/PresetControls.tsx`
- Create: `test/presetControls.test.tsx`
- Modify: `src/components/InsightPanel.tsx`
- Modify: `test/insightPanel.test.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Write failing presentational component tests**

Render `PresetControls` with two presets and assert:

```ts
expect(html).toContain('aria-label="我的预设"');
expect(html).toContain('<option value="preset-1" selected="">深海紫光</option>');
expect(html).toContain('已修改');
expect(html).toContain('保存为');
expect(html).toContain('覆盖');
expect(html).toContain('重命名');
expect(html).toContain('删除');
```

Render with `selectedPresetId={null}` and assert overwrite, rename, and delete are disabled. Render with an error message and assert `role="status"` contains the message. Extend the existing `InsightPanel` render test with preset props and assert the preset region appears before the existing visual controls.

- [ ] **Step 2: Run component tests and verify RED**

Run: `npx vitest run test/presetControls.test.tsx test/insightPanel.test.tsx`

Expected: FAIL because `PresetControls` and its props do not exist.

- [ ] **Step 3: Implement the focused control component and panel wiring**

Define props:

```ts
type PresetControlsProps = {
  presets: VisualPreset[];
  selectedPresetId: string | null;
  modified: boolean;
  message: string | null;
  onSelect: (id: string | null) => void;
  onSaveAs: () => void;
  onOverwrite: () => void;
  onRename: () => void;
  onDelete: () => void;
};
```

The selector starts with `<option value="">临时配置</option>`. Use ordinary buttons and keep all dialogs out of this presentational component. Add the same preset props to `InsightPanelProps` and render `<PresetControls>` between the readout summary and `.settings-scroll`.

Add compact `.preset-controls`, `.preset-row`, `.preset-actions`, `.preset-status`, and `.preset-message` styles. Reuse the current translucent borders and green accent, keep the area fixed above the scroll, and allow action buttons to wrap on narrow widths.

- [ ] **Step 4: Run component tests and verify GREEN**

Run: `npx vitest run test/presetControls.test.tsx test/insightPanel.test.tsx`

Expected: PASS.

- [ ] **Step 5: Commit the controls**

Because `src/styles.css` already contains unrelated user changes, stage its preset-specific patch carefully together with the new component files and panel changes. Confirm `git diff --cached` contains no restore-library styling before committing.

```powershell
git add src/components/PresetControls.tsx test/presetControls.test.tsx src/components/InsightPanel.tsx test/insightPanel.test.tsx
git add -p src/styles.css
git commit -m "feat: add visual preset controls"
```

### Task 4: Coordinate preset operations in App

**Files:**
- Modify: `src/App.tsx`
- Modify: `test/visualPresets.test.ts`

- [ ] **Step 1: Add failing tests for safe document commits and selection behavior**

Keep the state transition logic in `visualPresets.ts` and add tests proving:

```ts
const selected = selectVisualPreset(document, 'preset-1');
expect(selected.selectedPresetId).toBe('preset-1');
expect(selectVisualPreset(document, 'missing').selectedPresetId).toBeNull();
```

Add a storage whose `setItem` throws and assert the save call throws without mutating the original immutable document. This contract lets `App` save first and update React state only after success.

- [ ] **Step 2: Run the focused test and verify RED if any helper is missing**

Run: `npx vitest run test/visualPresets.test.ts`

Expected: FAIL only for any missing transition behavior; if the Task 2 API already satisfies the assertions, record that no production change is needed and continue without weakening the test.

- [ ] **Step 3: Add App state and handlers without disturbing browser-library work**

Import the preset API. Add:

```ts
const [presetDocument, setPresetDocument] = useState<VisualPresetDocument>(() => emptyVisualPresetDocument());
const [presetMessage, setPresetMessage] = useState<string | null>(null);
```

In the existing mount effect, load the preset document from `window.localStorage`; do not apply the selected preset during hydration. Derive `selectedPreset` and `presetModified` with `useMemo`.

Add a `persistPresetDocument(next, message)` callback that calls `saveVisualPresetDocument` before `setPresetDocument`; on failure it leaves React state unchanged and sets the approved Chinese failure message.

Add handlers with these exact behaviors:

- select: persist selected ID, then apply only `preset.settings` through `updateSettings`;
- save as: call `window.prompt`, trim/validate, confirm overwrite on name collision, otherwise create with `crypto.randomUUID()` and current ISO time;
- overwrite: confirm, update settings and timestamp for the selected ID;
- rename: prompt with current name; if the target name belongs to another preset, confirm replacing that target with the current preset's settings, remove the old current record, and keep the surviving target ID selected;
- delete: confirm, delete and clear selection without applying settings;
- all cancelled prompt/confirm paths perform no write and show no success message.

Pass the derived values and handlers to `InsightPanel`. Preserve every existing browser library import, ref, effect, and callback in the dirty `App.tsx`.

- [ ] **Step 4: Run focused and full automated verification**

Run:

```powershell
npx vitest run test/visualPresets.test.ts test/presetControls.test.tsx test/insightPanel.test.tsx test/browserSettings.test.ts test/browserLibrary.test.ts
npm test -- --run
npm run build
```

Expected: all tests pass; TypeScript and Vite build succeed. The existing Vite large-chunk warning is acceptable if unchanged.

- [ ] **Step 5: Run static preview smoke verification**

Start an isolated Vite preview on an unused localhost port. Verify the root and built asset return HTTP 200. In Chrome or Edge, confirm one WebGL canvas, the “我的预设” selector, all four management buttons, immediate preset switching, persistent refresh behavior, unchanged online-search toggle, and zero console errors.

- [ ] **Step 6: Commit the App integration carefully**

Stage only the preset-specific `App.tsx` hunks and any test adjustments. Confirm the staged diff retains but does not include the user's browser-library work.

```powershell
git add -p src/App.tsx
git add test/visualPresets.test.ts
git diff --cached --check
git commit -m "feat: manage local visual presets"
```

### Task 5: Final scope audit

**Files:**
- Review only

- [ ] **Step 1: Compare implementation with the approved design**

Confirm named presets store exactly 16 visual fields, exclude `onlineSearch`, preserve the working-settings key, restore selected ID without auto-applying it, and implement create/switch/overwrite/rename/delete/modified/error behaviors.

- [ ] **Step 2: Audit Git scope**

Run `git status --short`, `git diff`, and `git log -5 --oneline`. Confirm unrelated pre-existing files remain unstaged and unchanged by the preset commits.

- [ ] **Step 3: Report verification evidence and local-storage limitation**

Report exact test/build/smoke results, commit IDs, and the fact that clearing site data or changing origin removes access to browser-local presets.
