import type { AppSettings } from '../types.js';
import { defaultSettings } from './defaultSettings.js';
import { normalizeSettings } from './visualizerSettings.js';

export const VISUAL_PRESET_FIELDS = [
  'visualIntensity',
  'particleQuality',
  'defaultTheme',
  'sensitivity',
  'terrainHeight',
  'motionSpeed',
  'responseRadius',
  'cameraRotation',
  'gridDensity',
  'ripplesEnabled',
  'sparksEnabled',
  'reactorTheme',
  'impactColorStart',
  'impactColorEnd',
  'pulseColorStart',
  'pulseColorEnd'
] as const;

export type VisualPresetField = typeof VISUAL_PRESET_FIELDS[number];
export type VisualPresetSettings = Pick<AppSettings, VisualPresetField>;

export function extractVisualPresetSettings(settings: AppSettings): VisualPresetSettings {
  return {
    visualIntensity: settings.visualIntensity,
    particleQuality: settings.particleQuality,
    defaultTheme: settings.defaultTheme,
    sensitivity: settings.sensitivity,
    terrainHeight: settings.terrainHeight,
    motionSpeed: settings.motionSpeed,
    responseRadius: settings.responseRadius,
    cameraRotation: settings.cameraRotation,
    gridDensity: settings.gridDensity,
    ripplesEnabled: settings.ripplesEnabled,
    sparksEnabled: settings.sparksEnabled,
    reactorTheme: settings.reactorTheme,
    impactColorStart: settings.impactColorStart,
    impactColorEnd: settings.impactColorEnd,
    pulseColorStart: settings.pulseColorStart,
    pulseColorEnd: settings.pulseColorEnd
  };
}

export function normalizeVisualPresetSettings(
  value: Partial<VisualPresetSettings> | null | undefined
): VisualPresetSettings {
  return extractVisualPresetSettings(normalizeSettings({
    ...defaultSettings,
    ...value,
    onlineSearch: defaultSettings.onlineSearch
  }));
}

export function visualPresetMatchesSettings(
  preset: VisualPresetSettings,
  settings: AppSettings
): boolean {
  const normalizedPreset = normalizeVisualPresetSettings(preset);
  const current = extractVisualPresetSettings(normalizeSettings(settings));
  return VISUAL_PRESET_FIELDS.every((field) => normalizedPreset[field] === current[field]);
}
