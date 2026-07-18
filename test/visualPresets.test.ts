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
