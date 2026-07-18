import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../src/settings/defaultSettings';
import {
  BROWSER_VISUAL_PRESETS_KEY,
  MAX_VISUAL_PRESETS,
  VisualPresetError,
  addVisualPreset,
  deleteVisualPreset,
  emptyVisualPresetDocument,
  extractVisualPresetSettings,
  findVisualPresetByName,
  loadVisualPresetDocument,
  normalizeVisualPresetSettings,
  overwriteVisualPreset,
  renameVisualPreset,
  saveVisualPresetDocument,
  selectVisualPreset,
  visualPresetMatchesSettings
} from '../src/settings/visualPresets';

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
    clear: () => { values.clear(); },
    key: (index) => Array.from(values.keys())[index] ?? null,
    get length() { return values.size; }
  };
}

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

describe('visual preset document', () => {
  const createdAt = '2026-07-19T00:00:00.000Z';
  const updatedAt = '2026-07-19T01:00:00.000Z';

  it('creates, overwrites, renames, selects, and deletes immutable presets', () => {
    const empty = emptyVisualPresetDocument();
    const first = addVisualPreset(empty, '  深海紫光  ', defaultSettings, 'preset-1', createdAt);

    expect(empty).toEqual(emptyVisualPresetDocument());
    expect(first.presets[0]).toMatchObject({ id: 'preset-1', name: '深海紫光' });
    expect(first.selectedPresetId).toBe('preset-1');

    const overwritten = overwriteVisualPreset(
      first,
      'preset-1',
      { ...defaultSettings, terrainHeight: 1.5 },
      updatedAt
    );
    expect(overwritten.presets[0]).toMatchObject({
      createdAt,
      updatedAt,
      settings: { terrainHeight: 1.5 }
    });

    const renamed = renameVisualPreset(overwritten, 'preset-1', '  夜航  ', updatedAt);
    expect(renamed.presets[0].name).toBe('夜航');
    expect(findVisualPresetByName(renamed, ' 夜航 ')?.id).toBe('preset-1');
    expect(selectVisualPreset(renamed, 'missing').selectedPresetId).toBeNull();
    expect(selectVisualPreset(renamed, 'preset-1').selectedPresetId).toBe('preset-1');
    expect(deleteVisualPreset(renamed, 'preset-1')).toEqual(emptyVisualPresetDocument());
  });

  it('rejects invalid names and the preset limit', () => {
    expect(() => addVisualPreset(emptyVisualPresetDocument(), '   ', defaultSettings, 'x', createdAt))
      .toThrowError(expect.objectContaining<Partial<VisualPresetError>>({ code: 'invalid-name' }));
    expect(() => addVisualPreset(emptyVisualPresetDocument(), 'x'.repeat(31), defaultSettings, 'x', createdAt))
      .toThrowError(expect.objectContaining<Partial<VisualPresetError>>({ code: 'invalid-name' }));

    let document = emptyVisualPresetDocument();
    for (let index = 0; index < MAX_VISUAL_PRESETS; index += 1) {
      document = addVisualPreset(document, `预设 ${index}`, defaultSettings, `preset-${index}`, createdAt);
    }
    expect(() => addVisualPreset(document, '超额预设', defaultSettings, 'overflow', createdAt))
      .toThrowError(expect.objectContaining<Partial<VisualPresetError>>({ code: 'limit-reached' }));
  });

  it('loads valid entries, repairs missing fields, and skips invalid entries', () => {
    const storage = memoryStorage({
      [BROWSER_VISUAL_PRESETS_KEY]: JSON.stringify({
        version: 1,
        selectedPresetId: 'missing',
        presets: [
          {
            id: 'preset-1',
            name: '旧预设',
            settings: { terrainHeight: 1.3, unknown: true },
            createdAt,
            updatedAt
          },
          { id: '', name: '损坏', settings: {}, createdAt, updatedAt }
        ]
      })
    });

    const document = loadVisualPresetDocument(storage);
    expect(document.selectedPresetId).toBeNull();
    expect(document.presets).toHaveLength(1);
    expect(document.presets[0].settings).toMatchObject({
      terrainHeight: 1.3,
      pulseColorStart: defaultSettings.pulseColorStart
    });
    expect(document.presets[0].settings).not.toHaveProperty('unknown');
  });

  it('falls back to an empty document for malformed storage', () => {
    const storage = memoryStorage({ [BROWSER_VISUAL_PRESETS_KEY]: '{bad json' });
    expect(loadVisualPresetDocument(storage)).toEqual(emptyVisualPresetDocument());
  });

  it('saves under the versioned key and propagates write failures', () => {
    const storage = memoryStorage();
    const document = addVisualPreset(
      emptyVisualPresetDocument(),
      '深海紫光',
      defaultSettings,
      'preset-1',
      createdAt
    );
    saveVisualPresetDocument(storage, document);
    expect(JSON.parse(storage.getItem(BROWSER_VISUAL_PRESETS_KEY) ?? '{}')).toMatchObject({
      version: 1,
      selectedPresetId: 'preset-1'
    });

    const failingStorage = memoryStorage();
    failingStorage.setItem = () => { throw new DOMException('denied', 'QuotaExceededError'); };
    expect(() => saveVisualPresetDocument(failingStorage, document)).toThrowError('denied');
  });
});
